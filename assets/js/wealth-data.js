
import { Token } from "https://josjis.dev/assets/js/core/index.js";

const DEFAULT_CONCURRENCY = 3;

function normalizeAddress(address) {
    if (
        typeof address !== "string" ||
        !/^0x[a-fA-F0-9]{40}$/.test(address.trim())
    ) {
        throw new Error("Invalid EVM wallet address.");
    }

    return address.trim();
}

function normalizeWallets(wallets) {
    if (!Array.isArray(wallets)) {
        throw new TypeError("Wallets must be an array.");
    }

    const uniqueWallets = new Map();

    wallets.forEach((wallet) => {
        const address = normalizeAddress(
            typeof wallet === "string"
                ? wallet
                : wallet?.address
        );

        const key = address.toLowerCase();

        if (!uniqueWallets.has(key)) {
            uniqueWallets.set(key, {
                id: typeof wallet === "object" && wallet?.id
                    ? String(wallet.id)
                    : key,
                address
            });
        }
    });

    return Array.from(uniqueWallets.values());
}

function toBigInt(value) {
    try {
        if (typeof value === "bigint") {
            return value;
        }

        if (
            typeof value === "string" &&
            /^\d+$/.test(value)
        ) {
            return BigInt(value);
        }

        throw new Error("Invalid raw balance.");
    } catch {
        throw new Error("Unable to process raw balance.");
    }
}

function formatUnits(value, decimals) {
    if (
        !Number.isInteger(decimals) ||
        decimals < 0 ||
        decimals > 255
    ) {
        throw new Error("Invalid asset decimals.");
    }

    const amount = value.toString();

    if (decimals === 0) {
        return amount;
    }

    const padded = amount.padStart(decimals + 1, "0");
    const integerPart = padded.slice(0, -decimals);
    const fractionalPart = padded
        .slice(-decimals)
        .replace(/0+$/, "");

    return fractionalPart
        ? `${integerPart}.${fractionalPart}`
        : integerPart;
}

function getErrorMessage(error) {
    if (
        error &&
        typeof error.message === "string"
    ) {
        return error.message;
    }

    return "Unable to retrieve blockchain data.";
}

async function runWithConcurrency(
    items,
    concurrency,
    callback
) {
    const results = new Array(items.length);
    let nextIndex = 0;

    async function worker() {
        while (true) {
            const index = nextIndex++;

            if (index >= items.length) {
                return;
            }

            try {
                results[index] = {
                    status: "fulfilled",
                    value: await callback(items[index], index)
                };
            } catch (error) {
                results[index] = {
                    status: "rejected",
                    reason: error
                };
            }
        }
    }

    const workerCount = Math.min(
        concurrency,
        items.length
    );

    await Promise.all(
        Array.from(
            { length: workerCount },
            () => worker()
        )
    );

    return results;
}

async function loadAssetMetadata(assetNames) {
    const results = await Promise.allSettled(
        assetNames.map((assetName) =>
            Token.getTokenDetails(assetName)
        )
    );

    const metadata = {};

    assetNames.forEach((assetName, index) => {
        const result = results[index];

        if (result.status === "fulfilled") {
            metadata[assetName] = result.value;
        } else {
            metadata[assetName] = {
                error: getErrorMessage(result.reason)
            };
        }
    });

    return metadata;
}

async function loadWalletBalances(wallet) {
    const balances = await Token.getAllBalances(
        wallet.address
    );

    if (
        !balances ||
        typeof balances !== "object" ||
        Array.isArray(balances)
    ) {
        throw new Error("Invalid wallet balance response.");
    }

    return {
        id: wallet.id,
        address: wallet.address,
        balances
    };
}

function aggregateBalances(
    walletResults,
    assetNames,
    metadata
) {
    const assets = {};

    for (const assetName of assetNames) {
        const assetMetadata = metadata[assetName];

        if (assetMetadata?.error) {
            assets[assetName] = {
                symbol: assetName,
                error: assetMetadata.error,
                status: "unavailable"
            };

            continue;
        }

        let totalRaw = 0n;
        let successfulWallets = 0;
        let failedWallets = 0;

        for (const walletResult of walletResults) {
            if (walletResult.status !== "fulfilled") {
                failedWallets++;
                continue;
            }

            const balance =
                walletResult.value.balances[assetName];

            if (
                !balance ||
                balance.error ||
                balance.raw === undefined
            ) {
                failedWallets++;
                continue;
            }

            try {
                totalRaw += toBigInt(balance.raw);
                successfulWallets++;
            } catch {
                failedWallets++;
            }
        }

        const decimals = assetMetadata.decimals;

        assets[assetName] = {
            name: assetMetadata.name,
            symbol: assetMetadata.symbol,
            address: assetMetadata.address,
            type: assetMetadata.type,
            decimals,
            raw: totalRaw.toString(),
            formatted: formatUnits(totalRaw, decimals),
            successfulWallets,
            failedWallets,
            status: failedWallets > 0
                ? "partial"
                : "success"
        };
    }

    return assets;
}

export function getSupportedWealthAssets() {
    const assets = Token.getSupportedAssetNames();

    if (
        !Array.isArray(assets) ||
        assets.length === 0
    ) {
        throw new Error("No supported assets are available.");
    }

    return [...assets];
}

export async function loadWealthData(
    wallets,
    options = {}
) {
    const normalizedWallets = normalizeWallets(wallets);

    const concurrency = options.concurrency ??
        DEFAULT_CONCURRENCY;

    if (
        !Number.isInteger(concurrency) ||
        concurrency < 1 ||
        concurrency > 10
    ) {
        throw new Error("Invalid wallet loading concurrency.");
    }

    if (normalizedWallets.length === 0) {
        return {
            wallets: [],
            assets: {},
            summary: {
                walletCount: 0,
                successfulWallets: 0,
                failedWallets: 0,
                assetCount: 0
            },
            lastUpdated: Date.now()
        };
    }

    const assetNames = getSupportedWealthAssets();

    const metadata = await loadAssetMetadata(assetNames);

    const walletResults = await runWithConcurrency(
        normalizedWallets,
        concurrency,
        loadWalletBalances
    );

    const walletData = walletResults.map((result, index) => {
        const wallet = normalizedWallets[index];

        if (result.status === "rejected") {
            return {
                id: wallet.id,
                address: wallet.address,
                status: "error",
                error: getErrorMessage(result.reason),
                balances: {}
            };
        }

        return {
            ...result.value,
            status: "success"
        };
    });

    const assets = aggregateBalances(
        walletResults,
        assetNames,
        metadata
    );

    const successfulWallets = walletResults.filter(
        (result) => result.status === "fulfilled"
    ).length;

    const failedWallets =
        normalizedWallets.length - successfulWallets;

    return {
        wallets: walletData,
        assets,
        summary: {
            walletCount: normalizedWallets.length,
            successfulWallets,
            failedWallets,
            assetCount: assetNames.length
        },
        lastUpdated: Date.now()
    };
}

export default {
    loadWealthData,
    getSupportedWealthAssets
};

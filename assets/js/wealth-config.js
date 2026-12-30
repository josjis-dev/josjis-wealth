
import {
    configReady,
    getConfig,
    getConfigVersion,
    getLoaderVersion
} from "https://code.josjis.dev/config/config-loader.js";

const WEALTH_CONFIG = {
    product: {
        name: "JosJis Wealth",
        tagline: "Your Digital Wealth. One Clear View.",
        environment: "production"
    },

    security: {
        readOnly: true,
        allowTransactions: false,
        requirePrivateKeys: false,
        requireSeedPhrase: false
    },

    storage: {
        type: "indexeddb",
        databaseName: "josjis-wealth",
        databaseVersion: 1,
        walletStore: "wallets"
    },

    refresh: {
        enabled: true,
        interval: 60000
    },

    features: {
        multiWallet: true,
        portfolioOverview: true,
        assetAllocation: false,
        wealthHistory: false,
        wealthReports: false,
        riskIntelligence: false
    }
};

let activeWealthConfig = null;
let initializationPromise = null;

function deepFreeze(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    Object.freeze(value);

    Object.values(value).forEach(deepFreeze);

    return value;
}

function validateCentralConfig(config) {
    if (!config || typeof config !== "object") {
        throw new Error("Central configuration is unavailable.");
    }

    if (
        !config.app ||
        typeof config.app.websiteUrl !== "string"
    ) {
        throw new Error("Central application configuration is invalid.");
    }

    if (
        !config.network ||
        !Number.isInteger(config.network.chainId) ||
        !config.network.nativeCurrency
    ) {
        throw new Error("Central network configuration is invalid.");
    }

    if (config.app.defaultChainId !== config.network.chainId) {
        throw new Error(
            "Central application and network chain configuration do not match."
        );
    }

    if (
        !config.rpc ||
        !Array.isArray(config.rpc.endpoints)
    ) {
        throw new Error("Central RPC configuration is invalid.");
    }

    const enabledEndpoints = config.rpc.endpoints.filter(
        (endpoint) =>
            endpoint.enabled === true &&
            typeof endpoint.url === "string" &&
            endpoint.url.trim() !== ""
    );

    if (enabledEndpoints.length === 0) {
        throw new Error("No enabled RPC endpoint is available.");
    }

    if (
        !config.tokens ||
        typeof config.tokens !== "object"
    ) {
        throw new Error("Central token configuration is invalid.");
    }

    return true;
}

async function initializeWealthConfig() {
    if (activeWealthConfig) {
        return activeWealthConfig;
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = (async () => {
        await configReady;

        const centralConfig = getConfig();
        const centralVersion = getConfigVersion();

        validateCentralConfig(centralConfig);

        activeWealthConfig = deepFreeze({
            product: {
                ...WEALTH_CONFIG.product,
                websiteUrl: centralConfig.app.websiteUrl
            },

            security: {
                ...WEALTH_CONFIG.security
            },

            storage: {
                ...WEALTH_CONFIG.storage
            },

            refresh: {
                ...WEALTH_CONFIG.refresh
            },

            features: {
                ...WEALTH_CONFIG.features
            },

            central: {
                configVersion: centralVersion.configVersion,
                loaderVersion: getLoaderVersion(),
                network: centralConfig.network,
                rpc: centralConfig.rpc,
                tokens: centralConfig.tokens,
                dependencies: centralConfig.dependencies
            }
        });

        console.info(
            "[josjis wealth] Configuration initialized.",
            {
                centralVersion: centralVersion.configVersion,
                chainId: centralConfig.network.chainId
            }
        );

        return activeWealthConfig;
    })();

    try {
        return await initializationPromise;
    } catch (error) {
        activeWealthConfig = null;

        console.error(
            "[josjis wealth] Configuration initialization failed:",
            error
        );

        throw error;
    } finally {
        initializationPromise = null;
    }
}

export function getWealthConfig() {
    if (!activeWealthConfig) {
        throw new Error(
            "Wealth configuration is not initialized."
        );
    }

    return activeWealthConfig;
}

export function getWealthSetting(path, fallback = undefined) {
    const config = getWealthConfig();

    if (typeof path !== "string" || !path.trim()) {
        return fallback;
    }

    const value = path.split(".").reduce(
        (current, key) => {
            if (
                current === null ||
                typeof current !== "object" ||
                !Object.prototype.hasOwnProperty.call(current, key)
            ) {
                return undefined;
            }

            return current[key];
        },
        config
    );

    return value === undefined ? fallback : value;
}

export const wealthConfigReady = initializeWealthConfig();

export default {
    initializeWealthConfig,
    getWealthConfig,
    getWealthSetting,
    wealthConfigReady
};

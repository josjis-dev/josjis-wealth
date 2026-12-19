/**

* JosJis Wealth Test Suite
* 
* Tests wallet validation, asset aggregation, balance loading,
* error handling, and read-only security requirements.
  */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockToken } = vi.hoisted(() => ({
mockToken: {
getSupportedAssetNames: vi.fn(),
getTokenDetails: vi.fn(),
getAllBalances: vi.fn()
}
}));

vi.mock("https://josjis.dev/assets/js/core/index.js", () => ({
Token: mockToken
}));

const VALID_ADDRESS =
"0x1234567890123456789012345678901234567890";

const SECOND_ADDRESS =
"0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";

async function loadDataModule() {
vi.resetModules();

return import("../assets/js/wealth-data.js");

}

function createAssetMetadata(name, symbol, decimals) {
return {
name,
symbol,
decimals,
address: null,
type: "NATIVE"
};
}

describe("JosJis Wealth", () => {
beforeEach(() => {
vi.clearAllMocks();

    mockToken.getSupportedAssetNames.mockReturnValue([
        "POL",
        "JJS",
        "USDT0"
    ]);

    mockToken.getTokenDetails.mockImplementation(
        async (name) => {
            const assets = {
                POL: createAssetMetadata("POL", "POL", 18),
                JJS: createAssetMetadata("JJS", "JJS", 18),
                USDT0: createAssetMetadata("USDT0", "USDT0", 6)
            };

            if (!assets[name]) {
                throw new Error("Asset not found.");
            }

            return assets[name];
        }
    );

    mockToken.getAllBalances.mockResolvedValue({
        POL: {
            raw: "1000000000000000000",
            formatted: "1",
            symbol: "POL"
        },
        JJS: {
            raw: "5000000000000000000",
            formatted: "5",
            symbol: "JJS"
        },
        USDT0: {
            raw: "1000000",
            formatted: "1",
            symbol: "USDT0"
        }
    });
});

describe("Wallet Validation", () => {
    it("accepts a valid EVM address", async () => {
        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS
        ]);

        expect(result.summary.walletCount).toBe(1);
        expect(result.wallets[0].status).toBe("success");
    });

    it("rejects an invalid wallet address", async () => {
        const { loadWealthData } = await loadDataModule();

        await expect(
            loadWealthData(["invalid-address"])
        ).rejects.toThrow("Invalid EVM wallet address.");
    });

    it("rejects a non-array wallet input", async () => {
        const { loadWealthData } = await loadDataModule();

        await expect(
            loadWealthData(VALID_ADDRESS)
        ).rejects.toThrow("Wallets must be an array.");
    });

    it("removes duplicate wallet addresses", async () => {
        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS,
            VALID_ADDRESS.toLowerCase()
        ]);

        expect(result.summary.walletCount).toBe(1);
        expect(mockToken.getAllBalances).toHaveBeenCalledTimes(1);
    });
});

describe("Asset Loading", () => {
    it("loads supported assets from the central Token Core", async () => {
        const { getSupportedWealthAssets } =
            await loadDataModule();

        expect(getSupportedWealthAssets()).toEqual([
            "POL",
            "JJS",
            "USDT0"
        ]);

        expect(
            mockToken.getSupportedAssetNames
        ).toHaveBeenCalledTimes(1);
    });

    it("aggregates balances correctly", async () => {
        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS,
            SECOND_ADDRESS
        ]);

        expect(result.assets.POL.raw).toBe(
            "2000000000000000000"
        );

        expect(result.assets.JJS.raw).toBe(
            "10000000000000000000"
        );

        expect(result.assets.USDT0.raw).toBe("2000000");
    });

    it("formats asset balances using the correct decimals", async () => {
        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS
        ]);

        expect(result.assets.POL.formatted).toBe("1");
        expect(result.assets.JJS.formatted).toBe("5");
        expect(result.assets.USDT0.formatted).toBe("1");
    });

    it("returns an empty summary when no wallets exist", async () => {
        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([]);

        expect(result.summary.walletCount).toBe(0);
        expect(result.summary.assetCount).toBe(0);
        expect(result.assets).toEqual({});
        expect(mockToken.getAllBalances).not.toHaveBeenCalled();
    });
});

describe("Error Handling", () => {
    it("handles a failed wallet balance request", async () => {
        mockToken.getAllBalances.mockRejectedValue(
            new Error("RPC unavailable.")
        );

        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS
        ]);

        expect(result.wallets[0].status).toBe("error");
        expect(result.summary.failedWallets).toBe(1);
    });

    it("handles an unavailable asset", async () => {
        mockToken.getTokenDetails.mockImplementation(
            async (name) => {
                if (name === "JJS") {
                    throw new Error("Metadata unavailable.");
                }

                return createAssetMetadata(name, name, 18);
            }
        );

        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS
        ]);

        expect(result.assets.JJS.status).toBe("unavailable");
        expect(result.assets.POL.status).toBe("success");
    });

    it("rejects invalid concurrency settings", async () => {
        const { loadWealthData } = await loadDataModule();

        await expect(
            loadWealthData([VALID_ADDRESS], {
                concurrency: 0
            })
        ).rejects.toThrow(
            "Invalid wallet loading concurrency."
        );
    });

    it("handles malformed balance responses", async () => {
        mockToken.getAllBalances.mockResolvedValue(null);

        const { loadWealthData } = await loadDataModule();

        const result = await loadWealthData([
            VALID_ADDRESS
        ]);

        expect(result.wallets[0].status).toBe("error");
    });
});

describe("Security Requirements", () => {
    it("keeps Wealth in read-only mode", async () => {
        const fs = await import("node:fs");
        const path = await import("node:path");

        const configPath = path.resolve(
            process.cwd(),
            "assets/js/wealth-config.js"
        );

        const source = fs.readFileSync(
            configPath,
            "utf8"
        );

        expect(source).toMatch(/readOnly:\s*true/);
        expect(source).toMatch(/allowTransactions:\s*false/);
        expect(source).toMatch(/requirePrivateKeys:\s*false/);
        expect(source).toMatch(/requireSeedPhrase:\s*false/);
    });

    it("does not contain transaction signing calls in Wealth modules", async () => {
        const fs = await import("node:fs");
        const path = await import("node:path");

        const files = [
            "assets/js/wealth.js",
            "assets/js/wealth-data.js",
            "assets/js/wealth-config.js"
        ];

        for (const file of files) {
            const source = fs.readFileSync(
                path.resolve(process.cwd(), file),
                "utf8"
            );

            expect(source).not.toMatch(
                /\.sendTransaction\s*\(/
            );

            expect(source).not.toMatch(
                /\.signTransaction\s*\(/
            );

            expect(source).not.toMatch(
                /\.signMessage\s*\(/
            );
        }
    });
});

});

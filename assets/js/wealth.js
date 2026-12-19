import {
    wealthConfigReady,
    getWealthConfig
} from "./wealth-config.js";

import {
    loadWealthData
} from "./wealth-data.js";

const walletState = {
    wallets: [],
    walletData: [],
    assets: {},
    isLoading: false,
    requestId: 0
};

const elements = {
    sidebar: document.getElementById("sidebar"),
    mobileMenu: document.getElementById("mobile-menu"),

    addWalletButtons: [
        document.getElementById("add-wallet-button"),
        document.getElementById("panel-add-wallet"),
        document.getElementById("empty-add-wallet")
    ],

    dialog: document.getElementById("wallet-dialog"),
    form: document.getElementById("wallet-form"),
    addressInput: document.getElementById("wallet-address"),
    walletList: document.getElementById("wallet-list"),
    walletEmpty: document.getElementById("wallet-empty"),
    walletCount: document.getElementById("wallet-count"),
    formMessage: document.getElementById("form-message"),
    currentYear: document.getElementById("current-year"),

    allocationPanel: document.querySelector(".allocation-panel"),
    allocationEmpty: document.querySelector(".allocation-empty"),

    totalWealth: document.querySelector(
        ".metric-primary .metric-value"
    ),

    totalWealthFoot: document.querySelector(
        ".metric-primary .metric-foot"
    ),

    metricCards: document.querySelectorAll(".metric-card")
};

let wealthConfig = null;
let assetListElement = null;
let dataStatusElement = null;

function isValidEvmAddress(address) {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
}

function shortenAddress(address) {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function createElement(tagName, className, text) {
    const element = document.createElement(tagName);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function initializeAssetContainer() {
    if (!elements.allocationPanel) {
        return;
    }

    if (elements.allocationEmpty) {
        elements.allocationEmpty.remove();
    }

    assetListElement = createElement(
        "div",
        "asset-balance-list"
    );

    dataStatusElement = createElement(
        "p",
        "muted-label",
        "Add a public wallet address to load balances."
    );

    elements.allocationPanel.append(
        dataStatusElement,
        assetListElement
    );
}

function openWalletDialog() {
    elements.formMessage.textContent = "";
    elements.addressInput.value = "";
    elements.dialog.showModal();
    elements.addressInput.focus();
}

function closeMobileMenu() {
    elements.sidebar.classList.remove("open");
}

function updateWalletCount() {
    elements.walletCount.textContent = String(
        walletState.wallets.length
    );
}

function getWalletData(walletId) {
    return walletState.walletData.find(
        (wallet) => wallet.id === walletId
    );
}

function renderWallets() {
    elements.walletList.replaceChildren();

    elements.walletEmpty.hidden =
        walletState.wallets.length > 0;

    walletState.wallets.forEach((wallet) => {
        const item = createElement("li");
        const information = createElement("div");

        const address = createElement(
            "strong",
            "",
            shortenAddress(wallet.address)
        );

        const walletData = getWalletData(wallet.id);

        let statusText = "Waiting for balance data...";

        if (walletState.isLoading) {
            statusText = "Loading Polygon balances...";
        } else if (walletData?.status === "success") {
            statusText = "Polygon wallet · Balance loaded";
        } else if (walletData?.status === "error") {
            statusText = "Unable to load wallet balances";
        }

        const network = createElement(
            "small",
            "",
            statusText
        );

        const removeButton = createElement(
            "button",
            "",
            "Remove"
        );

        removeButton.type = "button";

        removeButton.setAttribute(
            "aria-label",
            `Remove wallet ${shortenAddress(wallet.address)}`
        );

        removeButton.addEventListener("click", () => {
            removeWallet(wallet.id);
        });

        information.append(address, network);
        item.append(information, removeButton);

        elements.walletList.appendChild(item);
    });

    updateWalletCount();
}

function renderAssets() {
    if (!assetListElement) {
        return;
    }

    assetListElement.replaceChildren();

    const assets = Object.values(walletState.assets);

    if (assets.length === 0) {
        assetListElement.append(
            createElement(
                "p",
                "muted-label",
                "No asset balances available."
            )
        );

        return;
    }

    assets.forEach((asset) => {
        const row = createElement(
            "div",
            "asset-balance-item"
        );

        const information = createElement(
            "div",
            "asset-balance-information"
        );

        const symbol = createElement(
            "strong",
            "",
            asset.symbol || asset.name || "Unknown asset"
        );

        const details = createElement(
            "small",
            "",
            asset.status === "unavailable"
                ? "Asset data unavailable"
                : `${asset.successfulWallets} wallet(s) loaded`
        );

        const amount = createElement(
            "strong",
            "asset-balance-amount",
            asset.status === "unavailable"
                ? "Unavailable"
                : `${asset.formatted} ${asset.symbol}`
        );

        information.append(symbol, details);
        row.append(information, amount);

        assetListElement.appendChild(row);
    });
}

function updatePortfolioSummary(summary) {
    if (!summary) {
        return;
    }

    if (elements.totalWealth) {
        elements.totalWealth.textContent = "—";
    }

    if (elements.totalWealthFoot) {
        elements.totalWealthFoot.textContent =
            "USD valuation requires a trusted price feed.";
    }

    const trackedAssetCard = elements.metricCards[3];

    if (trackedAssetCard) {
        const value = trackedAssetCard.querySelector(
            ".metric-value"
        );

        const foot = trackedAssetCard.querySelector(
            ".metric-foot"
        );

        if (value) {
            value.textContent = String(summary.assetCount);
        }

        if (foot) {
            foot.textContent = "Supported Polygon assets";
        }
    }
}

function updateDataStatus(message) {
    if (dataStatusElement) {
        dataStatusElement.textContent = message;
    }
}

async function refreshWealthData() {
    const currentRequestId = ++walletState.requestId;

    if (walletState.wallets.length === 0) {
        walletState.walletData = [];
        walletState.assets = {};
        walletState.isLoading = false;

        renderWallets();
        renderAssets();

        updateDataStatus(
            "Add a public wallet address to load balances."
        );

        return;
    }

    walletState.isLoading = true;

    renderWallets();

    updateDataStatus(
        "Reading wallet balances from Polygon Mainnet..."
    );

    try {
        const result = await loadWealthData(
            walletState.wallets
        );

        if (currentRequestId !== walletState.requestId) {
            return;
        }

        walletState.walletData = result.wallets;
        walletState.assets = result.assets;
        walletState.isLoading = false;

        renderWallets();
        renderAssets();
        updatePortfolioSummary(result.summary);

        const successful = result.summary.successfulWallets;
        const failed = result.summary.failedWallets;

        if (failed > 0) {
            updateDataStatus(
                `${successful} wallet(s) loaded. ${failed} wallet(s) could not be read.`
            );
        } else {
            updateDataStatus(
                `Balances updated successfully · ${new Date(
                    result.lastUpdated
                ).toLocaleString()}`
            );
        }

    } catch (error) {
        if (currentRequestId !== walletState.requestId) {
            return;
        }

        walletState.isLoading = false;

        renderWallets();

        updateDataStatus(
            error.message || "Unable to load wallet data."
        );

        console.error(
            "[josjis wealth] Balance loading failed:",
            error
        );
    }
}

function addWallet(address) {
    const normalizedAddress = address.toLowerCase();

    const existingWallet = walletState.wallets.find(
        (wallet) =>
            wallet.address.toLowerCase() === normalizedAddress
    );

    if (existingWallet) {
        elements.formMessage.textContent =
            "This wallet is already in your workspace.";

        return false;
    }

    walletState.wallets.push({
        id: crypto.randomUUID(),
        address
    });

    renderWallets();
    refreshWealthData();

    return true;
}

function removeWallet(walletId) {
    walletState.wallets = walletState.wallets.filter(
        (wallet) => wallet.id !== walletId
    );

    walletState.walletData = walletState.walletData.filter(
        (wallet) => wallet.id !== walletId
    );

    refreshWealthData();
}

function handleWalletSubmit(event) {
    event.preventDefault();

    const address = elements.addressInput.value.trim();

    if (!isValidEvmAddress(address)) {
        elements.formMessage.textContent =
            "Please enter a valid EVM public wallet address.";

        elements.addressInput.focus();

        return;
    }

    const added = addWallet(address);

    if (added) {
        elements.dialog.close();
        elements.form.reset();
        elements.formMessage.textContent = "";
    }
}

function initializeNavigation() {
    elements.mobileMenu.addEventListener("click", () => {
        elements.sidebar.classList.toggle("open");
    });

    document.querySelectorAll(".nav-link").forEach((link) => {
        link.addEventListener("click", () => {
            document.querySelectorAll(".nav-link").forEach(
                (item) => {
                    item.classList.remove("active");
                }
            );

            link.classList.add("active");
            closeMobileMenu();
        });
    });
}

function initializeWalletControls() {
    elements.addWalletButtons.forEach((button) => {
        if (button) {
            button.addEventListener(
                "click",
                openWalletDialog
            );
        }
    });

    elements.form.addEventListener(
        "submit",
        handleWalletSubmit
    );
}

function initializePage() {
    elements.currentYear.textContent = String(
        new Date().getFullYear()
    );

    initializeAssetContainer();
    initializeNavigation();
    initializeWalletControls();
    renderWallets();
    renderAssets();

    if (wealthConfig) {
        const networkName =
            wealthConfig.central.network.name || "Polygon";

        updateDataStatus(
            `Ready to read public wallet balances on ${networkName}.`
        );
    }
}

async function bootstrapWealth() {
    try {
        await wealthConfigReady;

        wealthConfig = getWealthConfig();

        if (
            wealthConfig.security.readOnly !== true ||
            wealthConfig.security.allowTransactions !== false
        ) {
            throw new Error(
                "JosJis Wealth security configuration is invalid."
            );
        }

        console.info(
            "[josjis wealth] Central configuration loaded.",
            {
                configVersion:
                    wealthConfig.central.configVersion,

                chainId:
                    wealthConfig.central.network.chainId,

                readOnly:
                    wealthConfig.security.readOnly
            }
        );

    } catch (error) {
        console.error(
            "[josjis wealth] Application initialization failed:",
            error
        );
    }

    initializePage();
}

bootstrapWealth();

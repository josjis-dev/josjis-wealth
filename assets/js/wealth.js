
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
    networkCount: document.getElementById("network-count"),
    assetCount: document.getElementById("asset-count"),
    formMessage: document.getElementById("form-message"),
    currentYear: document.getElementById("current-year"),

    allocationPanel: document.querySelector(".allocation-panel"),
    allocationEmpty: document.querySelector(".allocation-empty"),

    totalWealth: document.querySelector(
        ".metric-primary .metric-value"
    ),

    totalWealthFoot: document.querySelector(
        ".metric-primary .metric-foot"
    )
};

let wealthConfig = null;
let configurationError = null;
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
    if (configurationError) {
        updateDataStatus(
            "Wallet monitoring is unavailable because configuration could not be loaded."
        );

        return;
    }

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

function getWalletStatusText(wallet) {
    if (walletState.isLoading) {
        return "Loading Polygon balances...";
    }

    if (!wallet) {
        return "Waiting for balance data...";
    }

    if (wallet.status === "success") {
        return "Polygon wallet · All balances loaded";
    }

    if (wallet.status === "partial") {
        return "Polygon wallet · Some balances unavailable";
    }

    return "Polygon wallet · Balance loading failed";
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

        const network = createElement(
            "small",
            "",
            getWalletStatusText(walletData)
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

        let detailText = "Balance unavailable";
        let amountText = "Unavailable";

        if (asset.status === "success") {
            detailText = "Loaded from all tracked wallets";
            amountText = `${asset.formatted} ${asset.symbol}`;
        } else if (asset.status === "partial") {
            detailText =
                `${asset.successfulWallets} of ${walletState.wallets.length} wallets loaded`;

            amountText = `${asset.formatted} ${asset.symbol}`;
        }

        const details = createElement(
            "small",
            "",
            detailText
        );

        const amount = createElement(
            "strong",
            "asset-balance-amount",
            amountText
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

    if (elements.networkCount) {
        elements.networkCount.textContent = "1";
    }

    if (elements.assetCount) {
        elements.assetCount.textContent = String(
            summary.assetCount
        );
    }
}

function updateDataStatus(message) {
    if (dataStatusElement) {
        dataStatusElement.textContent = message;
    }
}

function renderFailedWallets(message) {
    walletState.walletData = walletState.wallets.map(
        (wallet) => ({
            id: wallet.id,
            address: wallet.address,
            status: "error",
            error: message,
            balances: {}
        })
    );

    walletState.assets = {};

    renderWallets();
    renderAssets();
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

        if (elements.assetCount) {
            elements.assetCount.textContent = "—";
        }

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
        const partial = result.summary.partialWallets;
        const failed = result.summary.failedWallets;

        const statusParts = [];

        if (successful > 0) {
            statusParts.push(
                `${successful} wallet(s) fully loaded`
            );
        }

        if (partial > 0) {
            statusParts.push(
                `${partial} wallet(s) partially loaded`
            );
        }

        if (failed > 0) {
            statusParts.push(
                `${failed} wallet(s) failed`
            );
        }

        if (statusParts.length === 0) {
            updateDataStatus(
                "No wallet balances could be retrieved."
            );
        } else {
            updateDataStatus(
                `${statusParts.join(" · ")} · Updated ${new Date(
                    result.lastUpdated
                ).toLocaleString()}`
            );
        }

    } catch (error) {
        if (currentRequestId !== walletState.requestId) {
            return;
        }

        walletState.isLoading = false;

        const message =
            error?.message || "Unable to load wallet data.";

        renderFailedWallets(message);
        updateDataStatus(message);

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
        id: normalizedAddress,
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
    if (event.submitter?.value === "cancel") {
        return;
    }

    event.preventDefault();

    if (configurationError) {
        elements.formMessage.textContent =
            "Wallet monitoring is unavailable because configuration could not be loaded.";

        return;
    }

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

    if (configurationError) {
        updateDataStatus(
            "Configuration unavailable. Wallet monitoring is disabled."
        );

        elements.addWalletButtons.forEach((button) => {
            if (button) {
                button.disabled = true;
            }
        });

        return;
    }

    if (wealthConfig) {
        const networkName =
            wealthConfig.central.network.name || "Polygon Mainnet";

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

        if (Number(wealthConfig.central.network.chainId) !== 137) {
            throw new Error(
                "JosJis Wealth currently supports Polygon Mainnet only."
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
        configurationError = error?.message ||
            "Unable to initialize application configuration.";

        console.error(
            "[josjis wealth] Application initialization failed:",
            error
        );

        document.body.setAttribute(
            "data-configuration-error",
            "true"
        );
    }

    initializePage();
}

bootstrapWealth();

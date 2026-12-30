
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
    networkName: document.getElementById("network-name"),
    assetNetworkName: document.getElementById("asset-network-name"),
    allocationNetworkName: document.getElementById("allocation-network-name"),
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
let database = null;
let refreshTimer = null;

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

function openDatabase() {
    if (!("indexedDB" in window)) {
        return Promise.reject(
            new Error("Browser storage is not supported.")
        );
    }

    const settings = wealthConfig.storage;

    return new Promise((resolve, reject) => {
        const request = indexedDB.open(
            settings.databaseName,
            settings.databaseVersion
        );

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(settings.walletStore)) {
                db.createObjectStore(settings.walletStore, {
                    keyPath: "id"
                });
            }
        };

        request.onsuccess = () => {
            database = request.result;

            database.onversionchange = () => {
                database.close();
                database = null;
            };

            resolve(database);
        };

        request.onerror = () => {
            reject(
                request.error ||
                new Error("Unable to open browser storage.")
            );
        };

        request.onblocked = () => {
            reject(
                new Error("Browser storage upgrade is blocked.")
            );
        };
    });
}

function readStoredWallets() {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction(
            wealthConfig.storage.walletStore,
            "readonly"
        );

        const request = transaction
            .objectStore(wealthConfig.storage.walletStore)
            .getAll();

        request.onsuccess = () => {
            resolve(request.result || []);
        };

        request.onerror = () => {
            reject(
                request.error ||
                new Error("Unable to read saved wallets.")
            );
        };
    });
}

function saveStoredWallet(wallet) {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction(
            wealthConfig.storage.walletStore,
            "readwrite"
        );

        transaction
            .objectStore(wealthConfig.storage.walletStore)
            .put(wallet);

        transaction.oncomplete = () => resolve();

        transaction.onerror = () => {
            reject(
                transaction.error ||
                new Error("Unable to save wallet.")
            );
        };

        transaction.onabort = () => {
            reject(
                transaction.error ||
                new Error("Wallet storage operation was aborted.")
            );
        };
    });
}

function deleteStoredWallet(walletId) {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction(
            wealthConfig.storage.walletStore,
            "readwrite"
        );

        transaction
            .objectStore(wealthConfig.storage.walletStore)
            .delete(walletId);

        transaction.oncomplete = () => resolve();

        transaction.onerror = () => {
            reject(
                transaction.error ||
                new Error("Unable to remove saved wallet.")
            );
        };

        transaction.onabort = () => {
            reject(
                transaction.error ||
                new Error("Wallet removal was aborted.")
            );
        };
    });
}

async function initializeWalletStorage() {
    await openDatabase();

    const storedWallets = await readStoredWallets();

    const uniqueWallets = new Map();

    storedWallets.forEach((wallet) => {
        if (
            wallet &&
            typeof wallet.address === "string" &&
            isValidEvmAddress(wallet.address)
        ) {
            const address = wallet.address.trim();
            const id = address.toLowerCase();

            if (!uniqueWallets.has(id)) {
                uniqueWallets.set(id, {
                    id,
                    address
                });
            }
        }
    });

    walletState.wallets = Array.from(
        uniqueWallets.values()
    );

    renderWallets();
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

function updateDataStatus(message) {
    if (dataStatusElement) {
        dataStatusElement.textContent = message;
    }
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
        return `Loading ${getNetworkName()} balances...`;
    }

    if (!wallet) {
        return "Waiting for balance data...";
    }

    if (wallet.status === "success") {
        return `${getNetworkName()} wallet · All balances loaded`;
    }

    if (wallet.status === "partial") {
        return `${getNetworkName()} wallet · Some balances unavailable`;
    }

    return `${getNetworkName()} wallet · Balance loading failed`;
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

function getConfiguredNetworkCount() {
    return wealthConfig?.central?.network &&
        Number.isInteger(wealthConfig.central.network.chainId)
        ? 1
        : 0;
}

function getNetworkName() {
    const networkName = wealthConfig?.central?.network?.name;

    return typeof networkName === "string" && networkName.trim()
        ? networkName.trim()
        : "configured network";
}

function updateNetworkLabels() {
    const networkName = getNetworkName();

    [
        elements.networkName,
        elements.assetNetworkName,
        elements.allocationNetworkName
    ].forEach((element) => {
        if (element) {
            element.textContent = networkName;
        }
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
        elements.networkCount.textContent = String(
            getConfiguredNetworkCount()
        );
    }

    if (elements.assetCount) {
        elements.assetCount.textContent = String(
            summary.assetCount
        );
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
        `Reading wallet balances from ${getNetworkName()}...`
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

        const statusParts = [];

        if (result.summary.successfulWallets > 0) {
            statusParts.push(
                `${result.summary.successfulWallets} wallet(s) fully loaded`
            );
        }

        if (result.summary.partialWallets > 0) {
            statusParts.push(
                `${result.summary.partialWallets} wallet(s) partially loaded`
            );
        }

        if (result.summary.failedWallets > 0) {
            statusParts.push(
                `${result.summary.failedWallets} wallet(s) failed`
            );
        }

        updateDataStatus(
            statusParts.length > 0
                ? `${statusParts.join(" · ")} · Updated ${new Date(
                    result.lastUpdated
                ).toLocaleString()}`
                : "No wallet balances could be retrieved."
        );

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

async function addWallet(address) {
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

    const wallet = {
        id: normalizedAddress,
        address
    };

    try {
        await saveStoredWallet(wallet);

        walletState.wallets.push(wallet);

        renderWallets();
        await refreshWealthData();

        return true;

    } catch (error) {
        console.error(
            "[josjis wealth] Wallet storage failed:",
            error
        );

        elements.formMessage.textContent =
            "Unable to save this wallet in browser storage.";

        return false;
    }
}

async function removeWallet(walletId) {
    try {
        await deleteStoredWallet(walletId);

        walletState.wallets = walletState.wallets.filter(
            (wallet) => wallet.id !== walletId
        );

        walletState.walletData =
            walletState.walletData.filter(
                (wallet) => wallet.id !== walletId
            );

        await refreshWealthData();

    } catch (error) {
        console.error(
            "[josjis wealth] Wallet removal failed:",
            error
        );

        updateDataStatus(
            "Unable to remove wallet from browser storage."
        );
    }
}

async function handleWalletSubmit(event) {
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

    const saveButton = document.getElementById("save-wallet");

    saveButton.disabled = true;

    const added = await addWallet(address);

    saveButton.disabled = false;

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

function initializeAutoRefresh() {
    if (!wealthConfig.refresh.enabled) {
        return;
    }

    const interval = wealthConfig.refresh.interval;

    if (
        !Number.isInteger(interval) ||
        interval < 15000
    ) {
        console.warn(
            "[josjis wealth] Invalid refresh interval."
        );

        return;
    }

    refreshTimer = window.setInterval(() => {
        if (
            document.visibilityState === "visible" &&
            !walletState.isLoading
        ) {
            refreshWealthData();
        }
    }, interval);

    document.addEventListener(
        "visibilitychange",
        () => {
            if (
                document.visibilityState === "visible" &&
                walletState.wallets.length > 0 &&
                !walletState.isLoading
            ) {
                refreshWealthData();
            }
        }
    );
}

function initializePage() {
    elements.currentYear.textContent = String(
        new Date().getFullYear()
    );

    initializeAssetContainer();
    updateNetworkLabels();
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

    updateDataStatus(
        `Ready to read public wallet balances on ${getNetworkName()}.`
    );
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

        await initializeWalletStorage();

        console.info(
            "[josjis wealth] Application initialized.",
            {
                chainId: wealthConfig.central.network.chainId,
                readOnly: wealthConfig.security.readOnly,
                storedWallets: walletState.wallets.length
            }
        );

    } catch (error) {
        configurationError = error?.message ||
            "Unable to initialize application.";

        console.error(
            "[josjis wealth] Application initialization failed:",
            error
        );
    }

    initializePage();

    if (!configurationError) {
        await refreshWealthData();
        initializeAutoRefresh();
    }
}

bootstrapWealth();

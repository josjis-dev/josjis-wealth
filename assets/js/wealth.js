
import {
    wealthConfigReady,
    getWealthConfig
} from "./wealth-config.js";

const walletState = {
    wallets: []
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
    currentYear: document.getElementById("current-year")
};

function isValidEvmAddress(address) {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
}

function shortenAddress(address) {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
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
    elements.walletCount.textContent = String(walletState.wallets.length);
}

function renderWallets() {
    elements.walletList.replaceChildren();

    elements.walletEmpty.hidden = walletState.wallets.length > 0;

    walletState.wallets.forEach((wallet) => {
        const item = document.createElement("li");
        const information = document.createElement("div");

        const address = document.createElement("strong");
        address.textContent = shortenAddress(wallet.address);

        const network = document.createElement("small");
        network.textContent = "EVM wallet · Balance not loaded";

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.textContent = "Remove";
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

function addWallet(address) {
    const normalizedAddress = address.toLowerCase();

    const existingWallet = walletState.wallets.find(
        (wallet) => wallet.address.toLowerCase() === normalizedAddress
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

    return true;
}

function removeWallet(walletId) {
    walletState.wallets = walletState.wallets.filter(
        (wallet) => wallet.id !== walletId
    );

    renderWallets();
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
            document.querySelectorAll(".nav-link").forEach((item) => {
                item.classList.remove("active");
            });

            link.classList.add("active");
            closeMobileMenu();
        });
    });
}

function initializeWalletControls() {
    elements.addWalletButtons.forEach((button) => {
        button.addEventListener("click", openWalletDialog);
    });

    elements.form.addEventListener("submit", handleWalletSubmit);
}

function initializePage() {
    elements.currentYear.textContent = String(new Date().getFullYear());

    initializeNavigation();
    initializeWalletControls();
    renderWallets();
}

async function bootstrapWealth() {
    try {
        await wealthConfigReady;

        const config = getWealthConfig();

        if (
            config.security.readOnly !== true ||
            config.security.allowTransactions !== false
        ) {
            throw new Error(
                "JosJis Wealth security configuration is invalid."
            );
        }

        console.info(
            "[josjis wealth] Central configuration loaded.",
            {
                configVersion: config.central.configVersion,
                chainId: config.central.network.chainId,
                readOnly: config.security.readOnly
            }
        );

        initializePage();

    } catch (error) {
        console.error(
            "[josjis wealth] Application initialization failed:",
            error
        );

        initializePage();
    }
}

bootstrapWealth();

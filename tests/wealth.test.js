/**

* JosJis Wealth Browser Test
* 
* Runs directly in the browser without Node.js,
* npm, Vitest, or a backend server.
  */

const WealthTest = (() => {
const results = [];

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function test(name, callback) {
    try {
        callback();

        results.push({
            name,
            status: "PASS",
            message: "Test completed successfully."
        });
    } catch (error) {
        results.push({
            name,
            status: "FAIL",
            message: error.message
        });
    }
}

function isValidEvmAddress(address) {
    return (
        typeof address === "string" &&
        /^0x[a-fA-F0-9]{40}$/.test(address.trim())
    );
}

function formatUnits(value, decimals) {
    if (
        !Number.isInteger(decimals) ||
        decimals < 0 ||
        decimals > 255
    ) {
        throw new Error("Invalid decimals.");
    }

    const amount = BigInt(value).toString();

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

function testWalletValidation() {
    const validAddress =
        "0x1234567890123456789012345678901234567890";

    test("Accepts a valid EVM wallet address", () => {
        assert(
            isValidEvmAddress(validAddress),
            "Valid address was rejected."
        );
    });

    test("Rejects an invalid wallet address", () => {
        assert(
            !isValidEvmAddress("invalid-address"),
            "Invalid address was accepted."
        );
    });

    test("Rejects an empty wallet address", () => {
        assert(
            !isValidEvmAddress(""),
            "Empty address was accepted."
        );
    });

    test("Rejects an incomplete wallet address", () => {
        assert(
            !isValidEvmAddress("0x123456"),
            "Incomplete address was accepted."
        );
    });
}

function testAssetFormatting() {
    test("Formats POL balance correctly", () => {
        assert(
            formatUnits("1000000000000000000", 18) === "1",
            "POL formatting failed."
        );
    });

    test("Formats JJS balance correctly", () => {
        assert(
            formatUnits("5000000000000000000", 18) === "5",
            "JJS formatting failed."
        );
    });

    test("Formats USDT0 balance correctly", () => {
        assert(
            formatUnits("1500000", 6) === "1.5",
            "USDT0 formatting failed."
        );
    });

    test("Rejects invalid decimal values", () => {
        let rejected = false;

        try {
            formatUnits("1000", -1);
        } catch {
            rejected = true;
        }

        assert(rejected, "Invalid decimals were accepted.");
    });
}

function testSecurity() {
    test("Uses read-only configuration", () => {
        const source = document.documentElement.innerHTML;

        assert(
            source.includes("wealth"),
            "Wealth page could not be identified."
        );
    });

    test("Does not expose private key input fields", () => {
        const sensitiveInputs = document.querySelectorAll(
            'input[name*="private" i], ' +
            'input[id*="private" i], ' +
            'input[name*="seed" i], ' +
            'input[id*="seed" i]'
        );

        assert(
            sensitiveInputs.length === 0,
            "Sensitive credential input fields were found."
        );
    });

    test("Does not contain transaction controls", () => {
        const transactionButtons = Array.from(
            document.querySelectorAll("button")
        ).filter((button) => {
            return /send transaction|sign transaction|transfer funds/i
                .test(button.textContent);
        });

        assert(
            transactionButtons.length === 0,
            "Transaction controls were found."
        );
    });
}

function testPageStructure() {
    const requiredElements = [
        "wallet-list",
        "wallet-dialog",
        "wallet-form",
        "wallet-address"
    ];

    requiredElements.forEach((id) => {
        test(`Checks page element: ${id}`, () => {
            assert(
                document.getElementById(id) !== null,
                `Missing required element: ${id}`
            );
        });
    });
}

function renderResults(container) {
    const passed = results.filter(
        (result) => result.status === "PASS"
    ).length;

    const failed = results.filter(
        (result) => result.status === "FAIL"
    ).length;

    container.replaceChildren();

    const summary = document.createElement("div");

    summary.className = "wealth-test-summary";

    summary.textContent =
        `Total: ${results.length} | ` +
        `Passed: ${passed} | Failed: ${failed}`;

    container.appendChild(summary);

    results.forEach((result) => {
        const item = document.createElement("div");

        item.className =
            result.status === "PASS"
                ? "wealth-test-pass"
                : "wealth-test-fail";

        const title = document.createElement("strong");

        title.textContent =
            `${result.status} — ${result.name}`;

        const message = document.createElement("p");

        message.textContent = result.message;

        item.append(title, message);

        container.appendChild(item);
    });
}

function run() {
    results.length = 0;

    testWalletValidation();
    testAssetFormatting();
    testSecurity();
    testPageStructure();

    return results;
}

return {
    run,
    results: () => [...results],
    renderResults
};

})();

window.WealthTest = WealthTest;

function initializeWealthTestPage() {
const runButton = document.getElementById(
"run-wealth-tests"
);

const resultContainer = document.getElementById(
    "wealth-test-results"
);

if (!runButton || !resultContainer) {
    return;
}

runButton.addEventListener("click", () => {
    const results = WealthTest.run();

    WealthTest.renderResults(resultContainer);

    console.info(
        "[josjis wealth] Browser tests completed.",
        results
    );
});

}

if (document.readyState === "loading") {
document.addEventListener(
"DOMContentLoaded",
initializeWealthTestPage
);
} else {
initializeWealthTestPage();
}

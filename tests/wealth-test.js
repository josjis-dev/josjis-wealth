/**
 * JosJis Wealth browser tests.
 * Runs in a browser without Node.js, npm, or a backend server.
 */

(function () {
    "use strict";

    const results = [];

    function assert(condition, message) {
        if (!condition) {
            throw new Error(message);
        }
    }

    function addResult(name, callback) {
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

    function getApplicationDocument() {
        const frame = document.getElementById("wealth-test-frame");

        assert(frame, "Application test frame was not found.");
        assert(
            frame.contentDocument,
            "Application document is not accessible."
        );

        return frame.contentDocument;
    }

    function renderResults(container) {
        const passed = results.filter(
            (result) => result.status === "PASS"
        ).length;

        const failed = results.filter(
            (result) => result.status === "FAIL"
        ).length;

        container.replaceChildren();

        const summary = document.createElement("p");

        summary.textContent =
            `Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`;

        container.appendChild(summary);

        results.forEach((result) => {
            const item = document.createElement("section");
            const title = document.createElement("strong");
            const message = document.createElement("p");

            item.className = result.status === "PASS"
                ? "wealth-test-pass"
                : "wealth-test-fail";

            title.textContent =
                `${result.status} — ${result.name}`;

            message.textContent = result.message;

            item.append(title, message);
            container.appendChild(item);
        });
    }

    async function addAsyncResult(name, callback) {
        try {
            await callback();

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

    async function fetchApplicationSource(path) {
        const response = await fetch(path, {
            cache: "no-store",
            credentials: "same-origin"
        });

        assert(
            response.ok,
            `Unable to load application source: ${path}.`
        );

        return response.text();
    }

    async function testApplicationArchitecture() {
        const configSource = await fetchApplicationSource("../assets/js/wealth-config.js");
        const appSource = await fetchApplicationSource("../assets/js/wealth.js");
        const dataSource = await fetchApplicationSource("../assets/js/wealth-data.js");
        const htmlSource = await fetchApplicationSource("../index.html");

        await addAsyncResult("Loads central configuration", () => {
            assert(configSource.includes("https://code.josjis.dev/config/config-loader.js"),
                "Central configuration loader import was not found.");
        });

        await addAsyncResult("Validates central chain settings", () => {
            assert(configSource.includes("config.app.defaultChainId !== config.network.chainId"),
                "Central chain consistency validation was not found.");
        });

        await addAsyncResult("Uses configured network labels throughout the dashboard", () => {
            assert(appSource.includes("function updateNetworkLabels()") &&
                appSource.includes("elements.allocationNetworkName"),
                "Dynamic network label initialization was not found.");
            assert(!appSource.includes("Polygon Mainnet") &&
                !htmlSource.includes("Polygon Mainnet") &&
                !htmlSource.includes("Registered assets on Polygon"),
                "A hardcoded Polygon label was found.");
            assert(htmlSource.includes('id="network-name"') &&
                htmlSource.includes('id="asset-network-name"') &&
                htmlSource.includes('id="allocation-network-name"'),
                "One or more network label targets are missing.");
            assert(appSource.includes("getConfiguredNetworkCount"),
                "Configured network count logic was not found.");
        });

        await addAsyncResult("Uses the shared josjis-code token module", () => {
            assert(dataSource.includes("https://code.josjis.dev/core/public/token.js"),
                "Shared token module import was not found.");
            assert(dataSource.includes("Token.getAllBalances"),
                "Shared token balance API was not found.");
            assert(dataSource.includes("Token.getSupportedAssetNames"),
                "Shared token asset registry API was not found.");
        });

        await addAsyncResult("Keeps wallet monitoring read-only", () => {
            assert(configSource.includes("allowTransactions: false"),
                "Transaction access is not explicitly disabled.");
            assert(configSource.includes("requirePrivateKeys: false"),
                "Private key collection is not explicitly disabled.");
            assert(configSource.includes("requireSeedPhrase: false"),
                "Seed phrase collection is not explicitly disabled.");
        });

        await addAsyncResult("Uses browser IndexedDB for wallet address storage", () => {
            assert(configSource.includes('type: "indexeddb"'),
                "IndexedDB storage configuration was not found.");
            assert(appSource.includes("indexedDB.open"),
                "IndexedDB initialization was not found.");
        });
    }

    function testApplicationDocument() {
        const appDocument = getApplicationDocument();

        addResult("Loads the actual JosJis Wealth page", () => {
            assert(
                appDocument.title.includes("JosJis Wealth"),
                "The application page did not load."
            );
        });

        [
            "wallet-list",
            "wallet-dialog",
            "wallet-form",
            "wallet-address",
            "wallet-count",
            "network-count",
            "asset-count"
        ].forEach((id) => {
            addResult(`Application contains #${id}`, () => {
                assert(
                    appDocument.getElementById(id),
                    `Required application element #${id} was not found.`
                );
            });
        });

        addResult("Uses the public wallet address field", () => {
            const addressInput =
                appDocument.getElementById("wallet-address");

            assert(addressInput, "Wallet address field was not found.");

            assert(
                addressInput.type === "text",
                "Wallet address field must be a text input."
            );

            assert(
                addressInput.required,
                "Wallet address field must be required."
            );
        });

        addResult("Does not request private keys or recovery phrases", () => {
            const sensitiveInputs = appDocument.querySelectorAll(
                'input[name*="private" i], ' +
                'input[id*="private" i], ' +
                'input[name*="seed" i], ' +
                'input[id*="seed" i], ' +
                'input[name*="recovery" i], ' +
                'input[id*="recovery" i]'
            );

            assert(
                sensitiveInputs.length === 0,
                "Sensitive credential input fields were found."
            );
        });

        addResult("Does not expose transaction controls", () => {
            const transactionControls = Array.from(
                appDocument.querySelectorAll(
                    "button, input[type='submit']"
                )
            ).filter((control) => {
                return /send transaction|sign transaction|transfer funds/i
                    .test(control.textContent || control.value || "");
            });

            assert(
                transactionControls.length === 0,
                "Transaction controls were found."
            );
        });

        addResult("Displays read-only security messaging", () => {
            const pageText = appDocument.body.textContent || "";

            assert(
                /read-only/i.test(pageText),
                "Read-only security messaging was not found."
            );

            assert(
                /never requests private keys/i.test(pageText),
                "Private-key protection messaging was not found."
            );
        });

        addResult("Loads the application JavaScript module", () => {
            const appScript = appDocument.querySelector(
                'script[type="module"][src*="assets/js/wealth.js"]'
            );

            assert(
                appScript,
                "The main wealth.js module was not included."
            );
        });
    }

    async function run() {
        const status =
            document.getElementById("wealth-test-status");

        const container =
            document.getElementById("wealth-test-results");

        const frame =
            document.getElementById("wealth-test-frame");

        results.length = 0;

        status.textContent = "Running browser tests...";

        try {
            if (
                !frame.contentDocument ||
                frame.contentDocument.readyState !== "complete"
            ) {
                await new Promise((resolve, reject) => {
                    const timeout = window.setTimeout(() => {
                        reject(
                            new Error("Application page loading timed out.")
                        );
                    }, 20000);

                    frame.addEventListener("load", () => {
                        window.clearTimeout(timeout);
                        resolve();
                    }, { once: true });
                });
            }

            testApplicationDocument();
            await testApplicationArchitecture();

        } catch (error) {
            results.push({
                name: "Application test setup",
                status: "FAIL",
                message: error.message
            });
        }

        renderResults(container);

        const passed = results.filter(
            (result) => result.status === "PASS"
        ).length;

        const failed = results.filter(
            (result) => result.status === "FAIL"
        ).length;

        status.textContent =
            `Tests finished. Passed: ${passed}. Failed: ${failed}.`;

        console.info(
            "[josjis wealth] Browser test results:",
            results
        );

        return results;
    }

    window.WealthTest = {
        run,
        getResults: () => results.slice()
    };

    const runButton =
        document.getElementById("run-wealth-tests");

    if (runButton) {
        runButton.addEventListener("click", run);
    }
})();

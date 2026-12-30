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
        const configSource = await fetchApplicationSource(
            "../assets/js/wealth-config.js"
        );
        const appSource = await fetchApplicationSource(
            "../assets/js/wealth.js"
        );
        const dataSource = await fetchApplicationSource(
            "../assets/js/wealth-data.js"
        );

        await addAsyncResult(
            "Loads configuration from the central josjis-code module",
            () => {
                assert(
                    /https:\\/\\/code\\.josjis\\.dev\\/config\\/config-loader\\.js/
                        .test(configSource),
                    "Central configuration loader import was not found."
                );
            }
        );

        await addAsyncResult(
            "Validates central application and network chain settings",
            () => {
                assert(
                    /config\\.app\\.defaultChainId\\s*!==\\s*config\\.network\\.chainId/
                        .test(configSource),
                    "Central chain consistency validation was not found."
                );
            }
        );

        await addAsyncResult(
            "Does not hardcode a chain ID in the Wealth bootstrap",
            () => {
                assert(
                    !/network\\.chainId\\)\\s*!==\\s*137/.test(appSource),
                    "A hardcoded Polygon chain ID check was found."
                );
                assert(
                    /getConfiguredNetworkCount/.test(appSource),
                    "Configured network count logic was not found."
                );
            }
        );

        await addAsyncResult(
            "Uses the shared josjis-code token module",
            () => {
                assert(
                    /https:\\/\\/code\\.josjis\\.dev\\/core\\/public\\/token\\.js/
                        .test(dataSource),
                    "Shared token module import was not found."
                );
                assert(
                    /Token\\.getAllBalances/.test(dataSource),
                    "Shared token balance API was not found."
                );
                assert(
                    /Token\\.getSupportedAssetNames/.test(dataSource),
                    "Shared token asset registry API was not found."
                );
            }
        );

        await addAsyncResult(
            "Keeps wallet monitoring read-only",
            () => {
                assert(
                    /allowTransactions:\\s*false/.test(configSource),
                    "Transaction access is not explicitly disabled."
                );
                assert(
                    /requirePrivateKeys:\\s*false/.test(configSource),
                    "Private key collection is not explicitly disabled."
                );
                assert(
                    /requireSeedPhrase:\\s*false/.test(configSource),
                    "Seed phrase collection is not explicitly disabled."
                );
            }
        );

        await addAsyncResult(
            "Uses browser IndexedDB for wallet address storage",
            () => {
                assert(
                    /type:\\s*"indexeddb"/.test(configSource),
                    "IndexedDB storage configuration was not found."
                );
                assert(
                    /indexedDB\\.open/.test(appSource),
                    "IndexedDB initialization was not found."
                );
            }
        );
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

# JosJis Wealth

**Your Digital Wealth. One Clear View.**

JosJis Wealth is a read-only digital asset dashboard designed to bring public wallet balances into one clear workspace.

The platform currently supports the network selected by the centralized JosJis configuration. It uses JosJis Web3 Core to retrieve registered asset balances.

## Product Overview

JosJis Wealth provides a unified view of digital assets across multiple public wallet addresses without requiring wallet connections or transaction approvals.

The platform is designed around transparency, read-only access, and centralized configuration.

## Current Features

- Multiple public wallet addresses
- Balance monitoring on the currently configured network
- Aggregated balances across tracked wallets
- Registered asset balance overview
- Centralized configuration through code.josjis.dev
- Read-only blockchain data access
- Local browser storage for tracked wallet addresses
- Responsive dashboard interface

## Supported Network

The currently configured network is Polygon Mainnet. The application reads network settings, including the chain ID, from the centralized JosJis configuration rather than maintaining a separate network configuration.

## Supported Assets

Assets are retrieved from the centralized JosJis Token Core configuration.

The current registered assets include:

- JJS
- POL
- USDT0

The actual supported asset list is determined by the central configuration.

## Security and Privacy

JosJis Wealth is designed as a read-only, non-custodial application.

- No private keys required
- No recovery phrases required
- No wallet connection required
- No transaction signing
- No asset custody
- No transaction execution

Only public wallet addresses are used to retrieve publicly available blockchain data.

Wallet addresses are stored locally in the browser using IndexedDB. They are not sent to a JosJis server.

## Current Limitations

The following capabilities are not yet available:

- Multi-chain asset aggregation
- USD portfolio valuation
- Historical portfolio tracking
- Portfolio allocation percentages
- Wealth reports
- Risk intelligence

These capabilities may be introduced in future development phases.

## Technology

- HTML5
- CSS3
- JavaScript ES Modules
- JosJis Central Configuration
- JosJis Web3 Core
- Configured network RPC

## Architecture

JosJis Wealth uses the centralized JosJis infrastructure:

- Central configuration: https://code.josjis.dev/config/
- Web3 Core: https://code.josjis.dev/core/public/
- Wealth dashboard: https://wealth.josjis.dev/

The application does not maintain a separate set of token contract addresses or RPC configuration.

## Project Structure

```text
josjis-wealth/
├── assets/
│   ├── css/
│   │   └── wealth.css
│   └── js/
│       ├── wealth-config.js
│       ├── wealth-data.js
│       └── wealth.js
├── tests/
│   ├── index.html
│   └── wealth-test.js
├── CNAME
├── README.md
└── index.html
```

## Official Website

https://wealth.josjis.dev/

Main Website: https://josjis.dev/

## Brand

**JosJis Wealth**

Your Digital Wealth. One Clear View.

One token. One community. Many possibilities.

# NetWorth Tracker

A local-first personal Net Worth Tracker for **ETFs, Mutual Funds, Physical Gold, Annual Insurance Policies, Cash, Other Assets, and Liabilities** — with live online market prices, interactive charts, and 100% local storage (nothing is sent to the cloud).

## Quick Download & Start

Just download the ZIP for your operating system, unzip it, and launch:

### Windows (No installation required)
1. **[Download NetWorth-Tracker-Windows.zip](https://github.com/Tobithr/networth-tracker/raw/main/NetWorth-Tracker-Windows.zip)** *(portable — includes Node.js, nothing to install)*
2. Right-click the ZIP file and select **Extract All…**
3. Open the extracted `NetWorth-Tracker-Windows` folder and double-click **`NetWorth-Starten.bat`**
   *(If Windows SmartScreen appears on the first run, click **More info** → **Run anyway**.)*
4. Your browser opens automatically at `http://127.0.0.1:3847`. Close the terminal window when you're done.

### macOS (No installation required)
1. **[Download NetWorth-Tracker-Mac.zip](https://github.com/Tobithr/networth-tracker/raw/main/NetWorth-Tracker-Mac.zip)** *(portable — includes Node.js for Apple Silicon & Intel Macs, nothing to install)*
2. Double-click the ZIP file to unzip it.
3. Open the extracted `NetWorth-Tracker` folder and double-click **`start.command`**
   *(If macOS blocks it on the first run, right-click `start.command` → **Open**.)*
4. Your browser opens automatically at `http://127.0.0.1:3847`.

> **Your data stays local:** Everything is saved automatically to `data/portfolio.json` inside your extracted folder, with automatic local backups and one-click JSON export/import to move your portfolio between computers.

## Features

- **Live ETF, Fund & Gold Prices**: Search European or US ETFs & funds by **ISIN**, **WKN**, **ticker** (e.g. `VWCE.DE`, `EUNL.DE`, `VOO`), or name, plus live physical gold pricing. Prices and 5-year history convert automatically to `EUR`, `USD`, `CHF`, or `GBP`.
- **Dividend Reinvestments & Share History**: Log reinvested dividend shares (DRIP), savings-plan buys, or sells by date right inside any ETF/Fund position so both historical charts and period returns accurately include reinvested dividends.
- **Annual Insurance & Manual Assets**: Log periodic statements with optional cumulative contributions, automatic **annual update reminders**, and smooth linear or step-function chart interpolation.
- **Interactive Analytics**:
  - **Top KPI Bar** with quick-swap net worth change timeframes (`1D`, `3D`, `1W`, `1M`, `1Y`, `ALL`)
  - **Net Worth Over Time** (Total & Stacked by Category across `1M`, `3M`, `6M`, `YTD`, `1Y`, `3Y`, `5Y`, `ALL`)
  - **Asset Allocation Donut** (by Category, Group, or Individual Asset)
  - **Performance Ranking & Relative Return Comparison** across all holdings and groups

## Running from Source (Developers)

```bash
git clone https://github.com/Tobithr/networth-tracker.git
cd networth-tracker
npm install
npm run build
npm run start:open
```

For development mode with hot reload:
```bash
npm run dev
```

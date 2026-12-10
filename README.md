# NetWorth Tracker

A local-first personal Net Worth Tracker built for tracking **ETFs** (with live & historical online prices), **annual insurance policies**, **cash savings**, **other assets**, and **liabilities**.

## Features

- **Automatic ETF Price Updates**: Search European or US ETFs by **ISIN** (via justETF), **ticker** (e.g. `VWCE.DE`, `EUNL.DE`, `VOO`), or name (via StockAnalysis). Prices and 5-year historical charts convert automatically to your display currency (`EUR`, `USD`, `CHF`, `GBP`) using official ECB exchange rates.
- **Annual Insurance Tracking**: Log annual statements with optional cumulative premiums paid, automatic **annual update reminders**, and smooth or step-function history charts.
- **Graphical Performance Analytics**:
  - **Net Worth Over Time** (Total area chart & Stacked by Category across `1M`, `3M`, `6M`, `YTD`, `1Y`, `3Y`, `5Y`, `ALL`)
  - **Performance Ranking** (`%` return and `€` gain/loss per asset over the selected period)
  - **Relative Growth Comparison** (multi-line normalized `%` return chart comparing ETFs and insurances side by side)
  - **Asset Allocation Donut** (by category or individual asset)
- **100% Local Persistence**: Every edit saves automatically to `data/portfolio.json` on your Mac, with automatic backups and one-click JSON export/import.

## How to Run

1. **Quick start (one command):**
   ```bash
   cd ~/networth-tracker
   npm run start:open
   ```
   Or double-click **`start.command`** in Finder to launch the app and open it in your browser automatically at `http://127.0.0.1:3847`.

2. **Development mode (with hot reload):**
   ```bash
   npm run dev
   ```

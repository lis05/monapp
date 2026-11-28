# MonApp — Polish Barcode & Personal Spending Tracker

An offline-first Progressive Web App (PWA) for Android and desktop, designed to be hosted statically on **GitHub Pages** and installed to your Android home screen.

## Features

- **Barcode Scanner (Android Chrome & Fallback)**: Uses native `BarcodeDetector` (with automatic `@zxing/browser` fallback) + flashlight toggle + manual barcode entry.
- **Online Product & Category Auto-Fill**: Queries Open Food Facts, Open Beauty Facts, Open Products Facts, and Open Prices (PLN), mapping product tags into predefined categories.
- **Per-Shop Price Database**: Pre-configured with Polish shops (Biedronka, Lidl, Żabka, Auchan, Carrefour, Dino, Kaufland, Netto, Rossmann, Stokrotka). Scanning a product shows your saved prices per shop and updates your local IndexedDB database automatically.
- **Custom Barcode-less Products**: Add loose fruit, bakery items, or custom products with unit support (`pcs`, `kg`, `g`, `l`, `ml`).
- **Shopping Basket & Quick Expenses**: Log single items immediately, build a multi-item shop basket/receipt, or record non-product expenses.
- **Analytics & Monthly Budgets**: Day / Week / Month / Year / All / Custom date ranges, period-over-period comparisons, spending-over-time charts, category drill-down, shop breakdown, top products, and monthly budget progress bars.
- **Backup & Export**: One-tap full JSON backup/restore (Merge or Replace) and UTF-8 BOM CSV export.

## Local Development

```bash
npm install
npm run dev
```

## Testing & Build

```bash
npx tsc --noEmit
npx vitest run
npm run build
```

## Deploying to GitHub Pages & Installing on Android

1. Push this repository to GitHub (branch `main`).
2. In your GitHub repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` workflow will build and publish `dist/` automatically.
4. Open the published `https://<username>.github.io/<repo>/` URL in **Chrome on Android**, tap the menu (`⋮`) → **Install app** (or **Add to Home screen**).

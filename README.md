# Price Pulse

Price Pulse helps a small business compare its products with a dated market snapshot, enforce a cost-based margin floor, and simulate price changes. The React app uses a Node API backed by a persistent SQLite database.

## Run locally

1. Install Node.js 20.19+ or 22.12+.
2. Install packages with `npm install`.
3. Start the API and web app together with `npm run dev`.
4. Open the Vite URL printed in the terminal.

The API listens on port `3001`; Vite proxies `/api` requests to it. The database is created at `data/price-pulse.sqlite` and is seeded with GreenLeaf demo data on the first run. The database file is ignored by Git so local business data is not committed.

For production, run `npm run build`, then `npm start`. The Node server serves the built app and the API on the same port. Set `PORT` to change that port, or set `PRICE_PULSE_DB_PATH` to store the SQLite file at another path.

## Docker deployment

Build and run a local production container with a persistent database volume:

```sh
docker build -t price-pulse .
docker run --name price-pulse -p 3000:3000 -v price-pulse-data:/data price-pulse
```

Open `http://localhost:3000`. On a cloud host, mount persistent storage at `/data`; the SQLite database must survive restarts and deployments.

## Render

The root `render.yaml` defines a Docker web service in Singapore, a 1 GB disk mounted at `/data`, and `/api/health` as the health check. To deploy it, push this project to a Git repository, connect that repository in Render, and create a Blueprint from `render.yaml`. Render generates an `APP_PASSWORD`; the deployed app uses browser Basic Authentication with username `owner`. Keep the generated password private.

Render requires a paid web service for persistent disks. The smallest paid web plan and disk costs are billed by Render; review the current price in your account before creating the service. Persistent disks are limited to one service instance, which fits this single-process SQLite app.

## API

All endpoints return JSON. Errors use `{ "error": "..." }` and return a suitable HTTP status.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | API/database health and product count |
| `GET` | `/api/state` | Settings, products, market data and saved decisions |
| `GET` | `/api/products` | Product catalogue |
| `GET` | `/api/market-data` | Competitor listings with source, date and availability |
| `POST` | `/api/market-data` | Add or update dated, source-attributed listing records |
| `POST` | `/api/market-data/import` | Bulk upsert market listings |
| `DELETE` | `/api/market-data/:id` | Remove a listing |
| `GET` | `/api/decisions` | Accepted and rejected recommendations |
| `PUT` | `/api/settings` | Update business name, minimum margin or alert threshold |
| `PUT` | `/api/products` | Replace the catalogue with validated product records |
| `POST` | `/api/products/import` | Import a validated catalogue from the UI |
| `POST` | `/api/decisions/:sku` | Accept or reject one recommendation |
| `POST` | `/api/decisions/bulk` | Save several recommendation decisions atomically |
| `DELETE` | `/api/decisions/:sku` | Clear a product's decision |
| `POST` | `/api/demo/reset` | Restore the GreenLeaf demo data and default rules |

Accepted prices are checked by the API against the saved minimum-margin floor. Catalogue imports validate required values and case-insensitive SKU uniqueness before replacing the current catalogue. Market data and recommendation assumptions are synthetic and do not involve live scraping.

## Catalogue CSV

Required columns: `sku`, `name`, `cost`, `current_price`, `stock`, `pack_size`, `pack_unit`.

Optional columns: `category`, `brand`, `sales_m1`, `sales_m2`, `sales_m3`, `is_premium`. Units may be `g`, `kg`, `ml`, `l`, or `pcs`. Prices and quantities should be plain numbers without currency symbols or thousands separators. CSV values may be quoted when they contain commas.

Use **Load GreenLeaf 40-SKU Demo** to restore the example catalogue and synthetic market snapshot.

## Demo data and market sources

GreenLeaf Organics is fictional. Its catalogue, sales, competitor names, prices, stock states, price history and snapshot dates are synthetic. The app does not scrape sites or connect to a live competitor feed. Treat recommendations and margin changes as simulations.

For real market data, add only owner-provided data, licensed open data, or official/public sources whose terms and `robots.txt` permit the intended use. Store the source and observation date with every listing. Observations older than 14 days are marked stale.

## Pricing model

- Competitor pack prices are normalized to the business product's pack size before comparison.
- The minimum gross margin is enforced using `floor = cost / (1 - margin%)`.
- Unit sales projections use an illustrative constant-elasticity assumption. They are not forecasts or guaranteed results.
- Product matching accuracy is measured on the bundled hand-labeled synthetic benchmark pairs.


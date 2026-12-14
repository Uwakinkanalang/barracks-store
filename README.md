# Barracks Store

Military-inspired storefront for the Barracks Discord community. Prices are stored as PHP centavos (₱499.00 = 49900).

## Run locally
1. Install Node.js 20+
2. Run `npm install`
3. Run `npm start`
4. Open http://localhost:3000

The storefront runs in preview mode without a database. Product cards use demo data; checkout remains disabled until Neon is connected.

## Neon database
Run `database/schema.sql` against your Neon PostgreSQL database, then set `DATABASE_URL` in your hosting environment. Use the pooled connection string for app traffic.

## Railway
Create a Node.js service from this repository, use the `main` branch, and set `DATABASE_URL` in Railway Variables. Railway runs `npm start` automatically.

## Payments
The UI currently presents Cash on Delivery and a GCash manual-confirmation option. Live GCash/card/e-wallet processing is NOT enabled yet. Configure a supported payment gateway account and server-side webhook verification before accepting online payments. Never collect or store card numbers directly in this app.

## Next production steps
- Connect Neon and run the schema.
- Add an admin dashboard with role-protected product, inventory, and order management.
- Integrate a live payment provider and verify webhook signatures.
- Configure shipping rates, privacy policy, terms, and order notifications.

## Quartermaster admin dashboard
Open `/admin.html` on the deployed store. Before signing in, set a strong `ADMIN_PASSWORD` environment variable on the Railway service. Keep this password private and rotate it if it is shared. The dashboard uses this password to protect product creation/editing/archive, stock updates, and order status management. Admin access stays disabled until the variable is configured.

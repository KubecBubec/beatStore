# Beatstore Eshop (React + Node + PostgreSQL + Caddy)

MVP implementation includes:
- React frontend with core pages (catalog, track detail, login, orders, admin upload, legal pages)
- Express backend with Google Auth session
- Payments: Stripe + PayPal + Solana quote/verify/sweep
- Solana flow based on invoice wallet -> verify balance -> sweep to main wallet -> unlock download
- PostgreSQL via Docker
- Caddy reverse proxy with automatic SSL

## Quick Start

1. Copy env template:
```bash
cp .env.example .env
```

2. Fill required keys in `.env`:
- Google OAuth keys
- Stripe keys
- PayPal keys
- Solana/Helius keys
- `ADMIN_EMAILS`

3. Start stack:
```bash
docker compose up --build
```

4. Run migrations (if needed in a separate shell):
```bash
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npx prisma db seed
```

## Local Dev Without Docker

Backend:
```bash
cd backend
npm install
npx prisma generate
npm run prisma:migrate
npm run dev
```

Frontend:
```bash
cd frontend
npm install
npm run dev
```

## Important Notes

- Stripe webhook endpoint: `/api/webhooks/stripe`
- PayPal webhook endpoint: `/api/webhooks/paypal`
- Solana quote expires in 5 minutes; after expiration the user must start a new payment.
- Refunds are not automated in-app. Customer contacts seller directly via contact details.
- Admin access is controlled by `ADMIN_EMAILS`.

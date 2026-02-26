# AGENTS.md

## Cursor Cloud specific instructions

### Overview

This is an e-commerce eshop for selling music beats/tracks. Two-service monorepo:

| Service | Dir | Dev command | Port |
|---------|-----|-------------|------|
| Backend (Express/Node) | `backend/` | `npm run dev` | 4000 |
| Frontend (React/Vite) | `frontend/` | `npm run dev` | 5173 |
| PostgreSQL | system | `sudo pg_ctlcluster 16 main start` | 5432 |

### Database

PostgreSQL 16 runs locally (not via Docker). Credentials are defined in the `.env` file at the workspace root. Start PostgreSQL with:

```
sudo pg_ctlcluster 16 main start
```

### Environment variables

The `.env` file lives at the workspace root. A symlink at `backend/.env` points to it. The frontend reads env from `..` (workspace root) via Vite's `envDir` config.

**Important**: The backend `dotenv.config()` reads `.env` from its CWD. When running from `backend/`, it uses the symlink. For Prisma CLI commands, you may need to export `DATABASE_URL` explicitly from the `.env` file.

### Running services

1. Start PostgreSQL: `sudo pg_ctlcluster 16 main start`
2. Backend: `cd backend && npm run dev` (ensure `DATABASE_URL` is set via `.env` or exported)
3. Frontend: `cd frontend && npm run dev` (ensure `VITE_API_URL` is set via `.env`)

### Prisma

- No migration files exist. Schema sync uses `prisma db push` (not `prisma migrate deploy`).
- Generate client: `cd backend && npx prisma generate`
- Push schema: `cd backend && npx prisma db push`
- Seed: `cd backend && npx tsx prisma/seed.ts`

### Type checking / Build

- No ESLint config exists; there are no lint scripts.
- Backend type check: `cd backend && npx tsc --noEmit`
- Frontend type check: `cd frontend && npx tsc -b`
- Frontend build: `cd frontend && npx vite build`
- Backend build: `cd backend && npx tsc -p tsconfig.json`

### External services (optional)

Google OAuth, Stripe, PayPal, and Solana keys are optional. The app starts and serves the catalog without them. Auth (login) requires Google OAuth credentials. Payment flows require the respective API keys.

### No automated tests

The codebase does not include a test suite. Verify changes via type checking and manual testing.

# AGENTS.md

## Cursor Cloud specific instructions

### Overview

Music beat e-commerce platform (Slovak language). Two packages: `backend/` (Express + TypeScript + Prisma) and `frontend/` (React + Vite + TypeScript). PostgreSQL 16 database.

### Services

| Service | Dev command | Port | Notes |
|---------|-----------|------|-------|
| PostgreSQL | `sudo docker start` the DB container | 5432 | Uses creds from `.env` |
| Backend | `cd backend && npm run dev` | 4000 | Uses `tsx watch`. Health: `GET /health`. Ensure `DATABASE_URL` in env points to local PG |
| Frontend | `cd frontend && npm run dev` | 5173 | Vite dev server. Reads `VITE_API_URL` from `../.env` (envDir: `..`) |

### Gotchas

- **DATABASE_URL override**: The cloud environment may have a pre-set `DATABASE_URL` that conflicts with the local PostgreSQL container. Always explicitly export the correct `DATABASE_URL` (matching `.env`) before running backend commands or Prisma CLI.
- **Docker daemon**: Must start the Docker daemon before using containers: `sudo dockerd &>/tmp/dockerd.log &` — wait ~3s before issuing Docker commands.
- **Prisma migrations**: Run from `backend/` with the correct `DATABASE_URL`. Use `npx prisma migrate dev` for development.
- **No test framework**: Neither backend nor frontend has a test runner configured (no jest, vitest, mocha, etc.). TypeScript type checking (`tsc --noEmit`) serves as the lint/check step.
- **No ESLint**: The project does not include ESLint configuration.
- **Frontend env**: `vite.config.ts` sets `envDir: ".."` so the frontend reads `.env` from the workspace root.
- **Seed**: `cd backend && npm run seed` inserts a demo track. Idempotent (uses upsert).
- **.env setup**: Copy `.env.example` to `.env` and fill in local dev values. DB creds must match the PostgreSQL Docker container.

### Standard commands (see README.md)

- Lint (type-check): `cd backend && npx tsc --noEmit` / `cd frontend && npx tsc --noEmit`
- Build: `cd backend && npm run build` / `cd frontend && npm run build`
- Dev: see Services table above

# Robo Coders simulator: backend

NestJS + Prisma. Reads YugMinds users, schools and rosters **read-only**; writes only to its own database
(book assignments, section books, progress, settings).

## Environment (see `.env.example`)
| Variable | What |
|---|---|
| `YUGMINDS_DATABASE_URL` | YugMinds database, read-only |
| `SIM_DATABASE_URL` | the simulator's own database (never the YugMinds one) |
| `SIM_JWT_SECRET` | 32+ random characters: `openssl rand -hex 32` |
| `PORT` | default 3100 |

## Run locally
```
npm install
npm run start:dev
```

## Deploy (Hostinger VPS, Coolify)
- Build pack: **Dockerfile** (this folder). Port **3100**. Health check: `GET /api/health`.
- On every start it runs `prisma migrate deploy` on the simulator database, then serves `/api`.
- Set the three variables above in Coolify (not in git). `NODE_ENV=production` is set by the Dockerfile, so the cookie is `Secure`: serve the frontend over HTTPS.

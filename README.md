# MediTrack AI - Full Stack App

Run both server and client:

- Install: `npm install`
- Dev: `npm run dev` (server on 4000, client on 5173)
- Build client: `npm run build`
- Start server (API only): `npm start`

Project structure:

- `server`: Express + TypeScript, JSON file storage under `server/data/db.json`
- `client`: Vite + React + TypeScript + Tailwind

Environment:

- Client proxies `/api` to `http://localhost:4000` via Vite config


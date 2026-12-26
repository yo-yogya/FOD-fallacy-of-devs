# FOD (Fallacy Of Devs)

> **The Real-Time Social Deduction Coding Game Built for Developers**
>
> Collaborate on real code inside a live shared editor, fix failing test suites, and uncover the Imposter sabotaging your repository before time runs out.

[![Live Demo](https://img.shields.io/badge/Play%20Live-Vercel-000000?style=flat-square&logo=vercel)](https://fod-fallacy-of-devs.vercel.app/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2014-a3ea2a?style=flat-square&logo=nextdotjs)](#tech-stack)
[![Backend](https://img.shields.io/badge/Backend-Express%205%20%2B%20Socket.IO-38bdf8?style=flat-square&logo=socketdotio)](#tech-stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-facc15?style=flat-square)](#license)

**Live App:** [fod-fallacy-of-devs.vercel.app](https://fod-fallacy-of-devs.vercel.app/)

---

## About FOD

**FOD (Fallacy Of Devs)** blends *Among Us*-style social deduction with collaborative programming in **JavaScript**, **Python**, and **C++**:

- **Developers (Crew):** Work together in a shared real-time Monaco + Yjs CRDT code editor, complete individual programming mini-tasks, and pass the shared project test suite before the match timer expires.
- **Imposters:** Blend in with the team while covertly injecting subtle syntax/logic mutations, locking or blurring developer screens, planting misleading hints, and surviving Emergency Meetings without getting voted out.
- **Emergency Meetings & Voting:** Any survivor can call a live meeting with real-time chat, discussion timers, secret/live ballot tracking, tie handling, and ejections.

---

## Screenshots

**Landing page**

![Landing page](docs/screenshots/01-landing-hero.png)

**Live demo**

![Live demo](docs/screenshots/02-live-demo.png)

**Login**

![Login](docs/screenshots/03-login.png)

**Waiting room**

![Waiting room](docs/screenshots/04-waiting-room.png)

**Gameplay editor**

![Gameplay editor](docs/screenshots/05-gameplay-editor.png)

**Emergency meeting**

![Emergency meeting](docs/screenshots/06-emergency-meeting.png)

---

## Repository Structure

```text
FOD-fallacy-of-devs/
├── src/                  # Next.js 14 App Router frontend (landing, auth, lobby, game, profile)
├── public/               # Static assets, hero graphics, audio, sitemap
├── scripts/              # Build and test scripts
├── FOD-server/           # Express 5 + Socket.IO + Yjs + Mongoose backend
│   ├── src/
│   │   ├── config/       # Env validation, CORS, MongoDB Atlas + local fallback
│   │   ├── controllers/  # Auth, users, games, matchmaking REST endpoints
│   │   ├── models/       # User, Game, GameHistory schemas
│   │   ├── services/     # Game engine, isolated code sandbox, main code judge
│   │   ├── socket/       # Room, editor/Yjs, tasks, chat, imposter, meeting handlers
│   │   └── tests/        # Evaluator, stub-guard, and sandbox isolation smoke tests
│   └── render.yaml       # Deployment reference in repo root -> /render.yaml
├── server.mjs            # Portable full-stack launcher (auto-setup + rebuild on folder move)
├── start.bat             # Windows double-click launcher
├── vercel.json           # Root Next.js Vercel preset configuration
└── render.yaml           # Render Blueprint spec for FOD-server
```

---

## Key Features & Architecture

- **Progression & Cosmetics:** Earn XP, equip cosmetics, and view match history from your profile. Equipped items appear in the lobby and game.
- **Real-Time Collaborative Editor:** Powered by **Monaco Editor** and **Yjs CRDTs**, keeping cursors, incremental edits, protected code regions, and test verdicts synced over WebSockets (with optional Redis `Y.Doc` persistence via `REDIS_URL`).
- **Process-Isolated Code Sandbox (`FOD-server/src/services/taskRunner.service.ts`):**
  - **JavaScript:** Executes user submissions in a disposable Node subprocess (`--max-old-space-size=64`, `--disallow-code-generation-from-strings`, stripped environment) running an isolated `vm` context per test case.
  - **Python & C++:** Executes asynchronously via `spawn` with `-I -B -S` isolation (Python), `g++ -O1 -std=c++17` sandboxing (C++), secret-stripped runtime environments, and 2-second execution timeouts.
- **Imposter Sabotage System & Structural Anti-Cheat:** Cooldown-driven bug injection applied directly to the authoritative `Y.Doc`, plus comment/literal stripping and required-identifier/stub-body checks in `mainCodeJudge.service.ts` so deleting function bodies never false-passes tests.
- **Flexible Auth & Persistence:** Supports instant **Guest** sessions, persistent **Email & Password** accounts (`scrypt` salted hashes stored in MongoDB), and optional **Google OAuth** linking via NextAuth.js JWTs (`NEXTAUTH_SECRET`).
- **Single-Session & Reconnect Protection:** Prevents split-brain multi-tab seat hijacking (`session:force-logout`) while providing a 5-second reconnect grace window for brief network drops.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (Root)** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion, Zustand, Monaco Editor, Yjs (`y-monaco`), Socket.IO Client, NextAuth.js |
| **Backend (`FOD-server/`)** | Node.js (>= 22), Express 5, TypeScript, Socket.IO (`@socket.io/redis-adapter`), Mongoose / MongoDB, `ioredis`, JWT, Helmet, Express Rate Limit, Winston |
| **Hosting** | Vercel (Frontend at repository root `./`) + Render Blueprint (`FOD-server`) + MongoDB Atlas |

---

## Portable Local Quickstart (Works From Any Folder)

1. Install **Node.js `>= 22`** (`python3` and `g++` are optional to enable Python & C++ task execution).
2. Clone or copy-paste the project folder anywhere and run:
   ```bash
   npm start
   ```
   *(On Windows you can also double-click `start.bat`.)*
3. `server.mjs` automatically handles first-run setup:
   - Generates `.env.local` and `FOD-server/.env` (with a shared `NEXTAUTH_SECRET`) if missing.
   - Installs any missing dependencies in both root and `FOD-server/`.
   - Detects if `.next/` came from a moved folder path and rebuilds cleanly.
   - Starts **Frontend** at `http://localhost:3000` and **Backend** at `http://localhost:4000` (falling back automatically to persistent local MongoDB at `FOD-server/.mongodb-local` when no external database is running).

---

## Cloud Deployment (Vercel + Render + MongoDB Atlas)

### 1. Backend on Render (`FOD-server`)
Deploy via Render **Blueprint** (`render.yaml`) or as a Web Service (`Root Directory: FOD-server`, `Build Command: npm install --include=dev && npm run build`, `Start Command: npm run start`, `Health Check Path: /health`):

| Render Env Var | Value / Description |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `4000` |
| `MONGODB_URI` | MongoDB Atlas `mongodb+srv://...` connection string (ensure Network Access allows Render IPs / `0.0.0.0/0`) |
| `NEXTAUTH_SECRET` | Random 64-character hex secret (must match Vercel exactly) |
| `CLIENT_ORIGIN` | Your Vercel frontend origin (e.g. `https://fod-fallacy-of-devs.vercel.app`, no trailing `/`) |
| `MIN_PLAYERS` / `MAX_PLAYERS` | Default `4` / `8` |
| `REDIS_URL` | *(Optional)* Redis connection URL for `Y.Doc` persistence & multi-instance scaling |

### 2. Frontend on Vercel (Repository Root `./`)
Because the Next.js frontend lives directly at the repository root, keep **Root Directory** blank (`./`) and **Framework Preset** set to **Next.js**:

| Vercel Env Var | Format / Notes |
|---|---|
| `NEXTAUTH_URL` | Live frontend URL (`https://your-site.vercel.app`, no trailing `/`) |
| `NEXTAUTH_SECRET` | Exact same secret set on Render |
| `NEXT_PUBLIC_API_URL` | Backend REST URL **including `/api`** (e.g. `https://your-server.onrender.com/api`) |
| `NEXT_PUBLIC_SOCKET_URL` | Backend origin **without `/api`** (e.g. `https://your-server.onrender.com`) |
| `NEXT_PUBLIC_SITE_URL` | *(Optional)* Canonical site URL for SEO metadata & `robots.txt` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | *(Optional)* Enables Google OAuth; add `<NEXTAUTH_URL>/api/auth/callback/google` in Google Cloud Console |
| `SMTP_USER` / `SMTP_PASS` | *(Optional)* Gmail App Password credentials for `/contact` form delivery (or use `CONTACT_WEBHOOK_URL`) |

---

## Development, Testing & Scripts

### Root Commands (Frontend & Launcher)
```bash
npm start          # Setup, build if needed, and launch both frontend (:3000) & backend (:4000)
npm run dev:all    # Start frontend & backend together in watch/dev mode
npm run setup      # Only create missing .env files, install deps, and build
npm run lint         # Run Next.js ESLint checks
npm run build        # Validate sitemap & build Next.js production bundle
npm run test:e2e     # Boot full stack & run live Socket.IO multiplayer E2E checks
```

### Backend Tests & Checks (`FOD-server/`)
```bash
cd FOD-server
npx tsc --noEmit   # TypeScript check
npm test           # Run evaluator, stub-guard, async runner, and sandbox isolation tests
npm run build      # Compile dist/index.js
```

---

## License

MIT — built by **Diwanshu Gupta**.

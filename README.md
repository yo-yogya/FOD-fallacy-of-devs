# FOD (Fallacy Of Devs)

A customer puts $100 worth of items in a cart, applies a 10% discount, and gets a bill for $110. You fix the calculation. A minute later, the same test fails again.

You saw a teammate editing that function. Do you fix it again or call a meeting?

FOD is a multiplayer coding game for **4–8 players**. Everyone works in the same editor. Most players are trying to get the program working before the clock runs out. One or two are secretly breaking it.

[Play FOD](https://fod-fallacy-of-devs.vercel.app/) · [Try the demo with bots](https://fod-fallacy-of-devs.vercel.app/#live-demo) · [Run locally](#run-locally) · [Work on the game](#work-on-the-game)

![A match in progress with the shared code editor and task panel](docs/screenshots/05-gameplay-editor.png)

## Playing a round

Join as a guest or sign in with an account. On the **Play** screen, pick **Create Room** to host a private match. Choose JavaScript, Python or C++, set the difficulty and send the six-character room code to your friends. They can enter it under **Join Room**. **Quick Match** queues you with players who picked the same language and difficulty.

A new lobby starts with one imposter, five tasks per developer and a 60-second sabotage cooldown. The host can adjust those settings and the meeting timers. Once enough players have joined, everyone can **Ready Up** or the host can select **Start Game**. Each player gets their role in private.

### Developers

The team shares a program with broken functions and missing implementations. In the inventory challenge, for example, one player can check stock levels while another fixes discounts and a third finishes checkout. The server checks the shared code after you pause typing.

Developers also get individual mini-tasks. Submit a solution from your task panel to run its tests. Each completed task moves the team’s progress bar.

Developers have three ways to win.

- Pass all the tests for the shared program.
- Fill the mini-task progress bar to 100%.
- Vote out every imposter.

### Imposters

You can edit the same code as everyone else. You also get four sabotage actions in place of mini-tasks.

| Action | What happens |
| --- | --- |
| Inject Bug | Changes part of the shared code, such as a comparison or a loop boundary. |
| Variable Shadow | Reassigns a variable partway through a function. |
| Blur Screen | Temporarily blurs another player’s view. |
| Lock Keyboard | Stops a player from typing for 15 seconds. |

The actions share a cooldown. Use one and you have to wait before using another. Imposters win if the clock runs out or if they equal or outnumber the remaining developers.

### Meetings and results

An emergency meeting pauses the match clock. Players can use chat to compare what they saw, then vote for a suspect or skip. A tie between the leading suspects means nobody gets ejected. Voting ends early if everyone has voted.

By default, a round has **15 minutes** of coding time. Meetings allow **60 seconds** for discussion and **30 seconds** for voting.

The results screen reveals everyone’s roles. A match earns you 50 XP, plus 15 per completed task and 100 for a win. Win with three tasks done and you earn **195 XP**. Every 500 XP adds a level. Unlocking a skin or emblem in the shop requires a certain amount of XP. You keep the XP when you equip it. Your profile keeps your match history.

<details>
<summary>More screenshots</summary>

| Landing page | Guided demo |
| --- | --- |
| ![FOD home page](docs/screenshots/01-landing-hero.png) | ![Guided match against bots](docs/screenshots/02-live-demo.png) |
| **Sign in** | **Waiting room** |
| ![Sign-in options](docs/screenshots/03-login.png) | ![Players and room settings before a match](docs/screenshots/04-waiting-room.png) |

![Players discussing a suspect in an emergency meeting](docs/screenshots/06-emergency-meeting.png)

</details>

## Run locally

Install **Node.js 22 or newer** and npm. JavaScript challenges work with Node alone. For Python challenges, install Python 3. For C++ challenges, install a C++17 compiler such as `g++` or `clang++`. The backend looks for these tools on its own `PATH` at startup.

```bash
git clone https://github.com/yo-yogya/FOD-fallacy-of-devs.git
cd FOD-fallacy-of-devs
npm start
```

On Windows, you can also double-click [start.bat](start.bat). Open [localhost:3000](http://localhost:3000) once both services start.

On the first run, [server.mjs](server.mjs) installs dependencies in the root and `FOD-server/`, creates missing environment files with a shared secret, builds both apps and starts them. Allow time for the initial downloads.

The backend tries the configured MongoDB connection first. In development, if that fails, it starts a local MongoDB instance and tries to keep its data in `FOD-server/.mongodb-local/`. If it falls back to temporary storage, the server logs a warning. Production requires a reachable MongoDB instance.

### Try a match on one computer

1. Open the game in a regular browser window and a private window. Sign in as a different guest in each. Two ordinary tabs share a session.
2. Create a beginner JavaScript room in the first window. Join with its code in the second.
3. Select **Start Game**. You can now see both roles, make an edit in one window and watch it appear in the other.

If the connection drops mid-match, reconnect within five seconds to keep your seat.

The launcher sets `MIN_PLAYERS=2` when it creates `FOD-server/.env`. The example file and the Render deployment use four. If your lobby still asks for more players, check the existing file and restart the backend after editing it.

## Work on the game

Run `npm run dev:all` from the root while editing. It starts Next.js in development mode and watches the backend for changes. For a fresh production build after pulling changes, run `npm run build:all` followed by `npm start`. The launcher reuses existing builds when possible.

### Where the code lives

The frontend uses Next.js 14, React, TypeScript and Tailwind CSS. It lives at the repository root. The Express 5 server in [FOD-server](FOD-server/) runs the matches. Each app has its own `package.json` and lockfile.

| If you’re changing… | Start here |
| --- | --- |
| Pages, navigation or styling | [App Router](src/app/) and [components](src/components/) |
| Player actions and local game state | [React hooks](src/hooks/) and [Zustand stores](src/store/) |
| Lobby settings and matchmaking | [Waiting room](src/components/lobby/WaitingRoom.tsx) and [matchmaking service](FOD-server/src/services/matchmaking.service.ts) |
| Shared challenges and individual tasks | [Task generator](FOD-server/src/utils/taskGenerator.ts) |
| How submissions are checked | [Main code judge](FOD-server/src/services/mainCodeJudge.service.ts) and [task runner](FOD-server/src/services/taskRunner.service.ts) |
| Roles, progress, XP and win conditions | [Game service](FOD-server/src/services/game.service.ts) and [role assignment](FOD-server/src/utils/roleAssigner.ts) |
| Live events, voting and sabotage | [Socket handlers](FOD-server/src/socket/handlers/) and [voting service](FOD-server/src/services/voting.service.ts) |
| Cosmetics and unlock requirements | [Client catalog](src/lib/cosmetics.ts) and [server catalog](FOD-server/src/config/cosmetics.ts) |

### How edits reach the other players

[Monaco](src/components/game/CodeEditor.tsx) displays the shared code. Yjs merges edits made at the same time. Socket.IO carries those updates to the [editor handler](FOD-server/src/socket/handlers/editor.handler.ts), which keeps a document for each room. Once the code is syntactically complete and typing pauses, the server checks it against the challenge and sends the updated verdicts to the room.

Individual tasks take a separate path through the [task handler](FOD-server/src/socket/handlers/task.handler.ts). The runner starts a separate process for submissions and applies time limits. A passing solution updates the task bar. When a team wins, the [end-of-match handler](FOD-server/src/socket/emitGameEnd.ts) records the result and broadcasts the final roles and scores.

MongoDB stores users, games and match history. The server keeps active rooms, timers and matchmaking queues in memory. Optional Redis support relays Socket.IO events and saves Yjs snapshots. Keep that distinction in mind when restarting the backend during a game.

### Commands and checks

Run these from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run setup` | Prepare environment files, dependencies and missing builds, then exit. |
| `npm run dev` | Start only the Next.js development server. |
| `npm run dev:all` | Run both apps during development. |
| `npm run lint` | Check the frontend with ESLint. |
| `npm run build` | Check the sitemap and build the frontend. |
| `npm run build:all` | Rebuild both apps. |
| `npm --prefix FOD-server test` | Run the evaluator and match lifecycle tests. |
| `npm run test:e2e` | Start both services and play through a match with Socket.IO clients. |

Stop any local FOD instance before running the [end-to-end script](scripts/test-e2e.mjs). It needs ports 3000 and 4000 and uses the configured local backend. It checks room creation, cosmetics, role assignment, chat, voting and the results API. Use a development database for this run.

[GitHub Actions](.github/workflows/ci.yml) runs frontend and backend checks on pushes and pull requests to `main`. The end-to-end script runs separately.

## Deployment

Deploy the frontend from the repository root using [vercel.json](vercel.json). The backend needs a running Node process for Socket.IO connections and match timers. The root [Render blueprint](render.yaml) builds it from `FOD-server/` and checks `/health`.

For local development, the launcher creates `.env.local` from the [frontend example](.env.example) and `FOD-server/.env` from the [backend example](FOD-server/.env.example). In production, set these variables on the corresponding hosts.

| Variable | Where | Value |
| --- | --- | --- |
| `NEXTAUTH_SECRET` | Both | The same private secret on both services. |
| `MONGODB_URI` | Backend | MongoDB connection string for the deployment. |
| `CLIENT_ORIGIN` | Backend | Frontend origin, e.g. `https://your-game.vercel.app`. |
| `NEXTAUTH_URL` | Frontend | Public URL of the frontend. |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend URL **with** `/api`, e.g. `https://your-server.onrender.com/api`. |
| `NEXT_PUBLIC_SOCKET_URL` | Frontend | Backend origin **without** `/api`, e.g. `https://your-server.onrender.com`. |

For Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the frontend and register `<NEXTAUTH_URL>/api/auth/callback/google` as the redirect URI. Guest and email sign-in work independently. The contact form supports `SMTP_USER` and `SMTP_PASS` or `CONTACT_WEBHOOK_URL`. Set `REDIS_URL` on the backend if you use Redis.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| The server responds but rooms won’t load | [`/health`](http://localhost:4000/health) checks the process. [`/health/db`](http://localhost:4000/health/db) checks MongoDB and returns 503 if disconnected. |
| Sign-in works but joining a room fails | Compare the shared secret on both services, then check the API and socket URL formats above. Rebuild the frontend after changing public URLs. |
| A second window signs out the first | Use a separate browser profile and a different player identity. |
| Python or C++ tasks report an unavailable runtime | Install the interpreter or compiler on the backend host and restart the process. |

## Credits and license

FOD was founded by **Diwanshu Gupta** and **Pratham Sharma**. Diwanshu leads development.

The [root package](package.json) lists MIT. The [backend package](FOD-server/package.json) lists ISC.

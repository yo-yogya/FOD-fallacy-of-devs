# FOD — Phase 2 draft

Multiplayer draft — shared rooms, roles, sabotage, meetings and voting.

## Run

Requires Node.js 20 or newer. From this folder run `npm start`, then open http://localhost:3000. Set the PORT environment variable to use another port. Open separate browser profiles or private windows to join a room with its code. 

## Test

Run `npm test`.

This draft uses in-memory rooms. Restarting the server clears matches. Puzzle answers are checked against predefined choices.

# FOD — Fallacy of Devs

A social deduction game for developers. Players collaborate on coding challenges while a hidden impostor quietly disrupts their work.

## The idea

Developers work together to complete programming tasks before time runs out. The impostor attempts to delay the team without revealing their role. Players can discuss suspicious activity in emergency meetings and vote on whom to remove.

## Planned experience

- Shared coding challenges
- Hidden developer and impostor roles
- In-game sabotage and collaborative discussion
- Emergency meetings and voting
- Multiplayer rooms and timed matches

## Development roadmap

1. Core coding and deduction prototype
2. Multiplayer rooms and voting
3. Expanded tasks, chat and match timing
4. Collaborative editor and polished game experience
## Phase 1 prototype

Core prototype with solo coding puzzles and a simulated impostor.

### Run

Requires Node.js 20 or newer. Run `npm start`, then open http://localhost:3000. Set the PORT environment variable to use another port.

### Test

Run `npm test`.

Rooms are stored in memory and cleared when the server restarts. Puzzle answers are checked against predefined choices.

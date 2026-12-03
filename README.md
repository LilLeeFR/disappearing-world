# DISAPPEARING WORLD

A browser-based multiplayer survival game under active development.

## Stack
- Node.js 20+
- Express static web server
- WebSocket multiplayer transport (ws)
- Three.js browser renderer
- Render Blueprint deployment from the main branch

## Run locally
1. Install Node.js 20 or newer.
2. Run npm install.
3. Run npm start.
4. Open http://localhost:3000.

## Controls
- Desktop: WASD, Space, Shift, E, mouse look (click the game to capture the mouse).
- Touch: left virtual joystick, drag the right side to look, and use the on-screen action buttons.

## Hosting
render.yaml describes the free Render web service. After the initial Blueprint approval, pushes to main are configured to deploy automatically. Health endpoint: /health.

## Current development status
The current build includes a first-person Three.js camera with visible animated hands, keyboard/mouse and touch controls, five larger circular floors, an exterior dusk forest, distinct floor palettes, and a 60×60 tile grid per floor with at least 2,000 playable, individually server-synchronized tiles on every arena. It also includes a WebSocket game server, a server-controlled READY countdown that supports solo play, floor timers, player falls and safe descent that skips collapsed floors, chat, spectator targeting, dash cooldown validation, and 16 one-use item types. Original synthesized sound effects cover footsteps, tile cracks/falls, warnings, jumps, dashes, items, explosions, countdowns, and round starts, with an in-game volume slider. Spectators can cycle between first-person, third-person, and wide-arena camera views. The five environments also have additional procedural set dressing: forest roots and boulders, industrial control panels, mine crystals, volcanic vents, and hanging lava-cavern stalactites. Random hazards include advance-marked unstable tiles and server-timed steam vents that slow and launch players caught in the blast.

This is still an in-progress build, not the finished specification. The automated build suite now checks natural keyboard/touch movement and camera easing, the four-second tile deadline and non-reset behavior, ten simultaneous WebSocket clients plus solo startup/movement, all sixteen item effects through live WebSocket integration (including fuse timing, traps, repairs, safe teleport/grapple, status effects, and shield/forcefield protection), round-safe delayed events, READY cancellation/restart, late-join spectating, and multiplayer winner determination after disconnects. A five-floor solo progression test is included to verify descent, retained rewards, and fifth-floor lava elimination; per-floor crack rendering is batched to avoid one geometry/draw call per damaged tile, and all floor radii are checked to provide at least 2,000 playable tiles each. Important remaining work includes physical browser testing of movement and tile collisions, broader fall/collapse edge cases, manual playtesting and balance tuning of item combinations and edge cases, full audio and debris polish, more detailed forest/cavern environments, network reconnect edge cases and production scaling. The Render service is currently a single free instance with in-memory state; ten-player capacity has been exercised by a ten-client smoke test but sustained load capacity has not been guaranteed. A successful build/deploy is not proof of iPad/device QA. The current server keeps live round state in memory, so a service restart resets the round. Do not treat a successful deploy or syntax check as proof that every gameplay feature works.

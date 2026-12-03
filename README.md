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
The current build includes a first-person Three.js camera with visible animated hands, keyboard/mouse and touch controls, five larger circular floors, an exterior dusk forest, distinct floor palettes, and an instanced 60×60 tile grid per floor (individual server-synchronized tile damage/collapse states). It also includes a WebSocket game server, a server-controlled READY countdown that supports solo play, floor timers, player falls and floor transitions, chat, spectator targeting, dash cooldown validation, and 16 one-use item types. Original synthesized sound effects cover footsteps, tile cracks/falls, warnings, jumps, dashes, items, explosions, countdowns, and round starts, with an in-game volume slider.

This is still an in-progress build, not the finished specification. Important remaining work includes physical browser testing of movement and tile collisions, fall/collapse edge cases, more complete item animations and balance, full audio and debris polish, forest/cavern environmental detail, spectator and reconnect edge cases, automated multi-client/load testing (the Render build now exercises ten simultaneous WebSocket clients, round startup/movement, and solo startup and movement), and production scaling. The Render service is currently a single free instance with in-memory state; ten-player capacity has not yet been load-tested or guaranteed. A successful build/deploy is not proof of device or multiplayer QA. The current server keeps live round state in memory, so a service restart resets the round. Do not treat a successful deploy or syntax check as proof that every gameplay feature works.

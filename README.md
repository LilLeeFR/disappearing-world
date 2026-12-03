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
The current build now has a first-person Three.js camera, textured five-floor circular arena with walls and lava, remote player avatars/name labels, WebSocket state updates, keyboard and touch movement controls, chat transport, floor timers, section crack/collapse events, floor-collapse transitions, spectator target controls, dash cooldown validation, and initial server-side item behaviors.

This is still an in-progress build, not the finished specification. Important remaining work includes robust physics/collision and movement prediction, full item fidelity (especially smoke visibility and thrown/trap presentation), complete collapse/debris/audio polish, exact spectator and round edge cases, browser/device multiplayer QA, load/scaling architecture, reconnection behavior, and production hardening. The current server keeps live round state in memory, so a service restart resets the round. Do not treat a successful deploy or syntax check as proof that every gameplay feature works.

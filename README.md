# DISAPPEARING WORLD

Browser-based multiplayer survival game prototype. Node.js + Express + WebSocket server, Three.js client, responsive iPad controls.

## Run

- Node.js 20+
- `npm install`
- `npm start`
- Open `http://localhost:3000`

## Hosting

`render.yaml` configures a free Render web service in Ohio. Git pushes to `main` are intended to trigger automatic deployments after the first Render Blueprint sync is approved.

## Current status

This is an early development foundation, not a finished game. The authoritative WebSocket server, basic arena scene, touch/keyboard input and global chat scaffold are present. Full gameplay mechanics, robust multiplayer synchronization, floor destruction visuals, item behaviors, spectator flow, anti-cheat, persistence, audio, production QA and scaling still require implementation and testing. Do not treat the prototype as feature-complete.

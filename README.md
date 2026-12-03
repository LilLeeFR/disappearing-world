# DISAPPEARING WORLD

A browser-based first-person multiplayer survival game. Players race across a huge arena of individually damaged floor tiles, use one-use items, descend through five stacked environments, and try to be the last survivor.

## Stack

- Node.js 20+
- Express static web server
- WebSocket multiplayer transport (ws)
- Three.js browser renderer
- HTML, CSS, and JavaScript client
- Render Blueprint deployment from GitHub main

## Run locally

1. Install Node.js 20 or newer.
2. Run npm install.
3. Run npm start.
4. Open http://localhost:3000.

## Controls

- Desktop: WASD to move, Space to jump, Shift to dash, E to use the selected item, mouse to look.
- Touch/iPad: left virtual joystick to move, right-side drag area to look, and on-screen jump, dash, and item-use buttons.
- Click the game to capture the mouse on desktop.

## Core game

- Five vertically stacked arenas, each using a 60×60 grid of 1.8m destructible floor sections (3,600 possible positions and roughly 700–870 playable sections per floor, depending on arena radius).
- Every tile has its own server-synchronized state. Player-triggered tiles use a fixed four-second crack/collapse deadline; repeated contact does not reset it.
- Players fall through destroyed tiles and descend only onto safe, intact tiles on lower floors.
- The fifth floor overlooks lava; falling into it eliminates the player. Simultaneous final eliminations resolve as a draw.
- Solo rounds use the same five-floor survival game without fake opponents. Multiplayer rounds require READY participants and a synchronized countdown.
- Late arrivals and players reconnecting during an active round spectate until the next round. A reconnect receives a new player identity and does not restore the disconnected life or inventory. Spectators can use first-person, third-person, and wide-arena views.
- Public chat is rate-limited and length-limited.
- Dash cooldown is server-authoritative and exactly ten seconds.

## Arenas and presentation

1. Forest-edge underground entrance with dusk forest, fog, roots, and boulders.
2. Deep industrial facility with steel structures, control panels, and machinery.
3. Abandoned mining cavern with rock formations and crystals.
4. Volcanic chamber with basalt formations, vents, and lava illumination.
5. Large final lava cavern.

The renderer uses instanced floor tiles, batched crack geometry, procedural floor textures with bump relief, shadows, fog, and environment props. First-person arms/hands and articulated remote avatars are included. Decoys use animated holographic player avatars; the Forcefield visual matches its server-side protection radius.

## Items and audio

All sixteen item types are one-use and can be carried in unlimited quantities, including duplicates. Inventory is retained between floors, and the inventory panel is scrollable on touch devices without rebuilding every button on each network snapshot.

The server validates item use and synchronizes effects. The automated WebSocket integration test exercises the sixteen effects, including short visible bomb throws and fuses, traps, repairs, safe teleport/grapple, timed status effects, duplicate consumption, and the distinction between personal Shield and area Forcefield protection.

Original synthesized sound effects cover gameplay events. Five procedural ambient profiles are provided for the forest, industrial facility, mine, volcanic chamber, and lava cavern; the AUDIO slider controls both ambience and effects.

## Testing

Run the complete automated suite with:

~~~sh
npm test
~~~

The suite includes JavaScript syntax checks; larger arena tiles; smoothed server movement and camera easing; safe spawn/descent; remote interpolation; malformed-message validation; four-second tile timing; server-side wall clamping, dash cooldown, jumping, and falling; ten real WebSocket clients; a thirty-second ten-player 20 Hz input/state soak; public chat validation; mid-round reconnect isolation; two-client tile crack/collapse/repair synchronization; all sixteen item effects, including Shockwave Bomb wall clamping; solo and multiplayer five-floor progression; draw/winner/disconnect/READY cases; late-join spectator behavior; spectator camera modes; hazard warnings; environment/material checks; inventory scrolling; audio profiles; and item/avatar visual checks.

The ten-client soak and smoke tests are useful regression checks, not a guarantee of long-duration production capacity.

## Hosting

render.yaml describes the existing Render web service. Pushes to main are configured to deploy automatically. Health endpoint: /health.

The current deployment is a single free Render instance with in-memory round state. A service restart resets the live round; there is no durable match-state database or multi-instance coordination.

## Known verification limits

This project remains under active development and should not be described as fully production-ready. The automated suite does not replace:

- Manual browser playtesting of camera feel, tile collision, falling, visual effects, and all item combinations.
- Physical iPad testing, including touch controls and an attached keyboard case.
- Long-duration multiplayer load testing beyond the current thirty-second ten-client soak.
- Human art/audio review, balance tuning, and edge-case testing across real devices and browsers.

A passing build or successful Render deployment is not proof that every gameplay feature has been manually verified.

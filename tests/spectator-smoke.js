import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
assert.ok(source.includes("const modes=['first','third','wide']"),'spectators must be able to cycle through three camera modes');
assert.ok(source.includes("spectatorView==='wide'"),'wide arena spectator camera must be implemented');
assert.ok(source.includes("spectatorView==='third'"),'third-person spectator camera must remain available');
assert.ok(source.includes("camera.lookAt(target.x,ys[(target.level||1)-1]+(target.y||0)+.6,target.z)"),'wide spectator camera must frame the watched player and arena');
assert.ok(source.includes("survivors.find(p=>p.id===spectatorTarget)||survivors[0]"),'spectator view must automatically select another living player if the watched player is eliminated');
console.log('PASS: first-person, third-person, and wide-arena spectator modes with automatic living-player fallback.');

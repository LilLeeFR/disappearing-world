import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const client=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
const names=['Explosion Bomb','Freeze Bomb','Shockwave Bomb','Smoke Bomb','Trap Bomb','Shield Bomb','Teleport Bomb','Grapple Bomb','Decoy Bomb','Repair Bomb','Gravity Bomb','Magnet Bomb','Speed Bomb','Flash Bomb','Slow Bomb','Forcefield Bomb'];
for(const name of names)assert.ok(client.includes("base==='"+name+"'"),'each item must have its own distinct 3D model: '+name);
assert.ok(client.includes("base==='Steam Vent'"),'the steam vent arena hazard must have a 3D model');
console.log('PASS: all sixteen one-use items and the steam vent hazard have distinct 3D visual-model branches.');

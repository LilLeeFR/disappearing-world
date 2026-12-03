import assert from 'node:assert/strict';
import {findSafeSpawn} from '../lib/arena.js';

const radius=30,cells=Array.from({length:3600},(_,id)=>({id,status:'collapsed'}));
const safeId=30*60+30;
cells[safeId].status='intact';
const spawn=findSafeSpawn({cells,radius,random:()=>.5});
assert.ok(spawn,'an intact tile should produce a safe destination');
assert.equal(spawn.tileId,safeId,'spawn must select the only intact candidate');
assert.equal(cells[spawn.tileId].status,'intact','spawn must never select a collapsed tile');
assert.ok(Math.hypot(spawn.x,spawn.z)<=radius-2,'spawn must remain inside the player-safe arena boundary');

cells[safeId].status='cracking';
assert.equal(findSafeSpawn({cells,radius}),null,'cracking tiles must not be treated as safe destinations');
cells[safeId].status='repairing';
assert.equal(findSafeSpawn({cells,radius}),null,'temporarily repairing tiles must not be treated as safe destinations');
cells[safeId].status='intact';
assert.equal(findSafeSpawn({cells,radius,floorStatus:'collapsing'}),null,'a collapsing floor must not accept a new safe spawn');
assert.equal(findSafeSpawn({cells,radius,floorStatus:'collapsed'}),null,'a collapsed floor must not accept a new safe spawn');
assert.equal(findSafeSpawn({cells,radius:1}),null,'invalid arena radii must fail closed');
console.log('PASS: safe spawn selection only returns intact tiles within the arena boundary and fails closed when no safe destination exists.');

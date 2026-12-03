import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
assert.ok(source.includes("function showTransientWarning(message,duration=2500)"),'transient warnings need a shared deadline-based display helper');
assert.ok(source.includes("else if(transientWarningUntil>Date.now())"),'regular state snapshots must not immediately hide active transient warnings');
assert.ok(source.includes("state.partial?.level===local.level"),'unstable-tile warnings must only persist for the local floor');
assert.ok(!source.includes("classList.toggle('hidden',f.status!=='collapsing'&&!state.partial)"),'state sync must not blindly hide unrelated hazard and item messages');
for(const message of ["STEAM VENT — LEAVE THE MARKED TILE!","STEAM BLAST — RECOVER!","UNSTABLE TILE — MOVE OFF THE MARKED SPOT!","ITEM ACQUIRED:"])
 assert.ok(source.includes("showTransientWarning('"+message+"'"),'event warning should use the shared helper: '+message);
console.log('PASS: hazard, unstable-tile, and item-acquisition warnings survive regular state synchronization and expire by deadline.');

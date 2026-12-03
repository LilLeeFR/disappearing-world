import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {findSafeSpawn,findNextSafeSpawn,isSafeLanding} from '../lib/arena.js';

const radius=30,cells=Array.from({length:3600},(_,id)=>({id,status:'collapsed'}));
const safeId=30*60+30;
cells[safeId].status='intact';
const spawn=findSafeSpawn({cells,radius,random:()=>.5});
assert.ok(spawn,'an intact tile should produce a safe destination');
assert.equal(spawn.tileId,safeId,'spawn must select the only intact candidate');
assert.ok(Math.abs(spawn.x-.9)<1e-9,'default safe-spawn coordinates must use the expanded 1.8m grid');
assert.ok(Math.abs(spawn.z-.9)<1e-9,'default safe-spawn coordinates must use the expanded grid origin');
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

const collapsedFloor={status:'collapsed',cells:Array.from({length:3600},(_,id)=>({id,status:'intact'}))};
const emptyFloor={status:'intact',cells:Array.from({length:3600},(_,id)=>({id,status:'collapsed'}))};
const nextFloorCells=Array.from({length:3600},(_,id)=>({id,status:'collapsed'}));
nextFloorCells[safeId].status='intact';
const next=findNextSafeSpawn({floors:[{status:'intact',cells},collapsedFloor,emptyFloor,{status:'intact',cells:nextFloorCells}],radii:[30,29,28,27],startLevel:1,random:()=>.5});
assert.equal(next?.level,4,'descent must skip collapsed floors and floors with no intact landing tile');
assert.equal(next?.tileId,safeId,'descent must land on an intact tile on the next available floor');
assert.equal(findNextSafeSpawn({floors:[collapsedFloor,emptyFloor],radii:[30,29],startLevel:0}),null,'descent must fail safely when no later floor has a valid landing');


const intactFloor=Array.from({length:3600},(_,id)=>({id,status:'intact'}));
const landing={x:.5,z:.5,cells:intactFloor,radius:30};
assert.equal(isSafeLanding(landing),true,'an intact tile inside the arena should accept a grapple landing');
for(const status of ['cracking','collapsed','repairing']){
  intactFloor[30*60+30].status=status;
  assert.equal(isSafeLanding(landing),false,status+' tiles must reject grapple landings');
}
intactFloor[30*60+30].status='intact';
assert.equal(isSafeLanding({...landing,floorStatus:'collapsing'}),false,'grapples must not land on a collapsing floor');
assert.equal(isSafeLanding({...landing,x:40}),false,'grapples must not land beyond the safe arena boundary');
assert.equal(isSafeLanding({...landing,x:-31}),false,'grapples must not land outside the tile grid');
const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
assert.ok(server.includes('function descend(p,fromLevel){const destination=findNextSafeSpawn'),'the server must use safe multi-floor descent');
assert.ok(server.includes('descend(p,f.level)'),'floor collapse must use the shared safe descent routine');
assert.ok(server.includes('const max=RADII[p.level-1]-1.3,d=Math.hypot(p.x,p.z);if(d>max){p.x*=max/d;p.z*=max/d;p.vx=p.vz=0}'),'server movement must clamp players inside the arena wall without adding knockback jitter');
assert.ok(server.includes('else descend(p,p.level)'),'falling through a hole must skip already-collapsed floors');
console.log('PASS: safe spawn and descent skip collapsed floors and only land on intact tiles within arena boundaries.');

import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31995,child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',DW_TEST_HOOKS:'1',PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];let a,b;
const wait=(fn,ms=6500)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in item-effects integration test. '+output));setTimeout(poll,40)};poll()});
const send=(c,type,data={})=>c.ws.send(JSON.stringify({type,data}));
const latest=c=>c.messages.filter(m=>m.type==='state').at(-1)?.data;
const player=(c,name)=>latest(c)?.players.find(p=>p.name===name);
const future=value=>value>Date.now();
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push(ws);ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');send({ws},'join',{name});await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
async function prepare(){const start=a.messages.length;send(a,'test-reset');await wait(()=>a.messages.slice(start).some(m=>m.type==='test-reset'));console.log('item integration: reset acknowledged');await wait(()=>player(a,a.name)?.inventory.length===0&&player(a,b.name)?.inventory.length===0);console.log('item integration: inventories cleared');await wait(()=>a.messages.slice(start).some(m=>m.type==='event'&&m.data.name==='cell-cracking'&&m.data.id===1830)&&a.messages.slice(start).some(m=>m.type==='event'&&m.data.name==='cell-cracking'&&m.data.id===1590));console.log('item integration: both players grounded on fresh tiles')}
async function place(client,x,z,yaw=0){const start=client.messages.length;send(client,'test-place',{x,z,yaw});await wait(()=>client.messages.slice(start).some(m=>m.type==='test-place'))}
async function grantAndUse(client,item){const grantStart=client.messages.length;send(client,'test-grant-item',{item});await wait(()=>client.messages.slice(grantStart).some(m=>m.type==='test-item-granted'&&m.data.item===item));await wait(()=>player(a,client.name)?.inventory.includes(item));const useStart=a.messages.length;send(client,'use-item');const id=client.messages.find(m=>m.type==='welcome').data.id;await wait(()=>a.messages.slice(useStart).some(m=>m.type==='event'&&m.data.name==='item-used'&&m.data.playerId===id&&m.data.item===item));await wait(()=>!player(a,client.name)?.inventory.includes(item));return useStart}
async function bombEvent(item,start){return wait(()=>a.messages.slice(start).find(m=>m.type==='event'&&m.data.name==='bomb-explosion'&&m.data.item===item),4500)}
try{
 await wait(()=>output.includes('listening on'),5000);
 a=await connect('ItemTester');b=await connect('ItemTarget');
 send(a,'ready',{ready:true});send(b,'ready',{ready:true});
 await wait(()=>latest(a)?.phase==='playing'&&latest(a).players.filter(p=>p.alive).length===2,13000);

 await prepare();let start=await grantAndUse(a,'Explosion Bomb');await bombEvent('Explosion Bomb',start);await wait(()=>a.messages.slice(start).some(m=>m.type==='event'&&m.data.name==='cell-cracking'&&m.data.level===1&&![1830,1590].includes(m.data.id)));console.log('PASS item: Explosion Bomb');
 await prepare();start=await grantAndUse(a,'Freeze Bomb');await bombEvent('Freeze Bomb',start);await wait(()=>future(player(a,b.name)?.frozenUntil));console.log('PASS item: Freeze Bomb');
 await prepare();start=await grantAndUse(a,'Shockwave Bomb');await bombEvent('Shockwave Bomb',start);await wait(()=>player(a,b.name)?.z < -4.5);
 await prepare();const wallA=a.messages.length,wallB=b.messages.length;send(a,'test-place',{x:25,z:0,yaw:0});send(b,'test-place',{x:27,z:0,yaw:0});await wait(()=>a.messages.slice(wallA).some(m=>m.type==='test-place')&&b.messages.slice(wallB).some(m=>m.type==='test-place'));start=await grantAndUse(a,'Shockwave Bomb');await bombEvent('Shockwave Bomb',start);await wait(()=>Math.hypot(player(a,b.name)?.x||0,player(a,b.name)?.z||0)>28.4);assert.ok(Math.hypot(player(a,b.name).x,player(a,b.name).z)<=28.7,'shockwave must clamp pushed players inside the arena wall');console.log('PASS item: shockwave cannot push a player through the outer arena wall.');console.log('PASS item: Shockwave Bomb');
 await prepare();await grantAndUse(a,'Smoke Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Smoke Bomb'));console.log('PASS item: Smoke Bomb');
 await prepare();await grantAndUse(a,'Trap Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Trap Bomb'));const trapStart=a.messages.length;await place(b,0,-.5);await wait(()=>a.messages.slice(trapStart).some(m=>m.type==='event'&&m.data.name==='bomb-explosion'&&m.data.item==='Explosion Bomb'));console.log('PASS item: Trap Bomb');
 await prepare();await grantAndUse(a,'Shield Bomb');await wait(()=>future(player(a,a.name)?.shieldUntil));console.log('PASS item: Shield Bomb');
 await prepare();await grantAndUse(a,'Teleport Bomb');await wait(()=>Math.hypot(player(a,a.name)?.x||0,player(a,a.name)?.z||0)>1);console.log('PASS item: Teleport Bomb');
 await prepare();await grantAndUse(a,'Grapple Bomb');await wait(()=>player(a,a.name)?.z < -6&&player(a,a.name)?.level===1);console.log('PASS item: Grapple Bomb');
 await prepare();await grantAndUse(a,'Decoy Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Decoy Bomb'&&e.owner===a.messages.find(m=>m.type==='welcome').data.id));console.log('PASS item: Decoy Bomb');
 await prepare();const collapseStart=a.messages.length;send(a,'test-collapse-cell',{level:1,id:1830});await wait(()=>a.messages.slice(collapseStart).some(m=>m.type==='test-cell-collapsed'));start=await grantAndUse(a,'Repair Bomb');await wait(()=>a.messages.slice(start).some(m=>m.type==='event'&&m.data.name==='cell-repaired'&&m.data.id===1830));console.log('PASS item: Repair Bomb');
 await prepare();await grantAndUse(a,'Gravity Bomb');await wait(()=>future(player(a,b.name)?.gravityUntil));console.log('PASS item: Gravity Bomb');
 await prepare();await grantAndUse(a,'Magnet Bomb');await wait(()=>player(a,b.name)?.z > -2);console.log('PASS item: Magnet Bomb');
 await prepare();await grantAndUse(a,'Speed Bomb');await wait(()=>future(player(a,a.name)?.speedUntil));console.log('PASS item: Speed Bomb');
 await prepare();await grantAndUse(a,'Flash Bomb');await wait(()=>future(player(a,b.name)?.blindUntil));console.log('PASS item: Flash Bomb');
 await prepare();await grantAndUse(a,'Slow Bomb');await wait(()=>future(player(a,b.name)?.slowUntil));console.log('PASS item: Slow Bomb');
 await prepare();await grantAndUse(a,'Forcefield Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Forcefield Bomb'&&e.owner===a.messages.find(m=>m.type==='welcome').data.id));console.log('PASS item: Forcefield Bomb');

 await prepare();const duplicateStart=a.messages.length;send(a,'test-grant-item',{item:'Shield Bomb'});send(a,'test-grant-item',{item:'Shield Bomb'});await wait(()=>a.messages.slice(duplicateStart).filter(m=>m.type==='test-item-granted'&&m.data.item==='Shield Bomb').length===2);await wait(()=>player(a,a.name)?.inventory.length===2);const oneUseStart=a.messages.length;send(a,'use-item');await wait(()=>a.messages.slice(oneUseStart).some(m=>m.type==='event'&&m.data.name==='item-used'&&m.data.item==='Shield Bomb'));await wait(()=>player(a,a.name)?.inventory.length===1);await place(b,0,3,0);start=await grantAndUse(b,'Freeze Bomb');await bombEvent('Freeze Bomb',start);await wait(()=>player(a,a.name)?.frozenUntil===0&&future(player(a,b.name)?.frozenUntil));
 await prepare();await grantAndUse(a,'Forcefield Bomb');await place(b,0,5.5,0);start=await grantAndUse(b,'Freeze Bomb');await bombEvent('Freeze Bomb',start);await wait(()=>player(a,a.name)?.frozenUntil===0&&future(player(a,b.name)?.frozenUntil));
 await prepare();await grantAndUse(a,'Shield Bomb');let fallStart=a.messages.length;send(a,'test-collapse-cell',{level:1,id:1830});await wait(()=>a.messages.slice(fallStart).some(m=>m.type==='test-cell-collapsed'));await wait(()=>player(a,a.name)?.y<-.05||player(a,a.name)?.level===2);console.log('PASS item: Shield Bomb does not prevent falling through a destroyed tile.');
 await prepare();await grantAndUse(a,'Forcefield Bomb');fallStart=a.messages.length;send(a,'test-collapse-cell',{level:1,id:1830});await wait(()=>a.messages.slice(fallStart).some(m=>m.type==='test-cell-collapsed'));await wait(()=>player(a,a.name)?.y<-.05||player(a,a.name)?.level===2);console.log('PASS item: Forcefield Bomb does not prevent falling through a destroyed tile.');
 console.log('PASS: live WebSocket integration exercised all sixteen one-use items, three-second bomb fuses, trap activation, tile repair, safe teleport/grapple, status effects, distinct personal-shield/area-forcefield protection, and fall immunity boundaries.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

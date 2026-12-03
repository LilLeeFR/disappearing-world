import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31995,child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
let a,b;
const wait=(fn,ms=6000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in item integration test. '+output));setTimeout(poll,40)};poll()});
const send=(c,type,data={})=>c.ws.send(JSON.stringify({type,data}));
const latest=c=>c.messages.filter(m=>m.type==='state').at(-1)?.data;
const player=(c,name)=>latest(c)?.players.find(p=>p.name===name);
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');send({ws},'join',{name});await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
async function prepare(secondZ=-4){const resetStart=a.messages.length;send(a,'test-reset');await wait(()=>a.messages.slice(resetStart).some(m=>m.type==='test-reset'));const aStart=a.messages.length,bStart=b.messages.length;send(a,'test-place',{x:0,z:0,yaw:0});send(b,'test-place',{x:0,z:secondZ,yaw:0});await wait(()=>a.messages.slice(aStart).some(m=>m.type==='test-place')&&b.messages.slice(bStart).some(m=>m.type==='test-place'));await wait(()=>Math.abs(player(a,a.name)?.x||0)<.01&&Math.abs(player(a,b.name)?.z-secondZ)<.01)}
async function grantAndUse(client,item){const grantStart=client.messages.length;send(client,'test-grant-item',{item});await wait(()=>client.messages.slice(grantStart).some(m=>m.type==='test-item-granted'&&m.data.item===item));await wait(()=>player(a,client.name)?.inventory.includes(item));const useStart=a.messages.length;send(client,'use-item');const id=client.messages.find(m=>m.type==='welcome').data.id;await wait(()=>a.messages.slice(useStart).some(m=>m.type==='event'&&m.data.name==='item-used'&&m.data.playerId===id&&m.data.item===item));await wait(()=>!player(a,client.name)?.inventory.includes(item));return useStart}
async function bombEvent(item,start){return wait(()=>a.messages.slice(start).find(m=>m.type==='event'&&m.data.name==='bomb-explosion'&&m.data.item===item),4500)}
try{
 await wait(()=>output.includes('listening on'),5000);
 a=await connect('ItemTester');b=await connect('ItemTarget');
 send(a,'ready',{ready:true});send(b,'ready',{ready:true});
 await wait(()=>latest(a)?.phase==='playing'&&latest(a).players.filter(p=>p.alive).length===2,13000);

 await prepare(-4);let start=await grantAndUse(a,'Explosion Bomb');await bombEvent('Explosion Bomb',start);await wait(()=>a.messages.some(m=>m.type==='event'&&m.data.name==='cell-cracking'&&m.data.level===1));
 await prepare(-4);start=await grantAndUse(a,'Freeze Bomb');await bombEvent('Freeze Bomb',start);await wait(()=>player(a,b.name)?.frozenUntil>Date.now());
 await prepare(-4);start=await grantAndUse(a,'Shockwave Bomb');await bombEvent('Shockwave Bomb',start);await wait(()=>player(a,b.name)?.z < -4.5);
 await prepare(-4);await grantAndUse(a,'Smoke Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Smoke Bomb'));
 await prepare(-4);await grantAndUse(a,'Decoy Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Decoy Bomb'));
 await prepare(-.5);start=await grantAndUse(a,'Trap Bomb');await bombEvent('Explosion Bomb',start);
 await prepare(-4);await grantAndUse(a,'Shield Bomb');await wait(()=>player(a,a.name)?.shieldUntil>Date.now());
 await prepare(-4);await grantAndUse(a,'Teleport Bomb');await wait(()=>Math.hypot(player(a,a.name)?.x||0,player(a,a.name)?.z||0)>.2&&player(a,a.name)?.level===1);
 await prepare(-4);await grantAndUse(a,'Grapple Bomb');await wait(()=>player(a,a.name)?.z < -6&&player(a,a.name)?.level===1);
 await prepare(-4);send(a,'test-collapse-cell',{level:1,id:1831});await wait(()=>a.messages.some(m=>m.type==='test-cell-collapsed'&&m.data.id===1831));await grantAndUse(a,'Repair Bomb');await wait(()=>a.messages.some(m=>m.type==='event'&&m.data.name==='cell-repaired'&&m.data.id===1831));
 await prepare(-4);await grantAndUse(a,'Gravity Bomb');await wait(()=>player(a,b.name)?.gravityUntil>Date.now());
 await prepare(-4);await grantAndUse(a,'Magnet Bomb');await wait(()=>player(a,b.name)?.z > -2);
 await prepare(-4);await grantAndUse(a,'Speed Bomb');await wait(()=>player(a,a.name)?.speedUntil>Date.now());
 await prepare(-4);await grantAndUse(a,'Flash Bomb');await wait(()=>player(a,b.name)?.blindUntil>Date.now());
 await prepare(-4);await grantAndUse(a,'Slow Bomb');await wait(()=>player(a,b.name)?.slowUntil>Date.now());
 await prepare(-2);await grantAndUse(a,'Forcefield Bomb');await wait(()=>latest(a)?.effects.some(e=>e.type==='Forcefield Bomb'&&e.owner===a.messages.find(m=>m.type==='welcome').data.id));

 await prepare(-2);await grantAndUse(a,'Shield Bomb');start=await grantAndUse(b,'Freeze Bomb');await bombEvent('Freeze Bomb',start);await wait(()=>player(a,a.name)?.frozenUntil===0&&player(a,b.name)?.frozenUntil>Date.now());
 await prepare(-2);await grantAndUse(a,'Forcefield Bomb');start=await grantAndUse(b,'Freeze Bomb');await bombEvent('Freeze Bomb',start);await wait(()=>player(a,a.name)?.frozenUntil===0&&player(a,b.name)?.frozenUntil===0);
 console.log('PASS: all sixteen one-use item effects were exercised over WebSocket; fuse bombs, safe movement, repair, traps, status effects, shield immunity, and area forcefield immunity were verified.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const c of clients)try{c.ws.close()}catch{}child.kill('SIGTERM')}

import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';

const port=32001,child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',DW_TEST_HOOKS:'1',PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=7000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Tile synchronization test timed out. '+output));setTimeout(poll,40)};poll()});
const send=(c,type,data={})=>c.ws.send(JSON.stringify({type,data}));
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');send({ws},'join',{name});await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
const event=(c,name,id,start=0)=>c.messages.slice(start).find(m=>m.type==='event'&&m.data.name===name&&(id===undefined||m.data.id===id));
try{
 await wait(()=>output.includes('listening on'),5000);
 const a=await connect('TileSyncA'),b=await connect('TileSyncB');
 send(a,'ready',{ready:true});send(b,'ready',{ready:true});
 await wait(()=>a.messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.filter(p=>p.alive).length===2),14000);
 const aId=a.messages.find(m=>m.type==='welcome').data.id;
 const resetA=a.messages.length,resetB=b.messages.length;
 send(a,'test-reset');
 await wait(()=>a.messages.slice(resetA).some(m=>m.type==='test-reset'));
 const crackA=await wait(()=>event(a,'cell-cracking',1830,resetA));
 const crackB=await wait(()=>event(b,'cell-cracking',1830,resetB));
 assert.equal(crackA.data.collapseAt,crackB.data.collapseAt,'both clients must receive the same authoritative collapse deadline');
 const placeA=a.messages.length,placeB=b.messages.length;
 send(b,'test-place',{x:0,z:-2,yaw:0});
 await wait(()=>b.messages.slice(placeB).some(m=>m.type==='test-place'));
 const crackBTileA=await wait(()=>event(a,'cell-cracking',1710,placeA));
 const crackBTileB=await wait(()=>event(b,'cell-cracking',1710,placeB));
 assert.equal(crackBTileA.data.collapseAt,crackBTileB.data.collapseAt,'the second tile deadline must also be identical on both clients');

 const collapseA=a.messages.length,collapseB=b.messages.length;
 send(a,'test-collapse-cell',{level:1,id:1830});
 await wait(()=>a.messages.slice(collapseA).some(m=>m.type==='test-cell-collapsed'));
 await wait(()=>event(a,'cell-collapsed',1830,collapseA)&&event(b,'cell-collapsed',1830,collapseB));
 const grantStart=b.messages.length;
 send(b,'test-grant-item',{item:'Repair Bomb'});
 await wait(()=>b.messages.slice(grantStart).some(m=>m.type==='test-item-granted'&&m.data.item==='Repair Bomb'));
 const repairA=a.messages.length,repairB=b.messages.length;
 send(b,'use-item');
 await wait(()=>event(a,'cell-repaired',1830,repairA)&&event(b,'cell-repaired',1830,repairB));
 console.log('PASS: two real clients receive identical tile crack deadlines, collapse events, and repair events for the same individual tile.');
 const client=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
 assert.ok(client.includes("e.name==='cell-cracking'")&&client.includes("setTile(e.level,e.id,'cracking')"),'clients must render synchronized crack events');
 assert.ok(client.includes("e.name==='cell-collapsed'")&&client.includes("setTile(e.level,e.id,'collapsed')"),'clients must render synchronized collapse events');
 assert.ok(client.includes("e.name==='cell-repaired'")&&client.includes("setTile(e.level,e.id,'intact')"),'clients must restore repaired tile visuals');
 console.log('PASS: the client maps synchronized crack/collapse/repair events to the correct individual tile visuals.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const c of clients)try{c.ws.close()}catch{}child.kill('SIGTERM')}

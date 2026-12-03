import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=32002,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=15000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Reconnect spectator test timed out. '+output));setTimeout(poll,40)};poll()});
const send=(c,type,data={})=>c.ws.send(JSON.stringify({type,data}));
const latest=c=>c.messages.filter(m=>m.type==='state').at(-1)?.data;
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages,name});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');send({ws},'join',{name});await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const a=await connect('ReconnectA'),b=await connect('ReconnectB'),c=await connect('ReconnectC');
 for(const p of [a,b,c])send(p,'ready',{ready:true});
 await wait(()=>latest(a)?.phase==='playing'&&latest(a).players.filter(p=>p.alive).length===3,14000);
 const oldId=b.messages.find(m=>m.type==='welcome').data.id;
 b.ws.close();
 await wait(()=>!latest(a)?.players.some(p=>p.id===oldId));
 const reconnected=await connect('ReconnectB');
 const newId=reconnected.messages.find(m=>m.type==='welcome').data.id;
 assert.notEqual(newId,oldId,'a new socket must not silently reuse a removed player identity');
 assert.equal(reconnected.messages.find(m=>m.type==='joined').data.spectator,true,'a reconnect during an active round must return as a spectator');
 send(reconnected,'ready',{ready:true});
 await new Promise(resolve=>setTimeout(resolve,180));
 const state=latest(a),restored=state.players.find(p=>p.id===newId);
 assert.ok(restored&&!restored.alive&&restored.spectator,'the reconnect must not be inserted into the active round');
 assert.equal(state.players.filter(p=>p.alive).length,2,'the two original survivors must remain alive');
 assert.equal(state.phase,'playing','the active round must not be corrupted by the reconnect');
 console.log('PASS: a disconnected player reconnecting mid-round is safely treated as a spectator and cannot re-enter the active participant set.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const p of clients)try{p.ws.close()}catch{}child.kill('SIGTERM')}

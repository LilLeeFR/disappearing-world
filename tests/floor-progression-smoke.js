import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31990,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
let ws;const messages=[];
const wait=(fn,ms=45000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out during five-floor progression. '+output));setTimeout(poll,50)};poll()});
try{
 await wait(()=>output.includes('listening on'),5000);
 ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer');
 ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});
 await once(ws,'open');
 ws.send(JSON.stringify({type:'join',data:{name:'FloorProgressionTest'}}));
 await wait(()=>messages.some(m=>m.type==='joined'));
 ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.some(p=>p.alive)),14000);
 const welcome=messages.find(m=>m.type==='welcome'),id=welcome.data.id,visited=new Set();
 await wait(()=>{
  const states=messages.filter(m=>m.type==='state'&&m.data.phase==='playing');
  for(const m of states){const me=m.data.players.find(p=>p.id===id);if(me?.alive)visited.add(me.level)}
  return [1,2,3,4,5].every(n=>visited.has(n));
 },45000);
 const latest=messages.filter(m=>m.type==='state').at(-1),me=latest.data.players.find(p=>p.id===id);
 if(me.level!==5)throw new Error('Expected the player to reach floor five.');
 if(me.inventory.length<5)throw new Error('The solo survivor must receive and retain one reward on each of all five floors.');
 await wait(()=>messages.some(m=>m.type==='event'&&m.data.name==='elimination'&&m.data.playerId===id&&m.data.reason==='lava'),10000);
 await wait(()=>messages.some(m=>m.type==='result'&&m.data.solo),3000);
 console.log('PASS: solo player descended through all five floors, retained accumulated floor rewards, and was eliminated by the fifth-floor lava.');
}catch(error){console.error(error);process.exitCode=1}
finally{try{ws?.close()}catch{}child.kill('SIGTERM')}

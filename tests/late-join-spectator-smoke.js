import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
const port=31991,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=15000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in late-join spectator test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const host=await connect('RoundHost');
 host.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>host.messages.some(m=>m.type==='state'&&m.data.phase==='playing'),14000);
 const late=await connect('LateJoiner');
 const joined=late.messages.find(m=>m.type==='joined');
 if(!joined.data.spectator)throw new Error('A player joining mid-round was not placed into spectator mode.');
 late.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await new Promise(resolve=>setTimeout(resolve,180));
 const lateId=late.messages.find(m=>m.type==='welcome').data.id;
 const during=late.messages.filter(m=>m.type==='state').at(-1)?.data.players.find(p=>p.id===lateId);
 if(during?.alive||!during?.spectator)throw new Error('A late joiner entered an active round instead of spectating.');
 host.ws.close();
 await wait(()=>late.messages.some(m=>m.type==='state'&&m.data.phase==='waiting'),5000);
 late.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>late.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.solo===true),5000);
 await wait(()=>late.messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.some(p=>p.id===lateId&&p.alive)),14000);
 console.log('PASS: mid-round arrivals spectate without entering play, then can READY into the next solo round.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const c of clients)try{c.ws.close()}catch{}child.kill('SIGTERM')}

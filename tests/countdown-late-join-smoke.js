import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31994,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=16000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in countdown late-join test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const first=await connect('CountdownHost'),remaining=await connect('CountdownRemaining');
 first.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 remaining.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>first.messages.some(m=>m.type==='event'&&m.data.name==='countdown'),5000);
 const late=await connect('CountdownLateJoiner');
 if(!late.messages.find(m=>m.type==='joined').data.spectator)throw new Error('A countdown late-joiner was not marked as a spectator.');
 late.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await new Promise(resolve=>setTimeout(resolve,150));
 const lateId=late.messages.find(m=>m.type==='welcome').data.id;
 let latest=late.messages.filter(m=>m.type==='state').at(-1);
 if(latest?.data.players.find(p=>p.id===lateId)?.ready)throw new Error('A late-joiner was allowed to READY into a locked countdown.');
 first.ws.close();
 await wait(()=>remaining.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.solo===true&&m.data.players===1),3000);
 await wait(()=>{const state=remaining.messages.filter(m=>m.type==='state'&&m.data.phase==='playing').at(-1);return state&&state.data.players.some(p=>p.name==='CountdownRemaining'&&p.alive)&&state.data.players.some(p=>p.name==='CountdownLateJoiner'&&!p.alive&&p.spectator)},13000);
 console.log('PASS: countdown late-joiners cannot READY into a locked round; disconnecting one participant safely converts the remaining ready player to solo.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const c of clients)try{c.ws.close()}catch{}child.kill('SIGTERM')}

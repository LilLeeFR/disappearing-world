import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
const port=31995,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=6000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in countdown unready test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push(ws);ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const first=await connect('UnreadyPlayer'),second=await connect('ReadyPlayer');
 first.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));second.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>first.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.players===2));
 const initial=first.messages.filter(m=>m.type==='event'&&m.data.name==='countdown').at(-1).data;
 first.ws.send(JSON.stringify({type:'ready',data:{ready:false}}));
 await wait(()=>first.messages.some(m=>m.type==='event'&&m.data.name==='countdown-cancelled'));
 await wait(()=>first.messages.some(m=>m.type==='state'&&m.data.phase==='waiting'));
 const count=first.messages.filter(m=>m.type==='event'&&m.data.name==='countdown').length;
 await new Promise(resolve=>setTimeout(resolve,250));
 if(first.messages.filter(m=>m.type==='event'&&m.data.name==='countdown').length!==count)throw new Error('Countdown continued after a participant became unready.');
 first.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>first.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.endsAt>initial.endsAt));
 console.log('PASS: making a participant unready cancels the synchronized countdown; it restarts only after everyone is READY again.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

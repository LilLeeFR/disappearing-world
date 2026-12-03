import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
const port=31994,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=15000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in disconnect winner test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push(ws);ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const first=await connect('DisconnectingPlayer'),last=await connect('RemainingPlayer');
 first.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));last.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>last.messages.some(m=>m.type==='state'&&m.data.phase==='playing'),14000);
 first.ws.close();
 const result=await wait(()=>last.messages.find(m=>m.type==='result'),5000);
 if(result.data.winner!=='RemainingPlayer'||result.data.draw||result.data.solo)throw new Error('The last remaining multiplayer participant was not declared the winner.');
 console.log('PASS: a multiplayer round declares its last connected survivor the winner; it does not incorrectly switch into solo-survival mode.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

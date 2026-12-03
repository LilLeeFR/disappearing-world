import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31993,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=16000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in disconnect-winner test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const survivor=await connect('RemainingPlayer'),leaver=await connect('DisconnectedPlayer');
 survivor.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 leaver.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>survivor.messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.filter(p=>p.alive).length===2),13000);
 leaver.ws.close();
 const result=await wait(()=>survivor.messages.find(m=>m.type==='result'),3000);
 if(result.data.winner!=='RemainingPlayer'||result.data.draw||result.data.solo)throw new Error('The remaining player did not correctly win the multiplayer round after an opponent disconnected.');
 console.log('PASS: a remaining player is declared the multiplayer winner when the other participant disconnects mid-round.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const c of clients)try{c.ws.close()}catch{}child.kill('SIGTERM')}

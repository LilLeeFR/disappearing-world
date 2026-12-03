import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
const serverSource=await readFile(new URL('../server.js',import.meta.url),'utf8');
const itemMatch=serverSource.match(/const ITEM=\[(.*?)\];/s);
if(!itemMatch||itemMatch[1].match(/'[^']+'/g)?.length!==16||!serverSource.includes('p.inventory.splice(p.inventory.indexOf(item),1)'))throw new Error('Expected sixteen one-use item types with consumption on use.');

const wait=(fn,ms=14000,output=()=> '')=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{try{const v=fn();if(v)return resolve(v)}catch(e){return reject(e)}if(Date.now()-start>ms)return reject(new Error('Timed out. '+output()));setTimeout(poll,50)};poll()});
async function startServer(port){const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());await wait(()=>output.includes('listening on'),7000,()=>output);return{child,output:()=>output}}
async function connect(port,name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages}}
async function stop(server,clients){for(const c of clients)try{c.ws.close()}catch{}server.child.kill('SIGTERM')}

let server,clients=[];
try{
 server=await startServer(31987);
 for(let i=0;i<10;i++)clients.push(await connect(31987,'LoadTest'+i));
 const chatStarts=clients.map(c=>c.messages.length);clients[0].ws.send(JSON.stringify({type:'chat',data:{text:'hello all ten players'}}));
 await wait(()=>clients.every((c,i)=>c.messages.slice(chatStarts[i]).some(m=>m.type==='chat'&&m.data.name==='LoadTest0'&&m.data.text==='hello all ten players')),5000,server.output);
 clients[0].ws.send(JSON.stringify({type:'chat',data:{text:'rate limited follow-up'}}));await new Promise(resolve=>setTimeout(resolve,120));
 if(clients.some(c=>c.messages.some(m=>m.type==='chat'&&m.data.text==='rate limited follow-up')))throw new Error('Chat rate limit did not suppress an immediate follow-up.');
 for(const c of clients)c.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>clients[0].messages.some(m=>m.type==='state'&&m.data.phase==='countdown'&&m.data.players.filter(p=>p.joined).length===10),7000,server.output);
 const countdown=clients[0].messages.filter(m=>m.type==='state'&&m.data.phase==='countdown').at(-1);
 if(!countdown.data.players.filter(p=>p.joined).every(p=>p.ready))throw new Error('All ten players were not ready at countdown start');
 await wait(()=>clients[0].messages.some(m=>m.type==='state'&&m.data.phase==='playing'),12000,server.output);
 const before=clients[0].messages.filter(m=>m.type==='state').at(-1).data.players;
 for(let tick=0;tick<20;tick++){for(const c of clients)c.ws.send(JSON.stringify({type:'input',data:{x:1,z:0,yaw:0,pitch:0}}));await new Promise(resolve=>setTimeout(resolve,50))}
 await wait(()=>{const latest=clients[0].messages.filter(m=>m.type==='state'&&m.data.phase==='playing').at(-1);return latest&&latest.data.players.some(p=>{const old=before.find(q=>q.id===p.id);return old&&Math.abs(p.x-old.x)>.05})},4000,server.output);
 await stop(server,clients);server=null;clients=[];

 server=await startServer(31988);
 const solo=await connect(31988,'SoloTester');clients.push(solo);
 solo.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>solo.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.solo===true),5000,server.output);
 await wait(()=>solo.messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.filter(p=>p.joined&&p.alive).length===1),12000,server.output);
 const soloBefore=solo.messages.filter(m=>m.type==='state'&&m.data.phase==='playing').at(-1).data.players.find(p=>p.id===solo.messages.find(m=>m.type==='welcome').data.id);
 for(let tick=0;tick<10;tick++){solo.ws.send(JSON.stringify({type:'input',data:{x:1,z:0,yaw:0,pitch:0}}));await new Promise(resolve=>setTimeout(resolve,50))}
 await wait(()=>{const latest=solo.messages.filter(m=>m.type==='state'&&m.data.phase==='playing').at(-1),me=latest?.data.players.find(p=>p.id===soloBefore.id);return me&&Math.abs(me.x-soloBefore.x)>.05},4000,server.output);
 console.log('PASS: ten simultaneous WebSocket players joined, readied, started a round, and moved; solo player also started and moved in a solo round.');
}catch(error){console.error(error);process.exitCode=1}
finally{if(server)await stop(server,clients)}

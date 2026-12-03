import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
const port=31999,child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',DW_TEST_HOOKS:'1',PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=7000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in simultaneous draw test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push(ws);ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages}}
const player=(c,id)=>c.messages.filter(m=>m.type==='state').at(-1)?.data.players.find(p=>p.id===id);
function cellId(p){return Math.floor((p.z+54)/1.8)*60+Math.floor((p.x+54)/1.8)}
try{
 await wait(()=>output.includes('listening on'),5000);
 const a=await connect('DrawA'),b=await connect('DrawB');
 a.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));b.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>a.messages.some(m=>m.type==='state'&&m.data.phase==='playing'),14000);
 const aId=a.messages.find(m=>m.type==='welcome').data.id,bId=b.messages.find(m=>m.type==='welcome').data.id;
 a.ws.send(JSON.stringify({type:'test-reset'}));
 await wait(()=>a.messages.some(m=>m.type==='test-reset'));
 for(let level=1;level<=5;level++){
  await wait(()=>{const pa=player(a,aId),pb=player(a,bId);return pa?.alive&&pb?.alive&&pa.level===level&&pb.level===level&&pa.grounded&&pb.grounded});
  const pa=player(a,aId),pb=player(a,bId);
  const startA=a.messages.length,startB=b.messages.length;
  a.ws.send(JSON.stringify({type:'test-collapse-cell',data:{level,id:cellId(pa)}}));
  b.ws.send(JSON.stringify({type:'test-collapse-cell',data:{level,id:cellId(pb)}}));
  await wait(()=>a.messages.slice(startA).some(m=>m.type==='test-cell-collapsed')&&b.messages.slice(startB).some(m=>m.type==='test-cell-collapsed'));
  if(level<5)await wait(()=>player(a,aId)?.level===level+1&&player(a,bId)?.level===level+1);
 }
 const result=await wait(()=>a.messages.find(m=>m.type==='result'),7000);
 if(!result.data.draw||result.data.winner!==null||result.data.solo)throw new Error('Simultaneous final lava eliminations must produce a multiplayer draw.');
 console.log('PASS: both multiplayer survivors can descend through all five floors and simultaneous fifth-floor lava eliminations resolve as a draw.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

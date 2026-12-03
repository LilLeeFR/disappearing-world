import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31996;
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';
child.stdout.on('data',b=>output+=b.toString());
child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=15000)=>new Promise((resolve,reject)=>{
 const start=Date.now();
 const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in countdown late-join lock test. '+output));setTimeout(poll,40)};
 poll();
});
async function connect(name){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];
 clients.push(ws);
 ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});
 await once(ws,'open');
 ws.send(JSON.stringify({type:'join',data:{name}}));
 await wait(()=>messages.some(m=>m.type==='joined'));
 return {ws,messages,name};
}
try{
 await wait(()=>output.includes('listening on'),5000);
 const first=await connect('CountdownPlayerOne');
 const second=await connect('CountdownPlayerTwo');
 first.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 second.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>second.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.players===2),5000);
 const late=await connect('CountdownLateSpectator');
 if(!late.messages.find(m=>m.type==='joined').data.spectator)throw new Error('Late joiner was not marked as a spectator.');
 late.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await new Promise(resolve=>setTimeout(resolve,250));
 if(second.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.players===3))throw new Error('Late joiner expanded the locked countdown participant list.');
 const firstId=first.messages.find(m=>m.type==='welcome').data.id;
 const secondId=second.messages.find(m=>m.type==='welcome').data.id;
 const lateId=late.messages.find(m=>m.type==='welcome').data.id;
 await wait(()=>second.messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.some(p=>p.id===secondId&&p.alive)),13000);
 const finalState=second.messages.filter(m=>m.type==='state').at(-1).data;
 const latePlayer=finalState.players.find(p=>p.id===lateId);
 if(!finalState.players.find(p=>p.id===firstId)?.alive||!latePlayer||latePlayer.alive||!latePlayer.spectator)throw new Error('Countdown late-joiner was incorrectly admitted to the active round.');
 console.log('PASS: a player joining during countdown cannot READY into or expand the locked round; both original participants start and the late joiner remains a spectator.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

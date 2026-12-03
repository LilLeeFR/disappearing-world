import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
const port=31993,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=15000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in countdown disconnect test. '+output));setTimeout(poll,40)};poll()});
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push(ws);ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');ws.send(JSON.stringify({type:'join',data:{name}}));await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const first=await connect('FirstReady'),second=await connect('SecondReady');
 first.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 second.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>second.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.players===2),5000);
 const late=await connect('CountdownSpectator');
 if(!late.messages.find(m=>m.type==='joined').data.spectator)throw new Error('A countdown-time joiner must spectate the already-started countdown.');
 const lateId=late.messages.find(m=>m.type==='welcome').data.id;late.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));await new Promise(resolve=>setTimeout(resolve,140));
 const lateDuring=late.messages.filter(m=>m.type==='state').at(-1)?.data.players.find(p=>p.id===lateId);if(lateDuring?.ready||!lateDuring?.spectator)throw new Error('A late joiner must not READY into a countdown that is already locked.');
 const observer=await connect('DisconnectingSpectator'),countBeforeObserverLeaves=second.messages.filter(m=>m.type==='event'&&m.data.name==='countdown').length;
 observer.ws.close();await new Promise(resolve=>setTimeout(resolve,220));
 const countAfterObserverLeaves=second.messages.filter(m=>m.type==='event'&&m.data.name==='countdown').length;
 if(countAfterObserverLeaves!==countBeforeObserverLeaves)throw new Error('A spectator disconnect must not restart the active countdown.');
 const oldCountdown=second.messages.filter(m=>m.type==='event'&&m.data.name==='countdown').at(-1).data;
 first.ws.close();
 await wait(()=>second.messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.solo===true&&m.data.endsAt>oldCountdown.endsAt),5000);
 const secondId=second.messages.find(m=>m.type==='welcome').data.id;
 await wait(()=>second.messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.some(p=>p.id===secondId&&p.alive)));
 const latePlayer=late.messages.filter(m=>m.type==='state').at(-1).data.players.find(p=>p.id===lateId);
 if(latePlayer.alive||!latePlayer.spectator)throw new Error('A countdown-time spectator was incorrectly added to the restarted round.');
 console.log('PASS: disconnecting a READY participant restarts the countdown for remaining participants without admitting late joiners.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

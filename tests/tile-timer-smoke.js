import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'31989'},stdio:['ignore','pipe','pipe']});
let output='';
child.stdout.on('data',b=>output+=b.toString());
child.stderr.on('data',b=>output+=b.toString());
const clients=[];
const wait=(fn,ms=18000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out waiting for tile timing test. '+output));setTimeout(poll,25)};poll()});
try{
 await wait(()=>output.includes('listening on'),5000);
 const ws=new WebSocket('ws://127.0.0.1:31989/multiplayer'),messages=[];clients.push(ws);
 ws.on('message',b=>{try{messages.push({message:JSON.parse(b.toString()),receivedAt:Date.now()})}catch{}});
 await once(ws,'open');
 ws.send(JSON.stringify({type:'join',data:{name:'TileTimerTest'}}));
 await wait(()=>messages.some(x=>x.message.type==='joined'));
 ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>messages.some(x=>x.message.type==='event'&&x.message.data.name==='round-start'),13000);
 const crack=await wait(()=>messages.find(x=>x.message.type==='event'&&x.message.data.name==='cell-cracking'),2000);
 const playerId=messages.find(m=>m.message.type==='welcome')?.message.data.id;
 const crackCountBeforeJump=messages.filter(x=>x.message.type==='event'&&x.message.data.name==='cell-cracking').length;
 ws.send(JSON.stringify({type:'input',data:{x:0,z:0,yaw:0,pitch:0,jump:true}}));
 await new Promise(resolve=>setTimeout(resolve,260));
 const airborne=messages.filter(x=>x.message.type==='state').some(x=>{const p=x.message.data.players.find(p=>p.id===playerId);return p?.y>.15});
 if(!airborne)throw new Error('Jump input did not produce an airborne player state.');
 const crackCountWhileAirborne=messages.filter(x=>x.message.type==='event'&&x.message.data.name==='cell-cracking').length;
 if(crackCountWhileAirborne!==crackCountBeforeJump)throw new Error('A new tile activated while the player was airborne.');
 const id=crack.message.data.id,level=crack.message.data.level,started=crack.receivedAt,deadline=crack.message.data.collapseAt;
 if(!deadline||Math.abs((deadline-started)-4000)>100)throw new Error('Tile collapse deadline is not four seconds after activation.');
 for(let i=0;i<10;i++){ws.send(JSON.stringify({type:'input',data:{x:0,z:0,yaw:0,pitch:0}}));await new Promise(resolve=>setTimeout(resolve,180))}
 const repeated=messages.filter(x=>x.message.type==='event'&&x.message.data.name==='cell-cracking'&&x.message.data.id===id&&x.message.data.level===level);
 if(repeated.length!==1)throw new Error('Repeated contact restarted or duplicated the tile crack event.');
 const collapse=await wait(()=>messages.find(x=>x.message.type==='event'&&x.message.data.name==='cell-collapsed'&&x.message.data.id===id&&x.message.data.level===level),5500);
 const elapsed=collapse.receivedAt-started;
 if(elapsed<3900||elapsed>4250)throw new Error('Tile collapsed outside the four-second window: '+elapsed+'ms');
 console.log('PASS: player-triggered tile remains active for four seconds, then collapses; authoritative deadline is fixed at first activation.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const ws of clients)try{ws.close()}catch{}child.kill('SIGTERM')}

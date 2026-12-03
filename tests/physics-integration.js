import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31999,child=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',DW_TEST_HOOKS:'1',PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
let ws;const messages=[];
const wait=(fn,ms=6500)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Physics integration timeout: '+output));setTimeout(poll,40)};poll()});
const send=(type,data={})=>ws.send(JSON.stringify({type,data}));
const latest=()=>messages.filter(m=>m.type==='state').at(-1)?.data;
let inputTimer=null;
try{
 await wait(()=>output.includes('listening on'),5000);
 ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer');ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');send('join',{name:'PhysicsTester'});
 await wait(()=>messages.some(m=>m.type==='joined'));
 const id=messages.find(m=>m.type==='welcome').data.id;
 send('ready',{ready:true});
 await wait(()=>latest()?.phase==='playing'&&latest().players.some(p=>p.id===id&&p.alive),14000);
 const reset=async()=>{const start=messages.length;send('test-reset');await wait(()=>messages.slice(start).some(m=>m.type==='test-reset'));await wait(()=>latest()?.players.some(p=>p.id===id&&p.level===1&&p.alive))};
 const place=async(x,z)=>{const start=messages.length;send('test-place',{x,z,yaw:0});await wait(()=>messages.slice(start).some(m=>m.type==='test-place'))};
 const player=()=>latest()?.players.find(p=>p.id===id);

 await reset();await place(26,0);
 inputTimer=setInterval(()=>send('input',{x:1,z:0,yaw:0,jump:false,dash:false}),50);
 await new Promise(resolve=>setTimeout(resolve,1400));clearInterval(inputTimer);inputTimer=null;
 assert.ok(player().x<=28.8,'server must clamp movement inside the floor wall');
 assert.ok(player().x>27.5,'the player should be able to approach the boundary smoothly');
 console.log('PASS physics: repeated movement input is authoritatively clamped at the arena wall.');
 await reset();await place(0,0);
 const initial=messages.length;send('input',{x:1,z:0,yaw:0,jump:false,dash:false});
 await wait(()=>messages.slice(initial).some(m=>m.type==='state'&&player()?.x>0));
 const firstVelocity=player().vx;assert.ok(firstVelocity>0&&firstVelocity<7.5,'movement should accelerate from rest instead of instantly reaching full speed');
 await new Promise(resolve=>setTimeout(resolve,55));send('input',{x:1,z:0,yaw:0,jump:false,dash:false});
 await wait(()=>player()?.vx>firstVelocity);
 const cruisingVelocity=player().vx;send('input',{x:0,z:0,yaw:0,jump:false,dash:false});
 await wait(()=>Math.abs(player()?.vx||0)<cruisingVelocity);
 console.log('PASS physics: movement accelerates smoothly, builds speed with sustained input, and eases when input is released.');


 await reset();
 let start=messages.length;send('input',{x:1,z:0,yaw:0,jump:false,dash:true});
 await wait(()=>messages.slice(start).some(m=>m.type==='event'&&m.data.name==='dash'&&m.data.playerId===id));
 const firstDash=messages.slice(start).find(m=>m.type==='event'&&m.data.name==='dash'&&m.data.playerId===id);
 assert.ok(firstDash.data.readyAt-Date.now()>9500&&firstDash.data.readyAt-Date.now()<=10000,'dash cooldown must be ten seconds');
 await new Promise(resolve=>setTimeout(resolve,60));send('input',{x:1,z:0,yaw:0,jump:false,dash:true});
 await new Promise(resolve=>setTimeout(resolve,180));
 assert.equal(messages.filter(m=>m.type==='event'&&m.data.name==='dash'&&m.data.playerId===id).length,1,'a second dash must be rejected during cooldown');
 console.log('PASS physics: dash activates once and the authoritative cooldown is ten seconds.');

 await reset();start=messages.length;send('input',{x:0,z:0,yaw:0,jump:true,dash:false});
 await wait(()=>player()?.y>.15);
 await wait(()=>player()?.grounded===true&&Math.abs(player()?.y||0)<.15,2500);
 console.log('PASS physics: jump rises and returns to grounded state without a position snap.');

 await reset();start=messages.length;send('test-collapse-cell',{level:1,id:1830});
 await wait(()=>messages.slice(start).some(m=>m.type==='test-cell-collapsed'));
 await wait(()=>player()?.y<-.05||player()?.level===2);
 assert.ok(player().y<0||player().level===2,'a destroyed tile must allow the player to fall through');
 console.log('PASS physics: a player falls through a destroyed individual tile.');
}catch(error){console.error(error);process.exitCode=1}
finally{if(inputTimer)clearInterval(inputTimer);try{ws.close()}catch{}child.kill('SIGTERM')}

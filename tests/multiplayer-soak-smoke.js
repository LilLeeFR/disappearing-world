import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31998,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
const clients=[];let inputTimer=null;
const wait=(fn,ms=18000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out in ten-player soak test. '+output));setTimeout(poll,40)};poll()});
const send=(c,type,data={})=>c.ws.send(JSON.stringify({type,data}));
async function connect(name){const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer'),messages=[];clients.push({ws,messages,name});ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});await once(ws,'open');send({ws},'join',{name});await wait(()=>messages.some(m=>m.type==='joined'));return{ws,messages,name}}
try{
 await wait(()=>output.includes('listening on'),5000);
 const players=[];for(let i=0;i<10;i++)players.push(await connect('SoakPlayer'+i));
 const chatText='x'.repeat(260),chatStarts=players.map(p=>p.messages.length);
 send(players[0],'chat',{text:chatText});
 await wait(()=>players.every((p,i)=>p.messages.slice(chatStarts[i]).some(m=>m.type==='chat'&&m.data.name==='SoakPlayer0')));
 const delivered=players[1].messages.slice(chatStarts[1]).find(m=>m.type==='chat'&&m.data.name==='SoakPlayer0');
 assert.equal(delivered.data.text.length,240,'public chat must enforce its 240-character limit');
 const chatCount=players[1].messages.filter(m=>m.type==='chat'&&m.data.name==='SoakPlayer0').length;
 send(players[0],'chat',{text:'rate-limited message'});
 await new Promise(resolve=>setTimeout(resolve,120));
 assert.equal(players[1].messages.filter(m=>m.type==='chat'&&m.data.name==='SoakPlayer0').length,chatCount,'chat rate limiting must reject rapid repeats');
 await new Promise(resolve=>setTimeout(resolve,420));
 send(players[0],'chat',{text:'hello\nworld'});
 await wait(()=>players.every(p=>p.messages.some(m=>m.type==='chat'&&m.data.text==='helloworld')));

 for(const p of players)send(p,'ready',{ready:true});
 await wait(()=>players[0].messages.some(m=>m.type==='state'&&m.data.phase==='playing'&&m.data.players.filter(q=>q.alive).length===10),14000);
 const angles=players.map((_,i)=>i*Math.PI*2/10);
 inputTimer=setInterval(()=>players.forEach((p,i)=>send(p,'input',{x:Math.cos(angles[i]),z:Math.sin(angles[i]),yaw:angles[i],jump:false,dash:false})),50);
 await new Promise(resolve=>setTimeout(resolve,30000));
 clearInterval(inputTimer);inputTimer=null;
 for(const p of players){
  assert.equal(p.ws.readyState,WebSocket.OPEN,p.name+' must remain connected during the soak');
  const states=p.messages.filter(m=>m.type==='state');
  assert.ok(states.length>=400,p.name+' must receive sustained authoritative state snapshots');
  const latest=states.at(-1).data;
  assert.ok(['playing','results','waiting'].includes(latest.phase),'the authoritative round lifecycle must remain valid during the soak');
  assert.equal(latest.players.filter(q=>q.joined).length,10,'all ten real WebSocket clients must remain represented');
 }
 console.log('PASS: ten real WebSocket players sustained thirty seconds of 20 Hz input/state traffic; public chat broadcast, 240-character limit, newline sanitization, and rate limiting also passed.');
}catch(error){console.error(error);process.exitCode=1}
finally{if(inputTimer)clearInterval(inputTimer);for(const p of clients)try{p.ws.close()}catch{}child.kill('SIGTERM')}

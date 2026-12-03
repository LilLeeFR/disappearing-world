import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';

const port=31991,child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
const serverSource=await readFile(new URL('../server.js',import.meta.url),'utf8');
assert.ok(serverSource.includes("new WebSocketServer({server,path:'/multiplayer',maxPayload:4096,perMessageDeflate:false})"),'WebSocket transport must cap message size and disable per-message compression');
assert.ok((serverSource.match(/process\.env\.DW_TEST_HOOKS==='1'/g)||[]).length===5,'test-only gameplay controls must require an explicit test flag and remain disabled in production');
let output='';child.stdout.on('data',b=>output+=b.toString());child.stderr.on('data',b=>output+=b.toString());
let ws;const messages=[];
const wait=(fn,ms=14000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{const value=fn();if(value)return resolve(value);if(Date.now()-start>ms)return reject(new Error('Timed out during protocol validation. '+output));setTimeout(poll,40)};poll()});
try{
 await wait(()=>output.includes('listening on'),5000);
 ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer');
 ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});
 await once(ws,'open');
 for(const malformed of ['null','[]','"not-a-message"','{broken'])ws.send(malformed);
 ws.send(JSON.stringify({type:'join',data:{name:'ProtocolTester'}}));
 await wait(()=>messages.some(m=>m.type==='joined'));
 const id=messages.find(m=>m.type==='welcome').data.id;
 ws.send(JSON.stringify({type:'join',data:{name:'ChangedName'}}));
 await wait(()=>messages.some(m=>m.type==='state'&&m.data.players.some(p=>p.id===id&&p.name==='ProtocolTester')));
 ws.send(JSON.stringify({type:'ready',data:{ready:{truthy:true}}}));
 await new Promise(resolve=>setTimeout(resolve,250));
 if(messages.some(m=>m.type==='event'&&m.data.name==='countdown'))throw new Error('A non-boolean READY payload started the countdown.');
 ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.solo===true),5000);
 assert.ok(child.exitCode===null,'server must remain alive after malformed messages');
 console.log('PASS: malformed WebSocket payloads are ignored safely, duplicate JOIN cannot overwrite a session, and READY requires a real boolean.');
}catch(error){console.error(error);process.exitCode=1}
finally{try{ws?.close()}catch{}child.kill('SIGTERM')}

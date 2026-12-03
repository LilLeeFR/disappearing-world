import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {once} from 'node:events';

const port=31987;
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
let output='';
child.stdout.on('data',b=>output+=b.toString());
child.stderr.on('data',b=>output+=b.toString());
const wait=(fn,ms=7000)=>new Promise((resolve,reject)=>{const start=Date.now();const poll=()=>{try{const v=fn();if(v)return resolve(v)}catch(e){return reject(e)}if(Date.now()-start>ms)return reject(new Error('Timed out. '+output));setTimeout(poll,50)};poll()});
const clients=[];
try{
 await wait(()=>output.includes('listening on'));
 for(let i=0;i<10;i++){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/multiplayer');
  const messages=[];
  ws.on('message',b=>{try{messages.push(JSON.parse(b.toString()))}catch{}});
  await once(ws,'open');
  ws.send(JSON.stringify({type:'join',data:{name:'LoadTest'+i}}));
  await wait(()=>messages.some(m=>m.type==='joined'));
  clients.push({ws,messages});
 }
 for(const c of clients)c.ws.send(JSON.stringify({type:'ready',data:{ready:true}}));
 await wait(()=>clients[0].messages.some(m=>m.type==='state'&&m.data.phase==='countdown'&&m.data.players.filter(p=>p.joined).length===10));
 const allReady=clients[0].messages.filter(m=>m.type==='state').at(-1).data.players.filter(p=>p.joined).every(p=>p.ready);
 if(!allReady)throw new Error('Not all ten connected players were ready at countdown start');
 for(let i=1;i<clients.length;i++)clients[i].ws.close();
 await wait(()=>clients[0].messages.some(m=>m.type==='event'&&m.data.name==='countdown'&&m.data.solo===true));
 console.log('PASS: 10 real WebSocket clients joined and readied; remaining player returned to a solo countdown.');
}catch(error){console.error(error);process.exitCode=1}
finally{for(const c of clients)try{c.ws.close()}catch{};child.kill('SIGTERM')}

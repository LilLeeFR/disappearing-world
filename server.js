import express from 'express';
import http from 'node:http';
import {WebSocketServer} from 'ws';
import {randomUUID} from 'node:crypto';

const app=express(),server=http.createServer(app),wss=new WebSocketServer({server,path:'/multiplayer'});
const PORT=process.env.PORT||3000,TIMES=[150,120,90,60,30],RADII=[30,25,20,15,10];
const ITEM=['Explosion Bomb','Freeze Bomb','Shockwave Bomb','Smoke Bomb','Trap Bomb','Shield Bomb','Teleport Bomb'];
const players=new Map(),chat=[];let participants=new Set(),round=1,phase='waiting',endsAt=0,last=Date.now(),nextPartial=Date.now()+30000,partial=null;
const floors=TIMES.map((seconds,i)=>({level:i+1,seconds,startedAt:0,collapseAt:0,status:'intact',rewarded:false,cells:Array.from({length:1600},(_,id)=>({id,status:'intact',warningAt:0}))})),effects=[];
app.use(express.static('public'));app.get('/health',(_,r)=>r.json({ok:true,players:players.size,phase,round}));
const send=(p,type,data)=>{if(p.ws.readyState===1)p.ws.send(JSON.stringify({type,data}))};
const broadcast=(type,data)=>players.forEach(p=>send(p,type,data));
const clean=p=>{const {ws,...v}=p;return v},alive=level=>[...players.values()].filter(p=>p.alive&&(!level||p.level===level));
const floor=n=>floors[n-1],TILE=1.5,GRID=40,ORIGIN=-30,cell=(x,z)=>{const gx=Math.floor((x-ORIGIN)/TILE),gz=Math.floor((z-ORIGIN)/TILE);return gx<0||gz<0||gx>=GRID||gz>=GRID?-1:gz*GRID+gx},cellCenter=id=>({x:ORIGIN+(id%GRID+.5)*TILE,z:ORIGIN+(Math.floor(id/GRID)+.5)*TILE});
const hole=(n,x,z)=>{const id=cell(x,z);return floor(n).status==='collapsed'||id<0||Math.hypot(x,z)>RADII[n-1]-.1||floor(n).cells[id]?.status==='collapsed'};
const event=(name,data={})=>broadcast('event',{name,...data});
function startFloor(n){const f=floor(n);if(!f.startedAt){f.startedAt=Date.now();f.collapseAt=f.startedAt+f.seconds*1000;event('floor-start',{level:n})}}
function safe(n){for(let i=0;i<60;i++){const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*(RADII[n-1]-2),x=Math.cos(a)*r,z=Math.sin(a)*r;if(!hole(n,x,z))return{x,z}}return{x:0,z:0}}
function crack(n,id,delay=1000){const c=floor(n).cells[id],q=cellCenter(id);if(!c||c.status!=='intact'||Math.hypot(q.x,q.z)>RADII[n-1]-.12)return;c.status='cracking';c.warningAt=Date.now()+delay;event('cell-cracking',{level:n,id})}
function reset(){for(const f of floors){f.startedAt=f.collapseAt=0;f.status='intact';f.rewarded=false;for(const c of f.cells){c.status='intact';c.warningAt=0}}effects.length=0;partial=null;nextPartial=Date.now()+30000+Math.random()*25000}
function begin(){const joined=[...players.values()].filter(p=>p.joined);if(!joined.length||joined.some(p=>!p.ready)){phase='waiting';return}phase='countdown';endsAt=Date.now()+10000;participants=new Set(joined.map(p=>p.id));reset();for(const p of players.values()){if(participants.has(p.id))Object.assign(p,{alive:false,spectator:false,level:1,x:(Math.random()-.5)*8,z:(Math.random()-.5)*8,y:0,vy:0,grounded:true,vx:0,vz:0,inventory:[],selected:0,frozenUntil:0,shieldUntil:0,dashReadyAt:0,reason:null});else Object.assign(p,{alive:false,spectator:true})}event('countdown',{endsAt,players:participants.size,solo:participants.size===1})}
function eliminate(p,reason){if(!p.alive)return;p.alive=false;p.spectator=true;p.reason=reason;p.vx=p.vz=0;event('elimination',{playerId:p.id,reason})}
function explosion(n,x,z,type){const now=Date.now();for(const p of alive(n)){const d=Math.hypot(p.x-x,p.z-z);if(d<6&&p.shieldUntil<now){if(type==='Freeze Bomb')p.frozenUntil=now+3000;if(type==='Shockwave Bomb'){const dx=p.x-x,dz=p.z-z,l=Math.max(.1,Math.hypot(dx,dz));p.x+=dx/l*3;p.z+=dz/l*3;const max=RADII[n-1]-1.4,dist=Math.hypot(p.x,p.z);if(dist>max){p.x*=max/dist;p.z*=max/dist}}}}
if(type==='Explosion Bomb')for(let id=0;id<1600;id++){const q=cellCenter(id);if(Math.hypot(q.x-x,q.z-z)<6&&Math.hypot(q.x,q.z)<RADII[n-1]-.1)crack(n,id,250)}
effects.push({id:randomUUID(),type,x,z,level:n,until:now+3500});event('bomb-explosion',{level:n,x,z,item:type})}
function useItem(p){const item=p.inventory[p.selected]||p.inventory[0];if(!item)return;const n=p.level,now=Date.now();if(item==='Shield Bomb'){p.shieldUntil=now+5000;effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+5000})}
else if(item==='Teleport Bomb'){const s=safe(n);p.x=s.x;p.z=s.z}
else if(item==='Trap Bomb')effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,owner:p.id,until:now+30000});
else if(item==='Smoke Bomb')effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+6500});
else if(['Explosion Bomb','Freeze Bomb','Shockwave Bomb'].includes(item)){const x=p.x+Math.sin(p.yaw)*3,z=p.z-Math.cos(p.yaw)*3;effects.push({id:randomUUID(),type:'thrown-'+item,x,z,level:n,until:now+3000});setTimeout(()=>explosion(n,x,z,item),3000)}
else return;p.inventory.splice(p.inventory.indexOf(item),1);p.selected=Math.min(p.selected,Math.max(0,p.inventory.length-1));event('item-used',{playerId:p.id,item})}
function collapse(f){if(f.status!=='intact')return;f.status='collapsing';event('floor-warning',{level:f.level});for(const c of f.cells)crack(f.level,c.id,1800);setTimeout(()=>{f.status='collapsed';for(const c of f.cells)c.status='collapsed';for(const p of alive(f.level)){if(f.level===5)eliminate(p,'lava');else{p.level++;const s=safe(p.level);p.x=s.x;p.z=s.z;p.y=p.vy=0;p.grounded=true;startFloor(p.level)}}event('floor-collapsed',{level:f.level})},1900)}
function snapshot(){const now=Date.now();return{round,phase,endsAt,players:[...players.values()].map(clean),floors:floors.map(f=>({level:f.level,seconds:f.seconds,started:!!f.startedAt,remaining:f.startedAt?Math.max(0,(f.collapseAt-now)/1000):f.seconds,status:f.status,cells:f.cells.filter(c=>c.status!=='intact').map(c=>({id:c.id,status:c.status}))})),effects:effects.filter(e=>e.until>now),partial}}
function tick(){const now=Date.now(),dt=Math.min(.1,(now-last)/1000);last=now;for(let i=effects.length-1;i>=0;i--)if(effects[i].until<=now)effects.splice(i,1);
if(phase==='countdown'&&now>=endsAt){phase='playing';endsAt=0;for(const id of participants){const p=players.get(id);if(p){p.alive=true;p.spectator=false;startFloor(p.level)}}event('round-start',{round,solo:participants.size===1})}
if(phase==='playing'){for(const f of floors){if(f.startedAt&&f.status==='intact'&&now>=f.collapseAt)collapse(f);for(const c of f.cells)if(c.status==='cracking'&&now>=c.warningAt){c.status='collapsed';event('cell-collapsed',{level:f.level,id:c.id})}}
if(now>nextPartial){const opts=floors.filter(f=>f.startedAt&&f.status==='intact');if(opts.length){const f=opts[Math.floor(Math.random()*opts.length)],id=Math.floor(Math.random()*1600);partial={level:f.level,id,at:now+2500};event('partial-warning',{level:f.level,id});setTimeout(()=>{crack(f.level,id,900);partial=null},2500)}nextPartial=now+30000+Math.random()*35000}
for(const p of alive()){if(p.vy!==0||p.y>0){p.vy-=22*dt;p.y+=p.vy*dt;if(p.y<=0&&!hole(p.level,p.x,p.z)){p.y=p.vy=0;p.grounded=true}}
const max=RADII[p.level-1]-1.3,d=Math.hypot(p.x,p.z);if(d>max){p.x*=max/d;p.z*=max/d;p.vx=p.vz=0}
if(hole(p.level,p.x,p.z)){if(p.grounded){p.vy=-2;p.grounded=false}if(p.y< -5){if(p.level===5)eliminate(p,'lava');else{p.level++;const s=safe(p.level);p.x=s.x;p.z=s.z;p.y=p.vy=0;p.grounded=true;startFloor(p.level);event('player-fell',{playerId:p.id,level:p.level})}}}
const f=floor(p.level),id=cell(p.x,p.z);if(!f.startedAt)startFloor(p.level);if(f.cells[id]?.status==='intact')crack(p.level,id);
for(const trap of [...effects])if(trap.type==='Trap Bomb'&&trap.level===p.level&&trap.owner!==p.id&&Math.hypot(trap.x-p.x,trap.z-p.z)<1){effects.splice(effects.indexOf(trap),1);explosion(p.level,trap.x,trap.z,'Explosion Bomb');break}}
for(let n=1;n<=5;n++){const contenders=alive(n);if(contenders.length===1&&!floor(n).rewarded){floor(n).rewarded=true;const p=contenders[0],item=ITEM[Math.floor(Math.random()*ITEM.length)];p.inventory.push(item);event('item-award',{playerId:p.id,item,level:n})}}
const living=alive();if((participants.size===1&&living.length===0)||(participants.size>=2&&living.length<=1)){phase='results';endsAt=now+10000;broadcast('result',{winner:living[0]?.name||null,draw:living.length===0,endsAt})}}
else if(phase==='results'&&now>=endsAt){round++;phase='waiting';endsAt=0;participants.clear();for(const p of players.values()){p.ready=false;p.alive=false;p.spectator=!!p.joined}event('ready-room',{round})}broadcast('state',snapshot())}
setInterval(tick,50);
wss.on('connection',ws=>{const id=randomUUID(),p={id,ws,name:'Player',joined:false,ready:false,x:0,z:0,y:0,vy:0,vx:0,vz:0,yaw:0,pitch:0,level:1,alive:false,spectator:true,grounded:true,inventory:[],selected:0,frozenUntil:0,shieldUntil:0,dashReadyAt:0,lastInput:0,lastMoveAt:0,lastChat:0,lastItem:0};players.set(id,p);send(p,'welcome',{id,round,phase,chat,players:[...players.values()].map(clean)});
ws.on('message',raw=>{if(raw.length>4096)return;let m;try{m=JSON.parse(raw)}catch{return}const d=m.data||{},now=Date.now();
if(m.type==='join'){p.name=String(d.name||'Player').replaceAll('<','').replaceAll('>','').trim().slice(0,18)||'Player';p.joined=true;p.ready=false;p.spectator=phase!=='waiting';p.alive=false;if(phase==='waiting'){const s=safe(1);p.x=s.x;p.z=s.z}send(p,'joined',{spectator:p.spectator,phase,readyRequired:true})}
if(m.type==='ready'&&p.joined&&(phase==='waiting'||phase==='countdown')){p.ready=!!d.ready;if(phase==='countdown'&&!p.ready){phase='waiting';endsAt=0;event('countdown-cancelled')}const joined=[...players.values()].filter(v=>v.joined);if(phase==='waiting'&&joined.length&&joined.every(v=>v.ready))begin();}
if(m.type==='input'&&p.alive&&now-p.lastInput>=25){p.lastInput=now;if(now<p.frozenUntil)return;const x=Math.max(-1,Math.min(1,Number(d.x)||0)),z=Math.max(-1,Math.min(1,Number(d.z)||0));p.yaw=Number.isFinite(d.yaw)?d.yaw:p.yaw;p.pitch=Math.max(-1.2,Math.min(1.2,Number(d.pitch)||0));const dt=Math.min(.08,Math.max(.025,(now-(p.lastMoveAt||now-45))/1000));p.lastMoveAt=now;p.vx=x*7.5;p.vz=z*7.5;p.x+=p.vx*dt;p.z+=p.vz*dt;if(d.jump&&p.grounded){p.vy=8.5;p.grounded=false}if(d.dash&&now>=p.dashReadyAt){const l=Math.max(.01,Math.hypot(x,z));p.vx=x/l*22;p.vz=z/l*22;p.x+=p.vx*.18;p.z+=p.vz*.18;p.dashReadyAt=now+10000;event('dash',{playerId:id,readyAt:p.dashReadyAt})}}
if(m.type==='select-item')p.selected=Math.max(0,Math.min(p.inventory.length-1,Math.floor(Number(d.index)||0)));
if(m.type==='use-item'&&p.alive&&now-p.lastItem>250){p.lastItem=now;useItem(p)}
if(m.type==='chat'){const text=String(d.text||'').split('').filter(c=>c.charCodeAt(0)>=32).join('').trim().slice(0,240);if(text&&now-p.lastChat>450){p.lastChat=now;const msg={name:p.name,text,at:now};chat.push(msg);if(chat.length>60)chat.shift();broadcast('chat',msg)}}
if(m.type==='spectate'&&!p.alive){const t=players.get(String(d.targetId));if(t?.alive)p.spectateTarget=t.id}}
);
ws.on('close',()=>{players.delete(id);participants.delete(id);if(phase==='countdown'){const joined=[...players.values()].filter(v=>v.joined);if(joined.length&&joined.every(v=>v.ready))begin();else if(!joined.length){phase='waiting';endsAt=0}}if(phase==='playing'&&((participants.size===1&&alive().length===0)||(participants.size>=2&&alive().length<=1))){const a=alive();phase='results';endsAt=Date.now()+10000;broadcast('result',{winner:a[0]?.name||null,draw:a.length===0,endsAt})}})});
server.listen(PORT,'0.0.0.0',()=>console.log('Disappearing World listening on '+PORT));

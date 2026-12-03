import express from 'express';
import http from 'node:http';
import {WebSocketServer} from 'ws';
import {randomUUID} from 'node:crypto';
import {findSafeSpawn,findNextSafeSpawn,isSafeLanding} from './lib/arena.js';

const app=express(),server=http.createServer(app),wss=new WebSocketServer({server,path:'/multiplayer',maxPayload:4096,perMessageDeflate:false});
const PORT=process.env.PORT||3000,TIMES=[150,120,90,60,30],RADII=[30,29,28,27,30];
const ITEM=['Explosion Bomb','Freeze Bomb','Shockwave Bomb','Smoke Bomb','Trap Bomb','Shield Bomb','Teleport Bomb','Grapple Bomb','Decoy Bomb','Repair Bomb','Gravity Bomb','Magnet Bomb','Speed Bomb','Flash Bomb','Slow Bomb','Forcefield Bomb'];
const players=new Map(),chat=[];let participants=new Set(),round=1,phase='waiting',endsAt=0,last=Date.now(),nextPartial=Date.now()+30000,nextHazard=Date.now()+45000,partial=null,finishPendingAt=0,roundSolo=false;
const floors=TIMES.map((seconds,i)=>({level:i+1,seconds,startedAt:0,collapseAt:0,status:'intact',rewarded:false,cells:Array.from({length:3600},(_,id)=>({id,status:'intact',warningAt:0}))})),effects=[];
app.use(express.static('public'));app.get('/health',(_,r)=>r.json({ok:true,players:players.size,phase,round}));
const send=(p,type,data)=>{if(p.ws.readyState===1)p.ws.send(JSON.stringify({type,data}))};
const broadcast=(type,data)=>players.forEach(p=>send(p,type,data));
const clean=p=>{const {ws,...v}=p;return v},alive=level=>[...players.values()].filter(p=>p.alive&&(!level||p.level===level));
const floor=n=>floors[n-1],TILE=1.0,GRID=60,ORIGIN=-30,cell=(x,z)=>{const gx=Math.floor((x-ORIGIN)/TILE),gz=Math.floor((z-ORIGIN)/TILE);return gx<0||gz<0||gx>=GRID||gz>=GRID?-1:gz*GRID+gx},cellCenter=id=>({x:ORIGIN+(id%GRID+.5)*TILE,z:ORIGIN+(Math.floor(id/GRID)+.5)*TILE});
const hole=(n,x,z)=>{const id=cell(x,z);return floor(n).status==='collapsed'||id<0||Math.hypot(x,z)>RADII[n-1]-.1||floor(n).cells[id]?.status==='collapsed'};
const event=(name,data={})=>broadcast('event',{name,...data});
const fieldProtects=(p,n,now)=>effects.some(e=>e.type==='Forcefield Bomb'&&e.level===n&&e.until>now&&Math.hypot(e.x-p.x,e.z-p.z)<=3.5);
const protectedFromItems=(p,n,now)=>p.shieldUntil>now||p.forcefieldUntil>now||fieldProtects(p,n,now);
function startFloor(n){const f=floor(n);if(!f.startedAt){f.startedAt=Date.now();f.collapseAt=f.startedAt+f.seconds*1000;event('floor-start',{level:n})}}
function safe(n){const f=floor(n);return findSafeSpawn({cells:f.cells,radius:RADII[n-1],floorStatus:f.status})}
function randomTile(n){const f=floor(n);for(let i=0;i<200;i++){const id=Math.floor(Math.random()*3600),q=cellCenter(id);if(f.cells[id]?.status==='intact'&&Math.hypot(q.x,q.z)<RADII[n-1]-.12)return id}for(const c of f.cells){const q=cellCenter(c.id);if(c.status==='intact'&&Math.hypot(q.x,q.z)<RADII[n-1]-.12)return c.id}return -1}
function crack(n,id,delay=4000){const c=floor(n).cells[id],q=cellCenter(id);if(!c||c.status!=='intact'||Math.hypot(q.x,q.z)>RADII[n-1]-.12)return;c.status='cracking';c.warningAt=Date.now()+delay;event('cell-cracking',{level:n,id,collapseAt:c.warningAt})}
function reset(){finishPendingAt=0;for(const f of floors){f.startedAt=f.collapseAt=0;f.status='intact';f.rewarded=false;for(const c of f.cells){c.status='intact';c.warningAt=0}}effects.length=0;partial=null;nextPartial=Date.now()+30000+Math.random()*25000;nextHazard=Date.now()+45000+Math.random()*15000}
function begin(){const joined=[...players.values()].filter(p=>p.joined);if(!joined.length||joined.some(p=>!p.ready)){phase='waiting';return}phase='countdown';endsAt=Date.now()+10000;participants=new Set(joined.map(p=>p.id));roundSolo=participants.size===1;finishPendingAt=0;reset();for(const p of players.values()){if(participants.has(p.id))Object.assign(p,{alive:false,spectator:false,level:1,x:(Math.random()-.5)*8,z:(Math.random()-.5)*8,y:0,vy:0,grounded:true,vx:0,vz:0,inventory:[],selected:0,frozenUntil:0,shieldUntil:0,forcefieldUntil:0,dashReadyAt:0,speedUntil:0,slowUntil:0,gravityUntil:0,blindUntil:0,forcefieldUntil:0,reason:null});else Object.assign(p,{alive:false,spectator:true})}event('countdown',{endsAt,players:participants.size,solo:roundSolo})}
function eliminate(p,reason){if(!p.alive)return;p.alive=false;p.spectator=true;p.reason=reason;p.vx=p.vz=0;event('elimination',{playerId:p.id,reason})}
function descend(p,fromLevel){const destination=findNextSafeSpawn({floors,radii:RADII,startLevel:fromLevel});if(!destination){eliminate(p,'lava');return false}p.level=destination.level;p.x=destination.x;p.z=destination.z;p.y=p.vy=0;p.grounded=true;startFloor(p.level);event('player-fell',{playerId:p.id,level:p.level,skipped:p.level-fromLevel-1});return true}
function explosion(n,x,z,type){const now=Date.now();for(const p of alive(n)){const d=Math.hypot(p.x-x,p.z-z);if(d<6&&!protectedFromItems(p,n,now)){if(type==='Freeze Bomb')p.frozenUntil=now+3000;if(type==='Shockwave Bomb'){const dx=p.x-x,dz=p.z-z,l=Math.max(.1,Math.hypot(dx,dz));p.x+=dx/l*3;p.z+=dz/l*3;const max=RADII[n-1]-1.4,dist=Math.hypot(p.x,p.z);if(dist>max){p.x*=max/dist;p.z*=max/dist}}}}
if(type==='Explosion Bomb')for(let id=0;id<3600;id++){const q=cellCenter(id);if(Math.hypot(q.x-x,q.z-z)<6&&Math.hypot(q.x,q.z)<RADII[n-1]-.1)crack(n,id,250)}
effects.push({id:randomUUID(),type,x,z,level:n,until:now+3500});event('bomb-explosion',{level:n,x,z,item:type})}
function useItem(p){const item=p.inventory[p.selected]||p.inventory[0];if(!item)return;const n=p.level,now=Date.now();if(item==='Shield Bomb'){p.shieldUntil=now+5000;effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+5000})}else if(item==='Forcefield Bomb'){effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,owner:p.id,until:now+5000})}
else if(item==='Teleport Bomb'){const s=safe(n);if(!s)return;p.x=s.x;p.z=s.z}
else if(item==='Trap Bomb')effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,owner:p.id,until:now+30000});
else if(item==='Smoke Bomb')effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+6500});
else if(item==='Grapple Bomb'){let tx=p.x-Math.sin(p.yaw)*8,tz=p.z-Math.cos(p.yaw)*8;const max=RADII[n-1]-2,d=Math.hypot(tx,tz);if(d>max){tx*=max/d;tz*=max/d}if(!isSafeLanding({x:tx,z:tz,cells:floor(n).cells,radius:RADII[n-1],floorStatus:floor(n).status})){const s=safe(n);if(!s)return;tx=s.x;tz=s.z}p.x=tx;p.z=tz;effects.push({id:randomUUID(),type:item,x:tx,z:tz,level:n,until:now+1200})}
else if(item==='Decoy Bomb')effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,owner:p.id,name:p.name,until:now+7000});
else if(item==='Repair Bomb'){for(let id=0;id<3600;id++){const q=cellCenter(id),c=floor(n).cells[id];if(c?.status==='collapsed'&&Math.hypot(q.x-p.x,q.z-p.z)<4.5&&Math.hypot(q.x,q.z)<RADII[n-1]-.12){c.status='repairing';c.warningAt=now+6500;event('cell-repaired',{level:n,id})}}}
else if(item==='Gravity Bomb'){for(const target of alive(n))if(!protectedFromItems(target,n,now)&&Math.hypot(target.x-p.x,target.z-p.z)<8)target.gravityUntil=now+5000;effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+5000})}
else if(item==='Magnet Bomb'){for(const target of alive(n)){const dx=p.x-target.x,dz=p.z-target.z,d=Math.hypot(dx,dz);if(target.id!==p.id&&!protectedFromItems(target,n,now)&&d<9&&d>.1){target.x+=dx/d*3;target.z+=dz/d*3;const edge=RADII[n-1]-1.4,dist=Math.hypot(target.x,target.z);if(dist>edge){target.x*=edge/dist;target.z*=edge/dist}}}effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+1800})}
else if(item==='Speed Bomb'){p.speedUntil=now+5500;effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+5500})}
else if(item==='Flash Bomb'||item==='Slow Bomb'){for(const target of alive(n))if(target.id!==p.id&&Math.hypot(target.x-p.x,target.z-p.z)<8&&!protectedFromItems(target,n,now)){if(item==='Flash Bomb')target.blindUntil=now+1800;else target.slowUntil=now+3500}effects.push({id:randomUUID(),type:item,x:p.x,z:p.z,level:n,until:now+1800})}
else if(['Explosion Bomb','Freeze Bomb','Shockwave Bomb'].includes(item)){const x=p.x-Math.sin(p.yaw)*3,z=p.z-Math.cos(p.yaw)*3;effects.push({id:randomUUID(),type:'thrown-'+item,x,z,level:n,until:now+3000});const activeRound=round;setTimeout(()=>{if(round===activeRound&&phase==='playing')explosion(n,x,z,item)},3000)}
else return;p.inventory.splice(p.inventory.indexOf(item),1);p.selected=Math.min(p.selected,Math.max(0,p.inventory.length-1));event('item-used',{playerId:p.id,item})}
function collapse(f){if(f.status!=='intact')return;const activeRound=round;f.status='collapsing';event('floor-warning',{level:f.level});setTimeout(()=>{if(round!==activeRound||phase!=='playing')return;f.status='collapsed';for(const c of f.cells){const q=cellCenter(c.id);if(Math.hypot(q.x,q.z)<RADII[f.level-1]-.12)c.status='collapsed'}for(const p of alive(f.level)){descend(p,f.level)}event('floor-collapsed',{level:f.level})},1900)}
function snapshot(includeCells=false){const now=Date.now();return{round,phase,endsAt,players:[...players.values()].map(clean),floors:floors.map(f=>({level:f.level,seconds:f.seconds,started:!!f.startedAt,remaining:f.startedAt?Math.max(0,(f.collapseAt-now)/1000):f.seconds,status:f.status,cells:includeCells?f.cells.filter(c=>c.status!=='intact').map(c=>({id:c.id,status:c.status})):[]})),effects:effects.filter(e=>e.until>now),partial}}
function tick(){const now=Date.now(),dt=Math.min(.1,(now-last)/1000);last=now;for(let i=effects.length-1;i>=0;i--)if(effects[i].until<=now)effects.splice(i,1);
if(phase==='countdown'&&now>=endsAt){phase='playing';endsAt=0;for(const id of participants){const p=players.get(id);if(p){p.alive=true;p.spectator=false;startFloor(p.level)}}event('round-start',{round,solo:roundSolo})}
if(phase==='playing'){for(const f of floors){if(f.startedAt&&f.status==='intact'&&now>=f.collapseAt)collapse(f);for(const c of f.cells){if(c.status==='cracking'&&now>=c.warningAt){c.status='collapsed';event('cell-collapsed',{level:f.level,id:c.id})}else if(c.status==='repairing'&&now>=c.warningAt){c.status='collapsed';event('cell-collapsed',{level:f.level,id:c.id})}}}
if(now>nextPartial){const opts=floors.filter(f=>f.startedAt&&f.status==='intact'&&alive(f.level).length>0);if(opts.length){const f=opts[Math.floor(Math.random()*opts.length)],id=randomTile(f.level);if(id>=0){partial={level:f.level,id,at:now+2500};event('partial-warning',{level:f.level,id});const activeRound=round;setTimeout(()=>{if(round===activeRound&&phase==='playing'){crack(f.level,id,4000);partial=null}},2500)}}nextPartial=now+30000+Math.random()*35000}
if(now>nextHazard){const opts=floors.filter(f=>f.startedAt&&f.status==='intact'&&alive(f.level).length>0);if(opts.length){const f=opts[Math.floor(Math.random()*opts.length)],available=f.cells.filter(c=>c.status==='intact'&&Math.hypot(cellCenter(c.id).x,cellCenter(c.id).z)<RADII[f.level-1]-.12);if(available.length){const c=available[Math.floor(Math.random()*available.length)],q=cellCenter(c.id),activeAt=now+2500;effects.push({id:randomUUID(),type:'Steam Vent',x:q.x,z:q.z,level:f.level,activeAt,until:now+7000,triggered:false});event('hazard-warning',{level:f.level,id:c.id,activeAt})}}nextHazard=now+45000+Math.random()*30000}
for(const e of effects)if(e.type==='Steam Vent'&&!e.triggered&&now>=e.activeAt){e.triggered=true;for(const p of alive(e.level))if(Math.hypot(p.x-e.x,p.z-e.z)<2.5){p.slowUntil=now+1800;p.vy=Math.max(p.vy,4.2);p.grounded=false;event('hazard-hit',{playerId:p.id,level:e.level,type:'steam'})}}
for(const p of alive()){if(p.vy!==0||p.y>0){p.vy-=(p.gravityUntil>now?8:22)*dt;p.y+=p.vy*dt;if(p.y<=0&&!hole(p.level,p.x,p.z)){p.y=p.vy=0;p.grounded=true}}
const max=RADII[p.level-1]-1.3,d=Math.hypot(p.x,p.z);if(d>max){p.x*=max/d;p.z*=max/d;p.vx=p.vz=0}
if(hole(p.level,p.x,p.z)){if(p.grounded){p.vy=-2;p.grounded=false}if(p.y< -5){if(p.level===5)eliminate(p,'lava');else descend(p,p.level)}}
const f=floor(p.level),id=cell(p.x,p.z);if(!f.startedAt)startFloor(p.level);if(p.grounded&&p.y<=.08&&f.cells[id]?.status==='intact')crack(p.level,id);
for(const trap of [...effects])if(trap.type==='Trap Bomb'&&trap.level===p.level&&trap.owner!==p.id&&Math.hypot(trap.x-p.x,trap.z-p.z)<1){effects.splice(effects.indexOf(trap),1);explosion(p.level,trap.x,trap.z,'Explosion Bomb');break}}
for(let n=1;n<=5;n++){const contenders=alive(n);if(contenders.length===1&&!floor(n).rewarded){floor(n).rewarded=true;const p=contenders[0],item=ITEM[Math.floor(Math.random()*ITEM.length)];p.inventory.push(item);if(p.selected<0)p.selected=0;event('item-award',{playerId:p.id,item,level:n})}}
const living=alive();if(participants.size===0){phase='waiting';finishPendingAt=0}else if((roundSolo&&living.length===0)||(!roundSolo&&living.length<=1)){if(!finishPendingAt)finishPendingAt=now+250;if(now>=finishPendingAt){phase='results';endsAt=now+10000;finishPendingAt=0;broadcast('result',{winner:living[0]?.name||null,draw:living.length===0,endsAt,solo:roundSolo})}}else finishPendingAt=0}
else if(phase==='results'&&now>=endsAt){round++;phase='waiting';endsAt=0;finishPendingAt=0;participants.clear();for(const p of players.values()){p.ready=false;p.alive=false;p.spectator=!!p.joined}event('ready-room',{round})}broadcast('state',snapshot())}
setInterval(tick,50);
wss.on('connection',ws=>{const id=randomUUID(),p={id,ws,name:'Player',joined:false,ready:false,x:0,z:0,y:0,vy:0,vx:0,vz:0,yaw:0,pitch:0,level:1,alive:false,spectator:true,grounded:true,inventory:[],selected:0,frozenUntil:0,shieldUntil:0,forcefieldUntil:0,dashReadyAt:0,lastInput:0,lastMoveAt:0,lastChat:0,lastItem:0};players.set(id,p);send(p,'welcome',{id,round,phase,chat,players:[...players.values()].map(clean)});send(p,'state',snapshot(true));
ws.on('message',raw=>{if(raw.length>4096)return;let m;try{m=JSON.parse(raw)}catch{return}if(!m||typeof m!=='object'||Array.isArray(m))return;const d=m.data&&typeof m.data==='object'&&!Array.isArray(m.data)?m.data:{},now=Date.now();
if(process.env.NODE_ENV==='test'&&process.env.DW_TEST_HOOKS==='1'&&p.alive&&m.type==='test-reset'){
 effects.length=0;partial=null;nextPartial=Date.now()+120000;nextHazard=Date.now()+120000;
 for(const f of floors){f.startedAt=f.collapseAt=0;f.status='intact';f.rewarded=false;for(const c of f.cells){c.status='intact';c.warningAt=0}}
 let index=0;
 for(const q of players.values())if(q.joined)Object.assign(q,{alive:true,spectator:false,ready:false,reason:null,winner:false,level:1,x:0,z:index++===0?0:-4,y:0,vy:0,vx:0,vz:0,grounded:true,yaw:0,pitch:0,inventory:[],selected:0,frozenUntil:0,shieldUntil:0,forcefieldUntil:0,dashReadyAt:0,speedUntil:0,slowUntil:0,gravityUntil:0,blindUntil:0,lastItem:0,lastInput:0,lastMoveAt:0,lastChat:0});
 participants=new Set([...players.values()].filter(q=>q.joined).map(q=>q.id));roundSolo=participants.size===1;roundHadMultiple=participants.size>=2;phase='playing';endsAt=0;finishPendingAt=0;
 send(p,'test-reset',{ok:true});return;
}
if(process.env.NODE_ENV==='test'&&process.env.DW_TEST_HOOKS==='1'&&p.alive&&m.type==='test-set-level'){const level=Number(d.level);if(Number.isInteger(level)&&level>=1&&level<=5){p.level=level;p.x=0;p.z=0;p.y=p.vy=p.vx=p.vz=0;p.grounded=true;send(p,'test-set-level',{level})}return;}
if(process.env.NODE_ENV==='test'&&process.env.DW_TEST_HOOKS==='1'&&p.alive&&m.type==='test-place'){
 const x=Number(d.x),z=Number(d.z),yaw=Number(d.yaw);
 if(Number.isFinite(x)&&Number.isFinite(z)&&Math.hypot(x,z)<RADII[p.level-1]-2){p.x=x;p.z=z;p.y=p.vy=0;p.grounded=true;if(Number.isFinite(yaw))p.yaw=yaw;send(p,'test-place',{x:p.x,z:p.z,yaw:p.yaw})}
 return;
}
if(process.env.NODE_ENV==='test'&&process.env.DW_TEST_HOOKS==='1'&&p.alive&&m.type==='test-grant-item'){
 if(ITEM.includes(d.item)){p.inventory.push(d.item);p.selected=p.inventory.length-1;send(p,'test-item-granted',{item:d.item})}
 return;
}
if(process.env.NODE_ENV==='test'&&process.env.DW_TEST_HOOKS==='1'&&p.alive&&m.type==='test-collapse-cell'){
 const level=Number(d.level),id=Number(d.id);
 if(Number.isInteger(level)&&level>=1&&level<=5&&Number.isInteger(id)&&id>=0&&id<3600){const c=floor(level).cells[id];c.status='collapsed';c.warningAt=0;event('cell-collapsed',{level,id});send(p,'test-cell-collapsed',{level,id})}
 return;
}
if(m.type==='join'&&!p.joined){p.name=String(d.name||'Player').replaceAll('<','').replaceAll('>','').trim().slice(0,18)||'Player';p.joined=true;p.ready=false;p.spectator=phase!=='waiting';p.alive=false;if(phase==='waiting'){const s=safe(1);if(s){p.x=s.x;p.z=s.z}}send(p,'joined',{spectator:p.spectator,phase,readyRequired:true})}
if(m.type==='ready'&&p.joined&&(phase==='waiting'||(phase==='countdown'&&participants.has(p.id)))){p.ready=d.ready===true;if(phase==='countdown'&&!p.ready){phase='waiting';endsAt=0;participants.clear();event('countdown-cancelled')}const joined=[...players.values()].filter(v=>v.joined);if(phase==='waiting'&&joined.length&&joined.every(v=>v.ready))begin();}
if(m.type==='input'&&p.alive&&now-p.lastInput>=25){p.lastInput=now;if(now<p.frozenUntil)return;let x=Number(d.x),z=Number(d.z);if(!Number.isFinite(x)||!Number.isFinite(z))return;x=Math.max(-1,Math.min(1,x));z=Math.max(-1,Math.min(1,z));const magnitude=Math.hypot(x,z);if(magnitude>1){x/=magnitude;z/=magnitude}if(Number.isFinite(d.yaw))p.yaw=Math.atan2(Math.sin(d.yaw),Math.cos(d.yaw));p.pitch=Number.isFinite(d.pitch)?Math.max(-1.2,Math.min(1.2,d.pitch)):p.pitch;const dt=Math.min(.08,Math.max(.025,(now-(p.lastMoveAt||now-45))/1000));p.lastMoveAt=now;const speed=p.slowUntil>now?3.2:p.speedUntil>now?12:7.5;p.vx=x*speed;p.vz=z*speed;p.x+=p.vx*dt;p.z+=p.vz*dt;if(d.jump===true&&p.grounded){p.vy=p.gravityUntil>now?11.5:8.5;p.grounded=false}if(d.dash===true&&now>=p.dashReadyAt){const l=Math.max(.01,Math.hypot(x,z));p.vx=x/l*22;p.vz=z/l*22;p.x+=p.vx*.18;p.z+=p.vz*.18;p.dashReadyAt=now+10000;event('dash',{playerId:id,readyAt:p.dashReadyAt})}}
if(m.type==='select-item')p.selected=Math.max(0,Math.min(p.inventory.length-1,Math.floor(Number(d.index)||0)));
if(m.type==='use-item'&&p.alive&&now-p.lastItem>250){p.lastItem=now;useItem(p)}
if(m.type==='chat'&&p.joined){const text=String(d.text||'').split('').filter(c=>c.charCodeAt(0)>=32).join('').trim().slice(0,240);if(text&&now-p.lastChat>450){p.lastChat=now;const msg={name:p.name,text,at:now};chat.push(msg);if(chat.length>60)chat.shift();broadcast('chat',msg)}}
if(m.type==='spectate'&&!p.alive){const t=players.get(String(d.targetId));if(t?.alive)p.spectateTarget=t.id}}
);
ws.on('close',()=>{players.delete(id);const wasParticipant=participants.delete(id);if(phase==='countdown'&&wasParticipant){const remaining=[...participants].map(pid=>players.get(pid)).filter(v=>v&&v.joined&&v.ready);if(remaining.length&&remaining.length===participants.size){roundSolo=participants.size===1;endsAt=Date.now()+10000;event('countdown',{endsAt,players:participants.size,solo:roundSolo})}else{phase='waiting';endsAt=0;participants.clear();event('countdown-cancelled')}}if(phase==='playing'&&participants.size===0){phase='waiting';endsAt=0;finishPendingAt=0}else if(phase==='playing'&&((roundSolo&&alive().length===0)||(!roundSolo&&alive().length<=1))){finishPendingAt=Date.now()+250}})});
server.listen(PORT,'0.0.0.0',()=>console.log('Disappearing World listening on '+PORT));

import express from "express";
import http from "node:http";
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";

const app=express(), server=http.createServer(app), wss=new WebSocketServer({server,path:"/multiplayer"});
const PORT=process.env.PORT||3000;
app.use(express.static("public"));
app.get("/health",(_,res)=>res.json({ok:true,game:"disappearing-world",players:players.size}));
const players=new Map(), floors=[150,120,90,60,30].map((seconds,i)=>({level:i+1,seconds,startedAt:null,collapsed:false,cells:Array(64).fill(true)}));
let round=1,phase="waiting",roundEndsAt=null,collapseAt=null,awarded=new Set(),effects=[];
const items=["Explosion Bomb","Freeze Bomb","Shockwave Bomb","Smoke Bomb","Trap Bomb","Shield Bomb","Teleport Bomb"];
function send(ws,type,data){if(ws.readyState===1)ws.send(JSON.stringify({type,data}));}
function broadcast(type,data){for(const p of players.values())send(p.ws,type,data);}
function snapshot(){return {round,phase,roundEndsAt,floors:floors.map(f=>({...f,cells:undefined,remaining:f.startedAt?Math.max(0,f.seconds-(Date.now()-f.startedAt)/1000):f.seconds})),players:[...players.values()].map(({ws,...p})=>p),effects};}
function aliveOn(level){return [...players.values()].filter(p=>p.alive&&p.level===level);}
function beginRound(){phase="playing";roundEndsAt=null;collapseAt=null;awarded.clear();effects=[];for(const f of floors){f.startedAt=null;f.collapsed=false;f.cells.fill(true)}for(const p of players.values()){p.alive=true;p.spectator=false;p.level=1;p.x=(Math.random()-.5)*8;p.z=(Math.random()-.5)*8;p.vx=0;p.vz=0;p.inventory=p.inventory||[];}broadcast("state",snapshot());}
function eliminate(p,reason){if(!p.alive)return;p.alive=false;p.reason=reason;const remaining=aliveOn(p.level);if(remaining.length===1&&!awarded.has(p.level)){remaining[0].inventory.push(items[Math.floor(Math.random()*items.length)]);awarded.add(p.level)}}
function tick(){const now=Date.now();if(phase==="playing"){for(const f of floors){if(f.startedAt&& !f.collapsed&&now-f.startedAt>=f.seconds*1000){f.collapsed=true;for(const p of aliveOn(f.level))p.level<5?(p.level++,p.x*=.7,p.z*=.7):(eliminate(p,"lava"));}}
const alive=[...players.values()].filter(p=>p.alive);if(alive.length<=1&&players.size>=2){phase="results";roundEndsAt=now+10000;broadcast("result",{winner:alive[0]?.name||null,draw:alive.length===0});}
} else if(phase==="results"&&now>=roundEndsAt){round++;beginRound();}
broadcast("state",snapshot());}
setInterval(tick,100);
wss.on("connection",ws=>{const id=randomUUID();let player={id,ws,name:"Player",x:0,z:0,vx:0,vz:0,level:1,alive:false,spectator:true,inventory:[],frozenUntil:0,shieldUntil:0,lastChat:0,lastItem:0};
players.set(id,player);send(ws,"welcome",{id,round,phase,players:[...players.values()].map(({ws,...p})=>p)});
ws.on("message",raw=>{let m;try{m=JSON.parse(raw)}catch{return}const d=m.data||{};
if(m.type==="join"){player.name=String(d.name||"Player").slice(0,18);player.spectator=phase==="playing";player.alive=!player.spectator;if(!player.spectator&&players.size>=2&&phase==="waiting")beginRound();}
if(m.type==="move"&&player.alive&&Date.now()>player.frozenUntil){player.vx=Math.max(-1,Math.min(1,Number(d.x)||0));player.vz=Math.max(-1,Math.min(1,Number(d.z)||0));player.x=Math.max(-18,Math.min(18,player.x+player.vx*.18));player.z=Math.max(-18,Math.min(18,player.z+player.vz*.18));const f=floors[player.level-1];if(!f.startedAt)f.startedAt=Date.now();}
if(m.type==="chat"){const text=String(d.text||"").trim().slice(0,240);if(text&&Date.now()-player.lastChat>500){player.lastChat=Date.now();broadcast("chat",{name:player.name,text})}}
if(m.type==="item"&&player.alive&&Date.now()-player.lastItem>300){player.lastItem=Date.now();const item=player.inventory[0];if(item){player.inventory.shift();if(item==="Freeze Bomb")for(const p of aliveOn(player.level))if(p.id!==id)p.frozenUntil=Date.now()+3000;else{};if(item==="Shield Bomb")player.shieldUntil=Date.now()+5000;if(item==="Teleport Bomb"){player.x=(Math.random()-.5)*10;player.z=(Math.random()-.5)*10;}effects.push({item,level:player.level,x:player.x,z:player.z,until:Date.now()+2500});}}
});
ws.on("close",()=>{players.delete(id);if(phase==="waiting"&&players.size===0)phase="waiting"});});
server.listen(PORT,"0.0.0.0",()=>console.log("Disappearing World listening on",PORT));

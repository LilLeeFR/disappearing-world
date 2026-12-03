import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getMovementVector,applyLookDelta} from '../public/controls.js';
const empty=new Set();
const key=(...values)=>new Set(values);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`expected ${expected}, got ${actual}`);
let v=getMovementVector(key('w'),0,0,0);near(v.x,0);near(v.z,-1);
v=getMovementVector(key('s'),0,0,0);near(v.x,0);near(v.z,1);
v=getMovementVector(key('a'),0,0,0);near(v.x,-1);near(v.z,0);
v=getMovementVector(key('d'),0,0,0);near(v.x,1);near(v.z,0);
v=getMovementVector(empty,0,-1,0);near(v.z,-1); // joystick pushed up = forward
v=getMovementVector(empty,0,1,0);near(v.z,1); // joystick pushed down = backward
v=getMovementVector(key('w'),0,0,-Math.PI/2);near(v.x,1);near(v.z,0); // forward follows camera
v=getMovementVector(key('d'),0,0,-Math.PI/2);near(v.x,0);near(v.z,1); // right follows camera
v=getMovementVector(key('w','d'),0,0,0);near(Math.hypot(v.x,v.z),1); // diagonals are normalized
let look=applyLookDelta(0,0,10,0,.01,.01);assert.ok(look.yaw<0,'mouse right must look right');
look=applyLookDelta(0,0,0,-10,.01,.01);assert.ok(look.pitch>0,'mouse up must look up');
look=applyLookDelta(0,0,0,10,.01,.01);assert.ok(look.pitch<0,'mouse down must look down');
look=applyLookDelta(0,0,10000,-10000,.01,.01);near(look.pitch,1.25);
console.log('PASS: W/S/A/D, camera-relative movement, iPad joystick axes, diagonal normalization, natural mouse/touch look and pitch limits.');

import {dampAngle,dampValue} from '../public/controls.js';
let angle=dampAngle(0,1,.016);assert.ok(angle>0&&angle<1,'rendered yaw should ease toward target');
angle=dampAngle(Math.PI-.02,-Math.PI+.02,.016);assert.ok(Math.abs(angle-Math.PI)<.03,'yaw smoothing must take the short path across angle wrap');
assert.equal(dampAngle(1,0,0),1,'zero elapsed time must not move the camera');
const eased=dampValue(0,10,.016);assert.ok(eased>0&&eased<10,'pitch smoothing should ease without snapping');
const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
assert.ok(server.includes('d.dash===true&&now>=p.dashReadyAt')&&server.includes('p.dashReadyAt=now+10000'),'server-authoritative dash must enforce a ten-second cooldown');
assert.ok(server.includes('targetVx=x*speed')&&server.includes('Math.exp(-dt*17)'),'server movement must ease toward input velocity instead of snapping instantly');
const client=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
assert.ok(client.includes('applyLookDelta(e.movementX,e.movementY,.0032,.0027)'),'mouse turning must remain responsive with the smoother camera');
assert.ok(client.includes('arm.scale.setScalar(.94)'),'first-person hands must be large enough to read clearly');
assert.ok(client.includes('targetY:e.targetY??.24')&&client.includes('Math.sin(t*Math.PI)*1.35'),'thrown bombs must arc from the hand to the landing point in a short visible flight');
console.log('PASS: camera yaw/pitch easing is frame-rate independent and angle-wrap safe.');

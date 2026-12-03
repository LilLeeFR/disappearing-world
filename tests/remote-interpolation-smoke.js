import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
assert.ok(source.includes('g.userData.targetPosition=new THREE.Vector3(p.x,targetY,p.z)'),'remote avatars must initialize an interpolation target');
assert.ok(source.includes('g.userData.targetPosition.set(p.x,targetY,p.z)'),'server snapshots must update remote interpolation targets');
assert.ok(source.includes('g.position.lerp(targetPosition,1-Math.exp(-dt*22))'),'remote positions must interpolate frame-rate-independently instead of snapping every network tick');
assert.ok(source.includes('Math.atan2(Math.sin((g.userData.targetYaw??0)-g.rotation.y),Math.cos((g.userData.targetYaw??0)-g.rotation.y))'),'remote yaw must interpolate over the shortest angular path');
console.log('PASS: remote avatar positions and yaw interpolate smoothly between authoritative WebSocket snapshots.');

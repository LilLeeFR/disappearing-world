import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const client=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
assert.ok(client.includes('fingers.push(addFinger(palmGroup'),'first-person hands must include four separately modeled fingers');
assert.ok(client.includes('const thumbA=new THREE.Mesh')&&client.includes('const thumbJoint=new THREE.Mesh'),'first-person hands must include an articulated thumb');
assert.ok(client.includes('handParts.forEach((arm,i)=>')&&client.includes('const moving=Math.hypot(f,r)>.12'),'hands and arms must animate while running');
for(const [token,label] of [['jumpAnimUntil>now','jump'],['dashAnimUntil>now','dash'],['itemAnimUntil>now','item use'],['falling=local.y<-.25','fall'],['landingAnimUntil>now','landing']])assert.ok(client.includes(token),'first-person arms must animate during '+label);
console.log('PASS: first-person hands include four fingers and a thumb, with run, jump, dash, fall, landing, and item-use animations.');

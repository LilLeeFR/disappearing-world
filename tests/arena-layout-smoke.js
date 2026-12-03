import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
const client=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
const serverMatch=server.match(/RADII=\[([^\]]+)\]/);
const clientMatch=client.match(/radii=\[([^\]]+)\]/);
assert.ok(serverMatch&&clientMatch,'server and client floor radii must be declared');
const serverRadii=serverMatch[1].split(',').map(Number),clientRadii=clientMatch[1].split(',').map(Number);
assert.deepEqual(serverRadii,clientRadii,'server collision bounds and client arena bounds must match');
assert.equal(serverRadii.length,5,'the game must define five arena radii');
assert.equal(serverRadii[4],30,'the final lava cavern must use the full 60-by-60 tile-grid radius');
assert.ok(server.includes('TILE=1.2,GRID=60,ORIGIN=-36')&&client.includes('TILE=1.2,GRID=60,ORIGIN=-36'),'server and client must share the larger 1.2m floor-section grid');for(const radius of serverRadii){let validTiles=0;for(let z=0;z<60;z++)for(let x=0;x<60;x++){const wx=-36+(x+.5)*1.2,wz=-36+(z+.5)*1.2;if(Math.hypot(wx,wz)<radius-.12)validTiles++}assert.ok(validTiles>=1800,'every arena floor must contain at least eighteen hundred larger individual tiles')}
assert.ok(client.includes('new THREE.CylinderGeometry(32,33,.8,96)'),'the final lava basin must extend beyond the expanded final arena');
assert.ok(client.includes('new THREE.PointLight(0xff3d08,180,75)'),'the expanded lava basin must have a proportionate light range');
assert.ok(client.includes('Array.from({length:5},(_,i)=>texture(i+1))'),'each floor must have its own procedural material texture');
assert.ok(client.includes('map:tex[n]'),'floor and wall materials must use the matching level texture');
console.log('PASS: all five server/client arena bounds match, final lava cavern spans the full arena radius, and every floor has a distinct procedural material texture.');

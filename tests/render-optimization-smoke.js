import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
assert.ok(source.includes('crackBatches=groups.map'),'each arena floor must own one batched crack-line mesh');
assert.ok(source.includes('new Float32Array(GRID*GRID*18)'),'crack geometry must reserve six vertices per tile without per-tile geometry allocations');
assert.ok(source.includes('batch.attribute.addUpdateRange(offset,18)'),'crack updates must upload only the affected tile range');
assert.ok(!source.includes('new THREE.BufferGeometry().setFromPoints(points)'),'tile cracks must not allocate a new BufferGeometry for every damaged tile');
console.log('PASS: per-floor batched crack geometry avoids per-tile draw-call and geometry allocation growth.');

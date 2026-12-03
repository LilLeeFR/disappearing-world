import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
const itemMatch=source.match(/const ITEM=\[(.*?)\];/s);
assert.ok(itemMatch,'item catalog must exist');
assert.equal(itemMatch[1].match(/'[^']+'/g)?.length,16,'all sixteen one-use items must be registered');
assert.ok(source.includes("if(item==='Shield Bomb'){p.shieldUntil=now+5000;"),'Shield Bomb must set its own five-second shield timer');
assert.ok(source.includes("else if(item==='Forcefield Bomb'){p.forcefieldUntil=now+5000;"),'Forcefield Bomb must set a distinct five-second forcefield timer');
assert.ok(source.includes('p.shieldUntil<now&&p.forcefieldUntil<now'),'both defenses must prevent bomb effects');
assert.ok(source.includes('target.shieldUntil<now&&target.forcefieldUntil<now'),'both defenses must prevent gravity, magnet, flash and slow effects');
assert.ok(source.includes('p.vy=p.gravityUntil>now?11.5:8.5'),'Gravity Bomb must alter jump height as well as fall gravity');
assert.ok(source.includes('p.inventory.splice(p.inventory.indexOf(item),1)'),'using an item must consume exactly one inventory entry');
assert.ok(source.includes("p.inventory.push(item)"),'floor rewards must add items without replacing existing inventory');
assert.ok(source.includes("if(round===activeRound&&phase==='playing')explosion(n,x,z,item)"),'delayed bombs must not explode in a later round');
assert.ok(source.includes('if(round!==activeRound||phase!==\'playing\')return;f.status=\'collapsed\''),'delayed floor collapse must not leak into a later round');
assert.ok(source.includes("if(round===activeRound&&phase==='playing'){crack(f.level,id,4000);partial=null}"),'delayed random hazards must not leak into a later round');
console.log('PASS: 16-item catalog, one-use consumption, retained inventory, distinct defenses, gravity jump behavior, and round-safe delayed events.');

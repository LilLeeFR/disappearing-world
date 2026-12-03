import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const client=await readFile(new URL('../public/client.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/style.css',import.meta.url),'utf8');
assert.ok(client.includes("p.spectator&&state.phase==='countdown'"),'late countdown arrivals must be identified as spectators');
assert.ok(client.includes("status.textContent=spectator?'SPECTATING':p.ready?'READY':'WAITING'"),'the READY roster must show SPECTATING instead of a misleading WAITING label');
assert.ok(client.includes("status.className='ready-status'+(spectator?' spectating':'')"),'spectator status must receive a distinct visual class');
assert.ok(css.includes('.ready-status.spectating{color:'),'spectator status must be visually distinguishable');
console.log('PASS: the READY roster labels late countdown arrivals as SPECTATING instead of WAITING.');

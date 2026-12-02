// The schedule the app sends (captured by test_core.py) is run through the real server: right reminders fire, done ones skip.
import worker from './.build/push-server.mjs';
import fs from 'fs';
const reg=JSON.parse(fs.readFileSync(process.env.PAYLOAD||new URL('./fixtures/register_payload.json',import.meta.url)));
const store={};const env={DAYBOOK:{get:async(k,t)=>store[k]?JSON.parse(store[k]):null,put:async(k,v)=>{store[k]=v}}};
globalThis.fetch=async()=>new Response('',{status:201});
const r=await worker.fetch(new Request('https://x.workers.dev/register',{method:'POST',body:JSON.stringify(reg)}),env);
console.log('register status',r.status);
const dev=JSON.parse(store.devices)[reg.device];
console.log('tz',dev.schedule.tz,'| daily',dev.schedule.daily.length,'| skip today',dev.schedule.skip.length,'| once',dev.schedule.once.length);
// For each daily entry, compute the UTC instant of that local time on the schedule date and check it fires (unless skipped)
const offset=7*3600e3; // Denver in December
let fired=0,skipped=0,bad=0;
for(const d of dev.schedule.daily){
  const [h,m]=d.time.split(':').map(Number);const ms=Date.parse(dev.schedule.date+'T00:00:00Z')+offset+(h*60+m)*60e3;
  const due=worker._test.dueNow(dev,ms).map(x=>x.tag);
  const expect=!dev.schedule.skip.includes(d.id);
  if(due.includes(d.id)===expect)(expect?fired++:skipped++);else{bad++;console.log('MISMATCH',d)}
}
console.log(`daily entries: ${fired} fire, ${skipped} skipped as expected, ${bad} wrong`);
console.log('skipped ids:',dev.schedule.skip.join(', '));
console.log(`RESULT ${bad===0&&fired>0?1:0}/1 passed`);process.exit(bad===0&&fired>0?0:1);

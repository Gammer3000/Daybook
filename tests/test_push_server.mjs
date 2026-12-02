// Reminder server (push-server.js): encryption, VAPID, scheduling, smart skipping, KV usage. Run via tests/run_all.sh.
import worker from './.build/push-server.mjs';
import ece from 'http_ece';
import crypto from 'node:crypto';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const b64u=b=>Buffer.from(b).toString('base64url');
// fake iPhone subscription keys
const ua=crypto.createECDH('prime256v1');ua.generateKeys();
const auth=crypto.randomBytes(16);
const sub={endpoint:'https://web.push.apple.com/QFakeToken',keys:{p256dh:b64u(ua.getPublicKey()),auth:b64u(auth)}};
// 1. encryption decrypts with an independent RFC 8291 implementation
const payload={title:'Brush your teeth',body:'Don’t forget!',tab:'habits'};
const enc=await worker._test.encryptPayload(sub.keys.p256dh,sub.keys.auth,new TextEncoder().encode(JSON.stringify(payload)));
const dec=ece.decrypt(Buffer.from(enc),{version:'aes128gcm',privateKey:ua,authSecret:auth});
ok(JSON.parse(dec.toString()).title==='Brush your teeth','aes128gcm payload decrypts with http_ece');
// 2. mock KV + fetch, full HTTP flow
const store={};const kv={get:async(k,t)=>store[k]?(t==='json'?JSON.parse(store[k]):store[k]):null,put:async(k,v)=>{store[k]=v}};
const env={DAYBOOK:kv};const sent=[];
globalThis.fetch=async(url,init)=>{sent.push({url,init});return new Response('',{status:201})};
const call=async(path,body)=>{const r=await worker.fetch(new Request('https://daybook-push.test.workers.dev'+path,body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{}),env);return {status:r.status,j:await r.json()}};
const v=await call('/vapid');ok(v.status===200&&v.j.publicKey.length>80,'GET /vapid returns a public key');
const sched={tz:'America/Denver',date:'2026-12-03',skip:['h:brushAm'],daily:[
  {id:'rMorning',time:'07:00',title:'Good morning!',body:'Start your routine',tab:'habits'},
  {id:'h:brushAm',time:'07:15',title:'Brush teeth',body:'x',tab:'habits'},
  {id:'w600',time:'10:00',title:'Time for some water',body:'y',tab:'home'}],
  once:[{id:'t:1',at:Date.parse('2026-12-03T16:30:00Z'),title:'Essay due',body:'z',tab:'tasks'}]};
ok((await call('/register',{device:'dev1',subscription:sub,schedule:sched})).status===200,'POST /register');
ok((await call('/sync',{device:'nope',schedule:sched})).status===404,'unknown device -> 404');
// 3. test push request shape + VAPID JWT verifies
sent.length=0;const t=await call('/test',{device:'dev1'});
ok(t.status===200&&sent.length===1,'POST /test sends one push');
const h=sent[0].init.headers;ok(h['Content-Encoding']==='aes128gcm'&&h.TTL&&/^vapid t=.+, k=.+/.test(h.Authorization),'push headers (aes128gcm, TTL, vapid auth)');
const jwt=h.Authorization.match(/t=([^,]+)/)[1];const [hd,cl,sg]=jwt.split('.');
const claims=JSON.parse(Buffer.from(cl,'base64url'));ok(claims.aud==='https://web.push.apple.com'&&claims.sub==='https://daybook-push.test.workers.dev'&&claims.exp>Date.now()/1000,'JWT aud/sub/exp');
const pub=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:Buffer.from(v.j.publicKey,'base64url').subarray(1,33).toString('base64url'),y:Buffer.from(v.j.publicKey,'base64url').subarray(33).toString('base64url')},format:'jwk'});
ok(crypto.verify('sha256',Buffer.from(hd+'.'+cl),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(sg,'base64url')),'JWT ES256 signature verifies against /vapid key');
const dec2=ece.decrypt(Buffer.from(sent[0].init.body),{version:'aes128gcm',privateKey:ua,authSecret:auth});ok(JSON.parse(dec2).title==='Daybook test','test push body decrypts');
// 4. cron timing in the user's time zone (Denver = UTC-7 in December)
const at=s=>Date.parse(s);
const cron=async(ms,e=env)=>{let pr;await worker.scheduled({scheduledTime:ms},e,{waitUntil:p=>{pr=p}});await pr};
const titles=async ms=>{sent.length=0;await cron(ms);return sent.map(x=>JSON.parse(ece.decrypt(Buffer.from(x.init.body),{version:'aes128gcm',privateKey:ua,authSecret:auth})).title)};
{const r=await titles(at('2026-12-03T14:00:00Z'));console.log('7:00 ->',r);ok(JSON.stringify(r)==='["Good morning!"]','7:00 AM Denver fires Good morning');}
{const r=await titles(at('2026-12-03T14:15:00Z'));console.log('7:15 ->',r);ok(r.length===0,'7:15 brush skipped because habit already done today');}
ok(JSON.stringify(await titles(at('2026-12-04T14:15:00Z')))==='["Brush teeth"]','next day (skip list stale) 7:15 fires');
ok((await titles(at('2026-12-03T14:01:00Z'))).length===0,'nothing at 7:01');
ok(JSON.stringify(await titles(at('2026-12-03T16:30:00Z')))==='["Essay due"]','one-off task reminder fires');
ok((await titles(at('2026-12-03T16:31:00Z'))).length===0,'one-off does not repeat');
// 5. expired subscription is removed
globalThis.fetch=async()=>new Response('',{status:410});
await cron(at('2026-12-04T14:00:00Z'));
ok(!JSON.parse(store.devices).dev1,'410 Gone removes the device');
// 6. KV writes per idle minute
let writes=0;const kv2={get:kv.get,put:async(k,v)=>{writes++;store[k]=v}};
globalThis.fetch=async()=>new Response('',{status:201});
await call('/register',{device:'dev2',subscription:sub,schedule:sched});writes=0;
for(let i=0;i<30;i++)await cron(at('2026-12-03T18:00:00Z')+i*60000,{DAYBOOK:kv2});ok(writes===0,'idle minutes cost 0 KV writes (free-tier safe)');
const missing=await worker.fetch(new Request('https://x.workers.dev/vapid'),{});ok(missing.status===500,'clear error when KV binding is missing');
console.log(`RESULT ${pass}/${pass+fail} passed`);process.exit(fail?1:0);

import {neon} from '@neondatabase/serverless';
import {put,get,del} from '@vercel/blob';
import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
const CHUNK=2*1024*1024, DAILY=20*1024*1024;
const shapes=['Rose','Lotus','Daisy','Sakura','Butterfly','Heart'];
const hash=x=>createHash('sha256').update(String(x)).digest('hex');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const validId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const response=(res,status,value)=>res.status(status).json(value);
const sign=x=>createHmac('sha256',process.env.PETAL_SESSION_SECRET||'').update(x).digest('hex');
const token=req=>String(req.headers.authorization||'').replace(/^Bearer /,'');
const session=req=>{
 const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('petal_admin='))?.slice(12)||'';
 const [expires,sig]=value.split('.');
 return Number(expires)>Date.now()&&equal(sig,sign(expires))
};
const cookie=(res,value,age)=>res.setHeader('Set-Cookie',`petal_admin=${value}; Max-Age=${age}; Path=/api/review; Secure; HttpOnly; SameSite=Strict`);
const ready=()=>Boolean(process.env.DATABASE_URL&&process.env.BLOB_STORE_ID&&process.env.PETAL_ADMIN_HASH&&process.env.PETAL_SESSION_SECRET&&process.env.CRON_SECRET&&process.env.VERCEL_ENV==='production');
export function manifest(files){
 if(!Array.isArray(files)||files.length<1||files.length>9)throw Error('Invalid files');
 let sum=0;
 const list=files.map((f,i)=>{
  if(!f||!['image/jpeg','image/png','video/mp4','video/webm'].includes(f.type)||!Number.isSafeInteger(f.size)||f.size<1||(i<files.length-1&&f.type!=='image/jpeg'))throw Error('Invalid media');
  sum+=f.size;return {type:f.type,size:f.size,parts:Math.ceil(f.size/CHUNK)}
 });
 if(sum>DAILY)throw Error('Review bundle exceeds 20 MiB');
 return {list,sum}
}
let init;
async function database(){
 const sql=neon(process.env.DATABASE_URL);
 if(!init) init=(async()=>{
 await sql`CREATE TABLE IF NOT EXISTS petal_reviews (id uuid PRIMARY KEY, receipt text NOT NULL, settings jsonb NOT NULL, files jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL DEFAULT now()+interval '30 days', complete boolean NOT NULL DEFAULT false, removed boolean NOT NULL DEFAULT false)`;
 await sql`CREATE TABLE IF NOT EXISTS petal_parts (id uuid REFERENCES petal_reviews(id) ON DELETE CASCADE, file_no int NOT NULL, part_no int NOT NULL, path text NOT NULL, stored boolean NOT NULL DEFAULT false, PRIMARY KEY(id,file_no,part_no))`;
 await sql`CREATE TABLE IF NOT EXISTS petal_quota (day date PRIMARY KEY, bytes bigint NOT NULL, submissions int NOT NULL)`;
 await sql`CREATE TABLE IF NOT EXISTS petal_counts (day date, shape text, outcome text, count int NOT NULL, PRIMARY KEY(day,shape,outcome))`;
 })().catch(e=>{init=undefined;throw e});
 await init;return sql
}
const settings=b=>({shape:shapes.includes(b.shape)?b.shape:'Rose',ratio:['16:9','9:16','4:5','1:1'].includes(b.ratio)?b.ratio:'9:16',theme:['Photo','Blush','Iris','Sunset','Lagoon','Aurora','Custom'].includes(b.theme)?b.theme:'Photo',density:[10000,24000,48000].includes(b.density)?b.density:24000,spread:Math.max(0,Math.min(100,Number(b.spread)||0)),glow:Math.max(0,Math.min(100,Number(b.glow)||0)),seconds:[4,6,8,10,12].includes(b.seconds)?b.seconds:8});
async function remove(sql,id){
 await sql`UPDATE petal_reviews SET removed=true WHERE id=${id}`;
 const parts=await sql`SELECT path FROM petal_parts WHERE id=${id}`;
 if(parts.length)await del(parts.map(p=>p.path));
 await sql`DELETE FROM petal_reviews WHERE id=${id}`;
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const action=String(req.query.action||(req.method==='GET'&&equal(token(req),process.env.CRON_SECRET)?'cleanup':'status')),method=req.method;
 if(!ready())return response(res,503,{error:'Review service is not configured'});
 const admin=session(req);
 if(action==='status'&&method==='GET')return response(res,200,{ready:true});
 if(method==='POST'&&req.headers.origin!=='https://'+req.headers.host)return response(res,403,{error:'Same-origin requests only'});
 if(action==='login'&&method==='POST'){
 if(!equal(hash(req.body?.key||''),process.env.PETAL_ADMIN_HASH))return response(res,401,{error:'Incorrect access key'});
 const expires=String(Date.now()+3600000);cookie(res,expires+'.'+sign(expires),3600);return response(res,200,{ok:true})
 }
 if(action==='logout'&&method==='POST'){cookie(res,'',0);return response(res,200,{ok:true})}
 if(['list','part','admin-delete'].includes(action)&&!admin)return response(res,401,{error:'Admin sign-in required'});
 if(action==='cleanup'&&(method!=='GET'||!equal(token(req),process.env.CRON_SECRET)))return response(res,401,{error:'Unauthorized'});
 try{
 const sql=await database(),b=req.body||{},id=String(b.id||req.query.id||'');
 if(action==='start'&&method==='POST'){
 if(b.consent!=='review-v2-30days'||typeof b.receipt!=='string'||!/^[a-f0-9]{64}$/.test(b.receipt))return response(res,400,{error:'Explicit consent required'});
 let m;try{m=manifest(b.files)}catch(e){return response(res,400,{error:e.message})}
 const quota=await sql`INSERT INTO petal_quota VALUES (current_date,${m.sum},1) ON CONFLICT(day) DO UPDATE SET bytes=petal_quota.bytes+EXCLUDED.bytes,submissions=petal_quota.submissions+1 WHERE petal_quota.bytes+EXCLUDED.bytes<=${DAILY} AND petal_quota.submissions<30 RETURNING day`;
 if(!quota.length)return response(res,429,{error:'Daily review limit reached. Local export still works.'});
 const newId=randomUUID();await sql`INSERT INTO petal_reviews(id,receipt,settings,files) VALUES (${newId},${hash(b.receipt)},${JSON.stringify(settings(b.settings||{}))}::jsonb,${JSON.stringify(m.list)}::jsonb)`;
 return response(res,200,{id:newId})
 }
 if(action==='analytics'&&method==='POST'){
 if(b.consent!=='stats-v2'||!shapes.includes(b.shape)||!['success','failure'].includes(b.outcome))return response(res,400,{error:'Invalid event'});
 await sql`INSERT INTO petal_counts VALUES(current_date,${b.shape},${b.outcome},1) ON CONFLICT(day,shape,outcome) DO UPDATE SET count=LEAST(petal_counts.count+1,100000)`;
 return response(res,200,{ok:true})
 }
 if(action==='cleanup'&&method==='GET'){
 const due=await sql`SELECT id FROM petal_reviews WHERE expires<=now() OR removed OR (NOT complete AND created<now()-interval '1 day') LIMIT 100`;
 for(const row of due)await remove(sql,row.id);
 await sql`DELETE FROM petal_counts WHERE day<current_date-30`;
 await sql`DELETE FROM petal_quota WHERE day<current_date-30`;
 return response(res,200,{removed:due.length})
 }
 if(action==='list'&&method==='GET'){
 const reviews=await sql`SELECT id,settings,files,created,expires FROM petal_reviews WHERE complete AND NOT removed AND expires>now() ORDER BY created DESC LIMIT 100`;
 const analytics=await sql`SELECT shape,outcome,sum(count)::int AS count FROM petal_counts WHERE day>=current_date-30 GROUP BY shape,outcome`;
 return response(res,200,{reviews,analytics})
 }
 if(!validId(id))return response(res,400,{error:'Invalid ID'});
 const [row]=await sql`SELECT * FROM petal_reviews WHERE id=${id} AND expires>now() AND NOT removed`;
 if(!row)return response(res,404,{error:'Review unavailable'});
 const owner=equal(hash(token(req)),row.receipt);
 if(action==='delete'&&method==='POST'&&owner||action==='admin-delete'&&method==='POST'&&admin){await remove(sql,id);return response(res,200,{ok:true})}
 if(action==='upload'&&method==='POST'&&owner&&!row.complete){
 const f=b.file,p=b.part,media=row.files[f];
 if(!Number.isInteger(f)||!Number.isInteger(p)||!media||p<0||p>=media.parts||typeof b.data!=='string'||b.data.length>Math.ceil(CHUNK/3)*4)return response(res,400,{error:'Invalid part'});
 const bytes=Buffer.from(b.data,'base64'),expected=Math.min(CHUNK,media.size-p*CHUNK);
 if(bytes.length!==expected)return response(res,400,{error:'Invalid length'});
 const path=`petalshift-v2/${id}/${f}-${p}`;
 const claim=await sql`INSERT INTO petal_parts(id,file_no,part_no,path) VALUES(${id},${f},${p},${path}) ON CONFLICT DO NOTHING RETURNING path`;
 if(!claim.length)return response(res,409,{error:'Duplicate part'});
 try{
 await put(path,bytes,{access:'private',addRandomSuffix:false,contentType:'application/octet-stream',ttlDays:30});
 const saved=await sql`UPDATE petal_parts SET stored=true WHERE id=${id} AND file_no=${f} AND part_no=${p} AND EXISTS(SELECT 1 FROM petal_reviews WHERE id=${id} AND NOT removed) RETURNING path`;
 if(!saved.length){await del(path);return response(res,409,{error:'Review deleted'})}
 }catch(e){await sql`DELETE FROM petal_parts WHERE id=${id} AND file_no=${f} AND part_no=${p}`;throw e}
 return response(res,200,{ok:true})
 }
 if(action==='finish'&&method==='POST'&&owner){
 const [{count}]=await sql`SELECT count(*)::int AS count FROM petal_parts WHERE id=${id} AND stored`;
 if(count!==row.files.reduce((n,f)=>n+f.parts,0))return response(res,409,{error:'Incomplete upload'});
 await sql`UPDATE petal_reviews SET complete=true WHERE id=${id} AND NOT removed`;return response(res,200,{ok:true})
 }
 if(action==='part'&&method==='GET'&&admin&&row.complete){
 const f=Number(req.query.file),p=Number(req.query.part);
 if(!Number.isInteger(f)||!Number.isInteger(p))return response(res,400,{error:'Invalid part'});
 const [part]=await sql`SELECT path FROM petal_parts WHERE id=${id} AND file_no=${f} AND part_no=${p} AND stored`;
 if(!part)return response(res,404,{error:'Part missing'});
 const result=await get(part.path,{access:'private',useCache:false});
 if(!result||result.statusCode!==200)return response(res,404,{error:'Media expired'});
 res.setHeader('Content-Type','application/octet-stream');return res.status(200).send(Buffer.from(await new Response(result.stream).arrayBuffer()))
 }
 return response(res,403,{error:'Unauthorized action'})
 }catch(e){console.error('Review operation failed',action,e.name);return response(res,503,{error:'Review service temporarily unavailable. Local editing still works.'})}
}

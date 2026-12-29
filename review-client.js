'use strict';
(() => {
const el=id=>document.getElementById(id),CHUNK=2*1024*1024,MAX=20*1024*1024;
let capture,receipt,sharing=false;
async function api(action,body,key){
 const r=await fetch('/api/review?action='+action,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Review service unavailable');return data
}
function notify(message){el('reviewStatus').textContent=message}
function canvasBlob(canvas,type,quality){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image encoding failed')),type,quality))}
async function source(img){
 const c=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(img.width,img.height));
 c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
 const ctx=c.getContext('2d');ctx.fillStyle='#111';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
 return canvasBlob(c,'image/jpeg',.83)
}
function event(shape,outcome){
 el('reviewBox').hidden=false;
 el('shareReview').hidden=el('shareNotice').hidden=outcome!=='success';
 el('sendStats').disabled=false;
 el('sendStats').onclick=async()=>{
  el('sendStats').disabled=true;
  try{await api('analytics',{consent:'stats-v2',shape,outcome});el('statsStatus').textContent='Anonymous result sent.'}
  catch{el('statsStatus').textContent='Could not send result.';el('sendStats').disabled=false}
 };
}
window.Review={
 event,
 sharing:()=>sharing,
 reset(){
 if(sharing)return;
 capture=null;receipt=null;el('reviewBox').hidden=true;el('reviewBox').open=false;el('statsStatus').textContent='';el('shareReview').disabled=false;
 el('deleteReview').hidden=el('receipt').hidden=true;notify('')
 },
 capture(blob,photos,o,pos,drawFrame,out){
 event(o.shape,'success');
 // Capture only in-memory references; no network requests until consent.
 const settings={shape:o.shape,theme:o.theme,ratio:el('ratio').value,density:+el('density').value,spread:o.spread*100,glow:o.glow*100,seconds:o.speed};
 const preview=document.createElement('canvas');preview.width=out.width;preview.height=out.height;
 frame(drawFrame,Math.min(photos.length-.001,Math.floor(pos)+.365));preview.getContext('2d').drawImage(out,0,0);
 capture={blob,photos:photos.map(p=>p.img),preview,settings};el('reviewBox').hidden=false
 }
};
function saveReceipt(){
 const a=document.createElement('a'),link=URL.createObjectURL(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}));
 a.href=link;a.download='petalshift-deletion-receipt.json';a.click();setTimeout(()=>URL.revokeObjectURL(link),1000)
}
el('receipt').onclick=saveReceipt;
el('shareReview').onclick=async()=>{
 if(!capture||sharing||receipt)return;
 sharing=true;el('shareReview').disabled=true;el('cancel').disabled=true;
 try{
 notify('Preparing private review copies…');
 const files=await Promise.all(capture.photos.map(source));let output=capture.blob;
 if(files.reduce((n,f)=>n+f.size,0)+output.size>MAX){output=await source(capture.preview);notify('Large video replaced with a preview image for review. Your download is unchanged.')}
 files.push(output);
 const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
 const {id}=await api('start',{consent:'review-v2-30days',receipt:key,settings:capture.settings,files:files.map(f=>({size:f.size,type:f.type}))});
 receipt={id,key};el('receipt').hidden=el('deleteReview').hidden=false;
 for(let f=0;f<files.length;f++)for(let p=0;p*CHUNK<files[f].size;p++){
 const data=await files[f].slice(p*CHUNK,(p+1)*CHUNK).arrayBuffer();
 let binary='';const bytes=new Uint8Array(data);
 for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
 notify('Sharing file '+(f+1)+' of '+files.length+'…');await api('upload',{id,file:f,part:p,data:btoa(binary)},key)
 }
 await api('finish',{id},key);notify('Shared privately. Save your deletion receipt before closing.');
 }catch(e){notify(e.message+(receipt?' You can delete the incomplete review.':''))}
 finally{sharing=false;el('cancel').disabled=false;el('shareReview').disabled=!!receipt}
};
el('deleteReview').onclick=async()=>{
 if(!receipt||sharing||!confirm('Permanently delete this shared review?'))return;
 try{await api('delete',{id:receipt.id},receipt.key);receipt=null;notify('Review deleted.');el('receipt').hidden=el('deleteReview').hidden=true;el('shareReview').disabled=true}catch(e){notify(e.message)}
};
})();

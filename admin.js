'use strict';
(() => {
 const $=id=>document.getElementById(id),urls=new Set();
 function text(tag,value){const e=document.createElement(tag);e.textContent=value;return e}
 let revision=0;
 function clear(){for(const url of urls)URL.revokeObjectURL(url);urls.clear();$('reviews').replaceChildren();$('metrics').replaceChildren();$('analytics').replaceChildren()}
 function status(s){$('message').textContent=s}
 async function api(action,body){
  const r=await fetch('/api/review?action='+action,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  if(!r.ok){const e=new Error((await r.json()).error||'Request failed');e.status=r.status;throw e}return r.json()
 }
 function signedOut(){revision++;clear();$('dashboard').hidden=true;$('login').hidden=false}
 function card(label,value){const c=document.createElement('div');c.className='admin-panel';c.append(text('strong',value),text('p',label));return c}
 async function media(review,host,button){
  button.disabled=true;
  button.textContent='Loading…';
  host.setAttribute('aria-busy','true');
  const message=host.parentElement.querySelector('[role=status]');
  message.textContent='';
  try{
   // Resume at the first missing file. Keep completed previews on retry.
   for(let f=host.childElementCount;f<review.files.length;f++){
    const file=review.files[f],parts=[];
    for(let p=0;p<file.parts;p++){
     const params=new URLSearchParams({action:'part',id:review.id,file:f,part:p});
     const r=await fetch('/api/review?'+params,{cache:'no-store'});
     if(!host.isConnected)return;
     if(r.status===401){signedOut();status('Session expired. Please sign in again.');return}
     if(!r.ok)throw Error(r.status===404?'Media missing or expired.':'Media could not be loaded.');
     parts.push(await r.blob());
     if(!host.isConnected)return;
    }
    const blob=new Blob(parts,{type:file.type});
    if(file.size && blob.size!==file.size)throw Error('Incomplete file. Please retry.');
    const url=URL.createObjectURL(blob);
    urls.add(url);
    const figure=document.createElement('figure'),node=document.createElement(file.type.startsWith('video/')?'video':'img');
    if(node.tagName==='VIDEO'){node.controls=true;node.preload='metadata'}else node.alt='Consented review image';
    node.src=url;figure.append(node,text('figcaption',f===review.files.length-1?'Generated output':'Source photo '+(f+1)));host.append(figure)
   }
   button.hidden=true;
  }catch(e){
   message.textContent=e.message;
   button.disabled=false;
   button.textContent='Retry media';
  }finally{host.removeAttribute('aria-busy')}
 }
 async function refresh(){
  const current=++revision;
  status('Checking for shared reviews…');
  try{
   const data=await api('list');
   if(current!==revision)return;
   clear();$('login').hidden=true;$('dashboard').hidden=false;
   const sum=outcome=>data.analytics.filter(a=>a.outcome===outcome).reduce((n,a)=>n+Number(a.count),0);
   $('metrics').append(card('Available reviews',data.reviews.length),card('Successful exports',sum('success')),card('Failed exports',sum('failure')));
   const table=document.createElement('table'),head=document.createElement('tr');for(const s of ['Effect','Successful','Failed'])head.append(text('th',s));table.append(head);
   for(const shape of ['Rose','Lotus','Daisy','Sakura','Butterfly','Heart']){const row=document.createElement('tr');row.append(text('td',shape));for(const outcome of ['success','failure'])row.append(text('td',data.analytics.find(a=>a.shape===shape&&a.outcome===outcome)?.count||0));table.append(row)}
   $('analytics').append(table);
   if(!data.reviews.length)$('reviews').append(text('p','No shared reviews yet.'));
   for(const review of data.reviews){
    const c=document.createElement('article');c.className='admin-panel';const s=review.settings;
    c.append(text('h3',s.shape+' · '+s.theme),text('p','Created '+new Date(review.created).toLocaleString()+' · Expires '+new Date(review.expires).toLocaleDateString()),text('p',[s.ratio,s.density+' particles',s.seconds+' s',s.spread+'% spread',s.glow+'% glow'].join(' · ')));
    const load=text('button','Load private media'),del=text('button','Delete review'),host=document.createElement('div');host.className='admin-media';load.onclick=()=>media(review,host,load);
    del.onclick=async()=>{if(!confirm('Permanently delete this review and all its media?'))return;try{await api('admin-delete',{id:review.id});await refresh();status('Review deleted.')}catch(e){status(e.message)}};
    const note=text('p','');note.setAttribute('role','status');c.append(load,del,note,host);$('reviews').append(c)
   }
   status('')
  }catch(e){if(current!==revision)return;if(e.status===401){signedOut();status('Sign in to view private reviews.')}else status(e.message)}
 }
 $('loginForm').onsubmit=async e=>{e.preventDefault();const key=$('key').value;$('key').value='';try{await api('login',{key});await refresh()}catch(e){status(e.message)}};
 $('logout').onclick=async()=>{try{await api('logout',{});signedOut();status('Signed out.')}catch(e){status(e.message)}};
 $('refresh').onclick=refresh;
 window.addEventListener('pagehide',()=>{revision++;clear();$('dashboard').hidden=true});
 // The browser can restore a page without running the script a second time.
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
 refresh();
})();

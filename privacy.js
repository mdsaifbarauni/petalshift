'use strict';
let receipt;
const file=document.getElementById('receiptFile'),erase=document.getElementById('erase'),message=document.getElementById('message');
file.onchange=async()=>{
 erase.disabled=true;receipt=null;
 try{const f=file.files[0];if(!f||f.size>2048)throw Error();const r=JSON.parse(await f.text());if(!/^[a-f0-9-]{36}$/.test(r.id)||!/^[a-f0-9]{64}$/.test(r.key))throw Error();receipt=r;erase.disabled=false;message.textContent='Receipt ready.'}catch{message.textContent='Invalid receipt.'}
};
erase.onclick=async()=>{
 if(!receipt||!confirm('Delete this review permanently?'))return;
 erase.disabled=true;
 try{const r=await fetch('/api/review?action=delete',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+receipt.key},body:JSON.stringify({id:receipt.id})});if(!r.ok)throw Error((await r.json()).error);message.textContent='Shared review deleted.';receipt=null}catch(e){message.textContent=e.message;erase.disabled=false}
};

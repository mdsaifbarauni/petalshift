const {test}=require('node:test'),assert=require('node:assert/strict');
test('manifest validates file counts, types and total size',async()=>{
 const {manifest}=await import('./api/review.js');
 assert.equal(manifest([{type:'image/jpeg',size:42},{type:'video/mp4',size:2097153}]).list[1].parts,2);
 for(const files of [[],[{type:'text/html',size:1}],[{type:'video/mp4',size:1},{type:'image/png',size:1}],[{type:'image/png',size:20971521}]])assert.throws(()=>manifest(files))
});
test('review API fails closed when unconfigured',async()=>{
 const {default:handler}=await import('./api/review.js');
 let body,status;await handler({method:'GET',query:{action:'list'},headers:{}},{setHeader(){},status(s){status=s;return this},json(b){body=b}});
 assert.equal(status,503);assert.match(body.error,/not configured/)
});

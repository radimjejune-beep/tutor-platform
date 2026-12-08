import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fetchJson} from '../src/api-request.js';
test('the UI deadline settles even if fetch ignores abort before response headers',async()=>{
 let signal;const start=Date.now();
 await assert.rejects(Promise.race([
  fetchJson('https://example.invalid/api/auth/login',{method:'POST',body:'{}'},25,{fetchImpl:(_url,options)=>{signal=options.signal;return new Promise(()=>{});}}),
  new Promise((_,reject)=>setTimeout(()=>reject(Error('UI stayed pending')),400))
 ]),e=>e.code==='NETWORK_TIMEOUT'&&e.status===0);
 assert.equal(signal.aborted,true);assert.ok(Date.now()-start<350);
});
test('the UI deadline covers a JSON body that ignores abort and a late reply never wins',async()=>{
 let finish;const start=Date.now();
 await assert.rejects(fetchJson('https://example.invalid/api/auth/me',{},25,{fetchImpl:async()=>({status:200,ok:true,json:()=>new Promise(resolve=>{finish=resolve;})})}),e=>e.code==='NETWORK_TIMEOUT');
 finish({token:'not-a-real-token'});await new Promise(resolve=>setTimeout(resolve,10));assert.ok(Date.now()-start<350);
});
test('API deadline also aborts a stalled response body after headers have arrived',async t=>{
 const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});res.flushHeaders();res.write('{"user":');});server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>{server.closeAllConnections();server.close();});const start=Date.now();await assert.rejects(fetchJson('http://127.0.0.1:'+server.address().port,{},150),/Сервер долго не отвечает/);assert.ok(Date.now()-start<2000);
});
test('HTML fallback is not mistaken for a valid successful API response',async t=>{
 const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html>wrong upstream</html>');});server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close();});await assert.rejects(fetchJson('http://127.0.0.1:'+server.address().port),e=>e.status===502);
});
test('normal JSON errors keep their HTTP status and body for authentication handling',async t=>{
 const server=createServer((req,res)=>{res.writeHead(401,{'Content-Type':'application/json'});res.end('{"error":"Войдите снова"}');});server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close();});const {res,data}=await fetchJson('http://127.0.0.1:'+server.address().port);assert.equal(res.status,401);assert.equal(data.error,'Войдите снова');
});

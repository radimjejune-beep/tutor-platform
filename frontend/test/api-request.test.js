import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fetchJson} from '../src/api-request.js';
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

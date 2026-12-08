import test from 'node:test';import assert from 'node:assert/strict';import {createQuizSync} from '../src/quiz-sync.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const snapshot=(revision,offset=0)=>({id:1,revision,server_now:new Date(100000+offset).toISOString()});
test('a delayed HTTP snapshot cannot roll back a newer stream question',async t=>{
 let finish,push;const seen=[];const sync=createQuizSync({read:()=>new Promise(r=>{finish=r;}),stream:(_s,on)=>{push=on;return new Promise(()=>{});},onSnapshot:s=>seen.push(s.revision),pollMs:20});t.after(()=>sync.stop());await sleep(0);push(snapshot(2,20));finish(snapshot(1));await sleep(0);assert.deepEqual(seen,[2]);
});
test('a stream that ignores abort is replaced and HTTP keeps the room usable',async t=>{
 let calls=0,reads=0;const statuses=[],signals=[];const sync=createQuizSync({read:async()=>{reads++;return snapshot(1,reads);},stream:signal=>{calls++;signals.push(signal);return new Promise(()=>{});},onSnapshot:()=>{},onStatus:s=>statuses.push(s),pollMs:8,idleMs:20,retryMs:5});t.after(()=>sync.stop());await sleep(90);assert.ok(calls>=2);assert.ok(reads>=2);assert.ok(signals[0].aborted);assert.ok(statuses.includes('poll'));
});
test('HTTP fallback does not send duplicate overlapping reads; deliberate refresh supersedes a previous read',async t=>{
 let finish,calls=0;const seen=[];const sync=createQuizSync({read:()=>{calls++;return calls===1?new Promise(r=>{finish=r;}):Promise.resolve(snapshot(3,30));},stream:()=>new Promise(()=>{}),onSnapshot:s=>seen.push(s.revision),pollMs:5,idleMs:1000});t.after(()=>sync.stop());await sleep(15);assert.equal(calls,1);await sync.refresh();finish(snapshot(1));await sleep(0);assert.ok(seen.length>=1);assert.ok(seen.every(revision=>revision===3),JSON.stringify(seen));
});
test('closing a room discards old callbacks and does not reconnect',async()=>{
 let push,count=0;const seen=[];const sync=createQuizSync({read:async()=>snapshot(1),stream:(_s,on)=>{count++;push=on;return new Promise(()=>{});},onSnapshot:s=>seen.push(s.revision),pollMs:5,idleMs:10,retryMs:5});await sleep(1);sync.stop();const before=seen.length;push(snapshot(99));await sleep(35);assert.equal(seen.length,before);assert.equal(count,1);
});
test('a revoked membership stops automatic reconnect and a deliberate retry can recover',async t=>{
 let allowed=false,streams=0;const states=[];const sync=createQuizSync({read:async()=>{if(!allowed)throw Object.assign(Error('Forbidden'),{status:403});return snapshot(1);},stream:()=>{streams++;return new Promise(()=>{});},onSnapshot:()=>{},onStatus:s=>states.push(s),pollMs:5,idleMs:20,retryMs:5});t.after(()=>sync.stop());await sleep(20);const count=streams;await sleep(30);assert.equal(streams,count);assert.ok(states.includes('denied'));allowed=true;sync.resume();await sleep(5);assert.ok(states.includes('poll'));
});

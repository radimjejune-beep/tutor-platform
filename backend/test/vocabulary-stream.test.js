'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
test('word quiz stream pushes private state and recovers authoritatively',{skip:!process.env.TEST_DATABASE_URL},async t=>{
 process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;const {query,pool}=require('../src/db');await require('../src/services/migrate').migrate({log:()=>{}});await require('../src/services/schema').ensureAll();
 const person=async(role,tid)=>(await query("INSERT INTO users(role,login,password_hash,full_name,tutor_id) VALUES($1,$2,'fixture',$2,$3) RETURNING *",[role,'vql_'+randomUUID().slice(0,12),tid||null])).rows[0];
 const owner=await person('tutor'),other=await person('tutor'),a=await person('student',owner.id),b=await person('student',owner.id),c=await person('student',owner.id),parent=await person('parent',owner.id);
 const makePupil=async(user,name)=>(await query("INSERT INTO students(tutor_id,user_id,full_name,subject,category) VALUES($1,$2,$3,'Английский язык','adult') RETURNING *",[owner.id,user.id,name])).rows[0];const sa=await makePupil(a,'Анна'),sb=await makePupil(b,'Борис'),sc=await makePupil(c,'Вера');await query('INSERT INTO parent_students(parent_user_id,student_id) VALUES($1,$2)',[parent.id,sa.id]);
 const words=[{term:'garden',translation:'сад'},{term:'river',translation:'река'},{term:'forest',translation:'лес'}];
 const makeSet=async(list=words)=>(await query('INSERT INTO word_sets(tutor_id,title,words,subject) VALUES($1,$2,$3,$4) RETURNING *',[owner.id,'Vocabulary fixture',JSON.stringify(list),'Английский язык'])).rows[0];const set=await makeSet();
 const group=(await query("INSERT INTO groups(tutor_id,name) VALUES($1,'Fixture group') RETURNING *",[owner.id])).rows[0];await query('INSERT INTO group_members(group_id,student_id) VALUES($1,$2),($1,$3)',[group.id,sa.id,sb.id]);
 const server=require('../src/server').listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const sign=require('../src/middleware/auth').signToken,base='http://127.0.0.1:'+server.address().port+'/api/vocabulary-live';
 const req=async(user,path='',method='GET',body)=>{const r=await fetch(base+path,{method,headers:{...(user?{Authorization:'Bearer '+sign(user)}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};};
 const create=async extra=>req(owner,'','POST',{request_key:randomUUID(),set_id:set.id,student_ids:[sa.id],count:2,format:'write',direction:'term',...extra});
 const state=async(user,id)=>(await req(user,'/'+id)).body;const next=async id=>{const s=await state(owner,id);return req(owner,'/'+id+'/advance','POST',{revision:s.revision});};const join=(user,id,leaderboard=false)=>req(user,'/'+id+'/join','POST',{leaderboard});
 const question=async id=>(await query('SELECT questions,question_index FROM vocabulary_live WHERE id=$1',[id])).rows[0];const correct=async id=>{const r=await question(id);return r.questions[r.question_index].expected[0];};

 const connections=[];
 t.after(async()=>{for(const c of connections)c.controller.abort();await new Promise(r=>setTimeout(r,50));server.closeAllConnections();await new Promise(r=>server.close(r));await require('../src/learning/vocabulary-live-hub').close();await pool.end();});
 const watch=async(user,id,studentId)=>{
  const controller=new AbortController();const response=await fetch(base+'/'+id+'/stream'+(studentId?'?student_id='+studentId:''),{headers:{Authorization:'Bearer '+sign(user)},signal:controller.signal});
  const frames=[];const item={controller,response,frames};connections.push(item);
  if(response.status!==200)return item;
  assert.match(response.headers.get('content-type'),/text\/event-stream/);
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  item.read=(async()=>{try{while(true){const {value,done}=await reader.read();if(done)return;buffer+=decoder.decode(value,{stream:true});let end;while((end=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);const data=frame.split('\n').find(x=>x.startsWith('data: '));if(data)frames.push({event:frame.split('\n')[0].slice(7),data:JSON.parse(data.slice(6))});}}}catch(e){if(!controller.signal.aborted)throw e;}finally{await reader.cancel().catch(()=>{});}})();item.read.catch(()=>{});
  return item;
 };
 const until=async(c,predicate,timeout=2500)=>{const at=Date.now();while(Date.now()-at<timeout){const row=c.frames.find(f=>predicate(f));if(row)return row.data;await new Promise(r=>setTimeout(r,15));}assert.fail('Stream did not deliver expected state: '+JSON.stringify(c.frames.map(f=>({event:f.event,status:f.data.status,revision:f.data.revision}))));};
 let room,host,pupil;
 await t.test('additive presence migration keeps members and reruns safely',async()=>{
  room=(await create()).body.id;await query('ALTER TABLE vocabulary_live_members DROP COLUMN last_seen_at');const sql=require('node:fs').readFileSync(require('node:path').join(__dirname,'../migrations/043_vocabulary_live_presence.sql'),'utf8');await query(sql);await query(sql);assert.equal((await query('SELECT COUNT(*)::int n FROM vocabulary_live_members WHERE session_id=$1',[room])).rows[0].n,1);
 });
 await t.test('foreign accounts receive 404 before streaming headers',async()=>{for(const u of [other,b]){const c=await watch(u,room);assert.equal(c.response.status,404);assert.match(c.response.headers.get('content-type'),/application\/json/);}});
 await t.test('a parent cannot mark the child as connected',async()=>{await query('UPDATE vocabulary_live_members SET last_seen_at=NULL WHERE session_id=$1',[room]);const p=await watch(parent,room,sa.id);await until(p,f=>f.event==='snapshot');p.controller.abort();assert.equal((await query('SELECT last_seen_at FROM vocabulary_live_members WHERE session_id=$1',[room])).rows[0].last_seen_at,null);});
 await t.test('join and start reach the other browser through notifications, without polling',async()=>{
  host=await watch(owner,room);pupil=await watch(a,room);await until(host,f=>f.event==='snapshot');await until(pupil,f=>f.event==='snapshot');assert.equal((await join(a,room)).status,200);await until(host,f=>f.data.joined_count===1&&f.data.members[0].online===true);const at=Date.now();assert.equal((await next(room)).status,200);const state=await until(pupil,f=>f.data.status==='question');assert.ok(Date.now()-at<2000);assert.equal(state.question.expected,undefined);assert.equal(state.members,undefined);assert.deepEqual(state.leaderboard,[]);
 });
 await t.test('concurrent room reads complete without taking a second connection inside a locked transaction',async()=>{
  const at=Date.now(),reads=await Promise.all(Array.from({length:20},(_,i)=>req(i%2?a:owner,'/'+room)));
  assert.ok(reads.every(r=>r.status===200),JSON.stringify(reads.map(r=>r.status)));assert.ok(Date.now()-at<5000);
 });
 await t.test('accepted and duplicate answers update the teacher once and reconnect gets current state',async()=>{
  const answer=await correct(room);assert.equal((await req(a,'/'+room+'/answer','POST',{question_index:0,answer})).status,200);await until(host,f=>f.data.answered_count===1);assert.equal((await req(a,'/'+room+'/answer','POST',{question_index:0,answer:'overwrite'})).body.duplicate,true);assert.equal((await query('SELECT COUNT(*)::int n FROM vocabulary_live_answers WHERE session_id=$1',[room])).rows[0].n,1);pupil.controller.abort();pupil=await watch(a,room);const s=await until(pupil,f=>f.data.mine?.submitted);assert.equal(s.status,'question');assert.equal(s.mine.answer,undefined);await next(room);await until(pupil,f=>f.data.status==='reveal'&&f.data.mine.answer_correct===true);
 });
 await t.test('presence becomes stale without changing readiness or exposing roster to pupils',async()=>{pupil.controller.abort();await new Promise(r=>setTimeout(r,40));await query("UPDATE vocabulary_live_members SET last_seen_at=NOW()-INTERVAL '30 seconds' WHERE session_id=$1",[room]);const s=await state(owner,room);assert.equal(s.members[0].joined,true);assert.equal(s.members[0].online,false);});
 await t.test('a server deadline pushes review without a browser read request',async()=>{const id=(await create({seconds:10,count:1})).body.id;await join(a,id);await next(id);await query("UPDATE vocabulary_live SET opened_at=clock_timestamp()-INTERVAL '9.4 seconds' WHERE id=$1",[id]);const stream=await watch(a,id);await until(stream,f=>f.data.status==='question');const at=Date.now();await until(stream,f=>f.data.status==='reveal');assert.ok(Date.now()-at<2300);stream.controller.abort();});
 await t.test('a password change revokes an already-open stream',async()=>{const s=await watch(a,room);await until(s,f=>f.event==='snapshot');await query("UPDATE users SET password_hash='fixture-changed' WHERE id=$1",[a.id]);await query("SELECT pg_notify('lessonfold_vocab_live',$1)",[String(room)]);const error=await until(s,f=>f.event==='access-error');assert.equal(error.status,401);await s.read;});
});

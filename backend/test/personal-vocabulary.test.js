'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');

test('personal vocabulary: author ownership, language boundaries and safe repetition',{skip:!process.env.TEST_DATABASE_URL},async t=>{
  process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
  const {query,pool}=require('../src/db');
  await require('../src/services/migrate').migrate({log:()=>{}});await require('../src/services/schema').ensureAll();
  const person=async(role,tid)=>(await query("INSERT INTO users(role,login,password_hash,full_name,tutor_id) VALUES($1,$2,'fixture',$2,$3) RETURNING *",[role,'personal_'+randomUUID().slice(0,16),tid||null])).rows[0];
  const owner=await person('tutor'),other=await person('tutor'),pupil=await person('student',owner.id),second=await person('student',owner.id),parent=await person('parent',owner.id);
  const student=async user=>(await query("INSERT INTO students(tutor_id,user_id,full_name,category,subject) VALUES($1,$2,$3,'adult','Английский язык') RETURNING *",[owner.id,user.id,user.full_name])).rows[0];
  const child=await student(pupil),sibling=await student(second),self=await student(parent);
  await query('INSERT INTO parent_students(parent_user_id,student_id) VALUES($1,$2),($1,$3)',[parent.id,child.id,self.id]);
  await require('../src/learning/study-subjects').add(child.id,owner.id,'Французский язык');
  const server=require('../src/server').listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const sign=require('../src/middleware/auth').signToken,base='http://127.0.0.1:'+server.address().port+'/api/vocab';
  const req=async(user,path='',method='GET',body)=>{const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+sign(user),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};};
  const add=(user,items,studentId=child.id,subject='Английский язык')=>req(user,'/mine','POST',{student_id:studentId,subject,items});
  const list=(user,subject='Английский язык',studentId=child.id)=>req(user,'?student_id='+studentId+'&subject='+encodeURIComponent(subject));
  const word=async term=>(await query('SELECT * FROM vocab_items WHERE student_id=$1 AND subject=$2 AND term=$3',[child.id,'Английский язык',term])).rows[0];
  t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
  let personal;
  await t.test('a pupil saves a phrase, translation, example and source without awarding progress',async()=>{
    const r=await add(pupil,[{term:'figure   out',translation:'разобраться',example:'I figured it out.',context_note:'В фильме о путешествии',source_url:'https://example.test/episode/1'}]);
    assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.added,1);personal=await word('figure out');
    assert.equal(personal.source,'self');assert.equal(personal.created_by,pupil.id);assert.equal(personal.box,0);assert.equal(personal.reviews,0);assert.equal(personal.context_note,'В фильме о путешествии');
    const rlist=await list(pupil);assert.equal(rlist.status,200);assert.equal(rlist.body.can_manage_personal,true);assert.equal(rlist.body.items.find(x=>x.id===personal.id).can_edit_self,true);
    assert.equal((await list(owner)).body.items.find(x=>x.id===personal.id).context_note,'В фильме о путешествии');
  });
  await t.test('a duplicate personal import cannot overwrite an assigned teacher translation',async()=>{
    await require('../src/services/vocab').addWords({query},child.id,[{term:'teacher word',translation:'original teacher meaning',example:'Original example'}],'tutor',null,'Английский язык');
    const before=await word('teacher word'),r=await add(pupil,[{term:'TEACHER WORD',translation:'overwrite',example:'overwrite'}]);
    assert.equal(r.status,201);assert.equal(r.body.added,0);assert.equal(r.body.skipped,1);assert.deepEqual(await word('teacher word'),before);
    assert.equal((await req(pupil,'/mine/'+before.id,'PATCH',{translation:'overwrite'})).status,403);
    assert.equal((await req(pupil,'/mine/'+before.id,'DELETE')).status,403);
  });
  await t.test('automatic course and set syncing preserves a learner-authored translation and context',async()=>{
    for(const source of ['set','unit'])await require('../src/services/vocab').addWords({query},child.id,[{term:'figure out',translation:'automatic replacement',example:'automatic example'}],source,null,'Английский язык');
    const saved=await word('figure out');assert.equal(saved.translation,'разобраться');assert.equal(saved.example,'I figured it out.');assert.equal(saved.created_by,pupil.id);assert.equal(saved.context_note,personal.context_note);
  });
  await t.test('different languages keep independent cards for the same spelling',async()=>{
    assert.equal((await add(pupil,[{term:'figure out',translation:'another-language fixture'}],child.id,'Французский язык')).body.added,1);
    const french=await list(pupil,'Французский язык'),english=await list(pupil);assert.equal(french.body.items.length,1);assert.equal(french.body.items[0].translation,'another-language fixture');assert.notEqual(french.body.items[0].id,personal.id);assert.ok(english.body.items.every(x=>x.subject==='Английский язык'));
    assert.equal((await add(pupil,[{term:'word'}],child.id,'Несуществующий предмет')).status,422);
  });
  await t.test('words awaiting translation stay saved and do not enter recall exercises until completed',async()=>{
    assert.equal((await add(pupil,[{term:'pending translation',context_note:'Записано на слух'}])).body.added,1);const pending=await word('pending translation');
    const due=await req(pupil,'/due?student_id='+child.id),practice=await req(pupil,'/practice?student_id='+child.id);assert.ok(!due.body.some(x=>x.id===pending.id));assert.ok(!practice.body.words.some(x=>x.id===pending.id));assert.equal((await list(pupil)).body.stats.pending_translation,1);
    assert.equal((await req(pupil,'/mine/'+pending.id,'PATCH',{translation:'теперь есть перевод'})).status,200);assert.ok((await req(pupil,'/due?student_id='+child.id)).body.some(x=>x.id===pending.id));
  });
  await t.test('context edits preserve repetition; meaning edits return the card to practice',async()=>{
    assert.equal((await req(pupil,'/'+personal.id+'/review','POST',{known:true})).status,200);const before=await word('figure out');assert.equal(before.box,1);
    assert.equal((await req(pupil,'/mine/'+personal.id,'PATCH',{context_note:'Другая заметка'})).status,200);const after=await word('figure out');assert.equal(after.box,1);assert.equal(after.reviews,before.reviews);assert.equal(String(after.due_on),String(before.due_on));
    assert.equal((await req(pupil,'/mine/'+personal.id,'PATCH',{translation:'понять, выяснить'})).status,200);assert.equal((await word('figure out')).box,0);
  });
  await t.test('an associated parent can read a child dictionary but can only write their own learning profile',async()=>{
    const view=await list(parent);assert.equal(view.status,200);assert.equal(view.body.can_manage_personal,false);assert.ok(view.body.items.every(x=>!x.can_edit_self));
    assert.equal((await add(parent,[{term:'parent must not add'}])).status,403);assert.equal((await req(parent,'/mine/'+personal.id,'PATCH',{translation:'parent replacement'})).status,403);assert.equal((await req(parent,'/mine/'+personal.id,'DELETE')).status,403);
    const own=await add(parent,[{term:'my own learning',translation:'свои занятия'}],self.id);assert.equal(own.status,201);assert.equal(own.body.added,1);assert.equal((await list(parent,'Английский язык',self.id)).body.can_manage_personal,true);
  });
  await t.test('another student and another tutor cannot read, add, edit or delete cards outside their scope',async()=>{
    for(const user of [second,other]){assert.equal((await list(user)).status,404);assert.equal((await add(user,[{term:'foreign'}])).status,404);assert.equal((await req(user,'/mine/'+personal.id,'PATCH',{translation:'foreign'})).status,404);assert.equal((await req(user,'/mine/'+personal.id,'DELETE')).status,404);}
    assert.equal((await add(pupil,[{term:'sibling'}],sibling.id)).status,404);
  });
  await t.test('invalid URLs, forged author fields and duplicate renames are rejected without losing the card',async()=>{
    const before=await word('figure out');
    for(const body of [{source_url:'javascript:alert(1)'},{source_url:'https://user:password@example.test/'},{created_by:owner.id},{term:''},{context_note:'x'.repeat(1201)}])assert.equal((await req(pupil,'/mine/'+personal.id,'PATCH',body)).status,400);
    assert.equal((await req(pupil,'/mine/'+personal.id,'PATCH',{term:'teacher word'})).status,409);assert.deepEqual(await word('figure out'),before);
    assert.equal((await add(pupil,[{term:'should not exist'},{term:'bad',source_url:'data:text/html,test'}])).status,400);assert.equal(await word('should not exist'),undefined);
  });
  await t.test('concurrent imports deduplicate safely and deleting an owned card leaves assigned words intact',async()=>{
    const requests=await Promise.all([add(pupil,[{term:'concurrent fixture',translation:'one'}]),add(pupil,[{term:'concurrent fixture',translation:'two'}])]);assert.ok(requests.every(r=>r.status===201));assert.equal(requests.reduce((n,r)=>n+r.body.added,0),1);
    const teacher=await word('teacher word');assert.equal((await req(pupil,'/mine/'+personal.id,'DELETE')).status,200);assert.equal(await word('figure out'),undefined);assert.deepEqual(await word('teacher word'),teacher);
  });
});

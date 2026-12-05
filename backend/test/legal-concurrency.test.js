const {src,loadRoutes,call,uniq,hasDb}=require('./helpers');
const test=require('node:test'),assert=require('node:assert/strict');
process.env.JWT_SECRET=process.env.JWT_SECRET||'legal-concurrency-local-fixture-key-12345';
test('parallel family entry and legal publication keep documents unique and accepted versions unchanged',{skip:!hasDb},async t=>{
 const {query,pool}=require(src('db.js'));t.after(()=>pool.end());
 await require(src('services/migrate')).migrate({log:()=>{}});await require(src('services/schema')).ensureAll();
 const {rows:[owner]}=await query("INSERT INTO users(role,login,password_hash,full_name) VALUES('tutor',$1,'local-fixture','Legal race fixture') RETURNING id",[uniq('legal_race_')]);
 const tutor={id:owner.id,tid:owner.id,role:'tutor'};
 const {rows:[parentRow]}=await query("INSERT INTO users(role,login,password_hash,full_name,tutor_id) VALUES('parent',$1,'local-fixture','Parent race fixture',$2) RETURNING id",[uniq('legal_parent_'),owner.id]);
 const parent={id:parentRow.id,tid:owner.id,tutor_id:owner.id,role:'parent'};
 // Two separately loaded route modules simulate two app instances with independent caches.
 const modulePath=require.resolve(src('routes/legal.js'));
 delete require.cache[modulePath];const a=loadRoutes('routes/legal.js').mod.protectedRouter;
 delete require.cache[modulePath];const b=loadRoutes('routes/legal.js').mod.protectedRouter;
 // Force overlapping INSERT snapshots: the old WHERE NOT EXISTS code fails here.
 await query("CREATE FUNCTION legal_race_delay() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.05); RETURN NEW; END $$");
 await query('CREATE TRIGGER legal_race_delay BEFORE INSERT ON legal_documents FOR EACH ROW EXECUTE FUNCTION legal_race_delay()');
 await t.test('twenty simultaneous family/pending requests across independent instances all succeed',async()=>{
  const responses=await Promise.all(Array.from({length:20},(_,i)=>call(i%2?a:b,'GET',i%3?'/family':'/pending',{user:parent})));
  assert.ok(responses.every(r=>r.status===200));
  const {rows}=await query('SELECT kind,COUNT(*)::int n FROM legal_documents WHERE tutor_id=$1 GROUP BY kind',[owner.id]);
  assert.equal(rows.length,4);assert.ok(rows.every(r=>r.n===1));
  const versions=responses.filter(r=>r.body.documents).map(r=>r.body.documents.map(d=>d.id).sort().join(','));assert.equal(new Set(versions).size,1);
 });
 const {rows:[original]}=await query("SELECT * FROM legal_documents WHERE tutor_id=$1 AND kind='privacy'",[owner.id]);
 await query('INSERT INTO document_acceptances(user_id,document_id) VALUES($1,$2)',[parent.id,original.id]);
 await t.test('parallel publications allocate distinct versions and preserve previously accepted text',async()=>{
  const responses=await Promise.all(Array.from({length:12},(_,i)=>call(i%2?a:b,'PUT','/docs/:kind',{user:tutor,params:{kind:'privacy'},body:{title:'Редакция '+i,body:('Текст отдельной редакции '+i+'. ').repeat(6)}})));
  assert.ok(responses.every(r=>r.status===200));assert.deepEqual(responses.map(r=>r.body.version).sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i+2));
  const {rows:[unchanged]}=await query('SELECT * FROM legal_documents WHERE id=$1',[original.id]);assert.equal(unchanged.body,original.body);assert.equal(unchanged.version,1);
  assert.equal((await query('SELECT COUNT(*)::int n FROM document_acceptances WHERE user_id=$1 AND document_id=$2',[parent.id,original.id])).rows[0].n,1);
 });
});

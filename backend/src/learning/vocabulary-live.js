'use strict';
const {randomInt}=require('node:crypto'),{query,transaction}=require('../db'),{accessibleStudentIds}=require('../middleware/auth'),quiz=require('./vocabulary-quiz');
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const terminal=r=>['finished','cancelled'].includes(r.status);
const all=async(db,sql,args)=>(await db.query(sql,args)).rows;
async function roomScope(user,id,studentId,db={query},lock=false){
 const r=(await all(db,'SELECT * FROM vocabulary_live WHERE id=$1 AND tutor_id=$2'+(lock?' FOR UPDATE':''),[id,user.tid]))[0];if(!r)fail(404,'Проверка не найдена');
 let member=null;if(user.role!=='tutor'){
  // Use the transaction's own connection. Requesting a second pooled client
  // while holding a room lock can deadlock when several pupils reconnect.
  const allowed=user.role==='student'?(await all(db,'SELECT id FROM students WHERE user_id=$1',[user.id])).map(x=>x.id):user.role==='parent'?(await all(db,'SELECT student_id AS id FROM parent_students WHERE parent_user_id=$1',[user.id])).map(x=>x.id):[];
  member=(await all(db,`SELECT m.*,s.user_id FROM vocabulary_live_members m JOIN students s ON s.id=m.student_id WHERE m.session_id=$1 AND m.student_id=ANY($2::int[]) AND s.status<>'archived' AND ($3::int IS NULL OR m.student_id=$3) ORDER BY m.student_id LIMIT 1`,[r.id,allowed,studentId||null]))[0];if(!member)fail(404,'Проверка не найдена');}
 return {room:r,member};
}
async function create(user,b){return transaction(async db=>{
 await db.query('SELECT pg_advisory_xact_lock(727018,$1)',[user.id]);
 const previous=(await all(db,'SELECT id FROM vocabulary_live WHERE tutor_id=$1 AND request_key=$2',[user.id,b.request_key]))[0];if(previous)return previous;
 if((await all(db,"SELECT COUNT(*)::int n FROM vocabulary_live WHERE tutor_id=$1 AND status IN ('lobby','question','reveal') AND expires_at>NOW()",[user.id]))[0].n>=10)fail(422,'Завершите предыдущие проверки: одновременно можно открыть не больше 10');
 let ids=[...new Set(b.student_ids||[])],lesson=null,group=null;
 if(b.lesson_id){const sc=await require('./live').scope(user,b.lesson_id,db);if(sc.lesson.status!=='scheduled')fail(409,'Начните проверку в предстоящем занятии');lesson=sc.lesson;ids=sc.members.map(x=>x.student_id);}
 else if(b.group_id){group=(await all(db,'SELECT * FROM groups WHERE id=$1 AND tutor_id=$2',[b.group_id,user.id]))[0];if(!group)fail(404,'Группа не найдена');ids=(await all(db,'SELECT student_id FROM group_members WHERE group_id=$1',[group.id])).map(x=>x.student_id);}
 if(!ids.length||ids.length>50)fail(422,'Выберите от 1 до 50 учеников');
 const students=await all(db,"SELECT id,user_id FROM students WHERE id=ANY($1::int[]) AND tutor_id=$2 AND status<>'archived'",[ids,user.id]);if(students.length!==ids.length)fail(404,'Ученик не найден');if(students.some(x=>!x.user_id))fail(422,'Сначала создайте выбранным ученикам вход в кабинет');
 let words,subject,set=null;
 if(b.set_id){set=(await all(db,'SELECT * FROM word_sets WHERE id=$1 AND tutor_id=$2',[b.set_id,user.id]))[0];if(!set)fail(404,'Набор не найден');words=set.words;subject=set.subject;}
 else {if(!ids.includes(b.vocab_student_id))fail(422,'Для проверки личного словаря выберите его владельца среди участников');subject=await require('./study-subjects').resolve(b.vocab_student_id,user.id,b.subject);words=await all(db,`SELECT term,translation,example FROM vocab_items WHERE student_id=$1 AND subject=$2 AND ($3::boolean OR source<>'self')`,[b.vocab_student_id,subject,ids.length===1||b.include_personal===true]);}
 if(lesson&&lesson.subject!==subject)fail(422,'Язык набора должен совпадать с направлением занятия');
 for(const id of ids)await require('./study-subjects').resolve(id,user.id,subject);
 const questions=quiz.questions(words,{...b,subject});if(!questions.length)fail(422,'Добавьте в источник слова с переводом');
 await db.query('SELECT pg_advisory_xact_lock(727019,0)');
 let code;for(let i=0;i<10;i++){code=String(randomInt(100000,1000000));if(!(await all(db,'SELECT 1 FROM vocabulary_live WHERE code=$1',[code])).length)break;code=null;}if(!code)fail(503,'Не удалось получить код. Попробуйте ещё раз');
 const [r]=await all(db,`INSERT INTO vocabulary_live(tutor_id,request_key,code,title,subject,set_id,group_id,lesson_id,mode,direction,format,seconds,speed_bonus,questions) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,[user.id,b.request_key,code,b.title||set?.title||'Проверка слов',subject,set?.id||null,group?.id||lesson?.group_id||null,lesson?.id||null,b.mode,b.direction,b.format,b.seconds??null,b.speed_bonus,JSON.stringify(questions)]);
 await db.query('INSERT INTO vocabulary_live_members(session_id,student_id) SELECT $1,unnest($2::int[])',[r.id,ids]);return r;
 });}
async function snapshot(user,id,studentId){return transaction(async db=>{
 const {room:r,member}=await roomScope(user,id,studentId,db,true);const now=(await all(db,'SELECT clock_timestamp() now'))[0].now;
 if(!terminal(r)&&new Date(r.expires_at)<=now){await db.query("UPDATE vocabulary_live SET status='cancelled',revision=revision+1,finished_at=NOW() WHERE id=$1",[r.id]);r.status='cancelled';r.revision++;await db.query("SELECT pg_notify('lessonfold_vocab_live',$1)",[String(r.id)]);}
 if(r.status==='question'&&r.seconds&&now-new Date(r.opened_at)>=r.seconds*1000){await db.query("UPDATE vocabulary_live SET status='reveal',revision=revision+1 WHERE id=$1",[r.id]);r.status='reveal';r.revision++;await db.query("SELECT pg_notify('lessonfold_vocab_live',$1)",[String(r.id)]);}
 if(member&&member.user_id===user.id&&user.role==='student')await db.query("UPDATE vocabulary_live_members SET last_seen_at=clock_timestamp() WHERE session_id=$1 AND student_id=$2 AND (last_seen_at IS NULL OR last_seen_at<NOW()-INTERVAL '5 seconds')",[id,member.student_id]);
 const roster=await all(db,`SELECT m.student_id,m.joined_at,m.leaderboard,m.last_seen_at,s.full_name FROM vocabulary_live_members m JOIN students s ON s.id=m.student_id WHERE m.session_id=$1 ORDER BY m.student_id`,[id]);
 const answers=await all(db,'SELECT * FROM vocabulary_live_answers WHERE session_id=$1 ORDER BY question_index,student_id',[id]);
 const summary=m=>{const visible=answers.filter(a=>a.student_id===m.student_id&&(r.status==='finished'||a.question_index<r.question_index||r.status==='reveal'));return {student_id:m.student_id,name:m.full_name,joined:Boolean(m.joined_at),...(user.role==='tutor'?{online:Boolean(m.last_seen_at&&now-new Date(m.last_seen_at)<15000)}:{}),correct:visible.filter(a=>a.correct).length,points:visible.reduce((n,a)=>n+(a.correct?100+a.bonus:0),0),answered:answers.some(a=>a.student_id===m.student_id&&a.question_index===r.question_index),...(user.role==='tutor'?{leaderboard:m.leaderboard}:{})};};
 const q=r.questions[r.question_index],reveal=r.status==='reveal'||r.status==='finished',current=member?answers.find(a=>a.student_id===member.student_id&&a.question_index===r.question_index):null;
 const ownResults=member&&r.status==='finished'?r.questions.map((q,index)=>{const a=answers.find(x=>x.student_id===member.student_id&&x.question_index===index);return {index,term:q.word.term,translation:q.word.translation,example:q.word.example,prompt:q.prompt,given:a?.given||'',correct:a?.correct||false,typo:a?.typo||false,expected:q.expected.join(' | ')};}):undefined;
 const response={id:r.id,title:r.title,code:r.code,subject:r.subject,mode:r.mode,direction:r.direction,format:r.format,status:r.status,revision:r.revision,question_index:r.question_index,total:r.questions.length,seconds:r.seconds,speed_bonus:r.speed_bonus,server_now:now,deadline:r.status==='question'&&r.seconds?new Date(new Date(r.opened_at).getTime()+r.seconds*1000):null,teacher:user.role==='tutor',joined:member?Boolean(member.joined_at):null,leaderboard_opt_in:member?.leaderboard||false,assigned_count:roster.length,joined_count:roster.filter(m=>m.joined_at).length,answered_count:answers.filter(a=>a.question_index===r.question_index).length,
 question:!['lobby','cancelled'].includes(r.status)?{kind:q.kind,prompt:q.prompt,...(q.options?{options:q.options}:{}),...(reveal?{expected:q.expected.join(' | ')}:{})}:null,
 mine:member?{...summary(roster.find(m=>m.student_id===member.student_id)),submitted:Boolean(current),...(reveal&&current?{answer:current.given,answer_correct:current.correct,typo:current.typo,bonus:current.bonus}:{})}:null,
 ...(ownResults?{results:ownResults}:{}),
 ...(user.role==='tutor'?{members:roster.map(m=>{const a=answers.find(a=>a.student_id===m.student_id&&a.question_index===r.question_index);return {...summary(m),...(reveal&&a?{given:a.given,answer_correct:a.correct,typo:a.typo,accepted:Boolean(a.accepted_by)}:{})};}),...(r.status==='finished'?{report:roster.map(m=>({...summary(m),words:r.questions.map((q,index)=>{const a=answers.find(x=>x.student_id===m.student_id&&x.question_index===index);return {term:q.word.term,translation:q.word.translation,given:a?.given||'',correct:Boolean(a?.correct),typo:Boolean(a?.typo)};})}))}:{})}:{}),
 leaderboard:r.mode==='competition'&&['reveal','finished'].includes(r.status)?quiz.ranking(roster.filter(m=>m.joined_at&&m.leaderboard).map(m=>({...summary(m),name:m.full_name.split(/\s+/)[0]}))).map(m=>({name:m.name,correct:m.correct,points:m.points,place:m.place,mine:m.student_id===member?.student_id})):[]};
 return response;
 });}
async function join(user,id,b){return transaction(async db=>{const {room:r,member}=await roomScope(user,id,null,db,true);if(!member||member.user_id!==user.id)fail(403,'Подключитесь из собственного учебного профиля');if((terminal(r)||new Date(r.expires_at)<=new Date())&&!(r.status==='finished'&&member.joined_at))fail(409,'Эта проверка уже завершена');if(!member.joined_at&&r.status!=='lobby')fail(409,'Проверка уже началась. Попросите преподавателя запустить следующую');await db.query('UPDATE vocabulary_live_members SET joined_at=COALESCE(joined_at,NOW()),leaderboard=$3 WHERE session_id=$1 AND student_id=$2',[id,member.student_id,r.mode==='competition'&&b.leaderboard===true]);return {ok:true};});}
async function answer(user,id,b){return transaction(async db=>{const {room:r,member}=await roomScope(user,id,null,db,true);if(!member||member.user_id!==user.id||!member.joined_at)fail(403,'Сначала подключитесь из своего кабинета');
 const previous=(await all(db,'SELECT 1 FROM vocabulary_live_answers WHERE session_id=$1 AND student_id=$2 AND question_index=$3',[id,member.student_id,b.question_index]))[0];if(previous)return {ok:true,duplicate:true};
 const now=(await all(db,'SELECT clock_timestamp() now'))[0].now;if(r.status!=='question'||r.question_index!==b.question_index)fail(409,'Вопрос уже изменился. Обновляем проверку');if(new Date(r.expires_at)<=now||r.seconds&&now-new Date(r.opened_at)>r.seconds*1000)fail(409,'Время ответа истекло');const result=quiz.grade({...r.questions[r.question_index],...(/турец|turkish/i.test(r.subject)?{locale:'tr'}:{})},b.answer);
 await db.query('INSERT INTO vocabulary_live_answers(session_id,student_id,question_index,given,correct,typo,bonus) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,member.student_id,b.question_index,result.given,result.correct,result.typo,result.correct?quiz.bonus(r,now.getTime()):0]);return {ok:true};});}
async function finish(db,r){
 const members=await all(db,'SELECT student_id FROM vocabulary_live_members WHERE session_id=$1 AND joined_at IS NOT NULL',[r.id]);
 const answers=await all(db,'SELECT * FROM vocabulary_live_answers WHERE session_id=$1',[r.id]);
 for(const m of members){const mine=answers.filter(a=>a.student_id===m.student_id);const mistakes=r.questions.filter((q,i)=>!mine.some(a=>a.question_index===i&&a.correct)).map(q=>q.word);await require('../services/vocab').addWords(db,m.student_id,mistakes,'mistake',null,r.subject);await db.query(`INSERT INTO practice_log(student_id,title,mode,correct,total,duration_sec) VALUES($1,$2,'vocab',$3,$4,0)`,[m.student_id,`Онлайн-проверка: ${r.title}`.slice(0,200),mine.filter(a=>a.correct).length,r.questions.length]);}
 await db.query("UPDATE vocabulary_live SET status='finished',finished_at=NOW(),revision=revision+1 WHERE id=$1",[r.id]);
}
async function advance(user,id,b){return transaction(async db=>{const {room:r}=await roomScope(user,id,null,db,true);if(r.revision!==b.revision)fail(409,'Состояние уже изменилось. Обновите проверку');if(terminal(r))return {ok:true};if(new Date(r.expires_at)<=new Date())fail(409,'Срок проверки истёк');
 if(b.action==='cancel'){await db.query("UPDATE vocabulary_live SET status='cancelled',finished_at=NOW(),revision=revision+1 WHERE id=$1",[id]);return {ok:true};}
 if(r.status==='lobby'){if(!(await all(db,'SELECT 1 FROM vocabulary_live_members WHERE session_id=$1 AND joined_at IS NOT NULL',[id])).length)fail(422,'Дождитесь подключения хотя бы одного ученика');await db.query("UPDATE vocabulary_live SET status='question',opened_at=clock_timestamp(),revision=revision+1 WHERE id=$1",[id]);}
 else if(r.status==='question')await db.query("UPDATE vocabulary_live SET status='reveal',revision=revision+1 WHERE id=$1",[id]);
 else if(r.status==='reveal'&&r.question_index<r.questions.length-1)await db.query("UPDATE vocabulary_live SET status='question',question_index=question_index+1,opened_at=clock_timestamp(),revision=revision+1 WHERE id=$1",[id]);
 else if(r.status==='reveal')await finish(db,r);
 return {ok:true};});}
async function accept(user,id,b){return transaction(async db=>{const {room:r}=await roomScope(user,id,null,db,true);if(r.status!=='reveal'||r.question_index!==b.question_index)fail(409,'Засчитать ответ можно при разборе текущего вопроса');const x=await db.query('UPDATE vocabulary_live_answers SET correct=TRUE,accepted_by=$4,bonus=0 WHERE session_id=$1 AND student_id=$2 AND question_index=$3 AND NOT correct RETURNING student_id',[id,b.student_id,b.question_index,user.id]);if(!x.rowCount)fail(404,'Непроверенный ответ не найден');return {ok:true};});}
async function list(user,studentId){const own=user.role==='tutor',ids=own?[]:await accessibleStudentIds(user);if(!own&&studentId&&!ids.includes(studentId))fail(404,'Ученик не найден');return all({query},`SELECT r.id,r.title,r.subject,r.mode,r.status,r.code,r.created_at FROM vocabulary_live r WHERE r.tutor_id=$1 AND ($2::boolean OR EXISTS(SELECT 1 FROM vocabulary_live_members m WHERE m.session_id=r.id AND m.student_id=ANY($3::int[]) AND ($4::int IS NULL OR m.student_id=$4))) AND (r.expires_at>NOW() OR r.status='finished') ORDER BY r.created_at DESC LIMIT 30`,[user.tid,own,ids,studentId||null]);}
async function byCode(user,code){const r=(await all({query},'SELECT id FROM vocabulary_live WHERE code=$1 AND tutor_id=$2',[code,user.tid]))[0];if(!r)fail(404,'Код не найден или проверка недоступна');await roomScope(user,r.id);return r;}
// Notifications follow a successful commit. A missed notification cannot undo
// an accepted answer: stream heartbeats and HTTP fallback reconcile state.
const announce=(fn,idOf)=>async(...args)=>{const result=await fn(...args);const id=idOf(args,result);await query("SELECT pg_notify('lessonfold_vocab_live',$1)",[String(id)]).catch(()=>{});return result;};
module.exports={create:announce(create,(_args,result)=>result.id),snapshot,join:announce(join,args=>args[1]),answer:announce(answer,args=>args[1]),advance:announce(advance,args=>args[1]),accept:announce(accept,args=>args[1]),list,byCode};

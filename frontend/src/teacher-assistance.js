const start=l=>Date.parse(l.starts_at),end=l=>start(l)+(Number(l.duration_min)||60)*60000;
export function teachingFocus(d,now=Date.now()){
 const lessons=[...(d.today||[])].filter(l=>l.status==='scheduled'&&Number.isFinite(start(l))&&end(l)>now).sort((a,b)=>start(a)-start(b)),lesson=lessons.find(l=>start(l)<=now)||lessons[0];
 const reviews=d.attention?.homework_to_check||[],unfinished=[...(d.attention?.unmarked_lessons||[])].filter(l=>Number.isFinite(start(l))&&end(l)<=now).sort((a,b)=>start(a)-start(b));
 const tasks=[];
 if(lesson)tasks.push({kind:'lesson',lesson,label:start(lesson)<=now?'Занятие уже идёт':'Следующее занятие',title:lesson.group_name||lesson.student_name||'Урок',text:lesson.subject||lesson.topic||'Занятие',href:`/lesson/${lesson.id}`,cta:start(lesson)<=now?'Продолжить урок':'Подготовиться к уроку',icon:'video'});
 if(reviews.length)tasks.push({kind:'review',label:'Ждут обратной связи',title:'Проверить работы',text:`Работ в очереди: ${reviews.length}`,href:'/homework?status=submitted',cta:'Открыть проверку',icon:'check'});
 if(unfinished.length)tasks.push({kind:'recap',label:'После занятия',title:unfinished[0].student_name||'Сохранить итог урока',text:'Занятие закончилось: уточните статус и сохраните, что прошли.',href:`/lesson/${unfinished[0].id}`,cta:'Подвести итог',icon:'book'});
 if(!tasks.length)tasks.push({kind:'prepare',label:'Спокойное время для подготовки',title:'Материалы к следующему уроку',text:'Выберите готовое упражнение или соберите свою подборку.',href:'/library',cta:'Открыть библиотеку',icon:'library'});
 return {primary:tasks[0],others:tasks.slice(1,3)};
}
export function homeworkStarter(kind,{topic='',hasMaterials=false}={}){
 const theme=topic.trim()?` по теме «${topic.trim()}»`:'';
 if(kind==='question')return `1. Запишите, что осталось непонятным${theme}.\n2. Подготовьте свой пример или вопрос к следующему занятию.\n3. Коротко объясните, на каком шаге возникло затруднение.`;
 if(kind==='practice')return `1. ${hasMaterials?'Выполните прикреплённые упражнения':'Подготовьте три собственных примера'+theme}.\n2. Объясните решение или выбор ответа в одном из примеров.\n3. Проверьте работу по записям урока и отметьте вопросы.`;
 return `1. Повторите материал${theme} по записям урока.\n2. ${hasMaterials?'Выполните прикреплённые задания':'Запишите три примера, которые помогут вспомнить тему'}.\n3. Отметьте один момент, который хотите обсудить на следующем занятии.`;
}
export function appendStarter(current,starter){return current.trim()?current.trimEnd()+'\n\n'+starter:starter;}
export function dateAfter(day,days){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}

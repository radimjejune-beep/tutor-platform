// Group existing destinations; this module never grants access to a route.
export const routeMatches=(path,to)=>to==='/'?path==='/':path===to||path.startsWith(to+'/');
export function workspaceNavigation(nav,role,path,view=''){
 const by=to=>nav.find(x=>x.to===to),pick=paths=>paths.map(by).filter(Boolean),extra=(to,label,icon='grid')=>({to,label,icon});
 if(role==='learner'){const items=nav.map(n=>({...n,key:n.to,items:[n],active:n.to==='/'&&(path.startsWith('/learn-course/')||path==='/marketplace/mine')||routeMatches(path,n.to)&&!(n.to==='/marketplace'&&path==='/marketplace/mine')}));return {primary:items,context:[],key:items.find(x=>x.active)?.key||'more'};}
 let primary;
 if(role==='tutor'){
  const lessons=[...pick(['/schedule','/homework','/diagnostics']),extra('/word-check','Проверка слов','quiz')];
  const materials=nav.filter(x=>x.group==='Материалы').sort((a,b)=>(a.to==='/library'?-1:0)-(b.to==='/library'?-1:0));
  const more=[extra('/settings/plan','Подписка','wallet'),...nav.filter(x=>x.group==='Учёт'),extra('/shop','Готовые уроки','grid'),extra('/help','Помощь','book'),extra('/profile','Профиль','user')];
  primary=[{key:'today',to:'/',label:'Сегодня',icon:'home',items:pick(['/','/schedule','/homework'])},{key:'lessons',to:'/schedule',label:'Уроки',icon:'calendar',items:lessons},{key:'students',to:'/students',label:'Ученики',icon:'users',items:[...pick(['/students']),extra('/groups','Группы','users'),extra('/leads','Заявки','note')]},{key:'materials',to:materials[0]?.to||'/library',label:'Материалы',icon:'layers',items:materials},{key:'more',to:'/more',label:'Ещё',icon:'grid',items:more}];
 }else{
  primary=[{key:'today',to:'/',label:'Сегодня',icon:'home',items:pick(['/','/schedule','/homework'])},{key:'lessons',to:'/schedule',label:'Уроки',icon:'calendar',items:pick(['/schedule','/homework','/diagnostics'])},{key:'words',to:'/words',label:by('/words')?.label||'Словарь',icon:'cards',items:[...pick(['/words','/coach','/grammar','/notebook','/theory']),extra('/word-check','Проверки слов','quiz')]},{key:'progress',to:'/progress',label:'Прогресс',icon:'chart',items:pick(['/progress'])},{key:'more',to:'/more',label:'Ещё',icon:'grid',items:nav.filter(x=>!['/','/schedule','/homework','/words','/coach','/grammar','/notebook','/theory','/progress','/diagnostics'].includes(x.to))}];
 }
 let group=path==='/'?primary[0]:primary.slice(1).flatMap(p=>p.items.filter(x=>routeMatches(path,x.to)).map(x=>({group:p,length:x.to.length}))).sort((a,b)=>b.length-a.length)[0]?.group;
 if(!group){if(/^\/lesson\//.test(path)||/^\/(writing|workouts)\//.test(path))group=primary.find(x=>x.key==='lessons');else if(role==='tutor'&&(path.startsWith('/notebook')||path.startsWith('/learn-course/')||path.startsWith('/marketplace')))group=primary.find(x=>x.key==='materials');else group=primary.at(-1);}
 let context=group.items;
 if(group.key==='today')context=pick(['/','/schedule','/homework']).map(x=>x.to==='/'?{...x,label:'Обзор'}:x);
 if(role==='tutor'&&path==='/settings/plan')context=[{to:'/settings/plan',label:'Тарифы',selected:view!=='billing'},{to:'/settings/plan?view=billing',label:'Оплата и счета',selected:view==='billing'}];
 if(group.key==='more'&&path!=='/settings/plan')context=group.items;
 const selectionPath=role==='tutor'&&path.startsWith('/notebook')?(by('/notebook')?path:'/grammar'):role==='tutor'&&(path.startsWith('/learn-course/')||path.startsWith('/marketplace'))?'/market':path;
 const selected=context.filter(x=>routeMatches(selectionPath,x.to.split('?')[0])).sort((a,b)=>b.to.length-a.to.length)[0]?.to;
 return {key:group.key,primary:primary.map(x=>({...x,active:x.key===group.key})),context:context.map(x=>({...x,selected:x.selected??x.to===selected}))};
}

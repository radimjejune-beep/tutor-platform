import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {workspaceNavigation} from '../src/workspace-navigation.js';
import {journalWeek,shiftDay} from '../src/journal-calendar.js';
const shell=readFileSync(new URL('../src/Shell.jsx',import.meta.url),'utf8');
const actualNav=name=>JSON.parse(JSON.stringify(vm.runInNewContext('('+shell.match(new RegExp('export const '+name+' = (\\[[\\s\\S]*?\\n\\]);'))[1]+')')));
const tutor=actualNav('TUTOR_NAV'),client=actualNav('CLIENT_NAV');
test('every existing teacher and client destination remains reachable in grouped navigation',()=>{
 for(const [role,nav] of [['tutor',tutor],['student',client],['parent',client]]){
  const n=workspaceNavigation(nav,role,'/');
  const paths=new Set(n.primary.flatMap(x=>x.items.map(i=>i.to)));
  for(const item of nav)assert.ok(paths.has(item.to),`${role}: missing ${item.to}`);
  assert.equal(n.primary.filter(x=>x.active).length,1);
 }
});
test('deep pages select their own group and subscription billing has one selected tab',()=>{
 for(const [path,key] of [['/homework/7/review/9','lessons'],['/students/3/finance','students'],['/groups/3','students'],['/notebook/3','materials'],['/learn-course/4','materials'],['/library/tasks/4','materials'],['/settings/plan','more']])assert.equal(workspaceNavigation(tutor,'tutor',path).key,key,path);
 for(const view of ['','billing']){const n=workspaceNavigation(tutor,'tutor','/settings/plan',view);assert.equal(n.context.filter(x=>x.selected).length,1);assert.equal(n.context.find(x=>x.selected).label,view?'Оплата и счета':'Тарифы');}
 assert.equal(workspaceNavigation(client,'parent','/family').key,'more');
 assert.equal(workspaceNavigation(client,'student','/word-check/5').key,'words');
});
test('grouping never restores subject-filtered material pages or grants teacher links to children',()=>{
 const nav=tutor.filter(n=>!['/grammar','/bank','/wordsets'].includes(n.to));
 const paths=workspaceNavigation(nav,'tutor','/library').primary.flatMap(x=>x.items.map(i=>i.to));
 for(const p of ['/grammar','/bank','/wordsets'])assert.ok(!paths.includes(p));
 for(const role of ['student','parent']){
  const children=workspaceNavigation(client,role,'/').primary.flatMap(x=>x.items.map(i=>i.to));
  for(const p of ['/students','/finance','/settings','/leads'])assert.ok(!children.includes(p));
 }
});
test('self-study course and owned-course pages do not activate the catalogue alongside home',()=>{
 const nav=[{to:'/'},{to:'/marketplace'},{to:'/purchases'},{to:'/profile'}];
 for(const path of ['/learn-course/12','/marketplace/mine','/']){const n=workspaceNavigation(nav,'learner',path);assert.deepEqual(n.primary.filter(x=>x.active).map(x=>x.to),['/']);}
 assert.deepEqual(workspaceNavigation(nav,'learner','/marketplace/courses/test').primary.filter(x=>x.active).map(x=>x.to),['/marketplace']);
});
test('journal weeks and shifts cross month, year, leap-day and DST boundaries without losing a day',()=>{
 assert.deepEqual(journalWeek('2026-12-09'),['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13']);
 assert.deepEqual(journalWeek('2027-01-01'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(shiftDay('2028-02-28'), '2028-02-29');assert.equal(shiftDay('2028-03-01',-1),'2028-02-29');
 for(const day of ['2026-03-29','2026-10-25'])assert.equal(shiftDay(shiftDay(day),-1),day);
});

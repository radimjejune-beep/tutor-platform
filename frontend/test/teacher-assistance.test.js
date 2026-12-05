import test from 'node:test';
import assert from 'node:assert/strict';
import {teachingFocus,homeworkStarter,appendStarter,dateAfter} from '../src/teacher-assistance.js';
const now=Date.parse('2026-12-05T12:00:00Z'),lesson=(id,starts_at,status='scheduled')=>({id,starts_at,status,duration_min:60,student_name:'Тестовый ученик',subject:'Французский язык'});
test('ongoing lessons come before preparation; finished and cancelled lessons are never offered as a lesson to start',()=>{
 const d={today:[lesson(1,'2026-12-05T14:00:00Z'),lesson(2,'2026-12-05T11:30:00Z'),lesson(3,'2026-12-05T10:00:00Z'),lesson(4,'2026-12-05T12:00:00Z','cancelled')],attention:{homework_to_check:[{}],unmarked_lessons:[]}};
 const focus=teachingFocus(d,now);assert.equal(focus.primary.lesson.id,2);assert.equal(focus.primary.cta,'Продолжить урок');assert.equal(focus.others[0].kind,'review');assert.equal(d.today.length,4);
 d.today=[lesson(1,'2026-12-05T14:00:00Z')];assert.equal(teachingFocus(d,now).primary.cta,'Подготовиться к уроку');
});
test('follow-up suggestions refer only to lessons whose end has passed and preserve specific lesson links',()=>{
 const d={today:[],attention:{unmarked_lessons:[lesson(2,'2026-12-05T14:00:00Z'),lesson(1,'2026-12-05T09:00:00Z')],homework_to_check:[]}};
 assert.equal(teachingFocus(d,now).primary.href,'/lesson/1');assert.equal(teachingFocus({today:[],attention:{}},now).primary.kind,'prepare');
});
test('homework starters preserve a teacher draft and never invent attached materials',()=>{
 const plain=homeworkStarter('repeat',{topic:'Être',hasMaterials:false}),attached=homeworkStarter('practice',{hasMaterials:true});assert.ok(plain.includes('Être'));assert.ok(!plain.includes('прикреплённые'));assert.ok(attached.includes('прикреплённые'));assert.equal(appendStarter('Моя инструкция',plain),'Моя инструкция\n\n'+plain);assert.equal(appendStarter('',plain),plain);assert.equal(dateAfter('2026-12-30',3),'2027-01-02');
});

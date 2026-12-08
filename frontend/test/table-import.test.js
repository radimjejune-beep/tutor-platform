import test from 'node:test';import assert from 'node:assert/strict';
import {parseTable,tableMatrix,pasteCells,tablePrompt} from '../src/table-import.js';
test('Markdown from a chat keeps Turkish letters, escaped pipes and inline mathematics',()=>{
 const t=parseTable('| **Слово** | Пояснение |\n| --- | :---: |\n| ışık | свет |\n| şeker | `|x|` и \\frac{1}{2} |\n| A \\| B | строка<br>ещё |');assert.deepEqual(t.headers,['Слово','Пояснение']);assert.equal(t.rows[0][0],'ışık');assert.equal(t.rows[1][1],'|x| и \\frac{1}{2}');assert.equal(t.rows[2][0],'A | B');assert.equal(t.rows[2][1],'строка\nещё');
});
test('tabular clipboard and quoted CSV preserve empty final cells, quotes and embedded newlines',()=>{
 assert.deepEqual(parseTable('A\tB\n1\t2\n3\t').rows,[['1','2'],['3','']]);assert.deepEqual(parseTable('A;B\n"one; two";"line 1\nline 2"').rows,[['one; two','line 1\nline 2']]);assert.deepEqual(parseTable('A,B\n"say ""hi""",ok').rows,[['say "hi"','ok']]);
});
test('fenced JSON and headerless tables become the existing content format',()=>{
 assert.deepEqual(parseTable('```json\n{"headers":["N","Word"],"rows":[[1,"bir"],[2,"iki"]]}\n```').rows,[['1','bir'],['2','iki']]);const t=parseTable('one\tbir\ntwo\tiki',{firstRowHeader:false});assert.deepEqual(t.headers,['Столбец 1','Столбец 2']);assert.equal(t.rows.length,2);
});
test('oversized and ragged tables are rejected rather than silently truncated',()=>{
 for(const text of ['A\tB\n1\n2\t3',Array.from({length:33},(_,i)=>'a'+i+'\tb').join('\n'),'A\tB\tC\tD\tE\tF\tG\n1\t2\t3\t4\t5\t6\t7','A\n'+'x'.repeat(2001)])assert.throws(()=>parseTable(text));assert.throws(()=>parseTable('{"headers":["A"],"rows":[[{"evil":1}]]}'));
});
test('pasting a cell range expands the table while preserving surrounding content',()=>{
 const original={type:'table',headers:['A','B'],rows:[['keep','old'],['stay','still']]};const t=pasteCells(original,[['x','y'],['z','w']],0,1);assert.deepEqual(t.rows,[['keep','x','y'],['stay','z','w']]);assert.equal(original.rows[0][1],'old');assert.throws(()=>pasteCells(original,[Array(6).fill('a')],0,1));
});
test('a generated prompt describes the import contract and includes no student-specific data',()=>{
 const p=tablePrompt({subject:'Турецкий язык',topic:'Личные местоимения',level:'A1'});assert.ok(p.includes('Турецкий язык'));assert.ok(p.includes('Markdown'));assert.ok(p.includes('Не включай имена'));assert.ok(p.includes('Личные местоимения'));
});

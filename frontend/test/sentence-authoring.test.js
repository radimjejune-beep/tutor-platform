import test from 'node:test';
import assert from 'node:assert/strict';
import {sentenceModel,sentenceSource,changeSentence,setSentenceField} from '../src/games/sentence-model.js';
import {connectPair,moveBefore,placeBankCard} from '../src/games/card-moves.js';
import {activityUrl,activitySlug,activityEmbed} from '../src/activity-link.js';
import {supplementaryFiles} from '../src/games/media-files.js';
import {grammarLanguage,subjectNavigation} from '../src/subject-workspace.js';
test('a complete sentence becomes a gap and word bank without the author typing markup',()=>{
 const plain={text:'She goes to school.',fields:[]};const marked=setSentenceField(plain,4,8,['goes']);assert.equal(sentenceSource(marked),'She [goes] to school.');assert.equal(marked.text,plain.text);assert.deepEqual(plain.fields,[]);
 assert.equal(setSentenceField(marked,5,7,['go']),null);
});
test('editing the surrounding sentence moves fields, but editing an answer clears its stale hidden key',()=>{
 const model=sentenceModel('She [goes] to [school].');let changed=changeSentence(model,'Today she goes to school.');assert.equal(sentenceSource(changed),'Today she [goes] to [school].');changed=changeSentence(changed,'Today she walks to school.');assert.equal(sentenceSource(changed),'Today she walks to [school].');
 const at=changeSentence(sentenceModel('[go] now'),'We go now');assert.equal(sentenceSource(at),'We [go] now');
});
test('inline choices keep explicit correct indices, repeated words, accepted variants and emoji around selections',()=>{
 const raw='🙂 She [work|*works] here. They [*work|works] there.';const model=sentenceModel(raw,'inline');assert.equal(model.text,'🙂 She works here. They work there.');assert.equal(sentenceSource(model,'inline'),raw);
 const altered=setSentenceField(model,model.fields[0].start,model.fields[0].end,['worked','works','work'],1,0);assert.equal(sentenceSource(altered,'inline'),'🙂 She [worked|*works|work] here. They [*work|works] there.');
 assert.equal(sentenceSource(sentenceModel('I [do not|don’t] know.')),'I [do not|don’t] know.');
});
test('drag placement preserves unique card identity, replaces destinations and permits changing answers',()=>{
 assert.deepEqual(moveBefore([1,2,3],3,1),[3,1,2]);assert.deepEqual(moveBefore([1,2,3],1,null),[2,3,1]);assert.deepEqual(moveBefore([1,2],1,1),[1,2]);
 assert.deepEqual(placeBankCard([7,8,null],7,1),[null,7,null]);assert.deepEqual(placeBankCard([7,8],7,-1),[7,8]);assert.deepEqual(connectPair({0:1,1:0,2:2},0,0),{0:0,2:2});
});
test('named links retain the unguessable token and embed attributes cannot be broken by a title',()=>{
 const loc={origin:'https://lessonfold.ru',pathname:'/'};const token='f'.repeat(64);assert.equal(activitySlug('Семья / Être & avoir'),'semya-etre-avoir');assert.equal(activityUrl(token,'Моя семья',loc),'https://lessonfold.ru/#/activity/'+token+'/moya-semya');
 const embed=activityEmbed(token,'A "quote" <script> & answer',loc);assert.ok(embed.includes('&quot;quote&quot;'));assert.ok(embed.includes('&lt;script&gt;'));assert.ok(!embed.includes('<script>'));assert.ok(embed.includes('?embed=1'));
});
test('embedded listening, board and nested slide media are not repeated as downloads; extra resources remain',()=>{
 const item={kind:'deck',html:JSON.stringify({slides:[{game:{type:'sheet',blocks:[{t:'listening',audio:1,options:[{image:2}]}]}},{game:{type:'board',bg:3,elements:[{audio:4}]}}]}),files:[1,2,3,4,5].map(id=>({id:String(id)}))};assert.deepEqual(supplementaryFiles(item),[{id:'5'}]);assert.deepEqual(supplementaryFiles({files:[{id:7}],game:{type:'sheet',blocks:[]}}),[{id:7}]);
});
test('biology and chemistry get their own notebooks, French gets French grammar; shared tools remain',()=>{
 const nav=[{to:'/grammar',label:'Грамматика'},{to:'/homework',label:'Задания'}];for(const subject of ['Биология','Химия','История','Математика']){assert.equal(grammarLanguage(subject),null);assert.deepEqual(subjectNavigation(nav,subject,true).map(x=>x.to),['/notebook','/homework']);}
 assert.equal(grammarLanguage('Французский язык'),'Французский язык');assert.equal(subjectNavigation(nav,'Английский язык')[0].to,'/grammar');assert.equal(nav[0].label,'Грамматика');
});

const test=require('node:test'),assert=require('node:assert/strict'),{gameSchema,grade}=require('../src/services/games');
const samples=[{type:'match',pairs:[{a:'one',b:'один'},{a:'two',b:'два'}]},{type:'order',sentences:['I like books.']},{type:'gaps',text:'She [goes] home.'},{type:'groups',groups:[{name:'A',items:['a']},{name:'B',items:['b']}]},{type:'sheet',blocks:[{t:'inline',text:'She [go|*goes] home.'}]},{type:'quick',template:'quiz',items:[{q:'Hi',a:'Привет'}]},{type:'board',elements:[]}];
test('every existing exercise accepts a known visual style, keeps it on save and rejects unknown CSS data',()=>{
 for(const sample of samples){assert.ok(gameSchema.safeParse(sample).success);for(const appearance of ['original','color','night','paper']){const parsed=gameSchema.parse({...sample,appearance});assert.equal(parsed.appearance,appearance);}assert.equal(gameSchema.safeParse({...sample,appearance:'url(evil)'}).success,false);}
});
test('visual style never changes authoritative grades or the original game',()=>{
 const game={type:'gaps',text:'She [goes] home.'};const result=grade(game,{gaps:['goes']});for(const appearance of ['original','color','night','paper'])assert.deepEqual(grade({...game,appearance},{gaps:['goes']}),result);assert.equal(game.appearance,undefined);
});

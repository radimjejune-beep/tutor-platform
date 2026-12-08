'use strict';
const {randomInt}=require('node:crypto');
const normalize=(v,locale)=>String(v??'').normalize('NFKC').replace(/[’‘ʼ]/g,"'").trim().replace(/\s+/g,' ').toLocaleLowerCase(locale);
const variants=v=>String(v||'').split('|').map(v=>v.trim()).filter(Boolean);
function shuffle(input){const a=[...input];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
function distance(a,b){const x=[...a],y=[...b];if(Math.abs(x.length-y.length)>1)return 2;let row=y.map((_,i)=>i+1);row.unshift(0);for(let i=1;i<=x.length;i++){const next=[i];for(let j=1;j<=y.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(x[i-1]===y[j-1]?0:1));row=next;}return row[y.length];}
function assess(expected,given,locale){const norm=v=>normalize(v,locale),n=norm(given),correct=expected.some(x=>norm(x)===n);return {correct,typo:!correct&&n.length>=4&&expected.some(x=>norm(x).length>=4&&distance(norm(x),n)===1)};}
function questions(words,settings){
 const locale=/турец|turkish/i.test(settings.subject||'')?'tr':undefined,norm=v=>normalize(v,locale);
 const groups=new Map();for(const word of words){if(!word.term?.trim()||!word.translation?.trim())continue;const prompt=settings.direction==='translation'?word.term:word.translation,key=norm(prompt);if(!groups.has(key))groups.set(key,{word:{term:word.term,translation:word.translation,example:word.example||null},prompt,expected:[]});const q=groups.get(key);q.expected.push(...variants(settings.direction==='translation'?word.translation:word.term));}
 const all=[...groups.values()];for(const q of all)q.expected=[...new Map(q.expected.map(x=>[norm(x),x])).values()];
 const pool=[...new Map(all.flatMap(q=>q.expected).map(x=>[norm(x),x])).values()];
 return shuffle(all).slice(0,settings.count).map((q,i)=>{let kind=settings.format==='mixed'?(i%2?'write':'choice'):settings.format;const wrong=shuffle(pool.filter(x=>!q.expected.some(a=>norm(a)===norm(x)))).slice(0,3);if(kind==='choice'&&!wrong.length){if(settings.format==='mixed')kind='write';else throw Object.assign(Error('Для выбора ответа нужны разные переводы. Выберите письменный ответ.'),{status:422});}const options=kind==='choice'?shuffle([q.expected[0],...wrong]):undefined;return {...q,kind,...(locale?{locale}:{}),...(options?{options,correct_index:options.indexOf(q.expected[0])}:{})};});
}
function grade(q,given){if(q.kind==='choice'){if(!Number.isInteger(given)||given<0||given>=q.options.length)throw Object.assign(Error('Выберите один из предложенных ответов'),{status:400});return {given:q.options[given],correct:given===q.correct_index,typo:false};}if(typeof given!=='string'||given.length>400||!given.trim())throw Object.assign(Error('Введите ответ'),{status:400});return {given:given.trim(),...assess(q.expected,given,q.locale)};}
function bonus(room,now){if(!room.speed_bonus||!room.seconds)return 0;return Math.max(0,Math.min(20,Math.floor(20*(1-(now-new Date(room.opened_at).getTime())/(room.seconds*1000)))));}
function ranking(rows){const sorted=[...rows].sort((a,b)=>b.correct-a.correct||b.points-a.points);let place=0;return sorted.map((m,i)=>{if(!i||m.correct!==sorted[i-1].correct||m.points!==sorted[i-1].points)place=i+1;return {...m,place};});}
module.exports={normalize,variants,assess,questions,grade,bonus,ranking};

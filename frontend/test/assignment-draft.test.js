import test from 'node:test';
import assert from 'node:assert/strict';
import {assignmentDraftKey as key,assignmentPresetItems} from '../src/assignment-draft.js';

test('homework drafts cannot replace the material, recipient or direction from a different creation link',()=>{
  assert.equal(key(),'assign:new');
  const a=key({items:[5],students:[3],subject:'Английский язык'});
  for(const intent of [{items:[6],students:[3],subject:'Английский язык'},{items:[5],students:[4],subject:'Английский язык'},{items:[5],students:[3],subject:'Французский язык'}])assert.notEqual(key(intent),a);
  assert.notEqual(key({items:[5]}),key());
  assert.notEqual(key({items:[5,6]}),key({items:[6,5]}));
});
test('editing and lesson drafts keep their existing identity; recipient order and duplicate IDs are stable',()=>{
  assert.equal(key({assignmentId:8,items:[5]}),'assign:8');
  assert.equal(key({lessonId:9,items:[5]}),'assign:new:lesson:9');
  assert.equal(key({students:[3,4]}),key({students:[4,3,3]}));
  assert.equal(key({items:['5',5,0,-1,NaN]}),key({items:[5]}));
});

test('homework started from a lesson includes its materials, while explicit choices and existing assignments stay intact',()=>{
  const lesson={items:[{id:5},{id:8}]};
  assert.deepEqual(assignmentPresetItems({lesson}),[5,8]);
  assert.deepEqual(assignmentPresetItems({lesson,presetItems:[9]}),[9]);
  assert.deepEqual(assignmentPresetItems({lesson,assignment:{library_item_ids:[]}}),[]);
  assert.deepEqual(assignmentPresetItems({lesson,assignment:{library_item_ids:[2]}}),[2]);
  assert.deepEqual(lesson.items,[{id:5},{id:8}]);
});

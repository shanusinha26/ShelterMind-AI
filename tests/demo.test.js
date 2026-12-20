import test from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../src/demo-transport.js';

test('static portfolio transport uses in-memory rules, no external providers, and exports comparison data',async()=>{
  const brief={location:'Fictional demo',household:5,area:36,climate:'tropical',materials:['timber'],currency:'INR',budget:200000,unitRate:4200};
  const post=change=>api('/api/plans',{method:'POST',body:JSON.stringify({...brief,...change})});
  assert.equal((await api('/api/health')).staticDemo,true);
  const {plan}=await post({});assert.equal(plan.mode,'rules-preview');assert.equal(plan.cost.total,166320);assert.equal(plan.alternatives.length,3);
  assert.equal((await api('/api/plans')).plans[0].id,plan.id);
  assert.deepEqual((await api('/api/plans/'+plan.id)).plan,plan);
  await assert.rejects(()=>post({mode:'agent'}),/local rules only/);
  await assert.rejects(()=>post({weather:{enabled:true}}),/local rules only/);
});

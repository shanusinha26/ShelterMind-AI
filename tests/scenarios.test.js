import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlan} from '../src/planner.js';
import {compareScenarios,reviewMaterials,withScenarioReview} from '../src/scenarios.js';
import {projectPoint} from '../public/visualization.js';

const brief={location:'Fictional site',household:5,area:36,climate:'tropical',materials:['timber','roofing sheets','unknown stock'],budget:200000,currency:'INR',unitRate:4200};
test('comparison changes geometry and cost while preserving the submitted plan and valid totals',()=>{
  const original=createPlan(brief),before=structuredClone(original);
  const [base,compact,privacy]=compareScenarios(original);
  assert.deepEqual(original,before);assert.deepEqual(base.zones,original.zones);
  assert.deepEqual([base.area,compact.area,privacy.area],[36,30.6,41.4]);
  assert.equal(base.delta,0);assert.ok(compact.delta<0);assert.ok(privacy.delta>0);
  assert.ok(compact.zones[0].width<base.zones[0].width);assert.ok(privacy.zones[0].width>base.zones[0].width);
  for(const scenario of [base,compact,privacy]){assert.deepEqual(scenario.audit.map(x=>x.status),['pass','pass','required']);assert.equal(scenario.cost.currency,'INR');assert.equal(scenario.cost.budget,brief.budget);}
});
test('scenario limits are bounded and absent rates never produce invented costs',()=>{
  for(const area of [12,300]){
    const scenarios=compareScenarios(createPlan({...brief,area,unitRate:null}));
    for(const s of scenarios){assert.ok(s.area>=12&&s.area<=300);assert.equal(s.cost.status,'rate-needed');assert.equal(s.delta,null);assert.equal(s.audit[1].status,'pending');}
  }
});
test('material questions are grounded in exact inventory with explicit uncertainty',()=>{
  const review=reviewMaterials(brief);
  assert.deepEqual(review.map(x=>x.material),brief.materials);assert.ok(review.every(x=>x.status==='unverified'&&typeof x.question==='string'));
  assert.match(review[0].question,/moisture/);assert.match(review[2].question,/exact product/);
  const legacy=createPlan(brief);assert.equal(withScenarioReview(legacy).alternatives.length,3);assert.equal(legacy.alternatives,undefined);
});
test('orthographic projection rotates and tilts normalized geometry',()=>{
  assert.deepEqual(projectPoint(10,0,0,0,40),{x:10,y:0,depth:0});
  const quarter=projectPoint(10,0,0,90,30);assert.ok(Math.abs(quarter.x)<1e-10);assert.ok(Math.abs(quarter.y-5)<1e-10);
  assert.ok(projectPoint(0,0,10,0,40).y<0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { openStore } from '../src/store.js';
import { createPlanningService } from '../src/agent.js';

test('API saves, lists, retrieves plans; rejects invalid inputs and serves UI', async t => {
  const store = openStore(':memory:');
  const app = createApp(store);
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => app.close(resolve)); store.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  const request = async (path, options) => { const res = await fetch(base + path, options); return { res, body: await res.json() }; };
  const post = body => request('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const brief = { location: 'Test site', household: 4, area: 36, climate: 'temperate', materials: ['timber'], preferences: '', currency: 'USD', budget: 5000, unitRate: 100 };
  assert.equal((await request('/api/health')).body.status, 'ok');
  assert.equal((await request('/api/health')).body.agentAvailable, false);
  assert.deepEqual((await request('/api/plans')).body.plans, []);
  const created = await post(brief);
  assert.equal(created.res.status, 201);
  assert.equal(created.body.plan.schemaVersion, 2);
  assert.equal(created.body.plan.audit[0].status, 'pass');
  const id = created.body.plan.id;
  assert.equal((await request('/api/plans')).body.plans[0].id, id);
  assert.deepEqual((await request(`/api/plans/${id}`)).body.plan, created.body.plan);
  assert.equal((await request('/api/plans/missing')).res.status, 404);
  assert.equal((await post({ ...brief, area: -3 })).res.status, 400);
  assert.equal((await request('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' })).res.status, 400);
  assert.equal((await request('/api/plans', { method: 'POST', body: 'wrong' })).res.status, 400);
  assert.equal((await request('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin:'https://untrusted.example' }, body:JSON.stringify(brief) })).res.status,403);
  const fallback=await post({...brief,mode:'agent'});
  assert.equal(fallback.res.status,201);
  assert.equal(fallback.body.plan.mode,'rules-fallback');
  assert.equal((await request('/api/plans')).body.plans.length, 2);
  const html = await fetch(base + '/');
  assert.equal(html.status, 200);
  assert.match(await html.text(), /ShelterMind/);
  assert.ok(html.headers.get('content-security-policy'));
  assert.equal((await fetch(base + '/src/server.js')).status, 404);
});

test('HTTP agent route exposes configuration, persists tool results and serves its trace',async t=>{
  const store=openStore(':memory:');let turns=0;
  const planning=createPlanningService({gemini:{model:'mock-model',async interact(){
    return ++turns===1?['calculate_cost','create_zones','review_concept','get_weather'].map(name=>({type:'function_call',id:name,name,arguments:{}})):[{type:'model_output',content:[{type:'text',text:JSON.stringify({summary:'Review the brief with the team.',priorities:['Confirm the inventory.'],questions:['What remains unverified?']})}]}];
  }},weatherLookup:async()=>({status:'available',place:'Mock city',temperatureC:27,detail:'Simulated weather response'})});
  const app=createApp(store,planning);await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>app.close(resolve));store.close();});
  const base=`http://127.0.0.1:${app.address().port}`;
  assert.equal((await (await fetch(base+'/api/health')).json()).agentAvailable,true);
  const response=await fetch(base+'/api/plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Mock site',household:3,area:30,climate:'arid',materials:['timber'],budget:1000,currency:'USD',mode:'agent',weather:{enabled:true,query:'Mock city'}})});
  assert.equal(response.status,201);const {plan}=await response.json();
  assert.equal(plan.mode,'gemini-agent');assert.ok(plan.agent.trace.some(t=>t.tool==='get_weather'));assert.equal(plan.weather.temperatureC,27);
  const saved=await (await fetch(base+'/api/plans/'+plan.id)).json();assert.deepEqual(saved.plan,plan);
});

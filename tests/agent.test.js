import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanningService} from '../src/agent.js';
import {ValidationError,createPlan} from '../src/planner.js';
import {auditConcept} from '../src/review.js';

const brief={location:'Example site',household:5,area:36,climate:'tropical',materials:['timber'],preferences:'privacy',budget:200000,currency:'INR',unitRate:4200};
const call=(name,id=`call-${name}`,args={})=>({type:'function_call',name,id,arguments:args,signature:'opaque-provider-signature'});
const draft={summary:'Compare the concept to occupant needs.',priorities:['Review the proposed zones with the field team.'],questions:['What local conditions require review?'],materialNotes:[{material:'timber',note:'Can reviewers confirm its product specifications and local availability?'}]};
const output=value=>({type:'model_output',content:[{type:'text',text:JSON.stringify(value)}]});
const validCalls=()=>['calculate_cost','create_zones','review_concept','review_materials'].map(x=>call(x));

test('rules mode requires no AI and only fetches opted-in weather',async()=>{
  let external=0;
  const service=createPlanningService({gemini:{interact:()=>{external++;throw Error();}},weatherLookup:async()=>{external++;return {status:'available',detail:'mocked data'};}});
  const p=await service.plan(brief);
  assert.equal(p.mode,'rules-preview');assert.equal(p.schemaVersion,3);assert.equal(p.weather.status,'not-requested');assert.equal(external,0);
  const q=await service.plan({...brief,weather:{enabled:true,query:'Ahmedabad',countryCode:'IN'}});
  assert.equal(external,1);assert.equal(q.weather.status,'available');assert.equal(q.agent.trace[0].tool,'get_weather');
});

test('agent requires actual function calls, preserves provider signatures, stores only trace and typed draft',async()=>{
  let turns=0;
  const service=createPlanningService({gemini:{model:'fake-model',async interact({input,tools}){
    turns++;assert.ok(tools.every(x=>x.name!=='get_weather'));
    if(turns===1)return [{type:'thought',signature:'opaque-thought'},...validCalls()];
    assert.equal(input[1].signature,'opaque-thought');
    assert.equal(input[2].signature,'opaque-provider-signature');
    const costs=input.find(s=>s.type==='function_result'&&s.name==='calculate_cost');
    assert.equal(JSON.parse(costs.result[0].text).total,166320);
    assert.equal(input.filter(s=>s.type==='function_result').length,4);
    const materials=input.find(s=>s.type==='function_result'&&s.name==='review_materials');
    assert.equal(JSON.parse(materials.result[0].text)[0].material,'timber');
    return [output(draft)];
  }}});
  const result=await service.plan({...brief,mode:'agent'});
  assert.equal(turns,2);assert.equal(result.mode,'gemini-agent');assert.deepEqual(result.agent.summary,draft);assert.equal(result.cost.total,166320);
  assert.ok(!JSON.stringify(result).includes('opaque-provider-signature'));assert.ok(!JSON.stringify(result).includes('opaque-thought'));
  assert.equal(result.agent.trace.filter(x=>x.status==='completed').length,5);
});

test('agent rejects material notes for inventory that was not provided',async()=>{
  let turn=0;
  const p=await createPlanningService({gemini:{model:'fake',async interact(){return ++turn===1?validCalls():[output({...draft,materialNotes:[{material:'steel',note:'Invented inventory'}]})];}}}).plan({...brief,mode:'agent'});
  assert.equal(p.mode,'rules-fallback');assert.equal(p.agent.summary,null);assert.equal(p.materialReview[0].material,'timber');
});

test('opted-in weather tool runs once and returns evidence to agent',async()=>{
  let geocalls=0,turn=0;
  const weather={status:'available',place:'Example city',source:'Open-Meteo',temperatureC:30,detail:'Model conditions'};
  const p=createPlanningService({weatherLookup:async opt=>{geocalls++;assert.equal(opt.query,'Example city');return weather;},gemini:{model:'fake',async interact({input}){
    if(++turn===1)return [...validCalls(),call('get_weather','weather1'),call('get_weather','weather2')];
    const responses=input.filter(x=>x.type==='function_result'&&x.name==='get_weather');assert.equal(responses.length,2);assert.deepEqual(JSON.parse(responses[0].result[0].text),weather);return [output(draft)];
  }}});
  const result=await p.plan({...brief,mode:'agent',weather:{enabled:true,query:'Example city'}});
  assert.equal(result.mode,'gemini-agent');assert.equal(geocalls,1);assert.equal(result.weather.place,'Example city');assert.ok(result.agent.trace.some(x=>x.status==='cached'));
});

test('unknown tools and model arguments are rejected without outbound weather',async()=>{
  let turns=0,weatherCalls=0;
  const service=createPlanningService({weatherLookup:async()=>{weatherCalls++;},gemini:{model:'fake',async interact({input}){
    if(++turns===1)return [call('read_file'),call('get_weather'),call('calculate_cost','malicious',{budget:1})];
    if(turns===2){assert.equal(input.filter(x=>x.type==='function_result'&&JSON.parse(x.result[0].text).error).length,3);return validCalls();}
    return [output(draft)];
  }}});
  const p=await service.plan({...brief,mode:'agent'});
  assert.equal(weatherCalls,0);assert.equal(p.cost.total,166320);assert.equal(p.mode,'gemini-agent');assert.equal(p.agent.trace.filter(t=>t.status==='rejected').length,3);
});

test('fallback exists for no key, provider failure, missing calls and invalid output',async()=>{
  const noKey=await createPlanningService().plan({...brief,mode:'agent'});assert.equal(noKey.mode,'rules-fallback');assert.equal(noKey.agent.status,'unavailable');
  const fail=await createPlanningService({gemini:{model:'fake',interact:async()=>{throw Error('secret-provider-detail');}}}).plan({...brief,mode:'agent'});
  assert.equal(fail.mode,'rules-fallback');assert.equal(fail.agent.summary,null);assert.ok(!JSON.stringify(fail).includes('secret-provider-detail'));
  let attempts=0;
  const missing=await createPlanningService({gemini:{model:'fake',interact:async()=>{attempts++;return [output(draft)];}}}).plan({...brief,mode:'agent'});
  assert.equal(attempts,5);assert.equal(missing.mode,'rules-fallback');
  let turns=0;
  const invalid=await createPlanningService({gemini:{model:'fake',interact:async()=>++turns===1?validCalls():[output({summary:'invalid',priorities:[],questions:[]})]}}).plan({...brief,mode:'agent'});
  assert.equal(turns,5);assert.equal(invalid.mode,'rules-fallback');
});

test('tool-call cap protects against agent loops',async()=>{
  const service=createPlanningService({gemini:{model:'fake',interact:async()=>Array.from({length:11},(_,i)=>call('calculate_cost',String(i)))}});
  const plan=await service.plan({...brief,mode:'agent'});
  assert.equal(plan.mode,'rules-fallback');assert.ok(plan.agent.trace.at(-1).detail.includes('tool-call-limit'));
});

test('invalid options fail before network; absent rate remains pending',async()=>{
  const service=createPlanningService({gemini:{interact:async()=>{assert.fail('unexpected network');}},weatherLookup:async()=>{assert.fail('unexpected weather');}});
  for(const change of [{mode:'unknown'},{weather:{enabled:'yes'}},{weather:{enabled:true,query:'x'}},{weather:{enabled:true,query:'Paris',countryCode:'France'}}])await assert.rejects(()=>service.plan({...brief,...change}),ValidationError);
  const plan=await service.plan({...brief,unitRate:''});assert.equal(plan.audit[1].status,'pending');
});

test('audit detects tampered geometry and budget while preserving required human review',()=>{
  const plan=createPlan(brief);assert.equal(auditConcept(plan)[0].status,'pass');assert.equal(auditConcept(plan)[1].status,'pass');
  plan.zones[0].width=20;plan.cost.total=1;
  assert.deepEqual(auditConcept(plan).map(x=>x.status),['issue','issue','required']);
});

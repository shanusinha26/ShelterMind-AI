import {createPlan} from './planner.js';
import {auditConcept} from './review.js';
import {withScenarioReview} from './scenarios.js';

// Deployable static portfolio demo: no Gemini key, network, DB or shared records.
const records=new Map();
let sequence=0;
export async function api(path,options={}){
  if(path==='/api/health')return {status:'ok',agentAvailable:false,staticDemo:true};
  if(path==='/api/plans'&&options.method==='POST'){
    const raw=JSON.parse(options.body);
    if(raw.mode==='agent'||raw.weather?.enabled)throw new Error('The static demo supports local rules only.');
    const core=createPlan(raw),plan=withScenarioReview({...core,schemaVersion:3,id:`demo-${++sequence}`,createdAt:new Date().toISOString(),audit:auditConcept(core),weather:{status:'not-requested'},agent:{requested:false,status:'not-requested',trace:[]}});
    records.set(plan.id,plan);
    if(records.size>100)records.delete(records.keys().next().value);
    return {plan:structuredClone(plan)};
  }
  if(path==='/api/plans')return {plans:[...records.values()].reverse().map(p=>({id:p.id,location:p.input.location,createdAt:p.createdAt}))};
  if(path.startsWith('/api/plans/')){
    const plan=records.get(decodeURIComponent(path.slice('/api/plans/'.length)));
    if(plan)return {plan:structuredClone(plan)};
  }
  throw new Error('Plan not found.');
}

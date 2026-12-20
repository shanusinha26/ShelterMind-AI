import {createPlan} from './planner.js';
import {auditConcept} from './review.js';

const round=n=>Math.round(n*100)/100;
const clamp=n=>Math.min(300,Math.max(12,round(n)));

// Fixed sensitivity tests, NOT minimum area standards or recommended housing designs.
export function compareScenarios(plan){
  const base=plan.input;
  const compact=createPlan({...base,area:clamp(base.area*.85)},{privateShare:base.household>5?52:42,sharedShare:65});
  const privacy=createPlan({...base,area:clamp(base.area*1.15)},{privateShare:base.household>5?65:58,sharedShare:60});
  const scenario=(id,label,description,p)=>({id,label,description,area:p.input.area,
    areaPerPerson:round(p.input.area/p.input.household),zones:p.zones,cost:p.cost,
    delta:typeof p.cost.total==='number'&&typeof plan.cost.total==='number'?round(p.cost.total-plan.cost.total):null,
    audit:auditConcept(p)});
  return [
    scenario('baseline','Original brief','Original area and zoning allocation.',plan),
    scenario('compact','Compact scenario','85% of original area (bounded to prototype limits), with more shared-zone emphasis.',compact),
    scenario('privacy','Privacy scenario','115% of original area (bounded to prototype limits), with more private-zone emphasis.',privacy)
  ];
}

// Ground each review item in the supplied inventory; never select load-bearing materials.
export function reviewMaterials(input){
  return input.materials.map(material=>{
    const name=material.toLowerCase();
    let question='Confirm the exact product, condition, supply, cost, and suitability with qualified local reviewers.';
    if(/bamboo|timber|wood|plywood/.test(name)) question='Ask reviewers about local supply, condition, moisture exposure, treatment requirements, and material suitability.';
    else if(/sheet|metal|steel|aluminium|zinc|tin/.test(name)) question='Ask reviewers about product specifications, corrosion, heat exposure, handling, and verified local availability.';
    else if(/brick|block|cement|concrete|stone/.test(name)) question='Ask reviewers about verified source, product condition, transport logistics, and site-specific suitability.';
    else if(/tarp|fabric|canvas|plastic|polyeth/.test(name)) question='Ask reviewers about verified durability, weather exposure, product specifications, and replacement availability.';
    return {material,status:'unverified',question};
  });
}

// Older saved records remain readable; derived scenario fields can be regenerated without AI.
export function withScenarioReview(plan){
  return {...plan,alternatives:plan.alternatives??compareScenarios(plan),materialReview:plan.materialReview??reviewMaterials(plan.input)};
}

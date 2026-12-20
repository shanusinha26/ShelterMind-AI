const near = (a,b,t=0.03) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<=t;
const overlaps = (a,b) => Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>0.00001 && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>0.00001;

// This audits data/math consistency, never building-code or structural compliance.
export function auditConcept(plan) {
  const z=plan.zones, cost=plan.cost;
  const geometric = Array.isArray(z) && z.length>0 && z.every(r=>[r.x,r.y,r.width,r.height,r.area].every(Number.isFinite) && r.x>=0 && r.y>=0 && r.width>0 && r.height>0 && r.x+r.width<=100.00001 && r.y+r.height<=100.00001 && near(r.area,plan.input.area*r.width*r.height/10000)) && z.every((a,i)=>z.slice(i+1).every(b=>!overlaps(a,b))) && near(z.reduce((total,r)=>total+r.width*r.height,0),10000) && near(z.reduce((total,r)=>total+r.area,0),plan.input.area);
  const priced=cost.status!=='rate-needed';
  const accurate=priced && cost.currency===plan.input.currency && near(cost.budget,plan.input.budget) && near(cost.base,plan.input.area*plan.input.unitRate) && near(cost.reserve,cost.base*0.1) && near(cost.total,cost.base+cost.reserve) && near(cost.remaining,cost.budget-cost.total) && cost.status===(cost.total<=cost.budget?'within-budget':'over-budget');
  return [
    {label:'Concept geometry',status:geometric?'pass':'issue',detail:geometric?'Zones cover the illustrative rectangle without overlap; area arithmetic agrees.':'Zone geometry is inconsistent. Review the data before using this concept.'},
    {label:'Cost arithmetic',status:priced?(accurate?'pass':'issue'):'pending',detail:priced?(accurate?'Area, entered rate, reserve and total reconcile.':'Cost arithmetic is inconsistent.'):'No rate was supplied; no cost estimate was calculated.'},
    {label:'Site and structural review',status:'required',detail:'No automated check assesses site hazards, structural integrity, accessibility compliance, or local building regulations.'}
  ];
}

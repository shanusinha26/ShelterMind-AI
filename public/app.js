const $ = id => document.getElementById(id);
const form = $('brief');
let currentPlan = null;
const colors = { private: '#cadec5', shared: '#edd7b0', service: '#c8dbea' };

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function setStatus(text, isError = false) { $('form-status').textContent = text; $('form-status').classList.toggle('error', isError); }
async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
const money = (n, currency) => new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n);

function drawPlan() {
  if (!currentPlan) return;
  const canvas = $('floor-plan');
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const pad = 15;
  const w = box.width - pad * 2, h = box.height - pad * 2;
  ctx.strokeStyle = '#e2e9df'; ctx.lineWidth = 1;
  for (let x = 0; x < box.width; x += 18) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, box.height); ctx.stroke(); }
  for (let y = 0; y < box.height; y += 18) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(box.width, y); ctx.stroke(); }
  for (const z of currentPlan.zones) {
    const x = pad + w * z.x / 100, y = pad + h * z.y / 100;
    const zw = w * z.width / 100, zh = h * z.height / 100;
    ctx.fillStyle = colors[z.kind]; ctx.fillRect(x + 2, y + 2, zw - 4, zh - 4);
    ctx.strokeStyle = '#396256'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 2, y + 2, zw - 4, zh - 4);
    ctx.fillStyle = '#24463f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 12px system-ui'; ctx.fillText(z.name, x + zw / 2, y + zh / 2 - 8, zw - 12);
    ctx.font = '12px system-ui'; ctx.fillText(`${z.area} m²`, x + zw / 2, y + zh / 2 + 10, zw - 12);
  }
}
function stat(label, value) {
  const box = node('div', undefined, 'stat');
  box.append(node('strong', value), node('span', label)); return box;
}
function renderCost(plan) {
  const cost = $('cost'); cost.replaceChildren();
  const c = plan.cost;
  if (c.status === 'rate-needed') { cost.append(node('p', c.basis, 'notice')); return; }
  const table = node('div', undefined, 'cost-table');
  for (const [label, amount, total] of [['Area × local rate', c.base], ['Illustrative reserve (10%)', c.reserve], ['Estimated total', c.total, true], ['Budget remaining', c.remaining]]) {
    const row = node('div', undefined, `cost-row${total ? ' total' : ''}`);
    row.append(node('span', label), node('strong', money(amount, c.currency))); table.append(row);
  }
  cost.append(table, node('p', c.basis, 'muted'));
  if (c.status === 'over-budget') cost.append(node('p', 'The scenario exceeds the stated budget. Review the area, local rate or funding.', 'notice'));
}
const modeText=mode=>({ 'rules-preview':'Rules preview','rules-fallback':'Rules fallback','gemini-agent':'Gemini agent' })[mode]||'Concept preview';
function renderEnhancements(plan){
  const agent=plan.agent, w=plan.weather;
  $('agent-result').hidden=!(agent?.requested);
  $('agent-narrative').replaceChildren();
  if(agent?.requested){
    const box=node('div',undefined,'review-box');
    if(agent.status==='completed'&&agent.summary){
      box.append(node('p',agent.summary.summary));
      for(const [label,items] of [['Planning priorities',agent.summary.priorities],['Questions for the field team',agent.summary.questions]]){
        const list=node('ul');list.append(...items.map(s=>node('li',s)));box.append(node('h4',label),list);
      }
      box.append(node('p',`AI-generated draft (${agent.model}); not fact-checked or certified. Review before relying on it.`,'warning'));
    }else box.append(node('p','Live AI review was unavailable or incomplete. The deterministic concept is saved; see the trace for what happened.','notice'));
    $('agent-narrative').append(box);
  }
  $('weather-result').hidden=!w||w.status==='not-requested';
  $('weather-context').replaceChildren();
  if(w&&w.status!=='not-requested'){
    const weatherBox=node('div',undefined,'review-box');
    if(w.status==='available'){
      weatherBox.append(node('strong',w.place));
      const metrics=node('div',undefined,'weather-metrics');
      metrics.append(stat('Temperature',`${w.temperatureC} °C`),stat('Humidity',`${w.relativeHumidityPct}%`),stat('Precipitation',`${w.precipitationMm} mm`),stat('Wind',`${w.windKmh} km/h`));
      weatherBox.append(metrics,node('p',`Model time (UTC): ${w.modelTimeUtc} · Retrieved: ${new Date(w.checkedAt).toLocaleString()}`,'muted'));
    }else if(w.candidates?.length){weatherBox.append(node('strong','Location not resolved'));const list=node('ul');list.append(...w.candidates.map(p=>node('li',p)));weatherBox.append(list);}
    weatherBox.append(node('p',w.detail,w.status==='available'?'muted':'notice'));
    if(w.sourceUrl){const link=node('a',w.source||'Weather provider','provider-link');link.href='https://open-meteo.com/en/docs';link.target='_blank';link.rel='noopener noreferrer';weatherBox.append(link);}
    $('weather-context').append(weatherBox);
  }
  $('audit-result').hidden=!Array.isArray(plan.audit);
  $('audit').replaceChildren(...(plan.audit||[]).map(c=>{const li=node('li',undefined,c.status);li.append(node('strong',`${c.label} · ${c.status}`),node('p',c.detail));return li;}));
  $('trace-result').hidden=!(agent?.trace?.length);
  $('trace').replaceChildren(...(agent?.trace||[]).map(t=>{const li=node('li');li.append(node('strong',t.tool.replaceAll('_',' ')),node('span',t.status,'trace-status'),node('p',t.detail),node('p',new Date(t.at).toLocaleTimeString(),'muted'));return li;}));
}
function render(plan) {
  currentPlan = plan;
  $('empty').hidden = true; $('result').hidden = false; $('download').disabled = false;
  $('plan-title').textContent = plan.title;
  $('plan-meta').textContent = `${new Date(plan.createdAt).toLocaleString()} · ${modeText(plan.mode)} · ${plan.input.climate} climate`;
  $('stats').replaceChildren(stat('Concept area', `${plan.input.area} m²`), stat('Household', String(plan.input.household)), stat('Budget', money(plan.input.budget, plan.input.currency)));
  $('legend').replaceChildren(...plan.zones.map(z => node('li', `${z.name}: ${z.area} m²`, z.kind)));
  renderCost(plan);
  $('workflow').replaceChildren(...plan.workflow.map(s => { const li = node('li'); li.append(node('strong', s.stage), node('p', s.detail)); return li; }));
  $('checks').replaceChildren(...plan.checks.map(c => { const li = node('li', undefined, c.status); li.append(node('strong', c.label), node('p', c.note)); return li; }));
  $('disclaimer').textContent = plan.disclaimer;
  renderEnhancements(plan);
  drawPlan();
}

async function refreshHistory() {
  const list = $('history-list');
  try {
    const { plans } = await api('/api/plans');
    list.replaceChildren();
    if (!plans.length) { list.append(node('p', 'No saved concepts yet.')); return; }
    for (const summary of plans) {
      const button = node('button', undefined, 'history-item'); button.type = 'button';
      const text = node('div'); text.append(node('strong', summary.location), node('p', new Date(summary.createdAt).toLocaleString(), 'muted'));
      button.append(text, node('span', '→'));
      button.addEventListener('click', async () => {
        try { const { plan } = await api(`/api/plans/${encodeURIComponent(summary.id)}`); render(plan); $('output-title').scrollIntoView({ block: 'start' }); }
        catch (err) { setStatus(err.message, true); }
      });
      list.append(button);
    }
  } catch (err) { list.textContent = `Could not load saved concepts: ${err.message}`; }
}

$('example').addEventListener('click', () => {
  const sample = { location: 'Example field site, India', household: '5', area: '36', climate: 'tropical', materials: 'Timber, bamboo, roofing sheets', preferences: 'Separate private area and accessible shared space', budget: '200000', currency: 'INR', unitRate: '4200' };
  for (const [key, value] of Object.entries(sample)) form.elements.namedItem(key).value = value;
  $('weather-enabled').checked=false; updateWeatherFields();
  setStatus('Example values filled; the planning rate is fictional.');
});
function updateWeatherFields(){const checked=$('weather-enabled').checked;$('weather-fields').hidden=!checked;$('weather-query').required=checked;}
$('weather-enabled').addEventListener('change',updateWeatherFields);
$('planning-mode').addEventListener('change',()=>{$('mode-help').textContent=$('planning-mode').value==='agent'?'AI mode sends this planning brief to Google Gemini. Use only non-personal site information.':'Local rules operate without an LLM. Weather is separately opt-in.';});
async function configuration(){
  try{const status=await api('/api/health');const option=$('planning-mode').querySelector('option[value="agent"]');option.disabled=!status.agentAvailable;option.textContent=status.agentAvailable?'Gemini agent (tool calling)':'Gemini agent (API key needed)';$('connection-status').textContent=status.agentAvailable?'Gemini configured':'Rules preview';}
  catch{$('connection-status').textContent='Service unavailable';}
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  const input = Object.fromEntries(new FormData(form));
  input.materials = input.materials.split(',').map(x => x.trim()).filter(Boolean);
  input.weather={enabled:$('weather-enabled').checked,query:$('weather-query').value.trim(),countryCode:$('weather-country').value.trim()};
  $('generate').disabled = true; setStatus(input.mode==='agent'?'Agent is running bounded planning tools. This may take up to a minute…':'Creating concept…');
  try {
    const { plan } = await api('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    render(plan); setStatus(plan.mode==='rules-fallback'?'Agent unavailable; rule-based concept generated and saved.':'Concept generated and saved.'); await refreshHistory();
  } catch (error) { setStatus(error.message, true); }
  finally { $('generate').disabled = false; }
});
$('download').addEventListener('click', () => {
  if (!currentPlan) return;
  const blob = new Blob([JSON.stringify(currentPlan, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = node('a');
  a.href = url; a.download = `sheltermind-${currentPlan.id.slice(0, 8)}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('refresh-history').addEventListener('click', refreshHistory);
new ResizeObserver(drawPlan).observe($('floor-plan'));
configuration();
refreshHistory();

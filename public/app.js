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
const money = (n, currency) => new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);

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
function render(plan) {
  currentPlan = plan;
  $('empty').hidden = true; $('result').hidden = false; $('download').disabled = false;
  $('plan-title').textContent = plan.title;
  $('plan-meta').textContent = `${new Date(plan.createdAt).toLocaleString()} · Rules preview · ${plan.input.climate} climate`;
  $('stats').replaceChildren(stat('Concept area', `${plan.input.area} m²`), stat('Household', String(plan.input.household)), stat('Budget', money(plan.input.budget, plan.input.currency)));
  $('legend').replaceChildren(...plan.zones.map(z => node('li', `${z.name}: ${z.area} m²`, z.kind)));
  renderCost(plan);
  $('workflow').replaceChildren(...plan.workflow.map(s => { const li = node('li'); li.append(node('strong', s.stage), node('p', s.detail)); return li; }));
  $('checks').replaceChildren(...plan.checks.map(c => { const li = node('li', undefined, c.status); li.append(node('strong', c.label), node('p', c.note)); return li; }));
  $('disclaimer').textContent = plan.disclaimer;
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
  setStatus('Example values filled; the planning rate is fictional.');
});
form.addEventListener('submit', async e => {
  e.preventDefault();
  const input = Object.fromEntries(new FormData(form));
  input.materials = input.materials.split(',').map(x => x.trim()).filter(Boolean);
  $('generate').disabled = true; setStatus('Creating concept…');
  try {
    const { plan } = await api('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    render(plan); setStatus('Concept generated and saved.'); await refreshHistory();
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
refreshHistory();

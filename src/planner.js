export class ValidationError extends Error {
  constructor(message) { super(message); this.name = 'ValidationError'; }
}

const climates = {
  tropical: 'Consider rain exposure, shade and humidity during the site review.',
  arid: 'Consider daytime heat, shade, dust and water access during the site review.',
  cold: 'Consider thermal comfort, moisture and access during the site review.',
  temperate: 'Consider seasonal temperature changes and storm exposure during the site review.'
};
const currencies = ['INR', 'USD', 'EUR', 'BDT', 'KES'];
function str(value, label, max, required = true) {
  const result = typeof value === 'string' ? value.trim() : '';
  if ((required && !result) || result.length > max) throw new ValidationError(`${label} ${required ? 'is required and ' : ''}must be at most ${max} characters.`);
  return result;
}
function number(value, label, min, max, integer = false) {
  if (!['number', 'string'].includes(typeof value) || (typeof value === 'string' && !value.trim())) throw new ValidationError(`${label} is required.`);
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) throw new ValidationError(`${label} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}.`);
  return n;
}
export function validateInput(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ValidationError('A planning brief object is required.');
  const climate = str(raw.climate, 'Climate', 30);
  if (!Object.hasOwn(climates, climate)) throw new ValidationError('Choose a supported climate.');
  const currency = str(raw.currency, 'Currency', 3);
  if (!currencies.includes(currency)) throw new ValidationError('Choose a supported currency.');
  if (!Array.isArray(raw.materials) || raw.materials.length < 1 || raw.materials.length > 20) throw new ValidationError('Enter 1–20 available materials.');
  return {
    location: str(raw.location, 'Location', 120),
    household: number(raw.household, 'Household size', 1, 20, true),
    area: number(raw.area, 'Concept area (m²)', 12, 300),
    climate,
    materials: [...new Set(raw.materials.map(x => str(x, 'Material', 60)))],
    preferences: str(raw.preferences, 'Planning preferences', 500, false),
    currency,
    budget: number(raw.budget, 'Budget', 1, 100_000_000),
    unitRate: raw.unitRate === '' || raw.unitRate == null ? null : number(raw.unitRate, 'Planning rate per m²', 1, 10_000_000)
  };
}

const round = n => Math.round(n * 100) / 100;

// An illustrative zoning diagram, not an architectural or structural drawing.
function makeZones(input, profile={}) {
  const privateShare = profile.privateShare ?? (input.household > 5 ? 58 : 48);
  const sharedShare = profile.sharedShare ?? 61;
  const rest = 100 - privateShare;
  const rects = [
    { name: 'Private zone', kind: 'private', x: 0, y: 0, width: privateShare, height: 100 },
    { name: 'Shared living', kind: 'shared', x: privateShare, y: 0, width: rest, height: sharedShare },
    { name: 'Service zone', kind: 'service', x: privateShare, y: sharedShare, width: rest, height: 100-sharedShare }
  ];
  return rects.map(r => ({ ...r, area: round(input.area * r.width * r.height / 10000) }));
}

function estimate(input) {
  if (input.unitRate === null) return { status: 'rate-needed', currency: input.currency, budget: input.budget, basis: 'No cost is inferred. Enter a local planning rate per square metre to estimate a total.' };
  const base = round(input.area * input.unitRate);
  const reserve = round(base * 0.1);
  const total = round(base + reserve);
  return { status: total <= input.budget ? 'within-budget' : 'over-budget', currency: input.currency, budget: input.budget, base, reserve, total, remaining: round(input.budget - total), basis: 'User-entered rate × concept area, plus an illustrative 10% contingency. Not a supplier quote or bill of quantities.' };
}

export function createPlan(raw, profile) {
  const input = validateInput(raw);
  const zones = makeZones(input, profile);
  const cost = estimate(input);
  const checks = [
    { label: 'Climate context', note: climates[input.climate], status: 'review' },
    { label: 'Material inventory', note: 'Confirm local availability, suitability and condition with the field team.', status: 'review' },
    { label: 'Accessibility and privacy', note: 'Discuss diverse needs and preferences with occupants before selecting a layout.', status: 'review' },
    { label: 'Cost assumptions', note: cost.basis, status: cost.status === 'within-budget' ? 'calculated' : 'review' },
    { label: 'Professional review', note: 'Obtain a site-specific assessment, local-code checks and review by qualified professionals before construction.', status: 'required' }
  ];
  return {
    schemaVersion: 1,
    title: `Shelter concept — ${input.location}`,
    mode: 'rules-preview',
    input,
    zones,
    cost,
    checks,
    workflow: [
      { stage: 'Brief validation', detail: 'Required data and numeric ranges checked.' },
      { stage: 'Context review', detail: `Manual climate context: ${input.climate}.` },
      { stage: 'Concept zoning', detail: 'Illustrative private, shared and service zones calculated.' },
      { stage: 'Cost calculation', detail: cost.status === 'rate-needed' ? 'Awaiting a user-entered rate.' : 'Calculated with an explicit user-entered rate.' },
      { stage: 'Review checklist', detail: 'Unverified site and engineering checks flagged for human review.' }
    ],
    disclaimer: 'Concept planning only. No structural design, safety certification, housing allocation decision or construction approval is provided.'
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlan, validateInput, ValidationError } from '../src/planner.js';

const sample = { location: 'Example field site', household: 4, area: 36, climate: 'tropical', materials: ['timber', 'bamboo'], preferences: 'privacy', currency: 'INR', budget: 200000, unitRate: 4200 };

test('creates structured, explicitly non-engineered concept', () => {
  const plan = createPlan(sample);
  assert.equal(plan.mode, 'rules-preview');
  assert.equal(plan.zones.length, 3);
  assert.ok(Math.abs(plan.zones.reduce((sum, zone) => sum + zone.area, 0) - sample.area) < .02);
  assert.equal(plan.workflow.length, 5);
  assert.ok(plan.checks.some(c => c.status === 'required'));
  assert.match(plan.disclaimer, /No structural design/);
});
test('cost is reproducible with user input and reserve', () => {
  const { cost } = createPlan(sample);
  assert.deepEqual([cost.base, cost.reserve, cost.total, cost.remaining], [151200, 15120, 166320, 33680]);
  assert.equal(cost.status, 'within-budget');
  assert.equal(createPlan({ ...sample, budget: 100000 }).cost.status, 'over-budget');
});
test('does not invent cost when rate is missing', () => {
  const { cost } = createPlan({ ...sample, unitRate: '' });
  assert.equal(cost.status, 'rate-needed');
  assert.equal(cost.total, undefined);
});
test('household size adjusts the schematic allocation', () => {
  assert.ok(createPlan({ ...sample, household: 8 }).zones[0].width > createPlan(sample).zones[0].width);
});
test('rejects unknown climate, invalid household, invalid rates and missing materials', () => {
  for (const change of [{ climate: 'unknown' }, { household: 0 }, { household: 2.5 }, { area: 999 }, { budget: -1 }, { unitRate: -4 }, { materials: [] }, { materials: [''] }, { currency: 'XYZ' }, { location: ' ' }, { area: [36] }]) {
    assert.throws(() => validateInput({ ...sample, ...change }), ValidationError);
  }
});
test('trims text and removes repeated inventory entries', () => {
  const result = validateInput({ ...sample, location: '  Site  ', materials: ['timber', ' timber '] });
  assert.equal(result.location, 'Site');
  assert.deepEqual(result.materials, ['timber']);
});

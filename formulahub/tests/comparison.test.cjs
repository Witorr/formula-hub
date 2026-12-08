const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const exportsFor = file => {
  const exports = {};
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require });
  return exports;
};
const { comparisonReducer: reduce, initialComparisonState: initial, selectedImplementations } = exportsFor('lib/comparison.ts');
const { operations } = exportsFor('data/formulas.ts');
const operation = operations.find(operation => operation.id === 'sumif');
const list = value => JSON.parse(JSON.stringify(value));
const open = language => reduce(initial, { type: 'open', operation, language });

test('comparison opens the clicked operation and prioritizes its active language', () => {
  const state = open('SQL');
  assert.equal(state.operationId, operation.id);
  assert.equal(state.open, true);
  assert.deepEqual(list(selectedImplementations(state, operation)), ['Excel', 'DAX', 'SQL']);
  assert.equal(state.pending.SQL, 'adding');
});
test('removing and adding languages retain all unrelated selections', () => {
  let state = open('Excel');
  state = reduce(state, { type: 'toggle', language: 'DAX', available: true });
  assert.deepEqual(list(state.selected), ['Excel', 'Python']);
  assert.equal(state.pending.DAX, 'removing');
  state = reduce(state, { type: 'toggle', language: 'SQL', available: true });
  assert.deepEqual(list(selectedImplementations(state, operation)), ['Excel', 'SQL', 'Python']);
});
test('unavailable implementations do not create cards and remembered preferences return', () => {
  const state = reduce(open('Excel'), { type: 'operation', id: 'test-only-partial' });
  const partial = { ...operation, id: 'test-only-partial', equivalents: { Excel: operation.equivalents.Excel } };
  assert.deepEqual(list(selectedImplementations(state, partial)), ['Excel']);
  assert.deepEqual(list(selectedImplementations(state, operation)), ['Excel', 'DAX', 'Python']);
  assert.equal(reduce(state, { type: 'toggle', language: 'SQL', available: false }), state);
});
test('collapsing preserves selection and a global reopen restores the last operation', () => {
  let state = reduce(open('Excel'), { type: 'expand' });
  assert.equal(state.expanded, false);
  assert.deepEqual(list(state.selected), ['Excel', 'DAX', 'Python']);
  state = reduce(state, { type: 'close' });
  assert.equal(state.open, false);
  state = reduce(state, { type: 'open', operation });
  assert.equal(state.expanded, true);
  assert.deepEqual(list(state.selected), ['Excel', 'DAX', 'Python']);
});
test('rapid reversal ignores stale completion from the opposite transition', () => {
  let state = reduce(open('Excel'), { type: 'toggle', language: 'SQL', available: true });
  state = reduce(state, { type: 'toggle', language: 'SQL', available: true });
  const unchanged = reduce(state, { type: 'settled', language: 'SQL', transition: 'adding' });
  assert.equal(unchanged, state);
  state = reduce(state, { type: 'settled', language: 'SQL', transition: 'removing' });
  assert.equal(state.pending.SQL, undefined);
  assert(!state.selected.includes('SQL'));
});
test('zero selected languages is a valid state, including after collapse', () => {
  let state = open('Excel');
  for (const language of [...state.selected]) state = reduce(state, { type: 'toggle', language, available: true });
  assert.equal(selectedImplementations(state, operation).length, 0);
  state = reduce(state, { type: 'expand' });
  state = reduce(state, { type: 'toggle', language: 'Excel', available: true });
  assert.deepEqual(list(state.selected), ['Excel']);
  assert.equal(state.expanded, true);
});

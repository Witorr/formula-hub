const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/clipboard.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
function setup({ secure = false, permitted = true, clipboard } = {}) {
  const events = [];
  class Element { focus() { events.push('focus-restored'); } }
  const field = { value: '', readOnly: false, style: {}, setAttribute() {}, focus() { events.push('field-focused'); }, select() { events.push('selected'); }, remove() { events.push('removed'); } };
  const exports = {};
  vm.runInNewContext(outputText, { exports, window: { isSecureContext: secure }, navigator: { clipboard }, HTMLElement: Element, document: { activeElement: new Element(), getSelection() { return null; }, createElement() { return field; }, body: { appendChild() { events.push('appended'); } }, execCommand(command) { assert.equal(command, 'copy'); events.push('copied'); return permitted; } } });
  return { copy: exports.copyCode, events, field };
}
test('secure-context copy uses the Clipboard API', async () => {
  let copied;
  const { copy, events } = setup({ secure: true, clipboard: { async writeText(text) { copied = text; } } });
  await copy('=SUM(A1:A2)'); assert.equal(copied, '=SUM(A1:A2)'); assert.deepEqual(events, []);
});
test('HTTP LAN copy selects the actual code and restores focus', async () => {
  const { copy, events, field } = setup();
  await copy('SELECT SUM(Valor) FROM Vendas;');
  assert.equal(field.value, 'SELECT SUM(Valor) FROM Vendas;');
  assert.deepEqual(events, ['appended', 'field-focused', 'selected', 'copied', 'removed', 'focus-restored']);
});
test('denied copying reports failure and always cleans the temporary field', async () => {
  const { copy, events } = setup({ secure: true, permitted: false, clipboard: { async writeText() { throw new Error('denied'); } } });
  await assert.rejects(copy('test-only example'), /Clipboard unavailable/);
  assert(events.includes('removed')); assert.equal(events.at(-1), 'focus-restored');
});

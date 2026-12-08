const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { parse } = require('parse5');

// Execute the real TSX components without a browser, database or API calls.
const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.join(root, request.slice(2)) : request, ...args);
};
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    module._compile(outputText, filename);
  };
}
const { HomeClient } = require('../components/HomeClient.tsx');
const { FormulaCard } = require('../components/FormulaCard.tsx');
const { FormulaVisualizer } = require('../components/FormulaVisualizer.tsx');
const { operations } = require('../data/formulas.ts');

function elements(html, predicate) {
  const found = [];
  const visit = node => {
    const attrs = Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]));
    if (predicate(node, attrs)) found.push(node);
    for (const child of node.childNodes || []) visit(child);
  };
  visit(parse(html));
  return found;
}
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
const hasClass = (attrs, name) => (attrs.class || '').split(' ').includes(name);
const stats = html => elements(html, (_, attrs) => hasClass(attrs, 'fh-stat')).map(node => text(node.childNodes.find(child => child.nodeName === 'strong')));

test('homepage derives indicators and visible catalog from the same real base', () => {
  const html = renderToStaticMarkup(React.createElement(HomeClient, { initialDynamicOperations: [] }));
  assert.deepEqual(stats(html), ['7', '5', '35']);
  assert.equal(elements(html, (_, attrs) => hasClass(attrs, 'fh-formula-card')).length, operations.length);
  assert.match(html, /Todas as/);
  assert.match(html, /EXPLORE AS POSSIBILIDADES/);
  assert.match(html, /\/assets\/rebrand\/formula-mark.svg/);
  assert.equal(elements(html, node => node.nodeName === 'h1').length, 1);
});

test('persisted duplicate names do not inflate homepage indicators or cards', () => {
  const html = renderToStaticMarkup(React.createElement(HomeClient, { initialDynamicOperations: [operations[0], operations[1]] }));
  assert.deepEqual(stats(html), ['7', '5', '35']);
  assert.equal(elements(html, (_, attrs) => hasClass(attrs, 'fh-formula-card')).length, 7);
});

test('partial-language operation counts actual equivalents and renders its available tab', () => {
  const fixture = { ...operations[0], id: 'test-partial', name: 'Test-only partial operation', equivalents: { SQL: operations[0].equivalents.SQL } };
  const html = renderToStaticMarkup(React.createElement(HomeClient, { initialDynamicOperations: [fixture] }));
  assert.deepEqual(stats(html), ['8', '5', '36']);
  const card = renderToStaticMarkup(React.createElement(FormulaCard, { operation: fixture, compareMode: false, onVisualize() {} }));
  const selected = elements(card, (_, attrs) => attrs.role === 'tab' && attrs['aria-selected'] === 'true');
  assert.equal(selected.length, 1);
  assert.equal(text(selected[0]), 'SQL');
  assert.match(card, /SELECT/);
});

test('comparison preserves every language syntax and its practical example', () => {
  const html = renderToStaticMarkup(React.createElement(FormulaCard, { operation: operations[0], compareMode: true, onVisualize() {} }));
  assert.equal(elements(html, (_, attrs) => hasClass(attrs, 'fh-comparison-panel')).length, 5);
  const content = text(parse(html));
  for (const equivalent of Object.values(operations[0].equivalents)) {
    assert(content.includes(equivalent.syntax));
    assert(content.includes(equivalent.example));
  }
});

test('visualizer retains the scene, five language controls and accessible step controls', () => {
  const html = renderToStaticMarkup(React.createElement(FormulaVisualizer, { operation: operations[0], initialLanguage: 'Excel', onClose() {} }));
  assert.equal(elements(html, (_, attrs) => attrs.role === 'dialog' && attrs['aria-modal'] === 'true').length, 1);
  assert.equal(elements(html, (_, attrs) => attrs['aria-pressed'] !== undefined).length, 5);
  assert.match(html, /Microsoft Excel/);
  assert.match(html, /Etapa anterior/);
  assert.match(html, /Próxima etapa/);
  assert.match(html, /Pausar demonstração/);
});

const { ComparisonWorkspace } = require('../components/comparison/ComparisonWorkspace.tsx');
const { comparisonReducer, initialComparisonState } = require('../lib/comparison.ts');

test('focused comparison renders one operation as three independent real implementations', () => {
  const operation = operations.find(item => item.id === 'sumif');
  const state = comparisonReducer(initialComparisonState, { type: 'open', operation });
  const html = renderToStaticMarkup(React.createElement(ComparisonWorkspace, { operations, state, dispatch() {}, suspended: false, onClose() {}, onVisualize() {} }));
  assert.equal(elements(html, (_, attrs) => attrs.role === 'dialog').length, 1);
  assert.equal(elements(html, (_, attrs) => attrs['data-compare-shell'] !== undefined).length, 3);
  assert.equal(elements(html, (_, attrs) => attrs['aria-pressed'] === 'true').length, 3);
  const content = text(parse(html));
  for (const language of ['Excel', 'DAX', 'Python']) {
    assert(content.includes(operation.equivalents[language].syntax));
    assert(content.includes(operation.equivalents[language].example));
  }
  assert.match(html, /Selecionar outra operação/);
  assert.match(html, /Remover Python da comparação/);
});

test('collapsed comparison retains language selections without rendering duplicate cards', () => {
  const operation = operations[0];
  const opened = comparisonReducer(initialComparisonState, { type: 'open', operation });
  const state = comparisonReducer(opened, { type: 'expand' });
  const html = renderToStaticMarkup(React.createElement(ComparisonWorkspace, { operations, state, dispatch() {}, suspended: false, onClose() {}, onVisualize() {} }));
  assert.equal(elements(html, (_, attrs) => attrs['data-compare-shell'] !== undefined).length, 0);
  assert.equal(elements(html, (_, attrs) => attrs['aria-pressed'] === 'true').length, 3);
  assert.match(html, /Suas linguagens continuam selecionadas/);
});

test('upper visualizer suspends comparison dialog and unavailable languages are explicit', () => {
  const partial = { ...operations[0], equivalents: { Excel: operations[0].equivalents.Excel } };
  const state = comparisonReducer(initialComparisonState, { type: 'open', operation: partial });
  const html = renderToStaticMarkup(React.createElement(ComparisonWorkspace, { operations: [partial], state, dispatch() {}, suspended: true, onClose() {}, onVisualize() {} }));
  assert.equal(elements(html, (_, attrs) => attrs.role === 'dialog' && attrs['aria-modal'] === 'true').length, 0);
  assert.equal(elements(html, (_, attrs) => attrs.role === 'dialog' && attrs.inert !== undefined).length, 1);
  assert.equal(elements(html, (_, attrs) => attrs.class === 'fh-compare-language' && attrs['aria-label'].includes('indisponível')).length, 4);
});

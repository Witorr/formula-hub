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
const { LocaleProvider } = require('../components/LocaleProvider.tsx');
const { localize, searchIndex } = require('../lib/catalog.ts');
const { missingTranslations, translationFields, sourceValidationOptions } = require('../lib/translate.ts');
const { validateLlmOutput } = require('../lib/api-guard.ts');

test('all supported locales render the real homepage and localized Excel examples', () => {
  for (const [locale, heading, formula] of [
    ['pt', 'glossário de fórmulas', 'PROCV'], ['en', 'formula glossary', 'VLOOKUP'],
    ['fr', 'glossaire de formules', 'RECHERCHEV'], ['es', 'glosario de fórmulas', 'BUSCARV'],
  ]) {
    const html = renderToStaticMarkup(React.createElement(LocaleProvider, { initial: locale },
      React.createElement(HomeClient, { initialDynamicOperations: [] })));
    assert.ok(html.includes(heading), locale);
    assert.ok(html.includes(formula), locale);
    assert.match(localize(operations[0], locale).equivalents.Excel.example, new RegExp(formula));
    assert.equal(elements(html, (_, attrs) => attrs.lang === locale && attrs['aria-pressed'] === 'true').length, 1);
  }
});

test('empty database translations retain static fallback and multilingual search', () => {
  const operation = { ...operations[0], translations: {} };
  assert.equal(localize(operation, 'en').name, 'Vertical Lookup (VLOOKUP)');
  for (const query of ['procv', 'vlookup', 'recherchev', 'buscarv']) assert.ok(searchIndex(operation).includes(query));
  assert.equal(localize(operation, 'pt').equivalents.Excel.example, '=PROCV("A123"; Clientes!A:D; 2; FALSO)');
  assert.deepEqual(operation.equivalents, operations[0].equivalents);
});

test('backfill detects incomplete and outdated translation dictionaries', () => {
  const source = { ...operations[0], equivalents: Object.values(operations[0].equivalents) };
  const complete = Object.fromEntries(translationFields(source).map(field => [field, `Translated ${field}`]));
  const translations = [{ locale: 'en', content: complete }, { locale: 'fr', content: {} }, { locale: 'es', content: null }];
  assert.deepEqual(missingTranslations({ ...source, translations }), ['fr', 'es']);
  assert.deepEqual(missingTranslations({ ...source, name: 'Changed source title', translations }), ['en', 'fr', 'es']);
});

test('the real root layout provides the persisted locale to the page and metadata', async () => {
  const originalLoad = Module._load;
  let locale = 'en';
  require.extensions['.css'] = () => {};
  Module._load = function (request, ...args) {
    if (request === 'next/headers') return { cookies: async () => ({ get: () => ({ value: locale }) }) };
    return originalLoad.call(this, request, ...args);
  };
  let layout;
  try { layout = require('../app/layout.tsx'); } finally { Module._load = originalLoad; }
  for (const [code, heading] of [['en', 'formula glossary'], ['fr', 'glossaire de formules'], ['es', 'glosario de fórmulas']]) {
    locale = code;
    const tree = await layout.default({ children: React.createElement(HomeClient, { initialDynamicOperations: [] }) });
    const html = renderToStaticMarkup(tree);
    assert.ok(html.includes(`<html lang="${code}"`));
    assert.ok(html.includes(heading), code);
    assert.ok((await layout.generateMetadata()).title.includes('FormulaHub'));
  }
});

test('legacy explanatory results translate without relaxing validation for new formulas', () => {
  const source = { ...operations[0], equivalents: Object.values(operations[0].equivalents), visualization: {
    headers: ['Valor'], rows: [['1']], steps: [{ label: 'Resultado', description: 'Explicação do resultado', resultValue: 'Resultado explicativo. '.repeat(10) }],
  } };
  assert.equal(validateLlmOutput(source).ok, false);
  assert.equal(validateLlmOutput(source, sourceValidationOptions(source)).ok, true);
  source.visualization.steps[0].resultValue = 'Resultado explicativo. '.repeat(50);
  assert.equal(validateLlmOutput(source, sourceValidationOptions(source)).ok, false);
});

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

const { SpotlightSearch } = require('../components/home/SpotlightSearch.tsx');
const { AITranslator } = require('../components/AITranslator.tsx');
const { FormulasSection } = require('../components/home/FormulasSection.tsx');
const noop = () => {};
const workspaceProps = {
  isOpen: true, onClose: noop, search: '', setSearch: noop, filtered: operations,
  intent: 'search', setIntent: noop, generation: { status: 'idle' }, onGenerate: noop,
  onResetGeneration: noop, activeCategory: null, setActiveCategory: noop,
  allCategories: ['Lógica'], queryMatchCount: operations.length, onSelectFormula: noop,
  onVisualize: noop, onCompare: noop,
};

test('search workspace exposes distinct search and generation modes without starting a request', () => {
  const html = renderToStaticMarkup(React.createElement(SpotlightSearch, workspaceProps));
  assert.equal(elements(html, (_, attrs) => attrs.role === 'dialog').length, 1);
  assert.match(html, /Encontre sua próxima fórmula/);
  assert.match(html, /Buscar no catálogo/);
  assert.equal(elements(html, (_, attrs) => attrs['data-search-result'] !== undefined).length, operations.length);
  const generate = renderToStaticMarkup(React.createElement(SpotlightSearch, { ...workspaceProps, intent: 'generate' }));
  assert.match(generate, /O que você quer resolver/);
  assert.equal(elements(generate, (_, attrs) => attrs['data-search-result'] !== undefined).length, 0);
});

test('empty queries and category exclusions are not presented as missing formulas', () => {
  const props = { ...workspaceProps, filtered: [], activeCategory: 'Lógica', queryMatchCount: 2, search: 'busca' };
  const category = renderToStaticMarkup(React.createElement(SpotlightSearch, props));
  assert.match(category, /Nenhum resultado nesta categoria/);
  assert.doesNotMatch(category, /Nossa IA pode lhe ajudar/);
  const missing = renderToStaticMarkup(React.createElement(SpotlightSearch, { ...props, queryMatchCount: 0 }));
  assert.match(missing, /Não encontrou a fórmula que buscava\? Nossa IA pode lhe ajudar com isso/);
  const catalog = renderToStaticMarkup(React.createElement(FormulasSection, {
    sectionRef: { current: null }, filtered: [], paginatedOperations: [], paginationItems: [],
    onCompare: noop, currentPage: 1, totalPages: 0, search: 'busca', setSearch: noop,
    activeCategory: null, setActiveCategory: noop, allCategories: [], onChangePage: noop,
    onVisualize: noop, onGenerate: noop, queryMatchCount: 0,
  }));
  assert.match(catalog, /Não encontrou a fórmula que buscava\? Nossa IA pode lhe ajudar com isso/);
});

test('generation loading, errors and cached success are truthful and preserve real formula actions', () => {
  const props = { query: 'SOMASE', onGenerate: noop, onReset: noop, onSelect: noop, onVisualize: noop, onCompare: noop };
  const loading = renderToStaticMarkup(React.createElement(AITranslator, { ...props, state: { status: 'loading', query: 'SOMASE' } }));
  assert.match(loading, /Preparando sua fórmula/);
  assert.doesNotMatch(loading, /Gerar com IA/);
  const error = renderToStaticMarkup(React.createElement(AITranslator, { ...props, state: { status: 'error', query: 'SOMASE', message: 'Limite da IA atingido.' } }));
  assert.match(error, /Limite da IA atingido/);
  assert.match(error, /Tentar novamente/);
  const result = renderToStaticMarkup(React.createElement(AITranslator, { ...props, state: { status: 'success', query: 'SOMASE', operation: operations[0], source: 'database' } }));
  assert.match(result, /Encontrada no catálogo/);
  assert.doesNotMatch(result, /Fórmula gerada com IA/);
  assert.match(text(parse(result)), new RegExp(operations[0].equivalents.Excel.example.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(result, /Ver em ação/);
  assert.match(result, /Comparar linguagens de/);
});

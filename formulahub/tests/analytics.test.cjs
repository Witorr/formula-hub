const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');

function browser(consent = '') {
  const scripts = [];
  const jar = new Map(consent ? [['fhAnalyticsConsent', consent]] : []);
  const location = { origin: 'https://example.vercel.app', protocol: 'https:', reloads: 0, reload() { this.reloads++; } };
  const document = {
    title: 'FormulaHub', referrer: 'https://search.example/results?q=private#secret',
    get cookie() { return [...jar].map(([key, value]) => `${key}=${value}`).join('; '); },
    set cookie(value) {
      const [pair] = value.split(';');
      const [key, content] = pair.split('=');
      if (value.includes('Max-Age=0')) jar.delete(key); else jar.set(key, content);
    },
    createElement: () => ({}), head: { appendChild: script => scripts.push(script) },
  };
  const window = {};
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../lib/analytics.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, document, window, location, URL });
  return { api: exports, window, document, scripts, location, jar };
}

test('analytics requires explicit enablement, a real ID and a production environment', () => {
  const { api } = browser();
  const production = { GOOGLE_ANALYTICS_ENABLED: 'true', NEXT_PUBLIC_GA_MEASUREMENT_ID: 'G-ABC1234567', NODE_ENV: 'production', VERCEL_ENV: 'production' };
  assert.equal(api.analyticsEnabled(production), true);
  for (const override of [
    { GOOGLE_ANALYTICS_ENABLED: 'false' }, { NEXT_PUBLIC_GA_MEASUREMENT_ID: '' },
    { NEXT_PUBLIC_GA_MEASUREMENT_ID: 'G-ABC"<script>' }, { NODE_ENV: 'development' }, { VERCEL_ENV: 'preview' },
  ]) assert.equal(api.analyticsEnabled({ ...production, ...override }), false);
});

test('no tag, queue or events exist before opt-in or after refusal', () => {
  for (const consent of ['', 'denied', 'invalid']) {
    const b = browser(consent);
    b.api.createAnalytics('G-ABC1234567').pageView('/');
    assert.equal(b.scripts.length, 0);
    assert.equal(b.window.dataLayer, undefined);
  }
});

test('opt-in initializes once, deduplicates views, tracks navigation and strips URL input', () => {
  const b = browser('granted');
  const analytics = b.api.createAnalytics('G-ABC1234567');
  analytics.pageView('/?q=private#secret');
  analytics.pageView('/');
  analytics.pageView('/catalog');
  analytics.pageView('/');
  assert.equal(b.scripts.length, 1);
  const calls = b.window.dataLayer.map(value => Array.from(value));
  assert.equal(calls.filter(call => call[0] === 'config').length, 1);
  assert.equal(calls.filter(call => call[0] === 'event').length, 3);
  assert.equal(calls[0][2].analytics_storage, 'denied');
  assert.equal(calls[1][2].analytics_storage, 'granted');
  assert.equal(calls.find(call => call[0] === 'config')[2].send_page_view, false);
  assert.equal(JSON.stringify(calls).includes('private'), false);
  assert.equal(JSON.stringify(calls).includes('secret'), false);
  assert.equal(calls.find(call => call[0] === 'set')[1].page_referrer, 'https://search.example/');
  assert.equal(calls.filter(call => call[0] === 'event')[1][2].page_location, b.location.origin + '/catalog');
});

test('revocation saves refusal, disables collection, clears host cookies and reloads', () => {
  const b = browser('granted');
  const analytics = b.api.createAnalytics('G-ABC1234567');
  analytics.pageView('/');
  b.jar.set('_ga', 'client'); b.jar.set('_ga_ABC1234567', 'session'); b.jar.set('fhLocale', 'pt');
  b.api.saveAnalyticsConsent('denied');
  analytics.revoke();
  analytics.pageView('/catalog');
  assert.equal(b.api.readAnalyticsConsent(), 'denied');
  assert.equal(b.window['ga-disable-G-ABC1234567'], true);
  assert.equal(b.jar.has('_ga'), false);
  assert.equal(b.jar.has('_ga_ABC1234567'), false);
  assert.equal(b.jar.get('fhLocale'), 'pt');
  assert.equal(b.location.reloads, 1);
  assert.equal(b.window.dataLayer.filter(call => call[0] === 'event').length, 1);
});

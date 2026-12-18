const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, env = {}, overrides = {}) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, require, process: { env }, URL, TextDecoder, Uint8Array, AbortSignal, console,
    ...overrides,
  });
  return exports;
}
const request = (body, headers = {}) => new Request('https://site.test/api', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

test('streamed JSON rejects oversized, extra, malformed and non-JSON input', async () => {
  const { readGenerationBody, RequestBodyError } = load('lib/request-body.ts');
  for (const [req, status] of [
    [request(JSON.stringify({ searchQuery: 'Somar', padding: 'x'.repeat(5000) })), 413],
    [request('{}', { 'content-length': '5000' }), 413],
    [request('{'), 400], [request('null'), 400], [request('[]'), 400],
    [request('{"searchQuery":"Somar","extra":true}'), 400],
    [request('{}', { 'content-type': 'text/plain' }), 415],
  ]) await assert.rejects(readGenerationBody(req), e => e instanceof RequestBodyError && e.status === status);
  assert.equal((await readGenerationBody(request('{"searchQuery":"Somar"}'))).searchQuery, 'Somar');
});

test('forwarded IPs require an explicitly trusted deployment and valid single IP', () => {
  const req = headers => new Request('https://site.test', { headers });
  const guard = load('lib/api-guard.ts');
  for (let i = 1; i < 12; i++) assert.equal(guard.getClientIp(req({ 'x-forwarded-for': `192.0.2.${i}` })), 'unknown');
  const vercel = load('lib/api-guard.ts', { VERCEL: '1' });
  assert.equal(vercel.getClientIp(req({ 'x-vercel-forwarded-for': '192.0.2.1', 'x-forwarded-for': '192.0.2.99' })), '192.0.2.1');
  assert.equal(vercel.getClientIp(req({ 'x-vercel-forwarded-for': '192.0.2.1, 192.0.2.2' })), 'unknown');
  const proxy = load('lib/api-guard.ts', { TRUSTED_CLIENT_IP_HEADER: 'x-real-ip' });
  assert.equal(proxy.getClientIp(req({ 'x-real-ip': '2001:0db8:0:0:0:0:0:1' })), '2001:db8::1');
});

test('local token bucket allows multiple requests then limits the burst', async () => {
  let now = 0;
  const store = load('lib/security-store.ts', {}, { Date: { now: () => now } });
  for (let i = 0; i < 8; i++) assert.equal((await store.takeRequestToken('client')).ok, true);
  const result = await store.takeRequestToken('client');
  assert.equal(result.ok, false);
  assert.ok(result.retryAfterSec > 0);
  now += 15000;
  assert.equal((await store.takeRequestToken('client')).ok, true);
  assert.equal((await store.takeRequestToken('client')).ok, false);
});

test('daily call reservation is bounded; simultaneous identical jobs are refused and release restores access', async () => {
  const store = load('lib/security-store.ts', { AI_DAILY_CALL_LIMIT: '3' });
  await store.reserveAiCalls(2);
  await assert.rejects(store.reserveAiCalls(2), store.AiBudgetError);
  await store.reserveAiCalls(1);
  const release = await store.acquireGeneration('Somar');
  await assert.rejects(store.acquireGeneration('Somar'), store.GenerationBusyError);
  await release();
  await (await store.acquireGeneration('Somar'))();
});

test('production never falls back to local memory on missing Redis, outage or invalid response', async () => {
  for (const overrides of [{}, { fetch: async () => { throw new Error('network'); } }, { fetch: async () => ({ ok: true, json: async () => ({ result: 'unexpected' }) }) }]) {
    const env = { NODE_ENV: 'production', ...(overrides.fetch ? { UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'test-only' } : {}) };
    const store = load('lib/security-store.ts', env, overrides);
    await assert.rejects(store.takeRequestToken('ip'), store.SecurityUnavailableError);
    await assert.rejects(store.reserveAiCalls(1), store.SecurityUnavailableError);
    await assert.rejects(store.acquireGeneration('query'), store.SecurityUnavailableError);
  }
});

test('independent production instances use atomic Redis commands with hashed client/query keys', async () => {
  const commands = [];
  const env = { NODE_ENV: 'production', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'test-only' };
  const overrides = { fetch: async (url, init) => {
    const cmd = JSON.parse(init.body); commands.push(cmd);
    return { ok: true, json: async () => ({ result: cmd[0] === 'SET' ? 'OK' : cmd[2] === 1 && cmd[3].includes(':rate:') ? 0 : 1 }) };
  } };
  for (let i = 0; i < 2; i++) {
    const store = load('lib/security-store.ts', env, overrides);
    await store.takeRequestToken('192.0.2.1'); await store.reserveAiCalls(2);
    await (await store.acquireGeneration('private-query'))();
  }
  assert.equal(commands[0][3], commands[4][3]);
  assert.ok(!JSON.stringify(commands).includes('private-query'));
  assert.ok(!JSON.stringify(commands).includes('192.0.2.1'));
  assert.ok(commands.filter(c => c[0] === 'EVAL').every(c => c[2] === 1));
});

test('Vercel Marketplace credentials work and partial explicit pairs never mix databases', async () => {
  let contacted = 0;
  const marketplace = { NODE_ENV: 'production', KV_REST_API_URL: 'https://redis.test', KV_REST_API_TOKEN: 'test-only' };
  const overrides = { fetch: async (url, init) => {
    contacted++;
    assert.equal(String(url), 'https://redis.test/');
    assert.equal(init.headers.Authorization, 'Bearer test-only');
    return { ok: true, json: async () => ({ result: 0 }) };
  } };
  assert.equal((await load('lib/security-store.ts', marketplace, overrides).takeRequestToken('ip')).ok, true);
  const partial = load('lib/security-store.ts', { ...marketplace, NODE_ENV: 'development', UPSTASH_REDIS_REST_URL: 'https://another.test' }, overrides);
  await assert.rejects(partial.takeRequestToken('ip'), partial.SecurityUnavailableError);
  assert.equal(contacted, 1);
  const prefixed = {
    ...marketplace,
    FORMULA_HUB_KV_REST_API_URL: 'https://redis.test',
    FORMULA_HUB_KV_REST_API_TOKEN: 'test-only',
    KV_REST_API_URL: 'https://legacy.test', KV_REST_API_TOKEN: 'legacy-only',
  };
  assert.equal((await load('lib/security-store.ts', prefixed, overrides).takeRequestToken('ip')).ok, true);
  const incomplete = load('lib/security-store.ts', { ...prefixed, FORMULA_HUB_KV_REST_API_TOKEN: '' }, overrides);
  await assert.rejects(incomplete.takeRequestToken('ip'), incomplete.SecurityUnavailableError);
  assert.equal(contacted, 2);
});

test('route enforces real guards before provider/database writes and releases jobs after failures', async () => {
  for (const scenario of ['oversized', 'rate', 'budget', 'busy', 'unavailable', 'provider']) {
    let generated = 0, written = 0, released = 0;
    const logged = [];
    const guard = load('lib/api-guard.ts');
    const body = load('lib/request-body.ts');
    const classes = load('lib/security-store.ts');
    const store = {
      ...classes,
      takeRequestToken: async () => {
        if (scenario === 'unavailable') throw new classes.SecurityUnavailableError();
        return { ok: scenario !== 'rate', retryAfterSec: 15 };
      },
      acquireGeneration: async () => {
        if (scenario === 'busy') throw new classes.GenerationBusyError();
        return async () => { released++; };
      },
      reserveAiCalls: async () => { if (scenario === 'budget') throw new classes.AiBudgetError(); },
    };
    const deps = {
      'node:crypto': require('node:crypto'),
      '@/lib/generation-diagnostics': load('lib/generation-diagnostics.ts'),
      'next/server': { NextResponse: { json: (data, options) => ({ data, status: options?.status || 200 }) } },
      '@/lib/api-guard': guard, '@/lib/request-body': body, '@/lib/security-store': store,
      '@/lib/locales': { readLocale: () => 'pt' }, '@/lib/db-catalog': { catalogInclude: {} },
      '@/lib/translate': { targets: [], translate: async () => [] },
      '@/lib/prisma': { __esModule: true, default: { generatedOperation: { findUnique: async () => null, create: async () => { written++; } } } },
      '@/lib/llm': { LlmTimeoutError: class extends Error {}, generateDynamicFormula: async () => { generated++; throw new Error('simulated provider failure'); } },
    };
    const route = load('app/api/generate-operation/route.ts', {}, { require: name => {
      if (!Object.hasOwn(deps, name)) throw new Error(name);
      return deps[name];
    }, console: { warn() {}, error(event) { logged.push(event); } } });
    const req = request(JSON.stringify({ searchQuery: 'Somar', ...(scenario === 'oversized' ? { padding: 'x'.repeat(5000) } : {}) }), { origin: 'https://site.test' });
    const result = await route.POST(req);
    assert.equal(result.status, { oversized: 413, rate: 429, budget: 429, busy: 429, unavailable: 503, provider: 500 }[scenario], scenario);
    assert.equal(written, 0);
    assert.equal(generated, scenario === 'provider' ? 1 : 0);
    assert.equal(released, ['budget', 'provider'].includes(scenario) ? 1 : 0);
    if (scenario === 'provider') {
      assert.equal(logged[0].stage, 'provider_generation');
      assert.equal(result.data.requestId, logged[0].requestId);
    }
    if (scenario === 'unavailable') assert.equal(logged[0].stage, 'rate_limit');
  }
});

test('generation diagnostics record only safe error identifiers and status codes', () => {
  const { generationFailure } = load('lib/generation-diagnostics.ts');
  const error = Object.assign(new Error('secret prompt and credentials'), { code: 'P2024', status: 503, secret: 'private-token' });
  const event = generationFailure(error, 'cache_read', 'request-id');
  assert.equal(event.code, 'P2024');
  assert.equal(event.upstreamStatus, 503);
  assert.ok(!JSON.stringify(event).includes('secret'));
  assert.ok(!JSON.stringify(event).includes('private-token'));
  const unsafe = generationFailure({ name: 'https://private.test/key', code: 'token with spaces', status: Infinity }, 'database_save', 'id');
  assert.equal(unsafe.kind, undefined);
  assert.equal(unsafe.code, undefined);
  assert.equal(unsafe.upstreamStatus, undefined);
});

test('catalog queries have bounded pages and a deterministic continuation cursor', async () => {
  let args;
  const rows = Array.from({ length: 101 }, (_, i) => ({ id: `op${i}` }));
  const catalog = load('lib/db-catalog.ts', {}, { require: name => {
    if (name === './prisma') return { __esModule: true, default: { generatedOperation: { findMany: async input => { args = input; return rows; } } } };
    if (name === './catalog') return { mapDbOperation: x => x };
    throw new Error(name);
  } });
  const page = await catalog.loadCatalogPage('before', 1000000);
  assert.equal(args.take, 101);
  assert.equal(args.cursor.id, 'before');
  assert.equal(args.skip, 1);
  assert.equal(page.data.length, 100);
  assert.equal(page.nextCursor, 'op99');
});

test('LLM table shape and highlight coordinates are validated before persistence', () => {
  const guard = load('lib/api-guard.ts');
  const op = { name: 'Soma', category: 'Outros', description: 'Somar', equivalents: ['Excel', 'DAX', 'Power Fx', 'SQL', 'Python'].map(language => ({ language, syntax: 'SUM(a)', description: 'Somar', example: 'SUM(a)' })), visualization: { headers: ['A'], rows: [['1']], steps: [{ label: 'A', description: 'B', highlightRows: [0], highlightCells: [[0, 0]] }] } };
  assert.equal(guard.validateLlmOutput(op).ok, true);
  const wide = structuredClone(op); wide.visualization.rows = [Array(100).fill('x')];
  assert.equal(guard.validateLlmOutput(wide).ok, false);
  const outside = structuredClone(op); outside.visualization.steps[0].highlightCells = [[0, 100]];
  assert.equal(guard.validateLlmOutput(outside).ok, false);
});

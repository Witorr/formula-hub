const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { loadConfigFromFile } = require('@prisma/config');

const root = path.resolve(__dirname, '..');

test('Prisma loads the real TypeScript config with patched transitive dependencies', () => {
  // Isolate dotenv loading and never connect to a real database.
  execFileSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const path = require('node:path');
    const { loadConfigFromFile } = require('@prisma/config');
    (async () => {
      const result = await loadConfigFromFile({ configRoot: process.cwd() });
      assert.equal(result.error, undefined);
      assert.equal(result.resolvedPath, path.resolve('prisma.config.ts'));
      assert.equal(result.config.schema, path.resolve('prisma/schema.prisma'));
      assert.equal(result.config.migrations.path, path.resolve('prisma/migrations'));
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/config_test' },
    timeout: 15000,
    stdio: 'pipe',
  });
});

test('Prisma still rejects invalid config through the patched Effect schema validator', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'formulahub-prisma-config-'));
  try {
    writeFileSync(path.join(directory, 'prisma.config.cjs'), 'module.exports = { schema: 42 };\n');
    const result = await loadConfigFromFile({ configRoot: directory });
    assert.ok(result.error, 'An invalid schema path must not pass validation');
    assert.equal(result.config, undefined);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

// Run from the app directory. No secrets or formula contents are logged.
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(outputText, filename);
};
const { PrismaClient } = require('@prisma/client');
const { missingTranslations, translate } = require('../lib/translate.ts');
const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--apply', '--init-schema'].includes(arg))) throw new Error('Use --apply and/or --init-schema');
  if (args.includes('--init-schema')) {
    await prisma.$executeRawUnsafe(fs.readFileSync(path.join(__dirname, '../prisma/add-operation-translations.sql'), 'utf8'));
    console.log('Translation table ready. Existing formulas were preserved.');
  }
  const exists = await prisma.$queryRaw`SELECT to_regclass('"OperationTranslation"') IS NOT NULL AS present`;
  if (!exists[0].present) {
    console.log(JSON.stringify({ operations: await prisma.generatedOperation.count(), schemaReady: false }));
    process.exitCode = 1;
    return;
  }
  const operations = await prisma.generatedOperation.findMany({
    include: { equivalents: true, translations: true, visualization: { include: { steps: true } } },
    orderBy: { id: 'asc' },
  });
  const pending = operations.map(op => ({ op, missing: missingTranslations(op) })).filter(row => row.missing.length);
  console.log(JSON.stringify({ schemaReady: true, operations: operations.length, pendingOperations: pending.length,
    pendingTranslations: pending.reduce((sum, row) => sum + row.missing.length, 0), mode: args.includes('--apply') ? 'apply' : 'check' }));
  if (!args.includes('--apply')) return;
  let completed = 0;
  for (const { op, missing } of pending) {
    // Commit one operation at a time. Re-running only translates missing/outdated fields.
    let rows;
    for (let attempt = 0; ; attempt++) {
      try {
        rows = await translate(op, missing);
        break;
      } catch (error) {
        const status = Number(error.status || error.cause?.status);
        if (attempt >= 2 || ![429, 500, 502, 503, 504].includes(status)) throw error;
        console.log(`Provider status ${status}; retrying in 45 seconds (${attempt + 1}/2).`);
        await new Promise(resolve => setTimeout(resolve, 45000));
      }
    }
    await prisma.$transaction(rows.map(row => prisma.operationTranslation.upsert({
      where: { operationId_locale: { operationId: op.id, locale: row.locale } },
      create: { operationId: op.id, ...row }, update: { content: row.content },
    })));
    console.log(`Translated ${++completed}/${pending.length} operations.`);
  }
}
main().catch(error => {
  console.error('Catalog translation failed:', error.code || error.name || 'Error', 'status:', error.status || error.cause?.status || 'unknown');
  if (error.name === 'Error') console.error(error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());

import { NextResponse } from 'next/server';
import { targets, translate, type Source } from '@/lib/translate';
import { readLocale } from '@/lib/locales';
import { catalogInclude } from '@/lib/db-catalog';
import prisma from '@/lib/prisma';
import { generateDynamicFormula, LlmTimeoutError } from '@/lib/llm';
import {
  getClientIp,
  isOriginAllowed,
  takeToken,
  validateLlmOutput,
  validateSearchQuery,
} from '@/lib/api-guard';

export const runtime = 'nodejs';
export const maxDuration = 120;

function cachedOpToValidatableShape(cached: any) {
  const equivalents = (cached.equivalents ?? []).map((eq: any) => ({
    language: eq.language,
    syntax: eq.syntax,
    description: eq.description,
    example: eq.example,
  }));
  const viz = cached.visualization;
  return {
    name: cached.name,
    category: cached.category,
    description: cached.description,
    equivalents,
    visualization: viz
      ? {
          headers: viz.headers ?? [],
          rows: viz.rows ?? [],
          steps: (viz.steps ?? []).map((s: any) => ({
            label: s.label,
            description: s.description,
            resultValue: s.resultValue,
          })),
        }
      : undefined,
  };
}

export async function POST(req: Request) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origem não permitida.' }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = takeToken(ip);
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Muitas requisições. Tente novamente em ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const validation = validateSearchQuery(
    (body as { searchQuery?: unknown })?.searchQuery,
  );
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const searchStr = validation.value;
  const locale = readLocale((body as { locale?: unknown }).locale);
  const requested = locale === 'pt' ? targets : [locale, ...targets.filter(item => item !== locale)];

  try {
    // 1. Cache lookup (exact match, case-sensitive — consistente com schema)
    const cachedOperation = await prisma.generatedOperation.findUnique({
      where: { searchQuery: searchStr },
      include: catalogInclude,
    });

    if (cachedOperation) {
      const cachedCheck = validateLlmOutput(cachedOpToValidatableShape(cachedOperation));
      if (cachedCheck.ok) {
        const missing = targets.filter(key => !cachedOperation.translations.some(row => row.locale === key));
        if (missing.length) {
          const rows = await translate(cachedOperation as unknown as Source, missing);
          await prisma.operationTranslation.createMany({
            data: rows.map(row => ({ ...row, operationId: cachedOperation.id })), skipDuplicates: true,
          });
          cachedOperation.translations.push(...rows);
        }
        return NextResponse.json({
          success: true,
          data: cachedOperation,
          source: 'database',
        });
      }
      return NextResponse.json({ error: 'Registro inválido.' }, { status: 422 });
    }

    const opData = await generateDynamicFormula(searchStr, 70000);

    // 2b. Valida output do LLM antes de qualquer escrita no DB.
    const outputCheck = validateLlmOutput(opData);
    if (!outputCheck.ok) {
      console.warn(
        `[api-guard] LLM output rejeitado para searchQuery=${JSON.stringify(searchStr)}: ${outputCheck.error}`,
      );
      return NextResponse.json(
        { error: 'A IA retornou um resultado que não passou na verificação de segurança. Tente reformular a busca.' },
        { status: 422 },
      );
    }

    // Persist the source and its translations atomically.
    const translations = await translate(opData, requested);
    const newOp = await prisma.generatedOperation.create({
      data: {
        searchQuery: searchStr,
        translations: { create: translations },
        name: opData.name,
        category: opData.category,
        description: opData.description,
        llmProvider: 'gemini-2.5-flash',
        equivalents: {
          create: opData.equivalents.map((eq: any) => ({
            language: eq.language,
            syntax: eq.syntax,
            description: eq.description,
            example: eq.example,
          })),
        },
        visualization: {
          create: {
            headers: opData.visualization.headers || [],
            rows: opData.visualization.rows || [],
            steps: {
              create: (opData.visualization.steps || []).map((step: any) => ({
                label: step.label,
                description: step.description,
                highlightRows: step.highlightRows,
                highlightCols: step.highlightCols,
                highlightCells: step.highlightCells,
                dimRows: step.dimRows,
                resultValue: step.resultValue ? String(step.resultValue) : null,
              })),
            },
          },
        },
      },
      include: catalogInclude,
    });

    return NextResponse.json({ success: true, data: newOp, source: 'llm' });
  } catch (error: any) {
    console.error('Erro na rota /api/generate-operation:', error);

    if (error instanceof LlmTimeoutError) {
      return NextResponse.json(
        { error: 'A geração demorou demais. Tente novamente.' },
        { status: 504 },
      );
    }

    const status = error?.status ?? error?.cause?.status ?? 0;
    const msg = error?.message ?? '';

    if (status === 429 || msg.includes('429') || msg.toLowerCase().includes('quota')) {
      return NextResponse.json(
        { error: 'Limite da IA atingido. Tente novamente em instantes.' },
        { status: 429 },
      );
    }

    return NextResponse.json(
      { error: 'Não foi possível gerar a operação no momento.' },
      { status: 500 },
    );
  }
}

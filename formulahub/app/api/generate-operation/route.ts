import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { generationFailure } from '@/lib/generation-diagnostics';
import { targets, translate, missingTranslations, sourceValidationOptions, type Source } from '@/lib/translate';
import { readLocale } from '@/lib/locales';
import { catalogInclude } from '@/lib/db-catalog';
import prisma from '@/lib/prisma';
import { generateDynamicFormula, LlmTimeoutError } from '@/lib/llm';
import { readGenerationBody, RequestBodyError } from '@/lib/request-body';
import { takeRequestToken, acquireGeneration, reserveAiCalls, SecurityUnavailableError, AiBudgetError, GenerationBusyError } from '@/lib/security-store';
import {
  getClientIp,
  isOriginAllowed,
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
  const requestId = randomUUID();
  let stage = 'origin';
  let release: (() => Promise<void>) | undefined;
  try {
    if (!isOriginAllowed(req)) {
      return NextResponse.json({ error: 'Origem não permitida.' }, { status: 403 });
    }

    const ip = getClientIp(req);
    stage = 'rate_limit';
    const rl = await takeRequestToken(ip);
    if (!rl.ok) {
      return NextResponse.json(
        { error: `Muitas requisições. Tente novamente em ${rl.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
      );
    }

    let body: unknown;
    try {
      body = await readGenerationBody(req);
    } catch (error) {
      const status = error instanceof RequestBodyError ? error.status : 400;
      return NextResponse.json({ error: 'Revise sua busca e tente novamente.' }, { status });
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

    stage = 'generation_lock';
    release = await acquireGeneration(searchStr);
    // 1. Cache lookup (exact match, case-sensitive — consistente com schema)
    stage = 'cache_read';
    const cachedOperation = await prisma.generatedOperation.findUnique({
      where: { searchQuery: searchStr },
      include: catalogInclude,
    });

    if (cachedOperation) {
      stage = 'cache_validation';
      const cachedCheck = validateLlmOutput(cachedOpToValidatableShape(cachedOperation), sourceValidationOptions(cachedOperation as unknown as Source));
      if (cachedCheck.ok) {
        const missing = missingTranslations(cachedOperation as unknown as Source & { translations: {locale: string; content: unknown}[] });
        if (missing.length) {
          try {
            await reserveAiCalls(1);
            const rows = await translate(cachedOperation as unknown as Source, missing);
            await prisma.$transaction(rows.map(row => prisma.operationTranslation.upsert({
              where: { operationId_locale: { operationId: cachedOperation.id, locale: row.locale } },
              create: { ...row, operationId: cachedOperation.id }, update: { content: row.content },
            })));
            cachedOperation.translations = [...cachedOperation.translations.filter(row => !missing.includes(row.locale as typeof targets[number])), ...rows];
          } catch (error) {
            console.warn(generationFailure(error, 'cached_translation', requestId));
          }
        }
        return NextResponse.json({
          success: true,
          data: cachedOperation,
          source: 'database',
        });
      }
      return NextResponse.json({ error: 'Registro inválido.' }, { status: 422 });
    }

    stage = 'generation_budget';
    await reserveAiCalls(2); // One generation plus one multilingual translation.
    stage = 'provider_generation';
    const opData = await generateDynamicFormula(searchStr, 70000);

    // 2b. Valida output do LLM antes de qualquer escrita no DB.
    stage = 'output_validation';
    const outputCheck = validateLlmOutput(opData);
    if (!outputCheck.ok) {
      console.warn('[api-guard] LLM output rejected by validation.');
      return NextResponse.json(
        { error: 'A IA retornou um resultado que não passou na verificação de segurança. Tente reformular a busca.' },
        { status: 422 },
      );
    }

    // A provider outage must not discard a valid generated operation.
    let translations: Awaited<ReturnType<typeof translate>> = [];
    try {
      translations = await translate(opData, requested);
    } catch (error) {
      console.warn(generationFailure(error, 'new_translation', requestId));
    }
    stage = 'database_save';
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
    console.error(generationFailure(error, stage, requestId));
    if (error instanceof SecurityUnavailableError) {
      return NextResponse.json({ error: 'A geração está temporariamente indisponível. Tente novamente em instantes.', requestId }, { status: 503, headers: { 'Retry-After': '30' } });
    }
    if (error instanceof AiBudgetError || error instanceof GenerationBusyError) {
      const retry = error instanceof GenerationBusyError ? '5' : '3600';
      return NextResponse.json({ error: 'Limite da IA atingido. Tente novamente em instantes.' }, { status: 429, headers: { 'Retry-After': retry } });
    }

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
      { error: 'Não foi possível gerar a operação no momento.', requestId },
      { status: 500 },
    );
  } finally { if (release) await release(); }
}

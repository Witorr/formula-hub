/** Public input, origin and output validation. Distributed limits live in security-store.ts. */

// ─── Input validation ────────────────────────────────────────────────────────

import { isIP } from 'node:net';

const SEARCH_QUERY_REGEX = /^[\p{L}\p{N} \-_().,?!]+$/u;
const MIN_LEN = 2;
const MAX_LEN = 100;

export type ValidationResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function validateSearchQuery(input: unknown): ValidationResult {
  if (typeof input !== 'string') {
    return { ok: false, error: 'searchQuery deve ser uma string.' };
  }
  const trimmed = input.trim();
  if (trimmed.length < MIN_LEN) {
    return { ok: false, error: `searchQuery muito curto (mínimo ${MIN_LEN} caracteres).` };
  }
  if (trimmed.length > MAX_LEN) {
    return { ok: false, error: `searchQuery muito longo (máximo ${MAX_LEN} caracteres).` };
  }
  if (!SEARCH_QUERY_REGEX.test(trimmed)) {
    return { ok: false, error: 'searchQuery contém caracteres inválidos.' };
  }
  return { ok: true, value: trimmed };
}

// Trusted client identity

export function getClientIp(req: Request): string {
  // The named proxy MUST overwrite this header and block direct origin access.
  // Request headers alone never establish that a proxy is trusted.
  const header = process.env.TRUSTED_CLIENT_IP_HEADER?.trim()
    || (process.env.VERCEL === '1' ? 'x-vercel-forwarded-for' : '');
  const ip = header ? req.headers.get(header)?.trim() : undefined;
  if (!ip || !isIP(ip)) return 'unknown';
  return isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname.slice(1, -1) : ip;
}

// ─── Origin check ────────────────────────────────────────────────────────────

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins(req: Request): string[] {
  // An explicit allowlist remains authoritative, including behind proxies.
  if (process.env.ALLOWED_ORIGINS?.trim()) {
    return process.env.ALLOWED_ORIGINS.split(',')
      .map(normalizeOrigin)
      .filter((origin): origin is string => origin !== null);
  }
  // Relative browser fetches should work on the deployment's own origin.
  // Do not trust arbitrary X-Forwarded-Host values to expand this list.
  const list: string[] = [req.url];
  if (process.env.NEXT_PUBLIC_SITE_URL) list.push(process.env.NEXT_PUBLIC_SITE_URL);
  if (process.env.VERCEL_URL) list.push(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    list.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  if (process.env.NODE_ENV !== 'production') {
    list.push('http://localhost:3000', 'http://localhost:3001');
  }
  return list.map(normalizeOrigin).filter((origin): origin is string => origin !== null);
}

export function isOriginAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  // Origin headers must be serialized origins, never URLs with paths/credentials.
  if (!origin || normalizeOrigin(origin) !== origin) return false;
  const allowed = getAllowedOrigins(req);
  return allowed.includes(origin);
}

// ─── LLM output validation (defesa contra prompt injection / cache poisoning) ─

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
// Pega apenas tags HTML que são vetores reais de XSS — evita falso positivo em
// notação de placeholder estilo "FUNC(<column>)" que Gemini comumente produz.
const HTML_TAG_RE = /<\/?(?:script|iframe|object|embed|img|svg|link|style|a|button|input|textarea|form|meta|base|body|html|frame|frameset|applet|video|audio|source|math|marquee)\b[^>]*>/i;
const EXECUTABLE_EXT_RE = /\.(?:exe|dll|bat|ps1|vbs|jar|msi|apk|scr)\b/i;

const ALLOWED_CATEGORIES = new Set([
  'Busca e Referência',
  'Lógica',
  'Matemática e Estatística',
  'Texto',
  'Data e Hora',
  'Outros',
]);

const ALLOWED_LANGUAGES = new Set(['Excel', 'DAX', 'Power Fx', 'SQL', 'Python']);

const FIELD_MAX_LEN = {
  name: 80,
  category: 50,
  description: 600,
  language: 20,
  syntax: 400,
  example: 600,
  eqDescription: 600,
  headerCell: 40,
  rowCell: 80,
  stepLabel: 80,
  stepDescription: 600,
  stepResult: 100,
} as const;

export type OutputValidation = { ok: true } | { ok: false; error: string };

function checkText(
  val: unknown,
  field: string,
  maxLen: number,
  errs: string[],
): void {
  if (typeof val !== 'string') {
    errs.push(`${field}: tipo inválido`);
    return;
  }
  if (val.length > maxLen) errs.push(`${field}: comprimento ${val.length} > ${maxLen}`);
  if (URL_RE.test(val)) errs.push(`${field}: contém URL`);
  if (HTML_TAG_RE.test(val)) errs.push(`${field}: contém HTML`);
  if (EXECUTABLE_EXT_RE.test(val)) errs.push(`${field}: contém extensão executável`);
}

export function validateLlmOutput(op: unknown, options: { maxStepResultLength?: number } = {}): OutputValidation {
  const errs: string[] = [];

  if (!op || typeof op !== 'object') return { ok: false, error: 'output não é objeto' };
  const o = op as Record<string, unknown>;

  checkText(o.name, 'name', FIELD_MAX_LEN.name, errs);
  checkText(o.category, 'category', FIELD_MAX_LEN.category, errs);
  checkText(o.description, 'description', FIELD_MAX_LEN.description, errs);

  if (typeof o.category === 'string' && !ALLOWED_CATEGORIES.has(o.category)) {
    errs.push(`category: '${o.category}' fora do enum permitido`);
  }

  if (!Array.isArray(o.equivalents) || o.equivalents.length !== 5) {
    errs.push('equivalents: deve ser array com exatamente 5 itens');
  } else {
    const seen = new Set<string>();
    for (const eq of o.equivalents as Array<Record<string, unknown>>) {
      checkText(eq?.language, 'equivalents.language', FIELD_MAX_LEN.language, errs);
      checkText(eq?.syntax, 'equivalents.syntax', FIELD_MAX_LEN.syntax, errs);
      checkText(eq?.description, 'equivalents.description', FIELD_MAX_LEN.eqDescription, errs);
      checkText(eq?.example, 'equivalents.example', FIELD_MAX_LEN.example, errs);
      if (typeof eq?.language === 'string') {
        if (!ALLOWED_LANGUAGES.has(eq.language)) errs.push(`equivalents.language: '${eq.language}' fora do enum`);
        if (seen.has(eq.language)) errs.push(`equivalents.language: '${eq.language}' duplicado`);
        seen.add(eq.language);
      }
    }
  }

  const viz = o.visualization as Record<string, unknown> | undefined;
  if (!viz || typeof viz !== 'object') {
    errs.push('visualization: ausente');
  } else {
    if (!Array.isArray(viz.headers)) errs.push('visualization.headers: deve ser array');
    else {
      if (viz.headers.length > 8) errs.push('visualization.headers: máximo 8 colunas');
      for (const h of viz.headers) checkText(h, 'visualization.headers[]', FIELD_MAX_LEN.headerCell, errs);
    }
    if (!Array.isArray(viz.rows)) errs.push('visualization.rows: deve ser array');
    else {
      if (viz.rows.length > 12) errs.push('visualization.rows: máximo 12 linhas');
      for (const row of viz.rows as unknown[]) {
        if (!Array.isArray(row)) { errs.push('visualization.rows[]: deve ser array'); continue; }
        if (!Array.isArray(viz.headers) || row.length !== viz.headers.length) errs.push('visualization.rows[]: colunas inconsistentes');
        for (const cell of row) checkText(cell, 'visualization.rows[][]', FIELD_MAX_LEN.rowCell, errs);
      }
    }
    if (!Array.isArray(viz.steps)) errs.push('visualization.steps: deve ser array');
    else {
      if (viz.steps.length > 4) errs.push('visualization.steps: máximo 4 passos');
      for (const step of viz.steps as Array<Record<string, unknown>>) {
        for (const [field, bound] of [['highlightRows', Array.isArray(viz.rows) ? viz.rows.length : 0], ['dimRows', Array.isArray(viz.rows) ? viz.rows.length : 0], ['highlightCols', Array.isArray(viz.headers) ? viz.headers.length : 0]] as const) {
          const indices = step?.[field];
          if (indices != null && (!Array.isArray(indices) || indices.length > bound || indices.some(i => !Number.isInteger(i) || i < 0 || i >= bound))) errs.push(`visualization.steps.${field}: índices inválidos`);
        }
        const cells = step?.highlightCells;
        if (cells != null && (!Array.isArray(cells) || cells.length > 96 || cells.some(cell => !Array.isArray(cell) || cell.length !== 2 || !Number.isInteger(cell[0]) || !Number.isInteger(cell[1]) || cell[0] < 0 || cell[1] < 0 || cell[0] >= (Array.isArray(viz.rows) ? viz.rows.length : 0) || cell[1] >= (Array.isArray(viz.headers) ? viz.headers.length : 0)))) errs.push('visualization.steps.highlightCells: índices inválidos');
        checkText(step?.label, 'visualization.steps.label', FIELD_MAX_LEN.stepLabel, errs);
        checkText(step?.description, 'visualization.steps.description', FIELD_MAX_LEN.stepDescription, errs);
        if (step?.resultValue !== null && step?.resultValue !== undefined) {
          checkText(step.resultValue, 'visualization.steps.resultValue', Math.min(600, options.maxStepResultLength ?? FIELD_MAX_LEN.stepResult), errs);
        }
      }
    }
  }

  if (errs.length > 0) return { ok: false, error: errs.join('; ') };
  return { ok: true };
}

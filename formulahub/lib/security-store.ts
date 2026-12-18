import { createHash, randomUUID } from 'node:crypto';

// Atomic Redis operations keep limits effective across serverless instances.
// No SDK or third-party account is provisioned by this module.
export class SecurityUnavailableError extends Error {}
export class AiBudgetError extends Error {}
export class GenerationBusyError extends Error {}

function positive(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}
const capacity = positive(process.env.RATE_LIMIT_CAPACITY, 8);
const refill = positive(process.env.RATE_LIMIT_REFILL_PER_MIN, 4);
const dailyBudget = positive(process.env.AI_DAILY_CALL_LIMIT, 500);
const prefix = process.env.SECURITY_KEY_PREFIX || `formulahub:${process.env.VERCEL_ENV || process.env.NODE_ENV || 'development'}`;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');

function credentials() {
  // Keep each provider/prefix pair together, including incomplete pairs.
  // FORMULA_HUB is the connection name configured in the Vercel Marketplace.
  for (const [urlName, tokenName] of [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['FORMULA_HUB_KV_REST_API_URL', 'FORMULA_HUB_KV_REST_API_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
  ]) {
    if (process.env[urlName] || process.env[tokenName]) {
      return { endpoint: process.env[urlName], token: process.env[tokenName] };
    }
  }
  return { endpoint: undefined, token: undefined };
}

async function command(...args: (string | number)[]): Promise<unknown> {
  const { endpoint, token } = credentials();
  if (!endpoint || !token) throw new SecurityUnavailableError();
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
    const response = await fetch(url, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args), cache: 'no-store', signal: AbortSignal.timeout(3000), redirect: 'error',
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.error || !Object.hasOwn(data, 'result')) throw new Error();
    return data.result;
  } catch {
    throw new SecurityUnavailableError();
  }
}

const localBuckets = new Map<string, { tokens: number; time: number }>();
const localLocks = new Set<string>();
let localDay = '', localUsed = 0;
function isLocalStore() {
  // Local memory is allowed only in development/test. Never silently downgrade
  // a production deployment after Redis fails or its configuration is missing.
  const { endpoint, token } = credentials();
  return process.env.NODE_ENV !== 'production' && !endpoint && !token;
}

export async function takeRequestToken(ip: string): Promise<{ ok: boolean; retryAfterSec: number }> {
  if (isLocalStore()) {
    const now = Date.now();
    for (const [key, bucket] of localBuckets) if (now - bucket.time > 3600000) localBuckets.delete(key);
    if (!localBuckets.has(ip) && localBuckets.size >= 10000) throw new SecurityUnavailableError();
    const b = localBuckets.get(ip) ?? { tokens: capacity, time: now };
    b.tokens = Math.min(capacity, b.tokens + (now - b.time) * refill / 60000);
    b.time = now;
    const ok = b.tokens >= 1;
    if (ok) b.tokens--;
    localBuckets.set(ip, b);
    return { ok, retryAfterSec: ok ? 0 : Math.ceil((1 - b.tokens) * 60 / refill) };
  }
  const result = await command('EVAL', `
local clock = redis.call('TIME')
local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
local capacity, rate = tonumber(ARGV[1]), tonumber(ARGV[2]) / 60000
local state = redis.call('HMGET', KEYS[1], 'tokens', 'time')
local tokens = math.min(capacity, (tonumber(state[1]) or capacity) + math.max(0, now - (tonumber(state[2]) or now)) * rate)
local wait = 0
if tokens >= 1 then tokens = tokens - 1 else wait = math.ceil((1 - tokens) / rate / 1000) end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'time', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / rate) + 60000)
return wait`, 1, `${prefix}:rate:${hash(ip)}`, capacity, refill);
  if (typeof result !== 'number' || result < 0) throw new SecurityUnavailableError();
  return { ok: result === 0, retryAfterSec: result };
}

// Reserve calls before contacting the provider. Failures still consume the
// reservation: a timeout does not prove the provider did not process a request.
export async function reserveAiCalls(count: number) {
  if (!Number.isSafeInteger(count) || count < 1) throw new SecurityUnavailableError();
  let accepted;
  if (isLocalStore()) {
    const day = new Date().toISOString().slice(0, 10);
    if (day !== localDay) { localDay = day; localUsed = 0; }
    accepted = localUsed + count <= dailyBudget;
    if (accepted) localUsed += count;
  } else {
    const result = await command('EVAL', `
local clock = redis.call('TIME')
local day = math.floor(tonumber(clock[1]) / 86400)
local state = redis.call('HMGET', KEYS[1], 'day', 'used')
local used = tonumber(state[1]) == day and (tonumber(state[2]) or 0) or 0
if used + tonumber(ARGV[1]) > tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[1], 'day', day, 'used', used + tonumber(ARGV[1]))
redis.call('EXPIRE', KEYS[1], 172800)
return 1`, 1, `${prefix}:ai-budget`, count, dailyBudget);
    if (result !== 0 && result !== 1) throw new SecurityUnavailableError();
    accepted = result === 1;
  }
  if (!accepted) throw new AiBudgetError();
}

export async function acquireGeneration(query: string): Promise<() => Promise<void>> {
  const key = `${prefix}:generation:${hash(query)}`;
  if (isLocalStore()) {
    if (localLocks.has(key)) throw new GenerationBusyError();
    localLocks.add(key);
    return async () => { localLocks.delete(key); };
  }
  const owner = randomUUID();
  const result = await command('SET', key, owner, 'NX', 'EX', 150);
  if (result === null) throw new GenerationBusyError();
  if (result !== 'OK') throw new SecurityUnavailableError();
  return async () => {
    try {
      await command('EVAL', "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", 1, key, owner);
    } catch { console.warn('Generation lock cleanup unavailable; waiting for expiry.'); }
  };
}

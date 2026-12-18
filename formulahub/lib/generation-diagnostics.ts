// Only allow bounded identifiers/status codes into logs. Never log provider
// messages, request bodies, database URLs, tokens or generated content.
export function generationFailure(error: unknown, stage: string, requestId: string) {
  const value = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const cause = value.cause && typeof value.cause === 'object' ? value.cause as Record<string, unknown> : {};
  const identifier = (input: unknown) => typeof input === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(input) ? input : undefined;
  const status = Number(value.status ?? cause.status);
  return {
    event: 'generation_failure', requestId, stage,
    kind: identifier(value.name),
    code: identifier(value.code ?? value.errorCode ?? cause.code),
    upstreamStatus: Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined,
  };
}

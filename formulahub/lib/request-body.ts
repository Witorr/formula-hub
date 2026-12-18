export class RequestBodyError extends Error {
  constructor(public status: number) { super('Invalid request body'); }
}

export async function readGenerationBody(req: Request): Promise<{ searchQuery?: unknown; locale?: unknown }> {
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new RequestBodyError(415);
  if (req.headers.has('content-encoding') && req.headers.get('content-encoding') !== 'identity') throw new RequestBodyError(415);
  const limit = 4096;
  if (Number(req.headers.get('content-length')) > limit) throw new RequestBodyError(413);
  if (!req.body) throw new RequestBodyError(400);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new RequestBodyError(413); }
      chunks.push(value);
    }
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['searchQuery', 'locale'].includes(key))) throw new RequestBodyError(400);
    return body;
  } catch (error) {
    if (error instanceof RequestBodyError) throw error;
    throw new RequestBodyError(400);
  } finally { reader.releaseLock(); }
}

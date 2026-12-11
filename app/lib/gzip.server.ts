import { once } from "node:events";
import { Readable } from "node:stream";
import { createGunzip, createGzip, gunzipSync, gzipSync } from "node:zlib";

/**
 * Gzip a sequence of text chunks without joining them into one large string first.
 * Waits for the compressor to drain, so only a little uncompressed text is in memory at once.
 */
export async function gzipChunks(chunks: Iterable<string>): Promise<Uint8Array<ArrayBuffer>> {
  const gzip = createGzip({ level: 6 });
  const out: Buffer[] = [];
  gzip.on("data", (b: Buffer) => out.push(b));
  const done = once(gzip, "end");
  for (const chunk of chunks) {
    if (!gzip.write(chunk)) await once(gzip, "drain");
  }
  gzip.end();
  await done;
  return new Uint8Array(Buffer.concat(out));
}

export function gzipJson(value: unknown): Uint8Array<ArrayBuffer> {
  return new Uint8Array(gzipSync(JSON.stringify(value)));
}

export function gunzipJson<T>(data: Uint8Array | null | undefined, fallback: T): T {
  if (!data || data.length === 0) return fallback;
  return JSON.parse(gunzipSync(data).toString("utf8")) as T;
}

/**
 * Gzip text as a stream of UTF-8 string chunks. Use this, not a one-shot gunzip, for the feed XML:
 * large catalogs pass Node's ~512 MB string limit (a 213k-item feed is ~660 MB of XML).
 */
export async function* gunzipChunks(data: Uint8Array): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  for await (const buf of Readable.from([Buffer.from(data.buffer, data.byteOffset, data.byteLength)]).pipe(createGunzip())) {
    yield decoder.decode(buf as Buffer, { stream: true });
  }
  const tail = decoder.decode();
  if (tail) yield tail;
}

/** Gzip data as a web stream of plain bytes, for a Response body. */
export function gunzipStream(data: Uint8Array): ReadableStream<Uint8Array> {
  const source = Readable.from([Buffer.from(data.buffer, data.byteOffset, data.byteLength)]).pipe(createGunzip());
  return Readable.toWeb(source) as ReadableStream<Uint8Array>;
}

/** Text chunks compressed on the fly, as a web stream for a Response with Content-Encoding: gzip. */
export function gzipStream(chunks: AsyncIterable<string>): ReadableStream<Uint8Array> {
  return Readable.toWeb(Readable.from(chunks).pipe(createGzip({ level: 6 }))) as ReadableStream<Uint8Array>;
}

/** Short, single-line error text for logs and the UI (Prisma errors can embed huge query data). */
export function errorSummary(err: unknown, max = 300): string {
  const text = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max)}…` : line;
}

/**
 * Decoder for compressed subscription payloads.
 * @module
 */

/**
 * Decode a base64 + raw DEFLATE (RFC 1951) compressed JSON payload (assumed to be valid).
 *
 * NOTE: uses [`DecompressionStream`](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream),
 * which React Native does not provide.
 */
export async function decompress<T>(data: string): Promise<T> {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));

  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  // Do not await write/close before draining: backpressure on multi-chunk output would deadlock.
  writer.write(bytes);
  writer.close();

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let result = await reader.read();
  while (!result.done) {
    chunks.push(result.value);
    result = await reader.read();
  }

  const merged = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(merged));
}

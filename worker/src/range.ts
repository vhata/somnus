// Byte ranges for the noise loop. Browsers, Safari above all, will not play
// media from a server that ignores Range, so the Worker answers them itself
// instead of relying on how the static file layer behaves.

/**
 * The inclusive byte span a `Range` header asks for, or null to send it all.
 * Only the single-range forms browsers send are understood.
 */
export function parseRange(header: string | null, size: number): [number, number] | null {
  if (!header || !header.startsWith("bytes=") || header.includes(",")) return null;
  const match = /^(\d*)-(\d*)$/.exec(header.slice("bytes=".length).trim());
  if (!match) return null;
  const [, first = "", last = ""] = match;
  let start: number;
  let end: number;
  if (first === "") {
    if (last === "") return null;
    // "-500": the final 500 bytes.
    start = Math.max(0, size - Number(last));
    end = size - 1;
  } else {
    start = Number(first);
    end = last === "" ? size - 1 : Math.min(Number(last), size - 1);
  }
  if (start > end || start >= size) return null;
  return [start, end];
}

/** Answers `request` from a complete `asset` response, honouring Range. */
export async function ranged(request: Request, asset: Response): Promise<Response> {
  if (asset.status !== 200) return asset;
  const headers = new Headers(asset.headers);
  headers.set("Accept-Ranges", "bytes");
  const body = await asset.arrayBuffer();
  const span = parseRange(request.headers.get("Range"), body.byteLength);
  if (span === null) {
    headers.set("Content-Length", String(body.byteLength));
    return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
  }
  const [start, end] = span;
  headers.set("Content-Range", `bytes ${start}-${end}/${body.byteLength}`);
  headers.set("Content-Length", String(end - start + 1));
  // A slice is not the whole file, so the whole file's validator no longer applies.
  headers.delete("ETag");
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

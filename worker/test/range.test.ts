import { expect, it } from "vitest";

import { parseRange, ranged } from "../src/range";

it.each<[string | null, [number, number] | null]>([
  [null, null],
  ["bytes=0-1", [0, 1]],
  ["bytes=10-", [10, 99]],
  ["bytes=-10", [90, 99]],
  ["bytes=50-500", [50, 99]],
  ["bytes=-500", [0, 99]],
  ["bytes=100-", null],
  ["bytes=5-2", null],
  ["bytes=0-1,5-6", null],
  ["bytes=abc-", null],
  ["bytes=7", null],
  ["bytes=-", null],
  ["items=0-1", null],
])("parseRange(%j) -> %j", (header, span) => {
  expect(parseRange(header, 100)).toEqual(span);
});

const asset = () =>
  new Response(new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4, 5, 6]), {
    headers: { "Content-Type": "audio/wav", ETag: '"abc"' },
  });

it("cuts the slice a Range header asks for", async () => {
  const request = new Request("http://localhost/noise.wav", { headers: { Range: "bytes=0-3" } });
  const response = await ranged(request, asset());
  expect(response.status).toBe(206);
  expect(response.headers.get("Content-Range")).toBe("bytes 0-3/10");
  expect(response.headers.get("Content-Length")).toBe("4");
  expect(response.headers.get("Content-Type")).toBe("audio/wav");
  expect(new TextDecoder().decode(await response.arrayBuffer())).toBe("RIFF");
});

it("sends the whole file without one, and says ranges are welcome", async () => {
  const response = await ranged(new Request("http://localhost/noise.wav"), asset());
  expect(response.status).toBe(200);
  expect(response.headers.get("Accept-Ranges")).toBe("bytes");
  expect((await response.arrayBuffer()).byteLength).toBe(10);
});

it("passes a missing file through untouched", async () => {
  const missing = new Response("nope", { status: 404 });
  expect(await ranged(new Request("http://localhost/noise.wav"), missing)).toBe(missing);
});

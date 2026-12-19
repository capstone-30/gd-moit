import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const chromePath = process.argv[2];
if (!chromePath) {
  throw new Error(
    "Usage: node frontend/tests/timetable-benchmark.mjs <Chrome executable>",
  );
}

async function benchmark() {
  const { timetableImage } = await import("/fixture.js");
  const fixture = timetableImage({
    blocks: [
      { day: 1, from: 9.5, to: 11 + 20 / 60, color: [240, 135, 122] },
      { day: 3, from: 14.5, to: 15 + 20 / 60, color: [127, 209, 191] },
      { day: 5, from: 18.25, to: 20, color: [235, 196, 106] },
    ],
  });
  const slots = [1, 2, 3, 4, 5].flatMap((day) =>
    Array.from({ length: 12 }, (_, i) => ({
      slot: day * 100 + i + 1,
      startsAt: `${9 + i}:30:00`,
      endsAt: `${10 + i}:20:00`,
    })),
  );
  function canvas(width, height) {
    const element = document.createElement("canvas");
    element.width = width;
    element.height = height;
    return element.getContext("2d", { willReadFrequently: true });
  }
  const original = canvas(fixture.width, fixture.height);
  original.putImageData(
    new ImageData(fixture.data, fixture.width, fixture.height),
    0,
    0,
  );

  async function decode(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const context = canvas(image.width, image.height);
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const engines = ["typescript", "wasm"];
  async function load(engine, run) {
    const module = await import(`/${engine}.js?${run}`);
    return module.analyzeTimetableReference ?? module.analyzeTimetable;
  }
  const stats = (samples) => {
    const sorted = samples.toSorted((a, b) => a - b);
    const percentile = (p) =>
      Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(2));
    return { p50: percentile(0.5), p95: percentile(0.95) };
  };
  const results = [];
  const rounds = 21;
  for (const height of [620, 1240, 2400]) {
    const width = Math.round((fixture.width * height) / fixture.height);
    const scaled = canvas(width, height);
    scaled.imageSmoothingEnabled = false;
    scaled.drawImage(original.canvas, 0, 0, width, height);
    const blob = await new Promise((resolve) => scaled.canvas.toBlob(resolve));
    const pixels = await decode(blob);
    const warm = await Promise.all(
      engines.map((engine) => load(engine, "warm")),
    );
    const expected = await warm[0](pixels, slots, "hour");
    if (!expected.ok)
      throw new Error(`Invalid reference fixture: ${expected.reason}`);
    function verify(result) {
      if (
        !result.ok ||
        result.grid !== expected.grid ||
        result.blocks !== expected.blocks ||
        String(result.busy) !== String(expected.busy) ||
        String(result.available) !== String(expected.available)
      ) {
        throw new Error(`Result mismatch at ${width}x${height}`);
      }
    }
    for (let i = 0; i < 5; i++) {
      for (const analyze of warm) verify(await analyze(pixels, slots, "hour"));
    }
    const samples = { cold: [[], []], warm: [[], []] };
    for (let i = 0; i < rounds; i++) {
      for (const index of [i % 2, (i + 1) % 2]) {
        let start = performance.now();
        const decoded = await decode(blob);
        const analyze = await load(engines[index], `${height}-${i}`);
        const cold = await analyze(decoded, slots, "hour");
        samples.cold[index].push(performance.now() - start);
        verify(cold);

        start = performance.now();
        const repeated = await warm[index](pixels, slots, "hour");
        samples.warm[index].push(performance.now() - start);
        verify(repeated);
      }
    }
    results.push({
      width,
      height,
      pngBytes: blob.size,
      cold: samples.cold.map(stats),
      warm: samples.warm.map(stats),
    });
  }
  return { engines, rounds, results, browser: navigator.userAgent };
}

const path = (relative) => new URL(relative, import.meta.url);
const wasm = await readFile(path("../public/timetable-image-v1.wasm"));
const typescript = stripTypeScriptTypes(
  await readFile(path("fixtures/timetable-image-reference.ts"), "utf8"),
);
const wrapper = stripTypeScriptTypes(
  await readFile(path("../app/components/timetable-image.ts"), "utf8"),
);
const fixture = stripTypeScriptTypes(
  await readFile(path("fixtures/timetable-image-fixture.ts"), "utf8"),
);
const routes = new Map([
  ["/timetable-image-v1.wasm", ["application/wasm", wasm]],
  ["/typescript.js", ["text/javascript", typescript]],
  ["/wasm.js", ["text/javascript", wrapper]],
  ["/fixture.js", ["text/javascript", fixture]],
  [
    "/",
    [
      "text/html",
      `<!doctype html><meta charset="utf-8"><script type="module">
    let result;
    try { result = await (${benchmark})(); }
    catch (error) { result = { error: error.stack }; }
    await fetch("/result", { method: "POST", body: JSON.stringify(result) });
  </script>`,
    ],
  ],
]);

const result = Promise.withResolvers();
let wasmRequests = 0;
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://127.0.0.1").pathname;
  if (pathname === "/result" && request.method === "POST") {
    request.setEncoding("utf8");
    const body = [];
    for await (const chunk of request) body.push(chunk);
    response.end();
    const report = JSON.parse(body.join(""));
    if (report.error) result.reject(new Error(report.error));
    else result.resolve(report);
    return;
  }
  if (pathname === "/timetable-image-v1.wasm") wasmRequests++;
  const route = routes.get(pathname);
  if (route) {
    response.writeHead(200, {
      "Content-Type": route[0],
      "Cache-Control": "no-store",
    });
    response.end(route[1]);
  } else {
    response.writeHead(404).end();
  }
});
const profile = await mkdtemp(join(tmpdir(), "moit-timetable-chrome-"));
server.listen(0, "127.0.0.1");
await once(server, "listening");
const chrome = spawn(
  chromePath,
  [
    "--headless",
    "--no-first-run",
    "--disable-background-networking",
    `--user-data-dir=${profile}`,
    `http://127.0.0.1:${server.address().port}/`,
  ],
  { stdio: ["ignore", "ignore", "inherit"] },
);
chrome.once("error", result.reject);
chrome.once("exit", (code, signal) =>
  result.reject(new Error(`Chrome exited: ${code ?? signal}`)),
);
const timeout = setTimeout(
  () => result.reject(new Error("Benchmark timed out")),
  120_000,
);
try {
  console.log(
    JSON.stringify(
      {
        ...(await result.promise),
        wasmBytes: wasm.length,
        wasmRequests,
      },
      null,
      2,
    ),
  );
} finally {
  clearTimeout(timeout);
  chrome.kill();
  server.closeAllConnections();
  server.close();
  if (chrome.exitCode === null && chrome.signalCode === null && chrome.pid) {
    await once(chrome, "exit");
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}

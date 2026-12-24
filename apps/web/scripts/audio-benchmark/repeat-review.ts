import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { lyrics, type Reference } from "../../harness/audio-model";
import { read, song, write } from "./dataset";
import type { Experiment } from "./repeat-run";
import { recover } from "./repeats";

export function passages(ref: Reference, result: Experiment) {
  const { complete, missing } = result.attempts;
  if (!complete || !missing) return [];
  const { lines, cues } = complete.current;
  const full = lyrics(ref, "complete").occurrences;
  const supplied = new Set(missing.current.lines.map((l) => l.text));
  const methods = (
    ["guided", "vocals", "free", "grouped", "warped"] as const
  ).flatMap((name) => {
    const trial = missing[name];
    if (!trial) return [];
    const { recovered } = recover(
      ref,
      "missing",
      trial.lines.map((l) => ({ ...l, chords: [] })),
      trial.added,
    );
    return [{ name, trial, recovered }];
  });
  const stops = [];
  for (let i = 0; i < full.length;) {
    const first = i;
    if (!ref.omit.includes(full[i] ?? -1)) {
      i++;
      continue;
    }
    while (i < full.length && ref.omit.includes(full[i] ?? -1)) i++;
    const block = (a: number, b: number, variation: boolean) => {
      const start = cues[a]?.[0],
        end = cues[b - 1]?.[1];
      if (start === undefined || end === undefined)
        throw new Error("Missing playback time");
      return {
        variation,
        first: a + 1,
        last: b,
        start,
        end,
        review: lines.slice(a, b).map((l) => l.text),
        readings: methods.map(({ name, trial, recovered }) => ({
          name,
          matched: full
            .slice(a, b)
            .map((n) => trial.lines[recovered.get(n) ?? -1]?.text ?? null),
          nearby: trial.added
            .filter((n) => {
              const cue = trial.cues[n];
              return (
                cue &&
                cue[0] < end &&
                cue[1] > start &&
                !full.slice(a, b).some((k) => recovered.get(k) === n)
              );
            })
            .map((n) => trial.lines[n]?.text),
        })),
      };
    };
    for (let n = first; n < i; n++)
      if (!supplied.has(lines[n]?.text ?? ""))
        stops.push(block(n, n + 1, true));
    stops.push(block(first, i, false));
  }
  return stops;
}

export function listen(root: string, dates: string[]) {
  const audio = new Map<string, string>();
  const stops: {
    path: string;
    data: ReturnType<typeof passages>[number] & { id: string; note: unknown };
  }[] = [];
  for (const date of dates) {
    if (!/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(date))
      throw new Error("Invalid run ID");
    const dir = join(root, "audio", "repeats", date);
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const { ref, result } = read(join(dir, file)) as {
        ref: Reference;
        result: Experiment;
      };
      const mp3 = song(root, ref.id).mp3;
      const notes = join(dir, "listening");
      for (const stop of passages(ref, result)) {
        const key = `${ref.id}-${stop.variation ? "word" : "pass"}-${String(stop.first)}`;
        const path = join(notes, `${key}.json`);
        audio.set(ref.id, mp3);
        stops.push({
          path,
          data: {
            ...stop,
            id: ref.id,
            note: existsSync(path) ? read(path) : null,
          },
        });
      }
    }
  }
  if (!stops.length) throw new Error("Choose a repeat run with omissions");
  stops.sort((a, b) => Number(b.data.variation) - Number(a.data.variation));
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'",
    );
    async function handle() {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error();
      const host = `127.0.0.1:${String(address.port)}`;
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== `http://${host}`)
      )
        return res.writeHead(403).end();
      const url = req.url ?? "";
      if (req.method === "GET") {
        if (url === "/")
          return res
            .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
            .end(readFileSync("scripts/audio-benchmark/repeat-review.html"));
        if (url === "/stops")
          return res
            .writeHead(200, { "Content-Type": "application/json" })
            .end(JSON.stringify(stops.map((s) => s.data)));
        const path = audio.get(url.slice(1));
        if (path) {
          const bytes = readFileSync(path);
          const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
          const from = range ? Number(range[1]) : 0;
          const to = range?.[2]
            ? Math.min(bytes.length, Number(range[2]) + 1)
            : bytes.length;
          if (from >= to) return res.writeHead(416).end();
          if (range)
            res.setHeader(
              "Content-Range",
              `bytes ${String(from)}-${String(to - 1)}/${String(bytes.length)}`,
            );
          return res
            .writeHead(range ? 206 : 200, {
              "Content-Type": "audio/mpeg",
              "Accept-Ranges": "bytes",
              "Content-Length": to - from,
            })
            .end(bytes.subarray(from, to));
        }
      }
      const match = /^\/note\/(\d+)$/.exec(url);
      const stop = match && stops[Number(match[1])];
      if (
        !stop ||
        req.method !== "POST" ||
        req.headers.origin !== `http://${host}` ||
        req.headers["content-type"] !== "application/json"
      )
        return res.writeHead(404).end();
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += String(chunk);
        if (body.length > 10000) throw new Error();
      }
      const { verdict, comment } = JSON.parse(body) as Record<string, unknown>;
      if (
        typeof comment !== "string" ||
        typeof verdict !== "string" ||
        !["agree", "disagree", "unsure"].includes(verdict)
      )
        throw new Error();
      mkdirSync(dirname(stop.path), { recursive: true, mode: 0o700 });
      write(stop.path, { verdict, comment });
      stop.data.note = { verdict, comment };
      return res.end("Saved");
    }
    void handle().catch(() => res.writeHead(400).end());
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    if (address && typeof address !== "string")
      console.log(`http://127.0.0.1:${String(address.port)}/`);
  });
}

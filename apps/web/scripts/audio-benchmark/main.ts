import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, preview } from "vite";
import type { Reference } from "../../harness/audio-model";
import { comparisons } from "./compare";
import { song } from "./dataset";
import { playback } from "./modal";
import { run, saved, summarize } from "./run";
import { parseConfigFileTextToJson } from "typescript";
import { readRecording } from "../../app/audio/answer.server";
import { measureRepeats } from "./repeats";
import { repeatRun } from "./repeat-run";
import { listen } from "./repeat-review";

function appThreshold() {
  const path = "wrangler.jsonc";
  const { config, error } = parseConfigFileTextToJson(
    path,
    readFileSync(path, "utf8"),
  ) as { config: { vars?: Record<string, unknown> }; error?: unknown };
  if (error) throw new Error("Cannot read the audio threshold");
  return Number(config.vars?.AUDIO_THRESHOLD);
}

export async function main(command: string, root: string, args: string[]) {
  if (command === "repeat-review") {
    listen(root, args);
    return;
  }
  if (command === "repeats" || command === "repeat-rescore")
    return repeatRun(root, args, command === "repeat-rescore");
  if (command === "repeat-baseline") {
    const { readings, threshold } = saved(root, args[0] ?? "");
    const totals = { exact: 0, varied: 0 };
    for (const { ref, variant, job, version } of readings) {
      if (variant !== "missing") continue;
      const full = readings.find(
        (r) => r.version === version && r.variant === "complete",
      )?.job;
      if (!full || !("answer" in full) || !("answer" in job))
        throw new Error("Incomplete baseline");
      const { counts } = measureRepeats(
        ref,
        variant,
        readRecording(job.answer, threshold).content,
        [],
        full.syllables,
      );
      totals.exact += counts.exact.missing;
      totals.varied += counts.varied.missing;
    }
    console.log(JSON.stringify(totals));
    return;
  }
  if (command === "run" || command === "rescore") {
    if (command === "rescore" && args.length !== 1)
      throw new Error("Give one saved run ID");
    const previous = command === "rescore" ? saved(root, args[0] ?? "") : null;
    const { result, summary } = previous
      ? { result: previous, summary: summarize(root, previous) }
      : await run(root, args, appThreshold());
    console.error(
      `Run: ${result.date} · scoring v${String(summary.scoringVersion)}`,
    );
    console.log(JSON.stringify(summary.groups, null, 2));
    if (summary.groups.some((s) => s.exact.failures || s.simplified.failures))
      process.exitCode = 1;
    return;
  }
  if (command !== "review" && command !== "compare")
    throw new Error("Expected review or compare");
  if (command === "compare" && !args.length)
    throw new Error("Give a saved run ID");
  const set = args[0] === "--test" ? "test" : "tuning";
  const songs =
    command === "compare"
      ? args.flatMap((date) => comparisons(root, date))
      : (set === "test" ? args.slice(1) : args).map((id) => {
          const data = song(root, id);
          data.prepare(set);
          return data;
        });
  if (!songs.length) throw new Error("Choose a recording");
  const host = "127.0.0.1";
  const config = {
    configFile: false as const,
    root: resolve("harness"),
    build: {
      outDir: resolve(`dist/audio-${command}`),
      emptyOutDir: true,
      rolldownOptions: { input: resolve("harness/review.html") },
    },
    logLevel: "warn" as const,
  };
  await build(config);
  const server = await preview({
    ...config,
    preview: { host, cors: false, open: false, port: 4180 },
    plugins: [
      {
        name: "audio-review",
        configurePreviewServer(server) {
          server.middlewares.use("/private", (req, res) => {
            const address = server.httpServer.address();
            if (
              !address ||
              typeof address === "string" ||
              req.headers.host !== `${host}:${String(address.port)}` ||
              (req.headers.origin &&
                req.headers.origin !== `http://${req.headers.host}`) ||
              (req.method === "POST" &&
                req.headers["content-type"] !== "application/json")
            ) {
              res.writeHead(403).end();
              return;
            }
            res.setHeader("Cache-Control", "no-store");
            res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
            async function handle() {
              if (req.url === "/songs") {
                res.setHeader("Content-Type", "application/json");
                res.end(
                  JSON.stringify(
                    songs.map((s) => ({
                      ref: s.load(),
                      comparison: "comparison" in s ? s.comparison : undefined,
                    })),
                  ),
                );
                return;
              }
              const match = /^\/(\d+)\/(mp3|save|cues)$/.exec(req.url ?? "");
              const data = match && songs[Number(match[1])];
              if (!data) {
                res.writeHead(404).end();
                return;
              }
              if (match[2] === "mp3") {
                res.setHeader("Content-Type", "audio/mpeg");
                res.end(readFileSync(data.mp3));
                return;
              }
              if (match[2] === "cues") {
                if ("comparison" in data) {
                  res.writeHead(405).end();
                  return;
                }
                res.setHeader("Content-Type", "application/json");
                res.end(
                  JSON.stringify(await playback(data, req.method === "POST")),
                );
                return;
              }
              if (req.method !== "POST") {
                res.writeHead(405).end();
                return;
              }
              let body = "";
              req.setEncoding("utf8");
              for await (const chunk of req) {
                body += String(chunk);
                if (body.length > 2_000_000) throw new Error("Too large");
              }
              data.save(JSON.parse(body) as Reference);
              res.end("Saved");
            }
            void handle().catch(() => {
              res.writeHead(400).end("Check the sheet and line selections.");
            });
          });
        },
      },
    ],
  });
  console.log(`${server.resolvedUrls?.local[0] ?? ""}review.html`);
}

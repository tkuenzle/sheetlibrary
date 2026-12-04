import { error, readPhotos } from "./photo-import.server";
import type { PhotoModel } from "./photo-model.server";

// POST /api/benchmark/photo-import reads photos as /api/photo-import does,
// through readPhotos, for the photo benchmark (scripts/photo-benchmark). It
// takes only the deployment's benchmark key, never a session, and answers
// with the sheet and what the reading cost. See openspec/specs/photo-import.
export async function handleBenchmarkPhotoImport(
  request: Request,
  // PHOTO_BENCHMARK_KEY. Empty or missing refuses every request.
  benchmarkKey: string | undefined,
  model: PhotoModel,
): Promise<Response> {
  if (request.method !== "POST") return error(405, "Method not allowed");
  // The same answer for a wrong key and no key set, so it doesn't tell which
  // deployments have one. Cookies don't count, so a form on another site
  // can't use the endpoint, and it needs no Origin check.
  if (!(await hasKey(request, benchmarkKey))) return error(401, "Not allowed");
  const read = await readPhotos(request, model);
  if (read instanceof Response) return read;
  return Response.json({ ...read.answer, usage: read.usage });
}

// Whether the request carries the key as "Authorization: Bearer <key>". The
// two are compared as SHA-256 digests in constant time, so the time taken
// doesn't depend on how much of the key is right.
async function hasKey(
  request: Request,
  benchmarkKey: string | undefined,
): Promise<boolean> {
  if (!benchmarkKey) return false;
  const given = /^Bearer (.+)$/.exec(
    request.headers.get("Authorization") ?? "",
  )?.[1];
  if (given === undefined) return false;
  const [a, b] = await Promise.all([digest(given), digest(benchmarkKey)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

async function digest(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

import { cloudflareContext } from "../context";
import { handleBenchmarkPhotoImport } from "../photos/benchmark-photo-import.server";
import { pickPhotoModel } from "../photos/photo-model.server";
import type { Route } from "./+types/api.benchmark.photo-import";

// POST /api/benchmark/photo-import reads photos for the photo benchmark. See
// app/photos/benchmark-photo-import.server.ts.

export function action({ request, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  return handleBenchmarkPhotoImport(
    request,
    env.PHOTO_BENCHMARK_KEY,
    pickPhotoModel(env),
  );
}

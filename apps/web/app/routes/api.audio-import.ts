import { handleAudioImport } from "../audio/import.server";
import { audioService } from "../audio/service.server";
import { cloudflareContext, sessionContext } from "../context";
import type { Route } from "./+types/api.audio-import";

export function action({ request, url, params, context }: Route.ActionArgs) {
  const { env } = context.get(cloudflareContext);
  return handleAudioImport(
    request,
    url.origin,
    context.get(sessionContext)?.user.id ?? null,
    params.operation,
    env.BETTER_AUTH_SECRET,
    Number(env.AUDIO_THRESHOLD),
    audioService(env),
  );
}

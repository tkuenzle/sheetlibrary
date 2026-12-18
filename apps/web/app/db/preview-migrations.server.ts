import { applyMigrations } from "./migrations.server";

// The preview job posts here after each deploy. Only the preview env sets
// PREVIEW_MIGRATIONS, so production answers 404. Anyone may call it on a
// preview: it only applies the migrations already in that preview.
export const previewMigrationsPath = "/api/preview/migrations";

export async function previewMigrations(
  request: Request,
  env: Env,
): Promise<Response> {
  if (env.PREVIEW_MIGRATIONS !== "on") {
    return new Response("Not Found", { status: 404 });
  }
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { allow: "POST" },
    });
  }
  // Temporary CI-only connection check. Never forward the request or run a GPU.
  if (new URL(request.url).search === "?probe") {
    const hash = (env as Env & { PROBE_HASH?: string }).PROBE_HASH;
    const check = request.headers.get("X-Preview-Check");
    if (!hash || check?.length !== 64)
      return new Response("Missing CI check", { status: 403 });
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(check),
    );
    const hex = Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    if (hash !== hex) return new Response("Wrong version", { status: 403 });
    if (!env.AUDIO_PROXY_KEY || !env.AUDIO_PROXY_SECRET)
      return new Response("Missing Worker proxy credentials", { status: 500 });
    if (
      !env.AUDIO_PROXY_KEY.startsWith("wk-") ||
      !env.AUDIO_PROXY_SECRET.startsWith("ws-")
    )
      return new Response("Check proxy ID and secret formats", { status: 500 });
    const { audioService } = await import("../audio/service.server");
    try {
      const reply = await audioService(env)({
        audio: new File(["invalid"], "test.mp3"),
        lyrics: "test",
      });
      if ("error" in reply && reply.error === "mp3")
        return new Response("Recording service connected");
      return new Response("Unexpected recording response", { status: 500 });
    } catch (e) {
      return new Response(
        e instanceof Error && /^Recording service HTTP \d+$/.test(e.message)
          ? e.message
          : "Recording fetch failed",
        { status: 500 },
      );
    }
  }
  const applied = await applyMigrations(env.DB);
  return Response.json({ applied });
}

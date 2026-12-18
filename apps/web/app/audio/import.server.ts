import { readRecording } from "./answer.server";
import { MAX_AUDIO } from "./protocol";
import type { AudioService } from "./service.server";

const encoder = new TextEncoder();

// Bind the handle to this user and Worker. Domain-separate from sign-in
// tokens, which use the same per-environment secret.
async function jobKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function message(user: string, id: string) {
  return encoder.encode(JSON.stringify(["audio-import", user, id]));
}

async function sign(key: CryptoKey, user: string, id: string) {
  const mac = await crypto.subtle.sign("HMAC", key, message(user, id));
  return `${id}.${btoa(String.fromCharCode(...new Uint8Array(mac)))}`;
}

async function verify(key: CryptoKey, user: string, token: string) {
  const [id, mac, ...extra] = token.split(".");
  if (!id || !mac || extra.length) return;
  try {
    const bytes = Uint8Array.from(atob(mac), (c) => c.charCodeAt(0));
    if (await crypto.subtle.verify("HMAC", key, bytes, message(user, id)))
      return id;
  } catch {
    return;
  }
}

function error(status: number, error = "failed") {
  return Response.json({ error }, { status });
}

async function formOf(request: Request, limit: number) {
  if (Number(request.headers.get("Content-Length")) > limit)
    return error(413, "size");
  if (
    !request.body ||
    !request.headers.get("Content-Type")?.startsWith("multipart/form-data")
  ) {
    return error(400);
  }
  // Bound chunked bodies too, before the multipart parser buffers them.
  let remaining = limit;
  const stream = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        remaining -= chunk.byteLength;
        if (remaining < 0) controller.error(new Error("Upload too large"));
        else controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(stream, { headers: request.headers }).formData();
  } catch {
    return remaining < 0 ? error(413, "size") : error(400);
  }
}

export async function handleAudioImport(
  request: Request,
  origin: string,
  user: string | null,
  action: string | undefined,
  secret: string,
  threshold: number,
  service: AudioService,
): Promise<Response> {
  if (request.method !== "POST") return error(405);
  if (!user) return error(401);
  if (request.headers.get("Origin") !== origin) return error(403);
  if (action !== undefined && action !== "status" && action !== "cancel")
    return error(404);
  const form = await formOf(request, action ? 4096 : MAX_AUDIO + 128_000);
  if (form instanceof Response) return form;
  const key = await jobKey(secret);
  try {
    if (!action) {
      const audio = form.get("audio");
      const lyrics = form.get("lyrics");
      if (
        !(audio instanceof File) ||
        !audio.size ||
        form.getAll("audio").length !== 1
      )
        return error(400, "mp3");
      if (audio.size > MAX_AUDIO) return error(413, "size");
      if (
        typeof lyrics !== "string" ||
        !lyrics.trim() ||
        form.getAll("lyrics").length !== 1
      )
        return error(400, "lyrics");
      const reply = await service({ audio, lyrics });
      if ("error" in reply) return error(400, reply.error);
      if (!("id" in reply)) return error(502);
      if (request.signal.aborted) {
        await service({ action: "cancel", id: reply.id });
        return error(499);
      }
      return Response.json({ token: await sign(key, user, reply.id) });
    }
    const token = form.get("token");
    const id = typeof token === "string" && (await verify(key, user, token));
    if (!id) return error(403);
    const reply = await service({ action, id });
    if ("answer" in reply) {
      return Response.json({ answer: readRecording(reply.answer, threshold) });
    }
    if ("step" in reply || "cancelled" in reply) return Response.json(reply);
    return error(422);
  } catch {
    return error(502);
  }
}

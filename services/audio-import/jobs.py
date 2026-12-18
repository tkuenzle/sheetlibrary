"""The web function handles validation and call lookup, never the models."""

from recording import details, lyrics, words


def start(audio, text, spawn):
    try:
        lines = lyrics(text)
        tags = details(audio)
    except ValueError as error:
        return {"error": str(error)}
    call = spawn(audio, lines, words(lines), tags)
    return {"id": call.object_id}


def check(key, call, steps, cancel):
    # A handle reconstructed with from_id is lazy: its object_id is not
    # available until the first RPC. Use the verified ID we received.
    if cancel:
        # No other inputs share the GPU container. Stop subprocesses too.
        call.cancel(terminate_containers=True)
        steps.pop(key, None)
        return {"cancelled": True}
    try:
        answer = call.get(timeout=0)
    except TimeoutError:
        return {"step": steps.get(key, "preparing")}
    except Exception:
        # Model exceptions may contain input text.
        answer = {"error": "failed"}
    steps.pop(key, None)
    return answer

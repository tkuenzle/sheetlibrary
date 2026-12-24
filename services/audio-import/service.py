"""Deploy once per environment. Only the Worker has the web endpoint's proxy key."""

import sys

import modal

from image import image

app = modal.App("sheetlibrary-audio")
steps = modal.Dict.from_name("audio-steps", create_if_missing=True)
web = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("fastapi==0.116.1", "python-multipart==0.0.27", "mutagen==1.47.0")
    .add_local_python_source("image")
    .add_local_file("jobs.py", "/audio/jobs.py")
    .add_local_file("recording.py", "/audio/recording.py")
)
gpu = (
    image.pip_install("mutagen==1.47.0")
    .add_local_python_source("image")
    .add_local_dir(
        ".", remote_path="/audio", ignore=["__pycache__", "test_*", "*.json"]
    )
)


@app.function(image=gpu, gpu="L4", cpu=4, memory=16384, timeout=1200, retries=0)
def import_song(audio, lines, words, tags):
    sys.path.insert(0, "/audio")
    from pipeline import process

    key = modal.current_function_call_id()
    try:
        result = process(audio, lines, words, lambda step: steps.put(key, step))
        return {"answer": {**result, **tags}}
    except Exception:
        return {"error": "failed"}
    finally:
        steps.pop(key, None)


@app.function(image=web, timeout=120)
@modal.asgi_app(label="sheetlibrary-audio", requires_proxy_auth=True)
def api():
    from fastapi import FastAPI, Request

    sys.path.insert(0, "/audio")
    from jobs import check, start

    server = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @server.post("/")
    async def handle(request: Request):
        from starlette.concurrency import run_in_threadpool

        async with request.form(max_files=1, max_fields=2) as form:
            if "audio" in form:
                return await run_in_threadpool(
                    start,
                    await form["audio"].read(),
                    form.get("lyrics", ""),
                    import_song.spawn,
                )
            call = modal.FunctionCall.from_id(form["id"])
            return await run_in_threadpool(
                check, form["id"], call, steps, form["action"] == "cancel"
            )

    return server

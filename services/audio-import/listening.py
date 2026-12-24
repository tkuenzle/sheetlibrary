"""Speech and audio chat trials. No references or verdicts in this process."""

import json
import sys
import traceback
from pathlib import Path

import soundfile as sf
import torch
from transformers import AutoProcessor

RATE = 16000
DIALECT = (
    "The singing is in Swiss German. Preserve dialect, small words and repetitions. "
    "Do not translate to Standard German. Return only the sung words without commentary."
)
COMPARE = (
    "Compare the two clips. If the words are identical, reply only SAME. "
    "Ignore changes in melody, speed and pronunciation. If the words differ, "
    "write only the complete second line as sung in Swiss German, including any "
    "different first or last word. Do not translate or explain."
)


def batches(items, size=4):
    for start in range(0, len(items), size):
        yield items[start : start + size]


def whisper(clips):
    from transformers import WhisperForConditionalGeneration

    processor = AutoProcessor.from_pretrained("/whisper")
    model = (
        WhisperForConditionalGeneration.from_pretrained("/whisper", dtype=torch.float16)
        .cuda()
        .eval()
    )
    output = []
    for batch in batches(clips):
        inputs = processor(
            batch, sampling_rate=RATE, return_tensors="pt", return_attention_mask=True
        ).to("cuda", dtype=torch.float16)
        tokens = model.generate(
            **inputs,
            language="de",
            task="transcribe",
            num_beams=5,
            max_new_tokens=80,
            do_sample=False,
        )
        output.extend(processor.batch_decode(tokens, skip_special_tokens=True))
    return output


def qwen(clips):
    from qwen_asr import Qwen3ASRModel

    model = Qwen3ASRModel.from_pretrained(
        "/qwen",
        dtype=torch.bfloat16,
        device_map="cuda:0",
        max_inference_batch_size=8,
        max_new_tokens=80,
    )
    result = model.transcribe(audio=[(x, RATE) for x in clips], language="German")
    return [x.text for x in result]


def conversation(paths, prompt):
    audio = [{"type": "audio", "path": str(path)} for path in paths]
    return [{"role": "user", "content": [*audio, {"type": "text", "text": prompt}]}]


def voxtral(directory, request, clips):
    from transformers import VoxtralForConditionalGeneration

    processor = AutoProcessor.from_pretrained("/voxtral")
    model = (
        VoxtralForConditionalGeneration.from_pretrained(
            "/voxtral", dtype=torch.bfloat16
        )
        .cuda()
        .eval()
    )

    def ask(messages, limit=80):
        replies = []
        for batch in batches(messages):
            inputs = processor.apply_chat_template(batch).to(
                "cuda", dtype=torch.bfloat16
            )
            tokens = model.generate(**inputs, max_new_tokens=limit, do_sample=False)
            text = tokens[:, inputs.input_ids.shape[1] :]
            replies.extend(processor.batch_decode(text, skip_special_tokens=True))
        return replies

    result = {}
    for track in ("mix", "vocals"):
        paths = []
        for i, clip in enumerate(clips[track]):
            path = directory / f"clip-{i}.wav"
            sf.write(path, clip, RATE, subtype="FLOAT")
            paths.append(path)
        trial = {
            "solo": ask(
                [
                    conversation([p], "Transcribe this sung line. " + DIALECT)
                    for p in paths
                ]
            )
        }
        for mode in ("blind", "guided"):
            requests = []
            for a, b, text in request["pairs"]:
                prompt = COMPARE
                if mode == "guided":
                    prompt += f"\nThe FIRST clip says: {text}\nKeep this spelling wherever the words agree."
                requests.append(conversation([paths[a], paths[b]], prompt))
            trial[mode] = ask(requests)
        prompt = (
            "Write out the complete song in singing order, one line per sung line. "
            "The supplied lyrics omit some repeats. Include every pass. Keep the supplied "
            "wording and spelling where it fits, but listen for changed words in each repeat. "
            "No timestamps, section labels or chords. "
            + DIALECT
            + "\nEstimated line starts in seconds (may be incomplete): "
            + json.dumps(request["starts"])
            + "\nSupplied lyrics:\n"
            + request["lyrics"]
        )
        trial["song"] = ask(
            [conversation([directory / f"{track}-16.wav"], prompt)], 1024
        )[0]
        result[track] = trial
    return result


@torch.inference_mode()
def run(directory, name):
    request = json.loads((directory / "request.json").read_text())
    clips = {}
    for track in ("mix", "vocals"):
        samples, rate = sf.read(directory / f"{track}-16.wav", dtype="float32")
        if rate != RATE:
            raise ValueError("Unexpected rate")
        clips[track] = [
            samples[max(0, round((start - 0.12) * RATE)) : round((end + 0.12) * RATE)]
            for start, end in request["clips"]
        ]
    if name == "voxtral":
        return voxtral(directory, request, clips)
    transcribe = {"qwen": qwen, "whisper": whisper}[name]
    n = len(clips["mix"])
    output = transcribe(clips["mix"] + clips["vocals"])
    if len(output) != 2 * n:
        raise ValueError("Incomplete transcript")
    return {"mix": {"solo": output[:n]}, "vocals": {"solo": output[n:]}}


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    try:
        result = run(folder, sys.argv[2])
    except (
        ValueError,
        RuntimeError,
        TypeError,
        KeyError,
        AttributeError,
        IndexError,
        OSError,
        ImportError,
        AssertionError,
    ) as exc:
        # Never forward exception messages containing prompts, paths or output.
        result = {
            "error": type(exc).__name__,
            "trace": [
                f"{Path(f.filename).name}:{f.lineno}"
                for f in traceback.extract_tb(exc.__traceback__)[-6:]
            ],
        }
    (folder / "reply.json").write_text(json.dumps(result))

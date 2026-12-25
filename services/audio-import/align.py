"""Align supplied words to Spleeter vocals with NeMo's German Conformer.

Add repeats the lyrics leave out along the way.
"""

import json
import sys
from pathlib import Path
from types import SimpleNamespace

import torch
import torchaudio
from nemo.collections.asr.models import ASRModel
from nemo.collections.asr.parts.utils import aligner_utils as nfa
from passages import restore
from recognition import vocal_features

RATE = 16000


@torch.inference_mode()
def emissions(model, audio, stride):
    # Use 20-second windows with two seconds of context on each side.
    chunk, pad = RATE * 20, RATE * 2
    frames = []
    for start in range(0, audio.size(1), chunk):
        left = max(0, start - pad)
        end = min(start + chunk, audio.size(1))
        clip = audio[:, left : end + pad]
        length = torch.tensor([clip.size(1)], device=clip.device)
        scores, size, _ = model(input_signal=clip, input_signal_length=length)
        first = round((start - left) / stride)
        last = first + round((end - start) / stride)
        frames.append(scores[0, first : min(last, int(size[0]))])
    return torch.cat(frames).float().log_softmax(-1)


def listen(path):
    model = ASRModel.restore_from("/german.nemo").cuda().eval()
    audio, rate = torchaudio.load(path)
    audio = torchaudio.functional.resample(
        audio.mean(0, keepdim=True), rate, RATE
    ).cuda()
    frame = model.cfg.preprocessor.window_stride * model.cfg.encoder.subsampling_factor
    scores = emissions(model, audio, round(frame * RATE))
    return model, scores, frame


def time_words(path, words, model, scores, frame):
    text = " ".join("".join(c for c in w["text"].lower() if c.isalpha()) for w in words)
    utterance = nfa.get_utt_obj(
        text, len(scores), model, audio_filepath=path, utt_id="song"
    )
    ids = utterance.token_ids_with_blanks
    alignment = nfa.viterbi_decoding(
        scores[None],
        torch.tensor([ids]),
        torch.tensor([len(scores)]),
        torch.tensor([len(ids)]),
        scores.device,
    )[0]
    utterance = nfa.add_t_start_end_to_utt_obj(utterance, alignment, frame)
    spans = (
        word
        for segment in utterance.segments_and_tokens
        if isinstance(segment, nfa.Segment)
        for word in segment.words_and_tokens
        if isinstance(word, nfa.Word)
    )
    for word, span in zip(words, spans, strict=True):
        # Split multi-letter tokens evenly, preserving offsets in the original word.
        letters = [i for i, c in enumerate(word["text"]) if c.isalpha()]
        times, ends = [], []
        for token in span.tokens:
            if token.text != nfa.BLANK_TOKEN:
                count = len(token.text.lstrip("▁"))
                starts = [
                    token.t_start + i * (token.t_end - token.t_start) / count
                    for i in range(count)
                ]
                if starts:
                    times.extend(starts)
                    ends.extend([*starts[1:], token.t_end])
        word.update(
            t0=span.t_start,
            t1=span.t_end,
            chars=dict(zip(letters, times, strict=True)),
            ends=dict(zip(letters, ends, strict=True)),
        )


def align(path, lines, words):
    model, scores, frame = listen(path)

    def hear():
        return SimpleNamespace(features=vocal_features(path, frame), frame=frame)

    def time(tokens):
        time_words(path, tokens, model, scores, frame)

    time(words)
    return restore(lines, words, hear, time)


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    names = ("lines.json", "words.json")
    given = [json.loads((directory / name).read_text()) for name in names]
    results = align(str(directory / "vocals.wav"), *given)
    for name, value in zip((*names, "added.json"), results, strict=True):
        (directory / name).write_text(json.dumps(value))

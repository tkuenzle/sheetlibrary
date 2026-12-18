"""Check the upload before starting a GPU, keeping text separate from alignment."""

import io
import re
import unicodedata

from mutagen import MutagenError
from mutagen.mp3 import MP3

MAX_BYTES = 25_000_000
MAX_SECONDS = 600


def details(audio: bytes) -> dict[str, str]:
    if len(audio) > MAX_BYTES:
        raise ValueError("size")
    try:
        song = MP3(io.BytesIO(audio))
    except (MutagenError, EOFError) as error:
        raise ValueError("mp3") from error
    if song.info.sketchy or song.info.layer != 3 or song.info.length <= 0:
        raise ValueError("mp3")
    if song.info.length > MAX_SECONDS:
        raise ValueError("duration")
    tags = song.tags or {}
    result = {}
    for name, key in (("title", "TIT2"), ("artist", "TPE1")):
        if key in tags:
            value = " ".join(str(tags[key].text[0]).split())
            if value:
                result[name] = value
    return result


def lyrics(text: str) -> list[dict]:
    """Each line has its original text. Only section starts have a label key."""
    lines = []
    start, label = True, None
    for raw in unicodedata.normalize("NFC", text).splitlines():
        line = raw.strip()
        heading = re.fullmatch(r"\[([^\[\]]+)\]", line)
        if heading:
            start, label = True, heading[1].strip()
        elif not line:
            start = True
        else:
            lines.append({"text": line, **({"label": label} if start else {})})
            start, label = False, None
    if not words(lines):
        raise ValueError("lyrics")
    return lines


def words(lines: list[dict]) -> list[dict]:
    return [
        {"line": i, "start": match.start(), "text": match[0]}
        for i, line in enumerate(lines)
        for match in re.finditer(r"\S+", line["text"])
        if any(letter.isalpha() for letter in match[0])
    ]

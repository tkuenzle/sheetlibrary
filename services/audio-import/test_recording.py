import io
import unittest

from mutagen.id3 import ID3, TIT2, TPE1

from recording import MAX_BYTES, details, lyrics, words


# MPEG-1 layer III silence, 128 kbit/s, 48 kHz. Each frame lasts 24 ms.
FRAME = bytes.fromhex("fffb9400") + bytes(380)


class RecordingTest(unittest.TestCase):
    def test_tags(self):
        tags = ID3()
        tags.add(TIT2(text=["Amazing Grace"]))
        tags.add(TPE1(text=["Choir"]))
        data = io.BytesIO()
        tags.save(data)
        self.assertEqual(
            details(data.getvalue() + FRAME * 100),
            {"title": "Amazing Grace", "artist": "Choir"},
        )
        self.assertEqual(details(FRAME * 100), {})

    def test_limits(self):
        self.assertEqual(details(FRAME * 25_000), {})
        with self.assertRaisesRegex(ValueError, "duration"):
            details(FRAME * 25_001)
        with self.assertRaisesRegex(ValueError, "size"):
            details(bytes(MAX_BYTES + 1))

    def test_renamed_file(self):
        with self.assertRaisesRegex(ValueError, "mp3"):
            details(b"RIFF" + bytes(4096))

    def test_no_lyrics(self):
        for text in ("", "  \r\n", "[Chorus]\n"):
            with self.assertRaisesRegex(ValueError, "lyrics"):
                lyrics(text)

    def test_words_and_headings(self):
        lines = lyrics("Sing (with me)\r\nAgain\n\nMore\n[Chorus]\nLa la\nLa la")
        self.assertEqual(
            lines,
            [
                {"label": None, "text": "Sing (with me)"},
                {"text": "Again"},
                {"label": None, "text": "More"},
                {"label": "Chorus", "text": "La la"},
                {"text": "La la"},
            ],
        )
        self.assertEqual(
            [word["text"] for word in words(lines)],
            "Sing (with me) Again More La la La la".split(),
        )
        self.assertEqual(words(lines)[-1], {"line": 4, "start": 3, "text": "la"})

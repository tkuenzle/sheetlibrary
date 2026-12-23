import unittest
from importlib.util import find_spec
from unittest.mock import Mock, patch

import numpy as np

from decode import decode
from music import bass_features, spectrum, tuning_offset
from place import guess


class TuningTest(unittest.TestCase):
    def test_untuned_mix_cannot_move_the_chord_or_alternatives(self):
        data = dict(
            labels=["D", "G", "A", "Eb", "Ab", "Bb"],
            reference=np.tile([0.7, 0.2, 0.1, 0, 0, 0], (4, 1)),
            mix=np.tile([0, 0, 0, 0.8, 0.1, 0.1], (4, 1)),
            instrumental=np.tile([0, 0, 0, 0.7, 0.2, 0.1], (4, 1)),
            band=np.tile([0, 0, 0, 0.6, 0.3, 0.1], (4, 1)),
            bass=np.zeros((4, 13)),
            frame=0.5,
        )
        key, notes, beats = decode(data, {"beats": [1], "downbeats": []}, [], [])
        self.assertEqual(key, {"tonic": "Eb", "minor": False})
        chords, scores = zip(*guess(beats, notes))
        self.assertEqual(chords, ("Eb", "Ab", "Bb"))
        np.testing.assert_allclose(scores, [0.7, 0.2, 0.1])

    def test_halfway_uses_the_higher_note_on_both_grids(self):
        audio = np.zeros(16)
        for offset in (-0.5, 0.5):
            librosa = Mock()
            librosa.estimate_tuning.return_value = offset
            librosa.cqt.return_value = np.zeros((36, 1))
            with self.subTest(offset=offset), patch.dict("sys.modules", librosa=librosa):
                tuning = tuning_offset(audio, 22050)
                self.assertEqual(tuning, -0.5)
                bass_features(audio, 22050, 2048, tuning)
                spectrum(audio, 22050, 2048, tuning, n_bins=144, bins_per_octave=24)
                bass, chords = librosa.cqt.call_args_list
                self.assertEqual(bass.kwargs["tuning"], -0.5)
                self.assertEqual(chords.kwargs["tuning"], -1.0)

    @unittest.skipUnless(find_spec("librosa"), "requires the music environment")
    def test_shifted_c_major(self):
        rate = 22050
        time = np.arange(2 * rate) / rate
        notes = np.array([48, 52, 55])  # C3, E3, G3
        for cents in (0, 5, -5, 45, -45, 49, -49, 50, -50, 51, -51, 55, -55):
            with self.subTest(cents=cents):
                hz = 440 * 2 ** ((notes + cents / 100 - 69) / 12)
                chord = np.sin(2 * np.pi * hz[:, None] * time).sum(0) / 3
                tuning = tuning_offset(chord, rate)
                bass = np.sin(2 * np.pi * hz[0] / 2 * time)
                chroma = bass_features(bass, rate, 2048, tuning)[:, :12]
                steps = (cents + 50) // 100
                self.assertEqual(chroma.mean(0).argmax(), steps % 12)
                magnitudes = spectrum(
                    chord, rate, 2048, tuning, n_bins=144, bins_per_octave=24
                )
                peaks = np.sort(np.argsort(magnitudes.mean(1))[-3:])
                # The chord grid starts at C1 (MIDI 24), two bins per semitone.
                np.testing.assert_array_equal(peaks, 2 * (notes + steps - 24))

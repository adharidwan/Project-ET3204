"""Aturan murni: hitungan kredit, format unduhan, penempelan label pembicara."""

from shared.formats import to_srt, to_txt, to_vtt
from shared.pricing import credits_for
from worker.asr import assign_speakers


def test_credits_follow_prd_example():
    assert credits_for(750) == 13  # 12:30 → 13 kredit (PRD §7.2)
    assert credits_for(40) == 1  # minimal 1
    assert credits_for(60) == 1
    assert credits_for(61) == 2


def test_credits_per_model_and_diarization():
    assert credits_for(750, "cepat") == 7  # 0,5 kredit/menit
    assert credits_for(750, "akurat") == 25  # 2 kredit/menit
    assert credits_for(750, "standar", diarize=True) == 19  # 1,5 kredit/menit
    assert credits_for(600, "cepat", diarize=True) == 10


def test_assign_speakers_splits_segment_on_speaker_change():
    segments = [
        {
            "start": 0.0,
            "end": 4.0,
            "text": "Halo apa kabar? Baik kok.",
            "words": [(0.0, 0.5, " Halo"), (0.5, 1.0, " apa"), (1.0, 1.6, " kabar?"), (2.4, 3.0, " Baik"), (3.0, 3.6, " kok.")],
        },
        {"start": 4.2, "end": 6.0, "text": "Syukurlah.", "words": [(4.2, 6.0, " Syukurlah.")]},
    ]
    turns = [(0.0, 1.8, 7), (2.2, 3.8, 3), (4.0, 6.1, 7)]
    out, n = assign_speakers(segments, turns)
    assert n == 2
    assert [(s["text"], s["speaker"]) for s in out] == [
        ("Halo apa kabar?", 1),
        ("Baik kok.", 2),
        ("Syukurlah.", 1),
    ]


def test_assign_speakers_without_turns_keeps_text():
    out, n = assign_speakers([{"start": 0, "end": 1, "text": "tes", "words": []}], [])
    assert n == 0 and out == [{"start": 0, "end": 1, "text": "tes"}]


def test_formats_with_speakers():
    segs = [
        {"start": 0.0, "end": 1.5, "text": "Halo.", "speaker": 1},
        {"start": 1.5, "end": 2.0, "text": "Apa kabar?", "speaker": 1},
        {"start": 2.2, "end": 3.0, "text": "Baik.", "speaker": 2},
    ]
    assert to_txt(segs) == "Pembicara 1: Halo. Apa kabar?\n\nPembicara 2: Baik.\n"
    assert "00:00:02,200 --> 00:00:03,000\nPembicara 2: Baik." in to_srt(segs)
    assert to_vtt(segs).startswith("WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nPembicara 1: Halo.")


def test_formats_without_speakers():
    segs = [{"start": 0.0, "end": 1.0, "text": "Satu."}, {"start": 1.0, "end": 2.0, "text": "Dua."}]
    assert to_txt(segs) == "Satu.\nDua.\n"

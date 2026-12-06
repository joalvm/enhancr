"""How many streams a model gets on a card — from what a stream costs and what the card has."""

from __future__ import annotations

from pipeline.render.stream_fit import HEADROOM_MB, MB_PER_MEGAPIXEL, fit_streams, streams_line

CARD = 8192  # an RTX 3060 Ti
HD = (1920, 1080)


def test_a_stream_costs_its_model_for_every_megapixel_it_is_shown() -> None:
    # Denoising a 1080p frame: 2.07 megapixels at 1365 MB each.
    streams, each = fit_streams(4, HD, MB_PER_MEGAPIXEL["denoise"], CARD)

    assert (streams, each) == (2, 2830)


def test_what_the_streams_share_is_the_card_beyond_the_headroom() -> None:
    each = 2830
    room = HEADROOM_MB + 2 * each  # exactly two streams fit, and not a megabyte of a third

    assert fit_streams(4, HD, MB_PER_MEGAPIXEL["denoise"], room)[0] == 2
    assert fit_streams(4, HD, MB_PER_MEGAPIXEL["denoise"], room - 1)[0] == 1


def test_the_streams_never_pass_what_was_asked() -> None:
    streams, each = fit_streams(2, (1280, 720), MB_PER_MEGAPIXEL["upscale"], CARD)

    assert streams == 2
    assert each == 1416


def test_a_model_always_gets_one_stream() -> None:
    # Interpolating 8K on an 8 GB card: one stream alone is more than the card has.
    streams, each = fit_streams(4, (7680, 4320), MB_PER_MEGAPIXEL["interpolate"], CARD)

    assert (streams, each) == (1, 21035)


def test_a_card_nobody_measured_leaves_the_streams_as_asked() -> None:
    assert fit_streams(16, HD, MB_PER_MEGAPIXEL["denoise"], None) == (16, 2830)


def test_the_cut_is_said_with_what_a_stream_takes_and_what_there_is_to_share() -> None:
    line = streams_line(2, 4, 2830, CARD)

    assert line == "Streams: 2 of 4 — about 2.8 GB each, 6.0 GB to share"

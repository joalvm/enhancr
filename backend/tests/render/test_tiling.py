"""Which frames tile, and how — sizes in, vs-mlrt arguments out."""

from __future__ import annotations

import pytest

from pipeline.render.tiling import ALIGN, OVERLAP, pad_for, tile_for, tile_line, tiles_across


@pytest.mark.parametrize(
    ("length", "tile", "overlap", "expected"),
    [
        (3840, 1024, 32, 4),
        (2160, 1024, 32, 3),
        (100, 64, 0, 2),
        (64, 64, 16, 1),
        (3840, 512, 32, 8),
    ],
)
def test_tiles_that_share_an_overlap_cover_a_side_exactly(
    length: int, tile: int, overlap: int, expected: int
) -> None:
    assert tiles_across(length, tile, overlap) == expected

    covered = tiles_across(length, tile, overlap) * (tile - overlap) + overlap

    assert covered >= length  # nothing is left out
    assert covered - (tile - overlap) < length  # and no tile is spare


def test_the_tiling_is_said_in_one_line_for_the_job_log() -> None:
    size, overlap = tile_for(3840, 2160, ceiling=(4096, 4096), scale=2, output_cap=2048)

    assert size is not None and overlap is not None
    assert tile_line(3840, 2160, size, overlap) == (
        "Tiling 3840×2160 · 1024×1024 · 32 px overlap · 4 × 3"
    )


def test_an_axis_left_whole_is_not_counted_as_tiled() -> None:
    size, overlap = tile_for(100, 8000, ceiling=(4096, 4096))

    assert size is not None and overlap is not None
    assert tile_line(100, 8000, size, overlap) == (
        "Tiling 100×8000 · 100×4096 · 32 px overlap · 1 × 2"
    )


def test_a_frame_the_engine_takes_runs_whole() -> None:
    assert tile_for(854, 480, ceiling=(4096, 4096), scale=2, output_cap=2048) is None


def test_an_axis_past_the_engine_ceiling_tiles_down_to_it() -> None:
    size, overlap = tile_for(8000, 4000, ceiling=(4096, 4096), scale=1)

    assert size == [4096, 4000]  # only the overflowing axis splits
    assert overlap == [OVERLAP, 0]


def test_a_4x_model_never_asks_for_more_than_2048_of_output_per_tile() -> None:
    size, _ = tile_for(3840, 2160, ceiling=(4096, 4096), scale=4, output_cap=2048)

    assert size == [512, 512]


def test_every_tile_sits_on_the_inference_grid() -> None:
    size, _ = tile_for(7680, 4320, ceiling=(4096, 4096), scale=3, output_cap=2048)

    assert size is not None
    assert size[0] % ALIGN == 0
    assert size[1] % ALIGN == 0


def test_an_axis_that_fits_is_never_split() -> None:
    size, overlap = tile_for(100, 8000, ceiling=(4096, 4096))

    assert size == [100, 4096]
    assert overlap == [0, OVERLAP]


def test_a_tile_the_user_chose_narrows_to_the_engine_and_the_frame() -> None:
    size, overlap = tile_for(1920, 1080, ceiling=(4096, 4096), requested=(256, 256))

    assert size == [256, 256]
    assert overlap == [OVERLAP, OVERLAP]


def test_a_user_tile_larger_than_the_frame_means_no_tiling() -> None:
    assert tile_for(854, 480, ceiling=(4096, 4096), requested=(1024, 1024)) is None


@pytest.mark.parametrize(
    ("width", "height"),
    [(1, 1), (31, 17), (33, 1), (854, 480), (1, 9000)],
)
def test_a_split_axis_always_tiles_whole_grid_cells(width: int, height: int) -> None:
    size, _ = tile_for(width, height, ceiling=(4096, 4096), scale=4, output_cap=2048) or (
        None,
        None,
    )

    # An axis is either left whole (the tile equals the frame) or split into grid-aligned tiles.
    assert size is None or all(
        tile == frame or tile >= ALIGN for tile, frame in zip(size, [width, height], strict=True)
    )


@pytest.mark.parametrize(
    ("width", "height", "expected_pad"),
    [
        (854, 480, (42, 32)),
        (1920, 1080, (0, 8)),
        (1280, 720, (0, 48)),
        (64, 64, (0, 0)),
        (17, 31, (47, 33)),
    ],
)
def test_padding_always_lands_on_the_64px_inference_grid(
    width: int, height: int, expected_pad: tuple[int, int]
) -> None:
    right, bottom = pad_for(width, height)

    assert ALIGN == 64
    assert (right, bottom) == expected_pad
    assert (width + right) % 64 == 0
    assert (height + bottom) % 64 == 0
    assert width + right >= 64
    assert height + bottom >= 64

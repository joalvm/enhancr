"""What an export is asked for, turned into the plan it runs on — before a frame is read."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from pipeline.errors import BAD_REQUEST, NOT_FOUND, BackendError
from pipeline.jobs import export
from support.blocks import UPSCALE
from support.projects import (
    CLIP,
    EXPORT,
    FIT,
    MEDIA,
    OTHER,
    a_clip,
    a_medium,
    a_project,
    a_track,
    an_export,
    with_blocks,
)

LSMASH = "D:/runtime/plugins/LSMASHSource.dll"
STEREO = {"sample_rate": 48000, "channels": 2}
OUTPUT = {
    "directory": "D:/videos/out",
    "container": "mkv",
    "videoCodec": "auto",
    "quality": 18,
    "hardwareEncoder": True,
}


def no_runtime(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(export, "reader", lambda: {"lsmas": LSMASH})


def hearing(monkeypatch: pytest.MonkeyPatch, sounds: dict[str, dict[str, Any] | None]) -> None:
    """ffprobe is not run: each medium is said to have this sound by its path — or none."""

    def read(source: Path) -> dict[str, Any]:
        said: dict[str, Any] = {"streams": [{"codec_type": "video"}]}
        sound = next((one for path, one in sounds.items() if Path(path) == source), None)

        if sound is not None:
            said["streams"].append({"codec_type": "audio", **sound})

        return said

    monkeypatch.setattr(export.probe, "read", read)


def improved(asked: dict[str, Any], **overrides: Any) -> dict[str, Any]:
    """The same export, of a project whose clips go through the chain."""
    return an_export(**{**asked, "project": a_project(**{"steps": [UPSCALE], **overrides})})


def test_a_project_that_only_cuts_is_read_from_its_media(monkeypatch: pytest.MonkeyPatch) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})

    plan = export.build_export(an_export())

    assert plan == {
        "jobId": EXPORT,
        "source": "D:/videos/clip.mp4",
        "canvas": {"width": 160, "height": 96, "fpsNum": 24, "fpsDen": 1},
        "shots": [{"path": "D:/videos/clip.mp4", "first": 48, "count": 96, "framing": FIT}],
        "heard": [{"start": 2.0, "end": 6.0, "source": "D:/videos/clip.mp4"}],
        "sound": STEREO,
        "output": OUTPUT,
        "plugins": {"lsmas": LSMASH},
    }


def test_a_project_with_improvements_is_cut_from_the_masters_of_its_blocks(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})
    folder = Path(with_blocks(tmp_path / "processed"))
    asked = improved(
        an_export(processed={MEDIA: str(folder)}),
        tracks=a_track(a_clip(sourceStart=120, sourceEnd=200)),
    )

    plan = export.build_export(asked)

    assert plan["shots"] == [
        {"path": str(folder / "block-1.mkv"), "first": 72, "count": 24, "framing": FIT},
        {"path": str(folder / "block-2.mkv"), "first": 0, "count": 56, "framing": FIT},
    ]
    assert plan["heard"] == [{"start": 5.0, "end": 200 / 24, "source": "D:/videos/clip.mp4"}]


def test_the_frames_the_chain_makes_of_one_are_counted_in_the_canvas(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An interpolation doubles every frame: the masters hold twice the medium's frames, at
    twice its rate."""
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})
    folder = Path(with_blocks(tmp_path / "processed", frames=(96, 192, 192)))
    asked = improved(an_export(processed={MEDIA: str(folder)}))

    plan = export.build_export(asked)

    assert plan["shots"] == [
        {"path": str(folder / "block-1.mkv"), "first": 0, "count": 192, "framing": FIT}
    ]
    assert plan["canvas"] == {"width": 160, "height": 96, "fpsNum": 48, "fpsDen": 1}
    assert plan["heard"] == [{"start": 2.0, "end": 6.0, "source": "D:/videos/clip.mp4"}]


def test_a_block_that_is_not_processed_yet_stops_the_export_naming_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})
    folder = Path(with_blocks(tmp_path / "processed"))
    (folder / "block-2.json").unlink()
    asked = improved(
        an_export(processed={MEDIA: str(folder)}),
        tracks=a_track(a_clip(sourceStart=120, sourceEnd=200)),
    )

    with pytest.raises(BackendError) as failure:
        export.build_export(asked)

    assert failure.value.code == NOT_FOUND
    assert failure.value.message == "Block 2 of clip.mp4 is not processed yet"


def test_a_medium_with_improvements_and_no_processed_material_is_refused(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})

    with pytest.raises(BackendError) as failure:
        export.build_export(improved(an_export()))

    assert failure.value.code == BAD_REQUEST
    assert (
        failure.value.message == "clip.mp4 has improvements and no processed material to cut from"
    )


@pytest.mark.parametrize(
    ("field", "value", "said"),
    [
        ("width", 320, "320×96 at 24 fps"),
        ("height", 72, "160×72 at 24 fps"),
        ("fpsNum", 30, "160×96 at 30 fps"),
        ("fpsDen", 1001, "160×96 at 24/1001 fps"),
    ],
)
def test_a_medium_of_another_size_or_rate_than_the_canvas_is_refused_with_both_said(
    monkeypatch: pytest.MonkeyPatch, field: str, value: int, said: str
) -> None:
    no_runtime(monkeypatch)
    asked = an_export(project=a_project(media=[a_medium(**{field: value})]))

    with pytest.raises(BackendError) as failure:
        export.build_export(asked)

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == (
        f"clip.mp4 is {said} and the canvas is 160×96 at 24 fps — a project cannot mix them"
    )


def test_a_medium_no_clip_cuts_from_does_not_have_to_match_the_canvas(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})
    other = a_medium(id=OTHER, path="D:/videos/phone.mp4", name="phone.mp4", width=96, height=160)
    asked = an_export(project=a_project(media=[a_medium(), other]))

    plan = export.build_export(asked)

    assert [shot["path"] for shot in plan["shots"]] == ["D:/videos/clip.mp4"]


def test_the_sound_is_the_first_medium_that_has_any_and_a_clip_of_one_without_it_is_silence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    no_runtime(monkeypatch)
    phone = a_medium(id=OTHER, path="D:/videos/phone.mp4", name="phone.mp4")
    asked = an_export(
        project=a_project(
            media=[a_medium(), phone],
            tracks=a_track(a_clip(), a_clip(id=CLIP, mediaId=OTHER, sourceStart=0, sourceEnd=24)),
        )
    )
    hearing(
        monkeypatch,
        {"D:/videos/clip.mp4": None, "D:/videos/phone.mp4": {"sample_rate": 44100, "channels": 6}},
    )

    plan = export.build_export(asked)

    assert plan["sound"] == {"sample_rate": 44100, "channels": 6}
    assert plan["heard"] == [
        {"start": 2.0, "end": 6.0, "source": None},
        {"start": 0.0, "end": 1.0, "source": "D:/videos/phone.mp4"},
    ]


def test_a_project_whose_media_have_no_sound_makes_no_track(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": None})

    plan = export.build_export(an_export())

    assert plan["sound"] is None
    assert plan["heard"] == [{"start": 2.0, "end": 6.0, "source": None}]


def test_a_project_that_names_no_output_folder_is_written_beside_its_first_medium(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    no_runtime(monkeypatch)
    hearing(monkeypatch, {"D:/videos/clip.mp4": STEREO})

    plan = export.build_export(an_export(project=a_project(output={**OUTPUT, "directory": None})))

    assert Path(plan["output"]["directory"]) == Path("D:/videos")


def test_a_project_with_no_clips_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    no_runtime(monkeypatch)
    asked = an_export(project=a_project(tracks=a_track()))

    with pytest.raises(BackendError) as failure:
        export.build_export(asked)

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "The project has no clips to export"


def test_an_export_that_names_no_project_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    no_runtime(monkeypatch)

    with pytest.raises(BackendError) as failure:
        export.build_export(an_export(project=None))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "The export names no project"


def test_a_clip_of_a_medium_the_project_does_not_have_is_refused(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    no_runtime(monkeypatch)
    asked = an_export(project=a_project(media=[]))

    with pytest.raises(BackendError) as failure:
        export.build_export(asked)

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "A clip names a media the project does not have"


@pytest.mark.parametrize("named", [None, "", 7])
def test_an_export_without_an_id_is_refused(monkeypatch: pytest.MonkeyPatch, named: Any) -> None:
    no_runtime(monkeypatch)

    with pytest.raises(BackendError) as failure:
        export.build_export(an_export(id=named))

    assert failure.value.code == BAD_REQUEST
    assert failure.value.message == "The export has no id"

"""The render's stderr, line by line and carriage return by carriage return."""

from __future__ import annotations

from pipeline.jobs.progress import Finished, Info, Line, Measured, ProgressTracker

ANNOUNCE = (
    'enhancr:{"frames": 146, "width": 1708, "height": 960, "fpsNum": 24, "fpsDen": 1,'
    ' "format": "YUV420P10", "matrix": "170m", "transfer": 6, "primaries": 6, "range": 0}'
)


def tracker_with_clip() -> ProgressTracker:
    tracker = ProgressTracker()
    tracker.feed(ANNOUNCE + "\n", now=0.0)

    return tracker


def one(chunk: str, now: float = 0.0) -> list[object]:
    return ProgressTracker().feed(chunk, now)


def test_a_carriage_return_progress_update_is_its_own_line() -> None:
    tracker = ProgressTracker(interval=0)
    tracker.feed(ANNOUNCE + "\n", now=0.0)

    outcomes = tracker.feed("Frame: 1/146\rFrame: 4/146\r", now=0.0)

    assert [(outcome.frame, outcome.total) for outcome in outcomes] == [(1, 146), (4, 146)]


def test_a_line_split_across_reads_is_not_cut_in_two() -> None:
    tracker = ProgressTracker()

    assert tracker.feed("Script eval", now=0.0) == []
    assert tracker.feed("uation done in 1.3 seconds\n", now=0.0) == [
        Line("Script evaluation done in 1.3 seconds")
    ]


def test_the_announcement_becomes_the_contract() -> None:
    assert one(ANNOUNCE + "\n") == [
        Info(
            frames=146,
            width=1708,
            height=960,
            fps_num=24,
            fps_den=1,
            format="YUV420P10",
            matrix="170m",
            transfer=6,
            primaries=6,
            range=0,
        )
    ]


def test_progress_measures_speed_from_the_frames_themselves() -> None:
    tracker = tracker_with_clip()

    first = tracker.feed("Frame: 10/146\r", now=1.0)
    later = tracker.feed("Frame: 73/146\r", now=5.0)

    assert first == [Measured(frame=10, total=146, fps=None, eta_seconds=None)]
    assert later == [Measured(frame=73, total=146, fps=63 / 4, eta_seconds=73 / (63 / 4))]


def test_progress_is_spaced_out_but_the_last_frame_always_arrives() -> None:
    tracker = ProgressTracker(interval=0.25)
    tracker.feed(ANNOUNCE + "\n", now=0.0)

    sent = [
        outcome
        for tick in range(146)
        for outcome in tracker.feed(f"Frame: {tick + 1}/146\r", now=tick / 1000)
    ]

    assert len(sent) < 10
    assert sent[-1] == Measured(frame=146, total=146, fps=145 / 0.145, eta_seconds=0.0)


def test_nothing_is_measured_before_the_clip_announces_itself() -> None:
    assert one("Frame: 1/73\rFrame: 40/73\r", now=0.0) == []


def test_the_tally_of_frames_written_is_kept() -> None:
    assert one("Output 73 frames in 4.30 seconds (16.98 fps)\n") == [Finished(73)]


def test_anything_else_is_a_log_line() -> None:
    assert one("Script evaluation failed:\nPython exception: boom\n") == [
        Line("Script evaluation failed:"),
        Line("Python exception: boom"),
    ]


def test_a_malformed_announcement_is_logged_not_lost() -> None:
    assert one("enhancr:{not json}\n") == [Line("enhancr:{not json}")]

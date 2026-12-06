"""What the machine says about itself: the card, when nvidia-smi is there to ask."""

from __future__ import annotations

import subprocess
from typing import Any

import pytest

from pipeline.system import info


def _nvidia_smi(says: str, monkeypatch: pytest.MonkeyPatch) -> None:
    def run(*_args: Any, **_options: Any) -> subprocess.CompletedProcess[str]:
        return subprocess.CompletedProcess(args=[], returncode=0, stdout=says, stderr="")

    monkeypatch.setattr(info.subprocess, "run", run)


@pytest.mark.parametrize(
    "line",
    [
        "NVIDIA GeForce RTX 3060 Ti, 8192, 621.24\n",
        "NVIDIA GeForce RTX 3060 Ti, 8192 MiB, 621.24\n",  # drivers that print the unit anyway
    ],
)
def test_the_card_says_its_memory_whatever_its_driver_prints(
    line: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    _nvidia_smi(line, monkeypatch)

    assert info.gpu_memory_mb() == 8192


def test_no_nvidia_smi_means_no_card_to_measure(monkeypatch: pytest.MonkeyPatch) -> None:
    def missing(*_args: Any, **_options: Any) -> subprocess.CompletedProcess[str]:
        raise OSError("nvidia-smi is not installed")

    monkeypatch.setattr(info.subprocess, "run", missing)

    assert info.gpu_memory_mb() is None


def test_a_card_whose_memory_it_will_not_say_is_not_guessed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _nvidia_smi("NVIDIA GeForce RTX 3060 Ti, [N/A], 621.24\n", monkeypatch)

    assert info.gpu_memory_mb() is None

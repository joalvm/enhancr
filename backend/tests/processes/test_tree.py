"""The process tree against real processes: what closes takes everything with it."""

from __future__ import annotations

import subprocess
import sys
import textwrap

from pipeline.processes.tree import ProcessTree

SLEEPER = [sys.executable, "-I", "-c", "import time; time.sleep(60)"]


def _spawn() -> subprocess.Popen[bytes]:
    return subprocess.Popen(SLEEPER, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def test_closing_the_tree_kills_its_processes() -> None:
    tree = ProcessTree()
    first = _spawn()
    second = _spawn()
    tree.add(first)
    tree.add(second)

    tree.close()

    # Time is the subject: the sleepers hold for 60 s, so returning at all means they were killed.
    assert first.wait(timeout=30) is not None
    assert second.wait(timeout=30) is not None


def test_a_process_that_already_finished_is_not_an_error() -> None:
    tree = ProcessTree()
    done = subprocess.Popen([sys.executable, "-I", "-c", "pass"])
    done.wait(timeout=10)

    tree.add(done)

    tree.close()


def test_the_processes_die_with_the_process_that_owned_the_tree() -> None:
    # A stand-in backend: owns the tree, starts a sleeper, prints its pid, waits to be killed.
    owner = subprocess.Popen(
        [
            sys.executable,
            "-I",
            "-c",
            textwrap.dedent(
                """
                import subprocess, sys
                from pipeline.processes.tree import ProcessTree

                tree = ProcessTree()
                child = subprocess.Popen([sys.executable, "-I", "-c", "import time; time.sleep(60)"])
                tree.add(child)
                print(child.pid, flush=True)
                import time
                time.sleep(60)
                """
            ),
        ],
        stdout=subprocess.PIPE,
        text=True,
    )

    assert owner.stdout is not None
    child_pid = int(owner.stdout.readline())

    owner.kill()  # what the app does to the backend when it quits
    owner.wait(timeout=10)

    child = subprocess.Popen(["tasklist", "/FI", f"PID eq {child_pid}", "/NH"], stdout=subprocess.PIPE, text=True)
    listing = child.stdout.read()
    child.wait(timeout=10)

    assert str(child_pid) not in listing

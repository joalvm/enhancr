"""The process tree against real processes: what closes takes everything with it."""

from __future__ import annotations

import subprocess
import sys
import textwrap

from pipeline.processes.tree import ProcessTree

# timing-policy: sleeper subprocess holds open for 60s so tree termination proves kill worked
SLEEPER = [sys.executable, "-I", "-c", "import time; time.sleep(60)"]


def _spawn() -> subprocess.Popen[bytes]:
    return subprocess.Popen(SLEEPER, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def test_closing_the_tree_kills_its_processes() -> None:
    tree = ProcessTree()
    with _spawn() as first, _spawn() as second:
        tree.add(first)
        tree.add(second)

        tree.close()

        # Time is the subject: sleepers hold 60s, so returning means they were killed.
        assert first.wait(timeout=30) is not None
        assert second.wait(timeout=30) is not None


def test_a_process_that_already_finished_is_not_an_error() -> None:
    tree = ProcessTree()
    with subprocess.Popen([sys.executable, "-I", "-c", "pass"]) as done:
        done.wait(timeout=10)
        tree.add(done)
        tree.close()


def test_the_processes_die_with_the_process_that_owned_the_tree() -> None:
    # A stand-in backend: owns the tree, starts a sleeper, prints its pid, waits to be killed.
    script = textwrap.dedent(
        """
        import subprocess, sys, time
        from pipeline.processes.tree import ProcessTree

        tree = ProcessTree()
        # timing-policy: child holds open until parent job object terminates
        child = subprocess.Popen([sys.executable, "-I", "-c", "import time; time.sleep(60)"])
        tree.add(child)
        print(child.pid, flush=True)
        # timing-policy: owner waits to be killed externally
        time.sleep(60)
        """
    )
    with subprocess.Popen(
        [sys.executable, "-I", "-c", script],
        stdout=subprocess.PIPE,
        text=True,
    ) as owner:
        assert owner.stdout is not None
        child_pid = int(owner.stdout.readline())

        owner.kill()  # what the app does to the backend when it quits
        owner.wait(timeout=10)

    listing = subprocess.run(
        ["tasklist", "/FI", f"PID eq {child_pid}", "/NH"],
        stdout=subprocess.PIPE,
        text=True,
        errors="replace",
        check=False,
        timeout=10,
    ).stdout

    assert str(child_pid) not in listing

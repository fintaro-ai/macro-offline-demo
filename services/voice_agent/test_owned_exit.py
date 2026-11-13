"""Uncertain teardown may kill only the explicitly isolated owned job process."""
import multiprocessing as mp
import os
from types import SimpleNamespace

from worker import JobExecutorType, terminate_uncertain_job


def uncertain_child(ready):
    context = SimpleNamespace(proc=SimpleNamespace(executor_type=JobExecutorType.PROCESS, pid=os.getpid()))
    ready.set()
    terminate_uncertain_job(context)
    raise AssertionError("owned uncertain job survived")


def test_uncertain_job_forces_only_its_isolated_subprocess():
    context = mp.get_context("spawn")
    ready = context.Event()
    process = context.Process(target=uncertain_child, args=(ready,))
    process.start()
    # Module/native SDK import time is not the owned-job exit bound.
    if not ready.wait(60):
        process.kill()
        process.join()
        raise AssertionError("owned job failed to initialize")
    process.join(10)
    if process.is_alive():
        process.kill()
        process.join()
        raise AssertionError("owned job exit exceeded bound")
    assert process.exitcode == 1


def test_uncertain_exit_never_terminates_parent_or_foreign_process(monkeypatch):
    import worker
    exits = []
    monkeypatch.setattr(worker.os, "_exit", exits.append)
    context = SimpleNamespace(proc=SimpleNamespace(executor_type=JobExecutorType.PROCESS, pid=os.getpid()))
    # The current test process has no multiprocessing parent.
    monkeypatch.setattr(worker.mp, "parent_process", lambda: None)
    assert terminate_uncertain_job(context) is False
    monkeypatch.setattr(worker.mp, "parent_process", lambda: object())
    context.proc.pid = -1
    assert terminate_uncertain_job(context) is False
    context.proc.pid = os.getpid()
    context.proc.executor_type = JobExecutorType.THREAD
    assert terminate_uncertain_job(context) is False
    assert not exits

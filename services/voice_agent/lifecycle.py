"""Bounded joins: asyncio.wait never waits for cancellation acknowledgement."""
import asyncio


async def bounded(tasks, seconds, *, settled=False):
    tasks = set(tasks)
    if not tasks:
        return True
    def consume(task):
        if not task.cancelled():
            task.exception()
    # A timed-out task may suppress cancellation and fail much later. Retrieve
    # that outcome too, without logging private exception payloads via asyncio.
    for task in tasks:
        task.add_done_callback(consume)
    done, pending = await asyncio.wait(tasks, timeout=seconds)
    for task in pending:
        task.cancel()
    # Owners retain pending tasks/handles. Retrieve completed failures without
    # formatting exceptions: provider exceptions can carry private payloads.
    successful = True
    for task in done:
        if task.cancelled():
            successful = False
        elif task.exception() is not None:
            successful = False
    return not pending and (settled or successful)

"""Read-only resource gate shared by preflight and the build launcher."""
from pathlib import Path
import os
import time

MIN_AVAILABLE_MIB = 2816
LOAD_WAIT_SECONDS = 180
LOAD_POLL_SECONDS = 15


class LoadBusy(RuntimeError):
    """Only transient load pressure is retryable; other guards fail closed."""


def check():
    mem = {line.split(':')[0]: int(line.split()[1]) for line in Path('/proc/meminfo').read_text().splitlines()}
    available = mem['MemAvailable'] // 1024
    if available < MIN_AVAILABLE_MIB:
        raise RuntimeError(f'Build blocked: {available} MiB available; need {MIN_AVAILABLE_MIB} MiB')
    controllers = Path('/sys/fs/cgroup/cgroup.controllers').read_text().split()
    if not {'cpu', 'memory', 'io'}.issubset(controllers):
        raise RuntimeError('Required cgroup v2 controllers unavailable')
    if os.getloadavg()[0] > os.cpu_count():
        raise LoadBusy('Build blocked: one-minute load exceeds CPU count')
    return available


def wait_for_load(check_fn=None, on_wait=None, *, timeout=LOAD_WAIT_SECONDS):
    """Recheck every guard, bounded by a monotonic deadline; never kill processes."""
    if not 0 <= timeout <= LOAD_WAIT_SECONDS:
        raise ValueError('Invalid resource wait timeout')
    check_fn = check if check_fn is None else check_fn
    deadline = time.monotonic() + timeout
    while True:
        try:
            return check_fn()
        except LoadBusy:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise LoadBusy('Build blocked: load remained above CPU count during bounded wait') from None
            if on_wait is not None:
                on_wait()
            time.sleep(min(LOAD_POLL_SECONDS, remaining))


if __name__ == '__main__':
    print(f'Resource gate PASS: {wait_for_load(on_wait=lambda: print("Resource gate WAIT: load above CPU count", flush=True))} MiB available')

"""Read-only resource gate shared by preflight and the build launcher."""
from pathlib import Path
import os

MIN_AVAILABLE_MIB = 2816


def check():
    mem = {line.split(':')[0]: int(line.split()[1]) for line in Path('/proc/meminfo').read_text().splitlines()}
    available = mem['MemAvailable'] // 1024
    if available < MIN_AVAILABLE_MIB:
        raise RuntimeError(f'Build blocked: {available} MiB available; need {MIN_AVAILABLE_MIB} MiB')
    if os.getloadavg()[0] > os.cpu_count():
        raise RuntimeError('Build blocked: one-minute load exceeds CPU count')
    controllers = Path('/sys/fs/cgroup/cgroup.controllers').read_text().split()
    if not {'cpu', 'memory', 'io'}.issubset(controllers):
        raise RuntimeError('Required cgroup v2 controllers unavailable')
    return available


if __name__ == '__main__':
    print(f'Resource gate PASS: {check()} MiB available')
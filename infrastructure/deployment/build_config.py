"""One config transformation for preflight and staged build; never edit live config."""
import os
from pathlib import Path
import tempfile

from diagnostics import Failure

NEEDLE = 'const nextConfig: NextConfig = {'
# Keep the existing process/resource limits while avoiding compiler heap pressure.
INJECTION = '\n  experimental: { cpus: 1, workerThreads: false, webpackMemoryOptimizations: true },'


def transformed(source):
    if source.count(NEEDLE) != 1 or 'experimental:' in source:
        raise Failure('CONFIG_PRECONDITION_FAILED')
    return source.replace(NEEDLE, NEEDLE + INJECTION)


def apply(path):
    if path.is_symlink() or not path.is_file():
        raise Failure('CONFIG_PRECONDITION_FAILED')
    original = path.read_text()
    result = transformed(original)  # Validate before creating/writing any file.
    fd, name = tempfile.mkstemp(prefix='.next-config-', dir=path.parent)
    try:
        with os.fdopen(fd, 'w') as stream:
            os.fchmod(stream.fileno(), path.stat().st_mode & 0o777)
            stream.write(result)
            stream.flush()
            os.fsync(stream.fileno())
        if path.read_text() != original:
            raise Failure('CONFIG_PRECONDITION_FAILED')
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


if __name__ == '__main__':
    apply(Path('apps/web/next.config.ts'))

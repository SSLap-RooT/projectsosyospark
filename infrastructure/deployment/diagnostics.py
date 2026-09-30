"""Closed diagnostic vocabulary. Never publish command arguments or child output."""
import subprocess

REASONS = frozenset({
    'COMMAND_FAILED', 'MODULE_NOT_FOUND', 'PERMISSION_DENIED', 'DEPENDENCY_MISSING',
    'TIMEOUT', 'INVALID_REPORT', 'CONFIG_PRECONDITION_FAILED',
    'OFFLINE_DEPENDENCY_MISSING', 'CONTROL_PLANE_INCOMPATIBLE',
    'RUNNER_INCOMPATIBLE', 'RESOURCE_NOT_READY',
    'CHANGE_CLASSIFICATION_UNKNOWN', 'AUTH_RUNTIME_UNREVIEWED',
})


class Failure(RuntimeError):
    def __init__(self, reason, exit_code=1):
        self.reason_code = reason if reason in REASONS else 'COMMAND_FAILED'
        self.exit_code = exit_code if type(exit_code) is int and -255 <= exit_code <= 255 else 1
        super().__init__(f'{self.reason_code}: exit_code={self.exit_code}')


def classify(output=b''):
    # Recognize fixed engine codes only, never interpolate a matching line.
    for token, reason in (
        (b'CONFIG_PRECONDITION_FAILED', 'CONFIG_PRECONDITION_FAILED'),
        (b'ERR_PNPM_NO_OFFLINE_TARBALL', 'OFFLINE_DEPENDENCY_MISSING'),
        (b'ERR_PNPM_MISSING_PACKAGE_INDEX_FILE', 'OFFLINE_DEPENDENCY_MISSING'),
        (b'ERR_PNPM_OUTDATED_LOCKFILE', 'CONFIG_PRECONDITION_FAILED'),
        (b'ERR_PNPM_LOCKFILE_CONFIG_MISMATCH', 'CONFIG_PRECONDITION_FAILED'),
        (b'MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'),
        (b'ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'),
        (b'EACCES', 'PERMISSION_DENIED'),
        (b'Permission denied', 'PERMISSION_DENIED'),
        (b'AUTH_RUNTIME_UNREVIEWED', 'AUTH_RUNTIME_UNREVIEWED'),
    ):
        if token in output:
            return reason
    return 'COMMAND_FAILED'


def from_exception(error):
    if isinstance(error, subprocess.TimeoutExpired):
        return Failure('TIMEOUT', 124)
    if isinstance(error, PermissionError):
        return Failure('PERMISSION_DENIED', 126)
    if isinstance(error, FileNotFoundError):
        return Failure('DEPENDENCY_MISSING', 127)
    return Failure('COMMAND_FAILED')
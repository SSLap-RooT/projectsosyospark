"""Single automatic rollback authority. Exceptions are deliberately not inputs."""
from dataclasses import dataclass


class ActivationFailure(RuntimeError):
    """Only mandatory release runtime validation may raise this evidence type."""


def authorize(state):
    if state.decision() is None:
        raise RuntimeError('Automatic rollback not authorized')


@dataclass
class DeploymentState:
    cutover: bool = False
    activation_complete: bool = False
    reason: str | None = None
    concurrent_change: bool = False

    def decision(self):
        if self.concurrent_change or not self.cutover:
            return None
        if not self.activation_complete and self.reason == 'RELEASE_ACTIVATION_FAILURE':
            return self.reason
        if self.activation_complete and self.reason == 'APPLICATION_REGRESSION':
            return self.reason
        return None
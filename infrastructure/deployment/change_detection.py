"""Classify an approved source-manifest delta; unknown inputs fail closed."""
import re


WEB_ONLY = 'WEB_ONLY'
DB_CHANGE = 'DB_CHANGE'
DEPENDENCY_CHANGE = 'DEPENDENCY_CHANGE'
INFRA_OR_CONTROL_PLANE = 'INFRA_OR_CONTROL_PLANE'
APPLICATION_CHANGE = 'APPLICATION_CHANGE'
LEGACY_BASELINE = 'LEGACY_BASELINE'
NO_CHANGE = 'NO_CHANGE'
PATHS = frozenset({NO_CHANGE, WEB_ONLY, DB_CHANGE, DEPENDENCY_CHANGE,
                   INFRA_OR_CONTROL_PLANE, APPLICATION_CHANGE, LEGACY_BASELINE})

DEPENDENCY_FILES = frozenset({'package.json', 'pnpm-lock.yaml'})
DEPENDENCY_SUFFIXES = ('/package.json',)
DB_PREFIXES = ('packages/database/',)
DB_FILES = frozenset({'packages/database/package.json'})
INFRA_PREFIXES = ('infrastructure/', '.github/', 'packages/eslint-config/',
                  'packages/typescript-config/')
INFRA_FILES = frozenset({
    'Dockerfile', 'docker-compose.yml', 'pnpm-workspace.yaml', 'turbo.json',
    '.nvmrc', '.npmrc', '.env.example', 'package.json',
    'tsconfig.json', '.editorconfig', '.gitignore', '.prettierignore', '.prettierrc',
    'scripts/admin-routes.mjs', 'scripts/wrap-shell.mjs',
})
# Explicit workspace boundaries, not an apps/* or packages/* catch-all. Backend
# and shared runtime changes retain the full policy until a narrower path is proven.
APPLICATION_PREFIXES = ('apps/api/', 'apps/worker/', 'packages/contracts/',
                        'packages/config/', 'packages/test-utils/', 'mobile/')
WEB_PREFIXES = ('apps/web/', 'packages/ui/')
DOC_PREFIXES = ('docs/',)
DOC_FILES = frozenset({'README.md', 'AGENTS.md'})
# Root-level Markdown is documentation too; it carries no operational effect and
# is classified exactly like docs/. Nested Markdown keeps its owning prefix rule.
DOC_SUFFIX = '.md'


class ClassificationFailure(ValueError):
    reason_code = 'CHANGE_CLASSIFICATION_UNKNOWN'
    exit_code = 1


def _manifest(value):
    if not isinstance(value, dict) or not value:
        raise ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: source manifest missing')
    for name, entry in value.items():
        if (not isinstance(name, str) or not name or name.startswith('/') or '..' in name.split('/')
                or not isinstance(entry, dict) or set(entry) != {'sha256', 'mode'}
                or entry['mode'] not in ('100644', '100755')
                or not isinstance(entry['sha256'], str)
                or not re.fullmatch('[a-f0-9]{64}', entry['sha256'])):
            raise ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: invalid source manifest')
    return value


def changed_files(deployed, candidate):
    deployed, candidate = _manifest(deployed), _manifest(candidate)
    return frozenset(name for name in deployed.keys() | candidate.keys()
                     if deployed.get(name) != candidate.get(name))


def classify(deployed, candidate):
    changed = changed_files(deployed, candidate)
    if not changed:
        return NO_CHANGE, changed
    classifications = set()
    for name in changed:
        if name in INFRA_FILES or name.startswith(INFRA_PREFIXES):
            classifications.add(INFRA_OR_CONTROL_PLANE)
        elif name in DB_FILES or name.startswith(DB_PREFIXES):
            classifications.add(DB_CHANGE)
        elif name in DEPENDENCY_FILES or name.endswith(DEPENDENCY_SUFFIXES):
            classifications.add(DEPENDENCY_CHANGE)
        elif name.startswith(APPLICATION_PREFIXES):
            classifications.add(APPLICATION_CHANGE)
        elif (name in DOC_FILES or name.startswith(DOC_PREFIXES)
                or name.startswith(WEB_PREFIXES)
                or ('/' not in name and name.endswith(DOC_SUFFIX))):
            classifications.add(WEB_ONLY)
        else:
            raise ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: unclassified source path')
    for release_path in (INFRA_OR_CONTROL_PLANE, APPLICATION_CHANGE,
                         DEPENDENCY_CHANGE, DB_CHANGE, WEB_ONLY):
        if release_path in classifications:
            return release_path, changed
    raise ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN')


def policy(release_path):
    if release_path == NO_CHANGE:
        return {'no_change': True, 'backup': False, 'migrate': False,
                'configure': False, 'services': ()}
    if release_path == WEB_ONLY:
        # A single current pointer and rollback target require one runtime generation.
        # Skip unrelated database work, not the restarts needed to converge on it.
        return {'backup': False, 'migrate': False, 'configure': False,
                'services': ('api', 'worker', 'web')}
    if release_path == DB_CHANGE:
        return {'backup': True, 'migrate': True, 'configure': False,
                'services': ('api', 'worker', 'web')}
    if release_path == DEPENDENCY_CHANGE:
        return {'backup': False, 'migrate': False, 'configure': False,
                'services': ('api', 'worker', 'web')}
    if release_path in (INFRA_OR_CONTROL_PLANE, APPLICATION_CHANGE, LEGACY_BASELINE):
        return {'backup': True, 'migrate': True, 'configure': True,
                'services': ('api', 'worker', 'web')}
    raise ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: invalid release path')

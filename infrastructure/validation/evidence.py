"""Fail closed on discovery loss, empty suites, skipped/todo tests or missing reports."""
import json
from pathlib import Path

COMMAND_GATES = frozenset({'RUNNER_CONTRACTS', 'FORMAT', 'LINT', 'TYPECHECK',
    'ATOMIC_BUILD_CONFIG', 'BUILD', 'AUTH_RUNTIME_BINDING', 'AUTH_RUNTIME_EQUIVALENCE',
    'CLEAN_DATABASE', 'MIGRATE', 'LEDGER',
    'MIGRATE_NOOP', 'LEDGER_NOOP', 'PRIVATE_BUCKET'})
TEST_GATES = frozenset({'CONFIG_UNIT', 'CONTRACTS_UNIT', 'DATABASE_UNIT', 'UI_UNIT',
    'API_UNIT', 'WEB_UNIT', 'API_INTEGRATION', 'DATABASE_INTEGRATION',
    'TEST_UTILS_INTEGRATION', 'WORKER_INTEGRATION', 'BROWSER_NODE'})
OPTIONAL_UNIT = frozenset({'WORKER_UNIT', 'TEST_UTILS_UNIT'})


def complete(results):
    if set(results) != COMMAND_GATES | TEST_GATES | OPTIONAL_UNIT:
        raise ValueError('MANDATORY_GATE_MISSING_OR_UNKNOWN')
    for name, record in results.items():
        if name in OPTIONAL_UNIT and record.get('status') == 'not_applicable':
            if record.get('tests') != 0 or not record.get('reason'):
                raise ValueError('INVALID_APPLICABILITY')
            continue
        if record.get('status') != 'executed':
            raise ValueError('MANDATORY_GATE_NOT_EXECUTED')
        if name in COMMAND_GATES:
            if record.get('exit_code') != 0:
                raise ValueError('MANDATORY_GATE_FAILED')
        elif record.get('tests', 0) <= 0 or record.get('skipped') != 0 or record.get('failed') != 0:
            raise ValueError('MANDATORY_TEST_NOT_EXECUTED')


def deployment(record, expected_modules):
    if (record.get('status') != 'executed' or record.get('tests', 0) <= 0 or
            record.get('skipped') != 0 or record.get('failed') != 0 or
            set(record.get('modules', {})) != set(expected_modules) or
            any(n <= 0 for n in record['modules'].values()) or
            sum(record['modules'].values()) != record['tests'] or
            len(set(record.get('test_ids', []))) != record['tests']):
        raise ValueError('DEPLOYMENT_DISCOVERY_OR_EXECUTION_FAILED')


def vitest(path, expected):
    data = json.loads(path.read_text())
    suites = data['testResults']
    actual = [str(Path(s['name']).resolve()) for s in suites]
    if len(actual) != len(set(actual)) or set(actual) != set(map(str, expected)):
        raise ValueError('TEST_DISCOVERY_MISMATCH')
    assertions = [a for s in suites for a in s['assertionResults']]
    if (not expected or not assertions or not data.get('success') or
            any(not s['assertionResults'] or s.get('status') != 'passed' for s in suites) or
            any(a['status'] != 'passed' for a in assertions) or
            data['numTotalTests'] != len(assertions) or
            data['numPassedTests'] != len(assertions) or
            data.get('numFailedTests', 0) or data.get('numPendingTests', 0) or
            data.get('numTodoTests', 0)):
        raise ValueError('MANDATORY_TEST_NOT_EXECUTED')
    return {'status': 'executed', 'files': len(suites), 'tests': len(assertions),
            'skipped': 0, 'failed': 0, 'discovered_files': actual, 'cache': 'disabled'}

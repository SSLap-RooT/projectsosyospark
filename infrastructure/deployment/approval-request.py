#!/usr/bin/env python3
"""Unprivileged review request generator; output is NOT approval or trust."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import time

import bootstrap


def request(candidate, commit):
    if os.geteuid() == 0:
        raise ValueError('Never run mutable request generator as root')
    bootstrap.canonical(candidate)
    def git(*args):
        return subprocess.check_output(['git', '-C', str(candidate), *args])
    if git('rev-parse', 'HEAD').decode().strip() != commit or git('status', '--porcelain'):
        raise ValueError('Exact clean reviewed checkout required')
    files = {}
    for record in git('ls-tree', '-rz', '--full-tree', commit).split(b'\0'):
        if not record:
            continue
        header, raw_name = record.split(b'\t', 1)
        mode, kind, oid = header.decode().split()
        name = raw_name.decode()
        if kind != 'blob' or mode not in ('100644', '100755'):
            raise ValueError('Symlink/submodule/special entry forbidden')
        content = bootstrap.read_at(candidate, name)
        if bootstrap.git_object('blob', content) != oid:
            raise ValueError('Checkout differs from commit')
        files[name] = {'mode': mode, 'sha256': bootstrap.digest(content)}
    tooling = {k: v for k, v in files.items() if k.startswith(('infrastructure/deployment/', 'infrastructure/scripts/'))}
    return dict(schema_version=1, scope='immutable-forward-deploy',
                actions=['--preflight-only', '--start'], candidate=str(candidate),
                candidate_root=str(candidate.parent), commit=commit,
                commit_object=git('cat-file', 'commit', commit).decode(), files=files,
                source_fingerprint=bootstrap.fingerprint(files),
                tooling_fingerprint=bootstrap.fingerprint(tooling),
                expires_unix=int(time.time()) + 3600,
                compatibility={'old_api': False, 'new_api': False, 'worker': False,
                               'drain_required': True},
                smoke_policy='REVIEW_REQUIRED')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate', type=Path, required=True)
    parser.add_argument('--commit', required=True)
    args = parser.parse_args()
    print(json.dumps(request(args.candidate, args.commit), sort_keys=True, indent=2))
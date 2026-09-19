"""Git index candidate, never an overlay of HEAD plus local untracked helpers."""
import ast
import hashlib
import json
from pathlib import Path
import subprocess


def git(root, *args):
    return subprocess.check_output(
        ['/usr/bin/git', '-c', 'safe.directory=' + str(root), '-C', str(root), *args],
        env={'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'GIT_CONFIG_NOSYSTEM': '1',
             'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_OPTIONAL_LOCKS': '0'},
        stderr=subprocess.DEVNULL, timeout=60)


def contract(root):
    # Read the installed-source ABI as data; never execute launcher code.
    tree = ast.parse((root / 'infrastructure/deployment/bootstrap.py').read_text())
    values = [ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign)
              and any(isinstance(t, ast.Name) and t.id == 'CI_CONTRACT' for t in n.targets)]
    if len(values) != 1:
        raise ValueError('CI_CONTRACT_MISSING')
    return values[0]


def git_object(kind, data):
    return hashlib.sha1(kind.encode() + b' ' + str(len(data)).encode() + b'\0' + data).hexdigest()


def tree_identity(entries):
    tree = {}
    for name, (mode, oid) in entries.items():
        cursor = tree
        parts = name.split('/')
        for part in parts[:-1]:
            cursor = cursor.setdefault(part, {})
        cursor[parts[-1]] = (mode, oid)

    def encode(node):
        content = b''
        for name, value in sorted(node.items(), key=lambda item:
                (item[0] + ('/' if isinstance(item[1], dict) else '')).encode()):
            mode, oid = ('40000', encode(value)) if isinstance(value, dict) else value
            content += mode.encode() + b' ' + name.encode() + b'\0' + bytes.fromhex(oid)
        return git_object('tree', content)
    return encode(tree)


def inspect(root):
    if git(root, 'ls-files', '--others', '--exclude-standard', '-z'):
        raise ValueError('UNTRACKED_CANDIDATE_SOURCE: explicitly include or remove untracked files')
    entries, files = {}, {}
    for record in git(root, 'ls-files', '--stage', '-z').split(b'\0'):
        if not record:
            continue
        header, raw = record.split(b'\t', 1)
        mode, oid, stage = header.decode().split()
        name = raw.decode()
        parts = Path(name).parts
        if (Path(name).is_absolute() or '..' in parts or
                any(p in {'node_modules', '.git', 'reference-ui'} or
                    (p.startswith('.env') and p != '.env.example') for p in parts)):
            raise ValueError('UNSAFE_SOURCE_FILE')
        path = root / name
        if (stage != '0' or mode not in {'100644', '100755'} or
                path.is_symlink() or not path.is_file() or path.resolve() != path):
            raise ValueError('CANDIDATE_FILE_MISSING_OR_SPECIAL')
        data = path.read_bytes()
        actual_mode = '100755' if path.stat().st_mode & 0o111 else '100644'
        if git_object('blob', data) != oid or mode != actual_mode:
            raise ValueError('UNSTAGED_CANDIDATE_SOURCE: index and workspace must match')
        entries[name] = (mode, oid)
        # Git records executable-ness, not the caller's umask/group permissions.
        files[name] = (hashlib.sha256(data).hexdigest(), 0o755 if mode == '100755' else 0o644)
    required = json.loads((root / 'infrastructure/validation/required-source.json').read_text())
    if not set(required).issubset(files):
        raise ValueError('CANDIDATE_REQUIRED_SOURCE_MISSING')
    # Inventory protects non-imported shell/JS/config/manifest dependencies too.
    owned = {n for n in files if n.startswith(('infrastructure/', '.github/'))
             and not n.endswith('.md')}
    if not owned.issubset(required):
        raise ValueError('CANDIDATE_INVENTORY_UPDATE_REQUIRED')
    head = git(root, 'rev-parse', 'HEAD').decode().strip()
    tree = tree_identity(entries)
    head_tree = git(root, 'rev-parse', 'HEAD^{tree}').decode().strip()
    identity = {
        'kind': 'git-index-tree', 'repository_head_commit_sha': head,
        'candidate_tree_oid': tree, 'git_object_format': 'sha1',
        'source_commit_sha': head if head_tree == tree else None,
        'manifest_sha256': hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest(),
        'canonical_main_commit_sha': None, 'approved_source_commit_sha': None,
        'authorization': 'NOT_EVALUATED', 'file_count': len(files),
    }
    return files, identity
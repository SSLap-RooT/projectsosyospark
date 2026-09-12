#!/usr/bin/env python3
"""Salt okunur golden bundle doğrulaması; yalnız standart Python kitaplığı."""
import hashlib
import json
from pathlib import Path
import shutil
import stat
import subprocess
import sys

FORBIDDEN = {"node_modules", ".next", "dist", ".turbo", ".git", "logs",
             "temp", "tmp", "backups", ".pnpm-store", ".npm", ".cache",
             "coverage", "test-results", "playwright-report", "__pycache__"}


def digest(path):
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(chunk)
    return result.hexdigest()


def safe_member(root, name):
    p = Path(name)
    if p.is_absolute() or ".." in p.parts or not p.parts:
        raise ValueError("Güvensiz üye yolu")
    target = root / p
    if any(x.is_symlink() for x in [target, *target.parents] if x != root.parent):
        raise ValueError("Symlink kabul edilmiyor")
    return target


def verify(root, dump_list=True):
    root = root.resolve()
    assert root.stat().st_uid == 0 and stat.S_IMODE(root.stat().st_mode) == 0o700
    manifest = json.loads((root / "MANIFEST.json").read_text())
    sums = {}
    for line in (root / "SHA256SUMS").read_text().splitlines():
        sha, name = line.split("  ", 1)
        assert name not in sums and len(sha) == 64
        p = safe_member(root, name)
        assert p.is_file() and digest(p) == sha
        sums[name] = sha
    actual = {str(p.relative_to(root)) for p in root.rglob("*") if p.is_file()}
    assert not any(p.is_symlink() for p in root.rglob("*"))
    assert actual == set(sums) | {"SHA256SUMS"}
    assert set(manifest["files"]) == actual - {"MANIFEST.json", "SHA256SUMS"}
    for name, item in manifest["files"].items():
        p = safe_member(root, name)
        assert p.stat().st_size == item["bytes"] and sums[name] == item["sha256"]
        assert stat.S_IMODE(p.stat().st_mode) == item["mode"]
    source = [n for n in actual if n.startswith("source/")]
    assert len(source) == manifest["source_file_count"]
    for name in source:
        p = Path(name)
        assert not FORBIDDEN.intersection(p.parts)
        assert not p.name.endswith((".log", ".tsbuildinfo", ".pyc"))
        assert not (p.name.startswith(".env") and p.name != ".env.example")
    for name in ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
                 "packages/database/drizzle/meta/_journal.json",
                 "infrastructure/deployment/DISASTER_RECOVERY.md"]:
        assert (root / "source" / name).is_file()
    dump = root / "database/postgresql.dump"
    assert digest(dump) == manifest["postgresql_dump"]["sha256"]
    assert dump.stat().st_size == manifest["postgresql_dump"]["bytes"]
    globals_file = root / "database/postgresql-globals.sql"
    assert globals_file.stat().st_size > 0
    assert digest(globals_file) == manifest["globals"]["sha256"]
    rows = json.loads((root / "minio/object-map.private.json").read_text())
    assert len(rows) == manifest["minio"]["objects"]
    assert sum(x["bytes"] for x in rows) == manifest["minio"]["bytes"]
    assert len({(x["bucket"], x["key"]) for x in rows}) == len(rows)
    for row in rows:
        p = safe_member(root / "minio", row["file"])
        assert p.stat().st_size == row["bytes"] and digest(p) == row["sha256"]
    env = root / "secrets/production.env.local"
    assert env.stat().st_size and env.stat().st_uid == 0
    assert stat.S_IMODE(env.stat().st_mode) == 0o600
    for name in ["restore.sh", "verify.sh", "README-RESTORE.md",
                 "config/nginx/sosyospark.conf", "config/docker/docker-compose.yml"]:
        assert (root / name).is_file()
    for name in ["api", "worker", "web"]:
        assert (root / f"config/systemd/sosyospark-{name}.service").is_file()
    if dump_list:
        if shutil.which("pg_restore"):
            command = ["pg_restore", "--list"]
        else:
            command = ["docker", "exec", "-i", "sosyospark-postgres", "pg_restore", "--list"]
        with dump.open("rb") as stream:
            result = subprocess.run(command, stdin=stream, stdout=subprocess.DEVNULL,
                                    stderr=subprocess.PIPE, timeout=120)
        assert result.returncode == 0, "pg_restore --list başarısız"
    return manifest


if __name__ == "__main__":
    try:
        verify(Path(sys.argv[1]))
        print("PASS: golden bundle bütünlüğü ve restore materyali")
    except Exception as exc:
        print("FAIL: bundle doğrulaması (" + type(exc).__name__ + ")", file=sys.stderr)
        sys.exit(1)
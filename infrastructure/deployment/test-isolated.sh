#!/usr/bin/env bash
# Disposable stdlib deployment tests. Never mount host /run, /opt, /home or /root.
set -Eeuo pipefail
if [[ ${1:-} != --inside ]]; then
  [[ $# == 0 || ( $# == 1 && $1 =~ ^--(browser|migration|build|host|offline)$ ) ]] || { echo 'Expected --browser, --migration, --build, --host, --offline or no arguments' >&2; exit 1; }
  [[ $(id -u) == 0 ]] || { echo 'Root required for disposable namespaces' >&2; exit 1; }
  source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
  node=$(command -v node)
  sandbox=$(mktemp -d /tmp/sosyospark-test-XXXXXXXX)
  trap 'rm -rf -- "$sandbox"' EXIT
  mkdir -p "$sandbox/source/infrastructure/deployment" "$sandbox/root"
  cp -L -- "$node" "$sandbox/node"
  # Only reviewed deployment source, never repository env files or dependencies.
  find "$source_dir" -maxdepth 1 -type f \( -name '*.py' -o -name '*.sh' -o -name '*.mjs' \) \
    -exec cp -- '{}' "$sandbox/source/infrastructure/deployment/" \;
  mkdir -p "$sandbox/source/packages/database" "$sandbox/source/infrastructure/scripts"
  cp -a "$source_dir/../../packages/database/drizzle" "$sandbox/source/packages/database/"
  cp -a "$source_dir/systemd" "$sandbox/source/infrastructure/deployment/"
  cp "$source_dir/../scripts/"*.sh "$sandbox/source/infrastructure/scripts/"
  mkdir -p "$sandbox/source/apps/web"
  cp "$source_dir/../../apps/web/next.config.ts" "$sandbox/source/apps/web/"
  cp "$source_dir/../../"{pnpm-lock.yaml,pnpm-workspace.yaml} "$sandbox/source/"
  mkdir -p "$sandbox/source/.github/workflows"
  cp "$source_dir/../../.github/workflows/ci.yml" "$sandbox/source/.github/workflows/"
  cp "$source_dir/"*.json "$sandbox/source/infrastructure/deployment/"
  exec_env=(/usr/bin/env -i PATH=/usr/bin:/bin LANG=C.UTF-8)
  "${exec_env[@]}" /usr/bin/unshare --mount --net --pid --ipc --uts --fork --kill-child \
    /bin/bash "$sandbox/source/infrastructure/deployment/test-isolated.sh" --inside "$sandbox" "${1:-all}"
  exit
fi

sandbox=$2
root=$sandbox/root
mount --make-rprivate /
mount -t tmpfs -o size=256m,nosuid,nodev tmpfs "$root"
mkdir -p "$root"/{usr,lib,lib64,bin,etc,proc,dev,tmp,source,tools}
touch "$root/tools/node"
mount --bind "$sandbox/node" "$root/tools/node"
mount -o remount,bind,ro,nosuid,nodev "$root/tools/node"
for directory in usr lib lib64 bin; do
  [[ -e /$directory ]] || continue
  mount --bind "/$directory" "$root/$directory"
  mount -o remount,bind,ro,nosuid,nodev "$root/$directory"
done
mount --bind "$sandbox/source" "$root/source"
mount -o remount,bind,ro,nosuid,nodev,noexec "$root/source"
mount -t proc -o nosuid,nodev,noexec proc "$root/proc"
mount -t tmpfs -o size=1m,nosuid tmpfs "$root/dev"
mknod -m 666 "$root/dev/null" c 1 3
mknod -m 666 "$root/dev/urandom" c 1 9
chmod 1777 "$root/tmp"
printf 'root:x:0:0:root:/tmp:/bin/false\nsosyospark:x:0:0:fixture:/tmp:/bin/false\n' > "$root/etc/passwd"
printf 'root:x:0:\nsosyospark:x:0:\n' > "$root/etc/group"
[[ ! -e /etc/ld.so.cache ]] || cp /etc/ld.so.cache "$root/etc/ld.so.cache"
# Drop every capability after chroot: a test cannot escape or remount the host.
exec /usr/sbin/chroot "$root" /usr/bin/setpriv --bounding-set=-all --inh-caps=-all \
  --ambient-caps=-all --no-new-privs /usr/bin/env -i \
  PATH=/tools:/usr/local/bin:/usr/bin:/bin LANG=C.UTF-8 HOME=/tmp TMPDIR=/tmp \
  /usr/bin/python3 -I -B -c '
import importlib, json, os, pathlib, socket, sys, unittest
assert not pathlib.Path("/opt/sosyospark").exists()
assert not pathlib.Path("/run").exists()
assert not pathlib.Path("/root").exists()
assert "POSTGRES_PASSWORD" not in os.environ
assert "REDIS_PASSWORD" not in os.environ
assert "MINIO_SECRET_KEY" not in os.environ
assert not any(pathlib.Path("/source").glob(".env*"))
routes = pathlib.Path("/proc/net/route").read_text().splitlines()
assert not [line for line in routes[1:] if line.strip()], "Network route unexpectedly available"
try:
    socket.create_connection(("127.0.0.1", 5432), timeout=0.2)
except OSError:
    pass
else:
    raise AssertionError("Host PostgreSQL reachable")
sys.path.insert(0, "/source/infrastructure/deployment")
portable = [p.stem for p in sorted(pathlib.Path("/source/infrastructure/deployment").glob("test_*.py"))
            if p.stem not in {"test_browser_runner_runtime", "test_offline_preflight_runtime"}]
modules = portable if sys.argv[1] == "all" else ["test_offline_preflight"] if sys.argv[1] == "--offline" else ["test_host_preflight"] if sys.argv[1] == "--host" else ["test_build_contract", "test_detached", "test_readiness"] if sys.argv[1] == "--build" else ["test_migration", "test_migration_head"] if sys.argv[1] == "--migration" else ["test_public_browser_smoke", "test_browser_readiness", "test_smoke_preflight", "test_readiness"]
def flatten(suite):
    for item in suite:
        if isinstance(item, unittest.TestSuite):
            yield from flatten(item)
        else:
            yield item
suite = unittest.TestSuite()
counts = {}
ids = set()
inherited = 0
for name in modules:
    module = importlib.import_module(name)
    tests = [t for t in flatten(unittest.defaultTestLoader.loadTestsFromModule(module))
             if t.__class__.__module__ == name]
    assert tests, "Empty mandatory module: " + name
    counts[name] = len(tests)
    for test in tests:
        assert test.id() not in ids, "Duplicate test identity"
        ids.add(test.id())
        inherited += test._testMethodName not in test.__class__.__dict__
    suite.addTests(tests)
assert suite.countTestCases() > 0
print("ISOLATION_GUARDS=PASS", flush=True)
result = unittest.TextTestRunner(verbosity=2).run(suite)
ok = result.wasSuccessful() and not result.skipped and not result.expectedFailures and result.testsRun == len(ids)
print("DEPLOYMENT_RESULT=" + json.dumps(dict(status="executed" if ok else "failed",
    tests=result.testsRun, skipped=len(result.skipped), failed=len(result.failures) + len(result.errors),
    modules=counts, inherited_tests=inherited, test_ids=sorted(ids),
    not_applicable={"test_browser_runner_runtime": "Installed browser/host runtime; host-ready only",
                    "test_offline_preflight_runtime": "Production store/UID runtime; host-ready only"})), flush=True)
sys.exit(not ok)' "${3:-all}"
"""Verify the exact bundled font inputs; production and CI need no font network."""
import hashlib
import json

FILES = {
    'apps/web/src/app/fonts/PlusJakartaSans-Variable.ttf':
        '89b3fb38aa0d275d7a731d0d817a4f1622b316b4d7fbdedcf02ee9099ff68bc8',
    'apps/web/src/app/fonts/OFL.txt':
        'f9a8e776b4b048227f2f046b8716083eb04b1539d9ad1d4b87e81c1df28f86e3',
}


def prepare(tools, source):
    evidence = {}
    for name, expected in FILES.items():
        path = source / name
        if path.is_symlink() or not path.is_file():
            raise ValueError('FONT_INPUT_MISSING_OR_UNSAFE')
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest != expected:
            raise ValueError('FONT_INPUT_HASH_MISMATCH')
        evidence[name] = digest
    for path in (source / 'apps/web/src').rglob('*'):
        if path.is_file() and path.suffix in {'.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'}:
            if 'next/font/google' in path.read_text():
                raise ValueError('FONT_NETWORK_IMPORT_REJECTED')
    (tools / 'font-inputs.json').write_text(json.dumps(evidence, sort_keys=True) + '\n')

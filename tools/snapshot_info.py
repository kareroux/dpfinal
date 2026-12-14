"""Snapshot /info into info/v/<ver>/ so the version switcher can open it.

Usage (from dpfinal):
  python tools/snapshot_info.py <ver>            # snapshot the working tree
  python tools/snapshot_info.py <ver> <commit>   # snapshot info/ as it was at a commit
Paths are rewritten for the two-level-deeper folder (img/, ../demo/, ../phone/, v/switch.js).
Add the version to VERSIONS in info/v/switch.js afterwards (or use --label to do it here).
"""
import re, subprocess, sys, pathlib

FILES = ['index.html', 'b3.js', 'copy.js', 'style.css']

def rewrite(text):
    text = re.sub(r'(["\'(`])img/', r'\1../../img/', text)
    text = text.replace('../demo/', '../../../demo/').replace('../phone/', '../../../phone/')
    text = text.replace('src="v/switch.js"', 'src="../switch.js"')
    return text

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    ver = args[0]; commit = args[1] if len(args) > 1 else None
    out = pathlib.Path('info/v') / ver
    out.mkdir(parents=True, exist_ok=True)
    for f in FILES:
        if commit:
            r = subprocess.run(['git', 'show', f'{commit}:info/{f}'], capture_output=True)
            if r.returncode: print('skip', f, 'not in', commit); continue
            text = r.stdout.decode('utf-8')
        else:
            p = pathlib.Path('info') / f
            if not p.exists(): continue
            text = p.read_text(encoding='utf-8')
        (out / f).write_text(rewrite(text), encoding='utf-8', newline='')
    print('snapshot', out, 'from', commit or 'working tree')

if __name__ == '__main__':
    main()

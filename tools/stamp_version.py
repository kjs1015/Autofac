#!/usr/bin/env python3
"""소스 내용으로 버전을 만들어 version.json과 index.html(메타 태그, css/js 주소의 ?v=)에 찍는다.
커밋하기 전에 매번 실행한다. 내용이 같으면 버전도 같다.

사용: python3 tools/stamp_version.py
"""
import datetime, hashlib, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
index = root / 'index.html'
html = index.read_text(encoding='utf-8')

def normalize(h):
    h = re.sub(r'\?v=[^"]*"', '"', h)
    return re.sub(r'<meta name="autofac-version" content="[^"]*">\n?', '', h)

hasher = hashlib.sha1(normalize(html).encode())
for p in sorted(list((root / 'js').glob('*.js')) + list((root / 'css').glob('*.css'))):
    hasher.update(p.read_bytes())
digest = hasher.hexdigest()[:8]

old = {}
vf = root / 'version.json'
if vf.exists():
    try: old = json.loads(vf.read_text())
    except Exception: old = {}
if old.get('hash') == digest:
    version = old['v']
else:
    version = datetime.datetime.now().strftime('%Y%m%d-%H%M') + '-' + digest

h = normalize(html)
h = re.sub(r'(<(?:script|link)[^>]+(?:src|href)="(?:js|css)/[^"?]+)"', lambda m: m.group(1) + '?v=' + version + '"', h)
h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="autofac-version" content="' + version + '">', 1)
index.write_text(h, encoding='utf-8')
vf.write_text(json.dumps({'v': version, 'hash': digest}) + '\n', encoding='utf-8')
print(version)

#!/usr/bin/env python3
"""index.html + css + js를 한 파일로 묶어 claude.ai 아티팩트용 페이지를 만든다.

사용: python3 tools/build_artifact.py [출력 경로]   (기본: dist/autofac.html)
"""
import pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
app = html.split('<!--APP-->')[1].split('<!--/APP-->')[0]
css = (root / 'css/style.css').read_text(encoding='utf-8')
scripts = re.findall(r'<script src="(js/[^"?]+)(?:\?[^"]*)?"></script>', html)
version = (re.search(r'<meta name="autofac-version" content="([^"]*)">', html) or [None, ''])[1]
js = '\n'.join((root / s).read_text(encoding='utf-8') for s in scripts)
fonts = re.search(r'<link rel="stylesheet" href="(https://fonts\.googleapis\.com[^"]+)">', html).group(1)

page = f'''<title>Autofac</title>
<meta name="autofac-version" content="{version}">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{fonts}">
<style>
{css}
</style>
{app}
<script>
{js}
</script>
'''
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'dist/autofac.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(page, encoding='utf-8')
print(out, len(page), 'bytes')

"""python3 build_candy.py <dir with t/ f/ cities.json routes.json> <out.html>"""
import sys,json,base64,pathlib
d=pathlib.Path(sys.argv[1])
data={'cities':json.loads((d/'cities.json').read_text()),'routes':json.loads((d/'routes.json').read_text()),
'files':{f'{k}/{p.name}':base64.b64encode(p.read_bytes()).decode() for k in 'tf' for p in (d/k).iterdir()}}
s=(pathlib.Path(__file__).parent/'candy.src.html').read_text().replace('/*DATA*/null',json.dumps(data,separators=(',',':')))
pathlib.Path(sys.argv[2]).write_text(s)

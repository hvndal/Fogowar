"""python3 build_glass.py <dir with city.jpg and meta.json> <out.html>"""
import sys,base64,pathlib
d=pathlib.Path(sys.argv[1]);s=(pathlib.Path(__file__).parent/(sys.argv[3] if len(sys.argv)>3 else 'glass.src.html')).read_text()
s=s.replace('/*IMG*/','data:image/jpeg;base64,'+base64.b64encode((d/'city.jpg').read_bytes()).decode()).replace('/*META*/null',(d/'meta.json').read_text())
pathlib.Path(sys.argv[2]).write_text(s)

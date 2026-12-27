"""python3 build_rpg.py <data.json> <out.html>"""
import sys,pathlib
s=(pathlib.Path(__file__).parent/'rpg.src.html').read_text().replace('/*DATA*/null',pathlib.Path(sys.argv[1]).read_text())
pathlib.Path(sys.argv[2]).write_text(s)

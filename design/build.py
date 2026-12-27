"""Puts the generated city data into the page: python3 build.py <disc.json> <out.html>"""
import sys,pathlib
here=pathlib.Path(__file__).parent
pathlib.Path(sys.argv[2]).write_text((here/'record.src.html').read_text().replace('/*DATA*/null',pathlib.Path(sys.argv[1]).read_text()))

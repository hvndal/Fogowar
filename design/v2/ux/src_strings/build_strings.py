"""Build the five language files from strings.en-US.json and table.txt.
table.txt columns: key, ja, es-US, pt-BR, fr-CA (separator: broken bar). Run: python3 -I build_strings.py"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
UX = os.path.dirname(HERE)
SRC = os.path.join(UX, 'strings.en-US.json')

EN_CA = {
    'creator.hairColor': 'Hair colour', 'creator.hatColor': 'Headwear colour',
    'creator.topColor': 'Top colour', 'creator.pantsColor': 'Bottoms colour',
    'creator.shoesColor': 'Shoe colour', 'creator.bagColor': 'Bag colour',
    'head.beanie': 'Toque', 'head.starbeanie': 'Star toque',
    'shoes.sneaker': 'Runners', 'shoes.glowkicks': 'Glow runners',
    'acc.moustache': 'Moustache',
    'distance.fromCenter': '{distance} {direction} of the map centre',
    'place.category.cafe': 'Café', 'pin.type.cafe': 'Café',
    'settings.units.km': 'Kilometres', 'widget.config.area': 'Neighbourhood',
    'settings.credits': 'Credits and licences', 'credits.title': 'Credits and licences',
}

def french(s):
    s = s.replace("'", '\u2019').replace(' :', '\u00a0:')
    return s.replace('\u00ab ', '\u00ab\u00a0').replace(' \u00bb', '\u00a0\u00bb')

def main():
    en = json.load(open(SRC, encoding='utf-8'))
    layout = open(SRC, encoding='utf-8').read().split('\n')
    langs = ['ja', 'es-US', 'pt-BR', 'fr-CA']
    data = {l: {} for l in langs}
    for n, line in enumerate(open(os.path.join(HERE, 'table.txt'), encoding='utf-8'), 1):
        line = line.rstrip('\n')
        if not line:
            continue
        cells = line.split('\u00a6')
        assert len(cells) == 5, f'table line {n}: {len(cells)} columns'
        key = cells[0]
        assert key in en, f'table line {n}: unknown key {key}'
        for lang, value in zip(langs, cells[1:]):
            assert key not in data[lang], f'duplicate key {key}'
            value = value.replace('\\n', '\n')
            data[lang][key] = french(value) if lang == 'fr-CA' else value
    unknown = set(EN_CA) - set(en)
    assert not unknown, unknown
    data['en-CA'] = {**en, **EN_CA}
    row = re.compile(r'^(\s*)"([^"]+)":\s*".*"(,?)\s*$')
    for lang, values in data.items():
        missing = [k for k in en if k not in values]
        assert not missing, f'{lang} missing {missing}'
        out = []
        for line in layout:
            m = row.match(line)
            if m:
                ind, key, comma = m.groups()
                line = f'{ind}"{key}": {json.dumps(values[key], ensure_ascii=False)}{comma}'
            out.append(line)
        with open(os.path.join(UX, f'strings.{lang}.json'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(out))
        print('wrote', f'strings.{lang}.json', len(values))

if __name__ == '__main__':
    main()

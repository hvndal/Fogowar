"""Width in points of button and chip labels in the pixel fonts. Run: python3 -I measure_widths.py"""
import json, os
from PIL import ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); UX = os.path.dirname(HERE)
PIX = os.path.join(UX, 'fonts', 'Jersey15-Regular.ttf')
DOT = os.path.join(UX, 'fonts', 'DotGothic16-Regular.ttf')
LANGS = ['en-US', 'en-CA', 'ja', 'es-US', 'pt-BR', 'fr-CA']
# (keys, Latin size, Japanese size, room in points on a 402 pt wide screen; estimates)
GROUPS = [
    (['home.walk'], 27, 21.3, 180),
    (['home.finish', 'home.finish.holding', 'walkbar.finding', 'walkbar.cancel'], 27, 21.3, 230),
    (['welcome.start', 'welcome.restore', 'creator.next', 'pet.next', 'reveal.cta', 'noLocation.browse', 'noLocation.findCity',
      'noLocation.settings', 'walk.finishDialog.keep', 'story.keepWalking', 'auto.sheet.walkNow', 'auto.sheet.pauseToday',
      'auto.sheet.turnOff', 'pin.addHere', 'quest.swap', 'postcard.send', 'backup.now', 'backup.export', 'backup.confirm.replace',
      'wardrobe.keep', 'wardrobe.seeOffers', 'recap.postcard', 'unlock.buy', 'set.buy', 'shop.restore', 'postcard.showPrivate.keep'], 22, 16, 300),
    (['live.finish.confirm', 'walkbar.safePocket', 'live.vehicle', 'live.stale', 'home.auto.on', 'home.auto.recording',
      'home.auto.paused', 'home.auto.needsPermission'], 22, 16, 230),
    (['satchel.nearby', 'satchel.myCity', 'satchel.postcard', 'satchel.wardrobe'], 22, 16, 150),
    (['pin.type.home', 'pin.type.cafe', 'pin.type.memory', 'pet.species.dog', 'pet.species.cat', 'pet.species.raccoon'], 22, 16, 105),
    (['unlock.app.name', 'unlock.appSet.name', 'unlock.appAll.name'], 22, 16, 240),
]
for lang in LANGS:
    d = json.load(open(os.path.join(UX, f'strings.{lang}.json'), encoding='utf-8'))
    over = []
    for keys, ls, js, room in GROUPS:
        f = ImageFont.truetype(DOT if lang == 'ja' else PIX, round((js if lang == 'ja' else ls) * 10))
        for k in keys:
            s = d[k].replace('{price}', 'CA$9.99').replace('{set}', max((d[f'set.{x}.name'] for x in ('rain', 'trail', 'starlight')), key=len))
            w = f.getlength(s) / 10
            if w > room: over.append(f'{k} {w:.0f}/{room} "{s}"')
    print(lang, len(over), 'over:'); print('  ' + '\n  '.join(over) if over else '  none')
    tabs = ImageFont.truetype(DOT if lang == 'ja' else PIX, 160 if lang == 'ja' else 220)
    total = sum(tabs.getlength(d[f'creator.tab.{t}']) / 10 + 24 for t in ('face', 'hair', 'head', 'clothes', 'extras'))
    print(f'  creator tabs about {total:.0f} pt of 361 (they scroll)')

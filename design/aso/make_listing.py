import json
m = json.load(open("meta.json")); L = m["locales"]
reach = {"en-US":"US (default), Japan (second)","en-CA":"Canada (default)","fr-CA":"Canada (second)","ja":"Japan (default)",
         "es-MX":"Store 'Spanish (Mexico)': this is how US Spanish is done (Apple has no es-US). Also Mexico and Latin America","pt-BR":"Brazil, and second in the US"}
why = {"en-US":"Searchable phrase in the name; 'fog of war' completes across name and keywords.",
 "en-CA":"Canada never reads en-US, so core words repeat; adds trail, neighbourhood, city.",
 "fr-CA":"Québec words (autobus, auto, randonnée); not a translation of the English field.",
 "ja":"Uses the local phrases for this genre: 霧が晴れる, 塗りつぶし, 白地図, 街歩き.",
 "es-MX":"Latin American words (auto, bici, senderismo, caminata); neutral enough for the US.",
 "pt-BR":"Brazilian words (trilha, pedalar, passeio)."}
caps = {
 "en-US":[("Walk to clear your map","Clouds lift where you walk, run or cycle"),("The whole world, in pixel art","Famous places to tap, from anywhere"),("Stories where you walk","Short reads from Wikipedia"),("Make your explorer","Hair, hats and a pet at your side"),("A new goal every week","Clear new ground, at your own pace"),("Share a map postcard","It can leave out home and private places")],
 "en-CA":[("Walk to clear your map","Clouds lift where you walk, run or cycle"),("The whole world, in pixel art","Famous places to tap, from anywhere"),("Stories where you walk","Short reads from Wikipedia"),("Make your explorer","Hair, hats and a pet beside you"),("A new goal every week","Clear new ground, at your own pace"),("Share a map postcard","It can leave out home and private places")],
 "fr-CA":[("Marche, ta carte apparaît","Les nuages partent là où tu passes"),("Le monde entier en pixels","Des lieux célèbres à toucher"),("Des histoires en chemin","Courtes lectures de Wikipédia"),("Crée ton explorateur","Cheveux, chapeaux et un animal"),("Une quête chaque semaine","Du nouveau terrain, à ton rythme"),("Envoie une carte postale","Sans montrer ta maison")],
 "ja":[("歩くと地図の霧が晴れる","歩く・走る・自転車で"),("世界中がドット絵の地図に","有名な場所もタップできます"),("歩いた先にストーリー","Wikipediaの短い読みもの"),("自分だけの探検家","髪型、ぼうし、相棒"),("週に一度の目標","自分のペースで新しい道へ"),("地図を絵はがきに","自宅などを隠して共有")],
 "es-MX":[("Camina y despeja tu mapa","Al caminar, correr o andar en bici"),("El mundo entero en píxeles","Lugares famosos para tocar"),("Historias en tu camino","Lecturas breves de Wikipedia"),("Crea tu explorador","Peinados, gorros y una mascota"),("Una meta cada semana","Terreno nuevo, a tu ritmo"),("Comparte una postal","Puede ocultar tu casa")],
 "pt-BR":[("Caminhe e revele o mapa","A pé, correndo ou de bike"),("O mundo inteiro em pixels","Lugares famosos para tocar"),("Histórias pelo caminho","Leituras curtas da Wikipédia"),("Crie seu explorador","Cabelo, chapéus e um pet"),("Uma meta por semana","Chão novo, no seu ritmo"),("Envie um cartão-postal","Pode esconder sua casa")]}
screens = ["walked map, explorer and pet","whole world under cloud","story card with 'You were here' stamp","explorer editor","menu with weekly quest","postcard with 'Hide private places' on"]
o = []; p = o.append
p("""# Mosswalk: App Store listing

Prepared 28 December 2026. Nothing has been submitted. Counts below come from `check.py` / `make_listing.py`.
Keyword popularity is **unscored** (no keyword tool) and the terms are **not checked in store** by hand.

## Snapshot
A map first: the real world in pixel art, hidden under cloud, cleared by walking, running or cycling. iPhone only, iOS 17+.
App languages: en-US, en-CA, ja, es-US, pt-BR, fr-CA. No ads, no accounts. Price undecided, so no price is mentioned anywhere.

## Name
**"Mosswalk": no iPhone app of that name turned up, but it is not cleared.** Checked: Apple's catalogue search (Canada and Japan answered, no match; US and Brazil refused the request), web search, Google Play search page.
Found: a small browser game called MossWalk on GitHub Pages (same pixel-exploring idea), an Instagram/Bandcamp music act "mosswalk", and nearby store names MossMug, Mossway, Moss.
Not checked: USPTO, CIPO and J-PlatPat trademark registers, domains. Do those before buying anything.

| Option (en-US) | Chars | Note |
|---|---|---|""")
for n, note in [("Mosswalk: Fog Walking Map","**Pick.** Brand kept first to match the icon label; says what it is."),("Mosswalk: Fog of War Map","Strongest genre phrase, sounds like a game"),("Fog Walk Map: Mosswalk","Phrase first, better for an unknown brand, weaker to say"),("Mosswalk: Pixel World Map","Leads with the look, weaker search")]:
    p(f"| {n} | {len(n)}/30 | {note} |")
p("""
The fog-map shelf is busy (Fog of World, Walksy, FOG, Fogbreaker, Waymark, Terrax; in Japan PlainWalk, タンサク, クモミチ). Mosswalk's difference is the pixel world, the explorer and pet, and the stories: lead the pictures with those. Never put a rival's name in any field.

## Metadata
""")
for c, d in L.items():
    k = d["keywords"]
    p(f"### {c}\nReaches: {reach[c]}. {why[c]}\n")
    p("| Field | Text | Count |\n|---|---|---|")
    p(f"| Name | {d['name']} | {len(d['name'])}/30 |")
    p(f"| Subtitle | {d['subtitle']} | {len(d['subtitle'])}/30 |")
    p(f"| Keywords | `{k}` | {len(k)}/100 chars, {len(k.encode())} bytes |")
    p(f"| Promotional text | {d['promo']} | {len(d['promo'])}/170 |")
    p(f"\nDescription ({len(d['description'])}/4000):\n\n```text\n{d['description']}\n```\n")
    if c == "ja":
        short = []
        for t in k.split(","):
            if len(",".join(short + [t]).encode()) <= 100: short.append(t)
        s = ",".join(short)
        p(f"Apple's field page now says 100 **bytes**. If App Store Connect refuses the Japanese field, use this ({len(s)} chars, {len(s.encode())} bytes): `{s}`. It also says each keyword must be longer than two characters; if 旅行/記録/探索/冒険/足跡 are refused, join them (旅行記録, 街探索, 足跡マップ).\n")
p("""## Category
Primary **Travel**, secondary **Health & Fitness**. The app has no directions, so Navigation would be a stretch. Most newer fog-walking apps sit in Health & Fitness, so the secondary covers that shelf without presenting it as a fitness or game app.

## Age rating answers
| Question | Answer | Why, from the code |
|---|---|---|
| Parental controls / age assurance | No | none |
| Unrestricted web access | No | only the bundled page loads; article and licence links open in Safari |
| User-generated content / social media / messaging | No | pins stay on the phone, no feed, no chat |
| Shared Location | No (judgement call) | the app never sends your location to a person. The postcard is a picture the user shares by hand. Answering Yes would mean A16 in Brazil |
| Advertising, in-app purchases, loot boxes, gambling | No | none |
| Dating | No | none |
| Contests | Infrequent | weekly quest with a crown reward counts as a personal goal with a reward |
| Health or wellness topics | No | a distance goal, no exercise or diet advice |
| Medical | No | none |
| Mature or suggestive themes | Infrequent (judgement call) | Wikipedia stories about landmarks can mention war or crime |
| Violence, horror, profanity, alcohol, sexual content, weapons | None | none in the app's own art or text |

Expected result: **9+** (4+ if you answer None for mature themes). Shared Location and Dating must be answered by 12 January 2027. Not in the Kids category.

## App privacy answers
What leaves the phone, from the code:
- `tiles.openfreemap.org`: map tiles for the area on screen.
- `<lang>.wikipedia.org`: a search around the middle of the map with coordinates rounded to 3 decimals (about 100 m), then article titles. No cookies, no referrer.
- Nothing else: no analytics, ads, SDKs or server of yours. Walks, pins, dwell times and the explorer stay on the phone (backup file only if you export it).

**Recommended answer: Data collected: Location > Precise Location. Purpose: App Functionality. Not linked to identity. Not used for tracking.**
Why: Apple counts 3 or more decimals as precise, the map centre is often where you are, and Wikimedia keeps request logs longer than the request takes. OpenFreeMap says its access logs hold no IP or URL (errors: 7 days).
Alternative: round to 2 decimals in `app/web/js/stories.js` and declare **Coarse Location** instead. "Data Not Collected" is arguable (neither service is code inside the app) but is the riskier answer.
`PrivacyInfo.xcprivacy` currently declares nothing collected: make it match whichever you choose.

Still needed to submit: a **privacy policy URL** and a **support URL** (neither exists in the repo). Encryption: already declared exempt in Info.plist.
App Review note: "Background location records the user's own walk only while recording is on; Pause stops location and motion."

## Custom product pages
Publish in the first week after launch (a page cannot exist before the app is live). The words are already in the en-US keyword field. Each word is on one page only.

| Page | en-US keywords | First screenshot | Promotional text |
|---|---|---|---|""")
first = {"Stories":"03 (stories)","Pixel explorer":"04 (explorer)","Run and ride":"01, headline 'Every run and ride counts'"}
for c in m["cpps"]:
    p(f"| {c['name']} | {', '.join(c['keywords'])} | {first[c['name']]} | {c['promo']} ({len(c['promo'])}/170) |")
p("""
Localise a page only after it earns downloads in English.

## Screenshot plan and captions
Portrait 1320 x 2868 (accepted for large iPhones; Apple's spec page currently asks for at least the medium 6.3-inch set, 1206 x 2622 or 1179 x 2556, so check App Store Connect accepts 6.9-inch alone and scale a copy if it asks).
**Finished:** `screenshots/en-US/6.9/01.png` to `06.png`, rendered from the real app code (`app/web`) in Chromium with a stand-in iPhone bridge, real map data, a made-up walk in downtown San Francisco, and the real Wikipedia summary of the Ferry Building served as a stub. Not captured on an iPhone: fonts for system text differ slightly and there is no status bar.
The other languages need the app screens rendered in that language; do not reuse the English screens under translated captions.

| Slot | Screen |
|---|---|""")
for i, s in enumerate(screens): p(f"| {i+1:02} | {s} |")
for c, rows in caps.items():
    p(f"\n**{c}**\n\n| Slot | Headline | Small line |\n|---|---|---|")
    for i, (h, s) in enumerate(rows): p(f"| {i+1:02} | {h} | {s} |")
p("""
No app preview video for launch.

## Review prompt timing
Not built yet: the app has no review request. Suggested:
- Ask with Apple's `requestReview` when the person **closes the card after the "Quest done" moment** or after their third story stamp, with the app in the foreground.
- Never on first launch, during a permission prompt, while moving, or after an error. At most once per app version (iOS shows it at most 3 times in 365 days).
- Add a "Rate Mosswalk" row in the menu that opens `https://apps.apple.com/app/idYOURID?action=write-review`.
- No "do you like it?" filter and no reward.

## Do this next
1. Run trademark searches for "Mosswalk", choose the price and a real bundle identifier.
2. Put a privacy policy and a support page online.
3. In App Store Connect: add the six localisations (Spanish (Mexico) carries US Spanish) and paste the fields above.
4. Fill App Privacy and Age Rating as above; upload the screenshots under English (U.S.).
5. After launch: add the three custom pages, then review keyword ranks in 3 to 4 weeks.

## Not checked
- Keywords are unscored and not searched by hand in each store. Worth typing: fog map, fog of war map, walking map, explore map, pixel map, 霧が晴れる 地図, mapa para caminar, mapa de caminhada, carte brouillard, streets walked.
- French, Japanese, Spanish and Portuguese text has not been read by a native speaker.
- Locked-screen recording and the car/bus filter have only been tested in code and the simulator, not on a real iPhone. Test them before shipping these claims.
- Sources: Apple's App Store Connect Help (field limits, localisations, screenshot sizes, age ratings, custom product pages), Apple's App Privacy Details page, openfreemap.org/privacy.

One extra idea for later: a Japanese launch push. The genre is visibly active there and the app already speaks Japanese.
""")
open("LISTING.md", "w").write("\n".join(o))

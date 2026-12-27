# Mosswalk: UX specification (version 2)

Date: 2026-12-27. Design only, no code. Everything here is meant to be buildable in SwiftUI on iOS 26 and later.

"Mosswalk" is a placeholder name. It lives in one string, `app.name`; other texts use `{appName}`. Every screen text is in `strings.en-US.json`, next to this file; key names appear `like.this`. Design words are explained in section 17.

**Which document wins.** This file decides layout, screens, safety rules, privacy, money, font and what ships. `INTERACTIONS.md` (same folder) is the source for touch, motion, haptics and sound. The two were checked against each other and against the English strings on 2026-12-27. The `home_v2_*.png` mock-ups show the controls; `CHROME.md` is superseded.

**Money (owner decisions).** No ads of any kind, and no paid advertising for the app either. Free download; the first 10 km of new streets are free; the app can be unlocked at any time with one payment, and there are three themed outfit sets. The unlock screen shows three offers with the biggest highlighted: real contents, no timers, no made-up old prices (4.13). **Prices are parked:** the owner will set them later, so every price here is a placeholder.

How sure this is: platform rules come from the research file of the same date and three extra checks (marked where used). Nothing was compiled or tested on a phone. Numbers marked "start value" are first guesses to tune on a real iPhone.

## 0. The short version

- The map is the app. At rest there are three things to tap: the area chip, Walk, and the Satchel.
- You make your explorer and pet before the app asks for anything. The first clouds part within about a minute, and one hidden thing is waiting just down the street.
- Recording works with the phone in a pocket. A lit lantern and a word always say whether it is recording.
- Search and place cards, never directions.
- Without location the app still opens, browses, reads stories, drops pins and dresses the explorer.
- Postcards never show the ground around home.
- No ads (and no paid advertising), no account, no streaks, no timers, no clouds growing back, no paid progress, no pop-up sales screens.

## 1. Rules every screen follows

1. **The map stays.** Cards and drawers slide over it and the map keeps moving behind them.
2. **Few buttons.** New features go onto the map or into the Satchel, not onto the screen edge. Controls never move or hide while you drag the map.
3. **Nothing needs your eyes while you move.** Anything that can wait, waits for the recap.
4. **Never by surprise.** At most one big moment each time the app opens (section 4.6).
5. **Never manipulative.** Progress only goes up. Missing a week costs nothing. Offers show what is really in them: no timers, no crossed-out prices.
6. **One action, one sound, one haptic.** A card's sound replaces the button's click.
7. **Pixel chrome, solid colors.** Frosted glass is never mixed with pixel art. The only iOS-styled surfaces are Apple's own permission, purchase, share, file and keyboard screens, which an app cannot restyle.
8. **Location is a choice.** Declining it changes what you can do, never whether you can use the app.
9. **Home is private.** Treat every picture that leaves the phone as public.

## 2. Information architecture

### 2.1 Layers

```text
Layer 5  Full moments   welcome, explorer, pet, first reveal, postcard
Layer 4  Satchel        one drawer: search, your things, settings
Layer 3  Cards          place, story, campfire, pin, quest, recap
Layer 2  On-screen UI   area chip, stats strip, Walk, Satchel, ribbons, map credit
Layer 1  On the map     explorer, pet, markers, campfires, pins, names
Layer 0  The map        streets, buildings, clouds, sky, weather, traffic
```

### 2.2 Where everything lives

```text
Map (home)
|-- Walk: start, hold to finish ............ Walk recap
|-- Area chip .............................. Area atlas (zoomed-out map)
|-- Tap explorer ........................... Wardrobe
|-- Tap a marker ........................... Place, story, campfire or pin card
|-- Press and hold empty ground ............ New pin
`-- Satchel
    |-- Search places
    |-- Nearby (the map as a list)
    |-- My city (area atlas)
    |-- This week (quest)
    |-- My places (campfires and pins)
    |-- Journal: level, Stamps, Stories, Walks  walk detail, Fix the map
    |-- Postcard
    |-- Wardrobe: Explorer, Pet, Sets
    |-- Unlock (until bought)
    `-- Settings: Recording, Sound, Map, Language, Notifications,
                  Privacy, Backup and restore, Help
```

Depth rule: most things are two taps from the map (one walk's detail page is four), and one swipe down or a tap on the map brings you back. With a card open, the first tap on the map only closes the card.

### 2.3 Gestures

| Gesture | Does | Way to do it without the gesture |
|---|---|---|
| Drag | Move the map | VoiceOver rotors and the Nearby list |
| Pinch | Zoom | Area chip; zoom buttons appear when VoiceOver or Switch Control is on |
| Double tap on ground | Zoom in one step | Pinch |
| Double tap, hold, then drag up or down | Zoom with one thumb (the Apple Maps habit) | Pinch |
| Two-finger tap | Zoom out one step | Pinch |
| Tap a marker | Open its card, at once (no double-tap delay on markers) | Nearby list, search |
| Tap the explorer | Wardrobe | Satchel > Wardrobe |
| Tap fog | Clouds squish aside and spring back; nothing clears (`map.fogTip` the first time) | not needed |
| Press and hold empty ground | Drop a pin after 0.45 s (lifting or moving cancels). Nothing else uses this gesture | My places > Pin where I am; VoiceOver action "Add a pin here" |
| Hold the walk button | Finish a walk (or cancel while it is still finding you) | "Tap to finish" setting; VoiceOver activates a confirm dialog |
| Two-finger double tap (VoiceOver's "Magic Tap") | Start a walk; during a walk, open the finish dialog | Walk button |
| Swipe a card down | Close it | Close button on every card |

North is always up. There is no map rotation and no compass button.

### 2.4 Zoom levels

Sizes are what fits on an iPhone 17-size screen.

| Level | About this much ground | Art | Markers shown | Ships |
|---|---|---|---|---|
| Close | 134 x 291 m | rulebook, k=9 | all | 1.0 |
| Walking (default) | 201 x 437 m | rulebook, k=6 | all | 1.0 |
| Wide | 402 x 874 m | rulebook, k=3 | grouped into numbered clusters | 1.0 |
| Area (atlas) | 3 x 7 km | **new: 1 art pixel = 8 m** | area names and percent, campfires, pins | 1.0 |
| City (atlas) | 13 x 28 km | **new: 1 art pixel = 32 m** | area percent only | 1.1 |

The atlas levels need their own simple drawing style (water, parks, big roads, clouds). This is new art and engineering work.

A light tick plays when a pinch settles on a new step (never during the pinch), and a heavier notch when you cross into the atlas.

### 2.5 The home screen (the one layout every document uses)

Pictures: `home_v2_day.png` (control styles A, square pixel frames, and C, pixel pills: at rest, recording, card open), `home_v2_night.png` (the same plus night colours D) and `home_v2_states.png` (the walk button in every state). `home_v2_fit.png` checks long French, Spanish and Portuguese labels. They are browser mock-ups, not app screenshots.

| Element | Place | Appears | Keys |
|---|---|---|---|
| Area chip: face, area name, percent, bar | top, centered, 8 pt under the status bar | always | `home.areaPercent`, `home.areaPercent.a11y`, `home.areaNew` |
| Stats strip: new streets, distance, time, each with an icon | under the chip | only while recording | `home.stats.a11y` |
| Walk button (with its lantern) or auto chip | bottom, centered, thumb zone; widens to the Satchel while recording | hidden only when location is off, refused or restricted | `home.walk`, `walkbar.*`, `home.auto.*` |
| Satchel button: a bag with a magnifier on it | bottom right, 60 x 60 pt | always | `home.satchel`, `home.satchel.a11y`, `home.satchel.tip` |
| Map credit line | bottom left, above the home indicator, 11 pt system font on a solid backing (wraps to two lines when long); 8 pt above a resting card | always | `map.attribution` |
| Back to me: the pet's head peeking from the screen edge toward you | screen edge, 48 pt bubble, 56 pt target | when the view is moved and you are outside its middle half; the words "Back to me" the first three times | `home.recenter`, `home.recenter.a11y` |
| Ribbon (one short status line) | under the chip | only when something needs saying | `ribbon.*` |

- **Area chip bar** shows the true percent of **the area named on the chip** (not the city), with a minimum of one unit (3 pt) when above zero and an empty bar at zero. It never starts part-full. At the city zoom level it shows the city. Where no street totals exist (outside launch cities) there is no bar and no percent: the chip shows metres of new streets (`home.areaNew`).
- Long area names are cut with "..." at the end to keep the chip within 16 pt of each screen edge; VoiceOver and the Large Content Viewer give the full name.
- The Satchel shows the one-time label `home.satchel.tip` ("Search and your things are in here") until it has been opened once.
- **Control style** (recommended, C): stepped pixel pills with a one-pixel highlight on top and a two-pixel edge underneath, in solid colors. Cards and windows keep a square pixel frame.
- **Left-handed layout** (Settings) mirrors the bottom row: Satchel on the left, walk button to its right.
- **Portrait only** on iPhone. On the unfolded iPhone Duo the map fills the screen and cards dock as a side panel about 360 pt wide, never on the hinge. No fixed sizes anywhere.

One ribbon at a time, in this order: storage full, location off or restricted, precise location off, recording stopped, vehicle, weak signal, map error, offline, resting, low power, resumed, looking at a place. At rest every ribbon can be swiped away. While recording, a ribbon about something that stops clearing (location, precise location, storage, recording stopped) stays until it is fixed.

### 2.6 Touch targets and things on top of each other

Every tappable thing on the map has an invisible target of at least 48 x 48 pt at every zoom level, even though a marker is drawn 32 x 40 pt and the pet 32 x 32 pt (half that at Wide).

| Under the finger | What happens |
|---|---|
| One thing | it opens |
| Only the explorer and the pet | the nearer one wins; a tie goes to the pet, so the Wardrobe does not open by accident |
| Two or more things (at home: explorer, pet, Home pin and fire) | a small fan of labelled tiles above the finger (`marker.picker.a11y`); order: story, food or spot, quest, campfire, pin, pet, explorer |
| More than 5 things | zoom in one step instead |
| Ground | a building's name appears |

At home, the Home pin and its campfire are already one marker (section 4.11).

### 2.7 Names on the map

A map needs names that stay put, not only names that pop up.

| Level | Cleared ground | Under fog (quieter style) |
|---|---|---|
| Close | streets, named paths, parks, water | major streets, parks, water |
| Walking | major streets, minor streets where there is room, parks, water | major streets, neighbourhood, water |
| Wide | major streets, neighbourhoods, parks, water, landmarks | neighbourhoods, water, parks |
| Area atlas | neighbourhoods with percent, big parks, water | neighbourhoods, water |
| City atlas | neighbourhoods (thinned), water, city name | same |

- **Style.** Cleared: paper-white letters with a dark outline (rulebook). Under fog: dark-grey letters with a pale halo (contrast 7.5:1). When fog parts, the name under it switches style with a 2-frame pop.
- **Who wins a collision,** highest first: name of the selected marker; the street you are on; your Home and pins (Close only); major streets; neighbourhood, water, park; minor streets; paths; place names. Names never sit under the explorer, the pet or a control.
- **Language.** First line: the name as written on local signs. Second line: the reader's language or romanised form, when the map data has it and it differs; shown for the current street, neighbourhoods, parks, water and the selected item. When the reader cannot be expected to read the local script (for example an English reader in Japan), every label that has a romanised form shows both lines.
- **Japan and unnamed streets.** Most Japanese streets have no name. Label neighbourhood (chome) and station names instead. In text, `{place}` is the street name, else the neighbourhood name, else the phrase `place.nearby`.
- **Size.** 18 pt minimum (16 pt Japanese), growing with Dynamic Type up to 27 pt (21.3 pt Japanese). Bigger text means fewer labels. Increase Contrast thickens the outline.
- **Build note.** Labels are screen text, not sprites: they may follow the street's angle, never upside down. Test whether the pixel font survives rotation on a real phone; if not, street labels use the system rounded font.

## 3. Screen inventory

| ID | Screen | Shown as | Reached from | Ships |
|---|---|---|---|---|
| S01 | Welcome over a living sample map | full screen | first launch | 1.0 |
| S02 | Explorer creator | full screen | welcome, wardrobe | 1.0 |
| S03 | Pet picker | full screen | creator, wardrobe | 1.0 |
| S04 | Location explainer (one button) | full screen | pet picker | 1.0 |
| S05 | First reveal | map with card | location allowed | 1.0 |
| S06 | Exploring without location | map with card | location declined | 1.0 |
| S07 | Find your city | tall drawer | S06, search | 1.0 |
| M01 | Map home | map | everywhere | 1.0 |
| M02 | Walking (lantern button and stats strip) | map | Walk | 1.0 |
| M03 | Area atlas | map, zoomed out | area chip, My city, pinch | 1.0 |
| M04 | Satchel | drawer, medium or tall | Satchel button | 1.0 |
| M05 | Search (with empty and recent states) | tall drawer | Satchel | 1.0 |
| M06 | Place card | low card | marker, search, Nearby | 1.0 |
| M07 | Story card and full story | medium, then tall | marker, journal, recap | 1.0 |
| M08 | Walk recap | low or tall card | finishing a walk, pet's envelope | 1.0 |
| M09 | Journal: level, Stamps, Stories, Walks | tall drawer | Satchel | 1.0 |
| M10 | Walk detail | drawer page | Journal > Walks | 1.0 |
| M11 | This week | medium card | Satchel, quest flag | 1.0 |
| M12 | My places | tall drawer | Satchel | 1.0 |
| M13 | Campfire card | medium card | a fire, My places | 1.0 |
| M14 | Pin card and New pin | medium card | a pin, press and hold | 1.0 |
| M15 | Postcard | full screen | Satchel, recap | 1.0 |
| M16 | Wardrobe: Explorer, Pet, Sets | tall drawer | Satchel, tap explorer | 1.0 |
| M17 | Unlock | tall drawer | Satchel, recap, Sets | 1.0 |
| M18 | Fix the map | map in edit mode | recap, walk detail | 1.0 |
| M19 | Settings | tall drawer with pages | Satchel | 1.0 |
| M20 | Privacy | settings page | settings | 1.0 |
| M21 | Notifications | settings page | settings | 1.0 |
| M22 | Backup and restore | settings page | settings, welcome | 1.0 |
| M23 | Credits and licenses | settings page | settings, credit line | 1.0 |
| M24 | Nearby list | tall drawer | Satchel, VoiceOver action | 1.0 |
| M25 | Auto recording card | low card | auto chip | 1.0 |
| X01 | Small Home Screen widget | iOS surface | iPhone | 1.0 |
| X02 | Live Activity and Dynamic Island | iOS surface | a walk started in the app | 1.0 |
| X03 | Notifications | iOS surface | see 4.14 | 1.0 |

## 4. Flows and wireframes

Wireframes show layout, not art. Legend: `~` clouds, `.` cleared street, `#` building, `"` park, `=` water, `@` explorer, `p` pet, `!` found story, `?` unfound story, `F` food, `*` local spot, `Q` quest, `^` campfire, `o` pin, `:` boot and paw prints of this walk.

### 4.1 First launch: value before permission

```text
open app -> S01 sample walk (no permission, works offline; opens a real story card)
         -> S02 make explorer  (Next is always available)
         -> S03 choose and name pet
         -> S04 one-button explainer -> iOS location prompt
         -> S05 first reveal, one "?" a short walk away   (or S06 if declined)
```

Target: a player who accepts the defaults reaches the first reveal in under 60 seconds. No account, no sales screen, no rating request anywhere in this path.

**S01 Welcome.** A real pixel map is already moving: an explorer walks, clouds part, a `?` flips to `!` and a real story card from a launch city slides up for a few seconds. This is what sets the app apart from other fog maps, so it comes first. Sample areas ship inside the app (one each for Canada, the US and Japan, picked by store region). "Restore a backup" goes to M22. The free distance is said here, once, plainly (`welcome.demo`).

```text
+----------------------------------+
|~~~~~~~~~~~####~~~~###~~~~~~~~~~~~|
|~~~~~~~~~~####..!..####~~~~~~~~~~~|
|~~~~~~~~~.................~~~~~~~|
|~~~~~~~~~.......@.p.......~~~~~~~|
|~~~~~~~~~~~""""...####~~~~~~~~~~~|
|          A sample walk           |
|+--------------------------------+|
||        M O S S W A L K         ||
||        Walk your city.         ||
||       The clouds part.         ||
||  [     Make your explorer    ] ||
||        Restore a backup        ||
||  Free for your first 10 km of  ||
||  new streets.                  ||
|+--------------------------------+|
| (c) map credits                  |
+----------------------------------+
```

Strings: `welcome.*`.

**S02 Explorer creator.** The big sprite stands on a street and changes the moment you pick. Category tabs with a grid: choices are visible and take one tap. The tab row **scrolls sideways** with the next tab peeking in (the French words alone are wider than the screen).

```text
+----------------------------------+
| < Back        Your explorer      |
| +------------------------------+ |
| |            .---.             | |
| |           ( o o )            | |
| |           /|###|\            | |
| +------------------------------+ |
|  Name [ Scout                 ]  |
|  Face [Hair] Hats Clothes Ext >  |
|  ------------------------------  |
|  Style                           |
|  [crop] [long] [bob ] [curl]     |
|  [pony] [buzz] [knot] [afro]     |
|  Hair color                      |
|  (1) (2) (3) (4) (5) (6) (7) (8) |
|  [ Surprise me ]                 |
| [        Next: your pet        ] |
+----------------------------------+
```

| Tab | Choices (matches the art) |
|---|---|
| Face | skin (5), face style (7), glasses (3), freckles, beard, mustache |
| Hair | style (12), color (8) |
| Hats | ball cap, beanie, bucket hat, sun hat, headphones, flower clip, flower crown, headscarf, turban, none; color (8) |
| Clothes | tops (10), bottoms (7), shoes (5), colors |
| Extras | bag (4) and color, earrings, hearing aid, "Getting around": none, wheelchair, white cane |

Rules:

- **Onboarding shows only things that are yours.** No set items, no quest items, no lock tags. So nothing can be lost at "Next" or "Show me my street".
- The name is optional. An empty name falls back to the default (`creator.name.default`) with no fuss. Limit: 14 Latin or 8 Japanese characters, checked only after the Japanese keyboard has finished composing a word. Over the limit, the counter turns rose, and "Next" shakes and shows `creator.name.tooLong`.
- Kippah is not drawn yet; it is on the art order list (section 12).

Strings: `creator.*`, `face.*`, `hair.*`, `head.*`, `top.*`, `pants.*`, `shoes.*`, `bag.*`, `acc.*`, `mobility.*`, `color.*`.

**S03 Pet.** Three pets, all free: dog, cat, raccoon (these are the ones drawn). The pet hops when picked and follows the explorer from here on.

```text
+----------------------------------+
| < Back                           |
|       Who walks with you?        |
| +------------------------------+ |
| |        @     p               | |
| +------------------------------+ |
|    [ Dog ]  [ Cat ]  [Raccoon]   |
|  Coat (1) (2) (3) (4) (5) (6)    |
|  Pet name [ Pico              ]  |
| [       Show me my street      ] |
+----------------------------------+
```

Strings: `pet.*`.

### 4.2 Asking for location the respectful way

| Step | When | What happens |
|---|---|---|
| 1 | after explorer and pet | S04 explains in our own words, with **one** button |
| 2 | on Continue | iOS asks "While Using the App" |
| 3 | first press of Walk | iOS asks for Motion (to tell walking from riding) |
| 4 | only if you turn on automatic recording | one-button explainer, iOS asks for Always; then the "Alerts if recording stops" switch, on to start with, and iOS asks for notifications |
| 5 | only if you turn on a notification switch | iOS asks for notifications |

Notification permission is never asked on its own schedule, only when a switch is turned on. S04 has no "Not now" button on purpose: Apple's guidance asks for a single button before a system prompt, and developers report rejections for adding a way out (developer forum report, found by web search; confirm before submission). You decline in Apple's own prompt and the app carries on.

```text
+----------------------------------+
|~~~~~~~~~~~~~.......~~~~~~~~~~~~~~|
|~~~~~~~~~~~~...@p....~~~~~~~~~~~~~|
|  Show the map where you are      |
|  Mosswalk uses your location to  |
|  clear clouds where you walk,    |
|  run or cycle. Your walks are    |
|  saved on this iPhone.           |
|  [] Used while the app is open   |
|     or a walk is recording       |
|  [] No account, no friends list, |
|     no live location sharing     |
|  [] Map pictures load for the    |
|     area on screen               |
| [           Continue           ] |
|  Your iPhone asks next. You can  |
|  say no and still look around.   |
+----------------------------------+
```

Strings: `location.*`, `plist.*`.

**What the Walk button does in each permission state.**

| State | Walk button |
|---|---|
| While Using or Always, precise | records |
| Allow Once, expired | shown; a tap brings Apple's prompt again |
| Precise off | shown; a tap asks for precise location for this walk (`plist.NSLocationTemporaryUsageDescription.ClearClouds`). If refused, an explain card with "Open Settings" (`walk.precise.*`) and nothing starts |
| Don't Allow, or Location Services off for the whole phone | **hidden**; a swipeable ribbon offers the way back, and the Satchel keeps a "Turn location on" row |
| Restricted (parental or work controls) | **hidden**; ribbon `ribbon.locationRestricted`, with no Settings button because it would not help |

**S06 Without location.** Pick a city, pan, search, read stories, drop pins, dress up, unlock. Only clearing by walking, quests and campfires from visits wait for location. The Walk button is hidden. The ribbon is neutral and can be swiped away: "Location is off. You can still look around." (`ribbon.locationOff`), never a fault banner.

```text
+----------------------------------+
|     [Gastown  . 0 m new]         |
|  (Location is off. You can  x)   |
|~~~~~~~~~~~~~~~~~~!~~~~~~~~~~~~~~~|
|~~~~~~~~~~~##...##~~~~~~~~~~~~~~~~|
|+--------------------------------+|
||  Exploring without location    ||
||  Look around, read stories,    ||
||  drop pins and dress your      ||
||  explorer. Clearing clouds by  ||
||  walking needs location.       ||
||  [        Look around       ]  ||
||  [       Find your city     ]  ||
||        Turn location on        ||
|+--------------------------------+|
| (c) credits               [bag]  |
+----------------------------------+
```

**S07 Find your city.** Works offline from a list of city names shipped in the app.

```text
+----------------------------------+
| Find your city              [x]  |
| [ Q  City name                ]  |
| Cities with stories              |
|  Vancouver                     > |
|  <US launch city>              > |
|  Tokyo                         > |
| Anywhere else: the map and       |
| clouds work; plaques and         |
| memorials stand in for stories.  |
+----------------------------------+
```

Without location there is no "you": every distance is measured from the middle of the map and says so (`distance.fromCenter`, `search.fromCenter`, `nearby.summaryNoLocation`).

Strings: `noLocation.*`, `city.*`.

### 4.3 First fog reveal

1. Clouds stay on screen while the phone finds you (`reveal.waiting`); the pet sniffs. No spinner.
2. A good fix arrives (accuracy 30 m or better, start value). The view glides to your street.
3. Clouds part in three rings (16, 32, 48 m) within about a second, each with a soft haptic, under one long chime.
4. The explorer drops in and the pet pops out (timing: `INTERACTIONS.md` 11.1).
5. One `?` glints through the clouds a short walk away (the nearest unfound story within 400 m, else any hidden thing) and the pet turns to it.
6. The card: "There you are." and `reveal.hint`.

If nothing good arrives in 10 seconds, show `reveal.slow`. After 30 seconds the card lets you continue, and the reveal plays at the first good fix. With Reduce Motion the view cuts instead of gliding and the circle fades in once.

```text
+----------------------------------+
|~~~~~~~~~~~~~~~~~~~~~?~~~~~~~~~~~~|
|~~~~~~~~~~~~##....##~~~~~~~~~~~~~~|
|~~~~~~~~~~......@p......~~~~~~~~~~|
|~~~~~~~~~~~~####..""""~~~~~~~~~~~~|
|+--------------------------------+|
||  There you are.                ||
||  This patch is yours now.      ||
||  Something is hidden just down ||
||  the street.                   ||
||  [        Start looking     ]  ||
|+--------------------------------+|
+----------------------------------+
```

Strings: `reveal.*`.

### 4.4 Map home

```text
+----------------------------------+
|    [(@) Gastown 31% [==    ]]    |
|~~~~~~~~~~~~~~~~~~?~~~~~~~~~~~~~~~|
|~~~~~~~~~~~##*....####~~~~~!~~~~~~|
|~~~~~~~~~~~.......####~~~~~~~~~~~~|
|~~~~~~~##....F.........##~~~~~~~~~|
|~~~~~~~""""...(@)p..####~~~~~~~~~~|
|~~~~~~~~~~~##.....===~~~~~~~~~~~~~|
|~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~|
|                                  |
|           [   Walk   ]   [bag]   |
| (c) map credits                  |
+----------------------------------+
```

**Where the eye finds "you".** A static paper-white ring under the explorer's feet (the art file already has this ring) so a red hat does not vanish into red roofs. When standing still, a small heading wedge shows which way the phone points and the explorer turns to face it (four directions). A dashed ring shows the accuracy when the signal is weak (worse than 30 m).

**Marker states: one discovery moment each.** Discovery happens when the clouds part over a thing (one circle, 48 m, or 40 m cycling), not at a second, smaller circle.

| Thing | Under cloud | Discovery (once ever) | Visit (within 30 m, start value) | Stamp |
|---|---|---|---|---|
| Story | `?` with a glint | `?` flips to `!`: story cue, "found" vibration, "A story is nearby" | a silent tick appears | when you first open its card after visiting |
| Curated local spot (hand-picked) | `?` | silent flip | first time: small pop and one cue | at that moment |
| Food and other spots | `?` | silent flip | nothing for passing | only if you stop there 2 minutes (silent, in the recap) |
| Quest flag | never hidden | none | done: announced in the recap | quest stamp |
| Campfire | never hidden | lights once, quietly (smoke wisp next time it is on screen) | none | none |
| Your pin | never hidden | none | none | none |

- Only the 3 nearest hidden things show a `?`. Tapping one shows the ribbon `story.hint`.
- Cues are rationed to one a minute; several at once become one (`recap.thingsFound`). A story outranks a spot. No cue or ribbon while cycling or riding.
- **Without location** every marker shows its real icon and can be read; there is no discovery and no stamp.
- A fire and a pin on the same spot are one marker (section 4.11).

**Idle life and the pet's nose.** Stand still for 3 s and the pet turns toward the nearest hidden `?` within 300 m and sniffs; while you walk, the sniffing quickens as you get closer. No arrow, no route: a living map. VoiceOver says it (`pet.sniffing.a11y`). The explorer sits after 20 s still; the pet sleeps after 2 minutes. **Poses are mood only: they never signal whether you are recording** (the lantern does, section 4.5).

**At your own campfire** (still for 5 s within 20 m) the explorer sits by the fire and the pet curls up, with a soft crackle. Opening the app at home in the evening, you find them there.

**Alive above the clouds.** Birds cross over the fog, cloud shadows slide, and campfire glow shows through. Nothing hidden is revealed.

Weather, day and night, and seasons come from the date (flipped south of the equator), sun times and Apple Weather. Two one-time tips appear as ribbons after the first walk: `home.tip.hold`, `home.tip.pinch`.

**M03 Area atlas.** Tap the area chip, choose "My city" in the Satchel, or pinch out. This is the progress screen; there is no statistics page. "Percent" means the share of public streets and paths you have cleared, so 100% is reachable without trespassing. Neighbourhood shapes and street totals ship per launch city; elsewhere the atlas uses 1 km squares that show metres of new streets (`atlas.areaUnnamed`, `atlas.newOnly`).

```text
+----------------------------------+
|     [Vancouver: 1.4% streets]    |
|~~~~~~""""""""~~~~~~=============~|
|~~~~~""  4%  ""~~~~~~~~~~~~~~~~~~~|
|=====~~~West End~~~~~~~~~~~~~~~~~~|
|======~~~~~2%~~~~~Gastown~~~~~~~~~|
|=======~~~~~~~~~~~..31%^.@~~~~~~~~|
|~~~~~~~~~~~Kitsilano~~====~~~~~~~~|
| Percent means public streets and |
| paths you have cleared.          |
| Spread two fingers to come back. |
| (c) map credits  (pet) <back     |
+----------------------------------+
```

Strings: `atlas.*`.

**M04 Satchel.** One drawer whose rows show real content, not a grid of icons. It opens at half height, so the map stays live above it.

```text
+----------------------------------+
|+--------------====--------------+|
|| Satchel                    [x] ||
|| [Q  Search places            ] ||
|| This week                      ||
|| [Q] Clear 2 km new streets     ||
||     [======----] 1.1 of 2 km   ||
|| My places                      ||
||   (^)        (^)       (o)     ||
||  Home    Water St    Cafe      ||
|| Journal        12 stamps     > ||
|| [s1][s2][s3][s4][  ][  ]       ||
|| Nearby            My city    > ||
|| Postcard          Wardrobe   > ||
|| Unlock Mosswalk              > ||
||   7.4 km of free streets left  ||
|| Settings                     > ||
|+--------------------------------+|
+----------------------------------+
```

Campfire names under the pictures wrap to two lines, then "...". The Unlock row disappears once bought.

Strings: `satchel.*`.

### 4.5 Recording a walk

**Button mode (default).** One button with a **lantern**, and a small stats strip under the area chip. Pictures: `home_v2_states.png`.

```text
RESTING AT HOME      [         Walk          ]                [bag]
FINDING YOU          [ (flicker) Finding you, Hold to cancel ][bag]
RECORDING            [ (lit)     Hold to finish              ][bag]
HOLDING              [#########  Keep holding                ][bag]
RIDING               [ (bus)     Hold to finish              ][bag]

stats strip while recording:  (street) 420 m  (boot) 1.2 km  (hourglass) 14 min
```

| State | Lantern | Words |
|---|---|---|
| Ready | unlit | Walk |
| Finding you | flickers | `walkbar.finding`, `walkbar.cancel`; the pet sniffs |
| Recording | lit | Hold to finish |
| Holding | lit | Keep holding |
| Resting (60 s still) | lit, with zzz | strip says `walkbar.resting`; it picks up by itself |
| Riding | lit, small bus | ribbon `ribbon.vehicle` |
| Weak signal | lit | signal-bars bubble over the explorer, ribbon |
| Needs attention | "!" | ribbon says what; tap it to fix |

- **Tap Walk:** the face sinks, the button widens and says "Finding you". Holding cancels and nothing is saved.
- **First good fix** (30 m or better): the lantern lights, the boot sound and a "done" tap play, and a ribbon says "Safe to pocket" (`walkbar.safePocket`). Until then the app does not say it is safe. After 10 s without one: `walk.stillLooking`. Locking the phone early is fine; the Live Activity shows "Finding you" until the fix arrives, and `live.stale` if there is still none after 2 minutes with the phone away.
- **The persistent recording signal is the lit lantern** and the wider button. VoiceOver speaks each change, and the button's value is `walkbar.recording`, `walkbar.finding`, `walkbar.resting`, `walkbar.notCounting` (riding) or `walkbar.weak`.
- While recording, the button fills the width left of the Satchel and words may take two lines (French "Maintenir pour terminer" is about 240 pt at 27 pt, more than fits beside the lantern).
- There is no pause button: standing still pauses on its own.
- The first walk also shows `walk.tip.safety`.

Finish: hold for 0.8 s (start value) while the button fills; letting go early drains it. With VoiceOver, Switch Control or "Tap to finish", a tap opens `walk.finishDialog.title` in our own pixel window; with the setting on, the button reads `walk.finishDialog.finish`.

**Proof you can see on the map:** this walk leaves tiny boot and paw prints, even on streets you already cleared.

**Smoothing, so the map does not twitch while you stand** (details in `INTERACTIONS.md` 4.1): ignore movement inside the reported accuracy (5 to 15 m) while idle; glide at one speed from fix to fix; turn only after the new direction has held for 2 s.

**What clears, and keeping vehicles out**

| Movement | Clears | Note |
|---|---|---|
| Walking, running, wheelchair, stroller | 48 m around you | radius from the art rulebook |
| Cycling | 40 m around you | |
| Car, bus, tram, train | nothing | ribbon `ribbon.vehicle`; no drive mode, no questions |
| Ferry, open water | nothing | open water away from paths and bridges never clears |

The main test is the phone's motion sensor saying "automotive". Speed is only a backup: more than 45 km/h for 30 s never counts, and more than 22 km/h while the sensor says walking or running never counts (ferry decks, train aisles). Start values.

**Provisional ground.** When the sensor is unsure (unknown activity, or over 12 km/h without a cycling signal), new ground is drawn half-cleared. It firms up once the app is sure, at the latest when the walk ends and the motion history for the whole walk is re-read (`recap.confirmed`). If it was a ride it closes again and the recap says so (`recap.vehicle`). Only firm ground is counted, so the percent never goes down.

**If Motion is denied:** only movement under 15 km/h counts, automatic recording is unavailable, and the ribbon says so (`ribbon.motionOff`). Honest limit: a bus crawling in traffic could still slip through.

**The phone-in-pocket case**

| Moment | What the app does | What you notice |
|---|---|---|
| Tap Walk | starts location and motion, starts a Live Activity | "Finding you", then "Safe to pocket" |
| Lock and pocket | keeps recording, draws nothing, saves cleared ground every 10 s (start value) | Dynamic Island or Lock Screen shows the walk; iOS may show its location indicator |
| Pass a story | notes it | nothing, unless "Story nearby" is on |
| Stop at a cafe | after 60 s still, sends a "Resting" update; location drops to low power after 3 min (start values) | `live.resting`, `walkbar.resting` |
| Look at the phone mid-walk | the camera stays on **you** and the new path fades in; no replay | where you are, at once |
| Forget to finish | ends itself after 30 min still (start value) | the replay and recap play next time you open; a notification if allowed |
| Finish | closes the Live Activity | recap |

No sounds or haptics play while the screen is locked; iOS haptics only work with the app on screen.

**Walking feedback tapers.** Only the first 5 fog partings of a walk vibrate; later ones are sound only. The puff's note climbs a five-note scale on new ground, so you can hear that you are discovering. A new street name gets one stronger beat (at most once a minute). Quest pips tick at quarters only, never on the same beat as a puff.

**Automatic mode.** Offered in the recap of your second walk, once more on the tenth if ignored, and always in Settings. A one-button explainer (`auto.explain.*`), then Apple's Always prompt; then a switch, on to start with, "Alerts if recording stops" (`auto.alerts.*`) and Apple's notification prompt, turning on only "Recording problems". If Always is not granted: `auto.denied.*`. The Walk button becomes a small chip with an icon and word per state (`home.auto.*`: unlit lantern with a small A "Auto is on", lit lantern "Auto: recording", pause bars "Auto paused", "!" "Auto needs permission"). Tapping it opens M25 (`auto.sheet.*`).

```text
+----------------------------------+
|~~~~~~~~##...@p...##~~~~~~~~~~~~~~|
| (c) map credits                  |
|+--------------------------------+|
|| Automatic recording        [x] ||
||  Waiting for your next walk    ||
||  [      Start a walk now    ]  ||
||  [    Pause until tomorrow  ]  ||
||        Turn off automatic      ||
|+--------------------------------+|
|   [(lantern A) Auto is on] [bag] |
+----------------------------------+
```

What wakes automatic recording: iOS significant-location-change and visit events, then the motion sensor confirms walking, running or cycling. To test on devices: the first few minutes of a walk may be missed; iOS may not wake a force-closed app promptly; a Live Activity can normally only be started while the app is on screen.

**Battery targets** (start values, to measure on the oldest supported iPhone, not facts): screen-off recording under 4% an hour; walking with the screen on under 12% an hour; a day of automatic mode with one hour of walking under 8% in total; idle map under 10% of one processor core.

**When a walk goes wrong**

| Problem | Behaviour | Text |
|---|---|---|
| Weak GPS among towers | keep recording, clear only on good fixes | `ribbon.weakSignal`, signal-bars icon and a dashed ring (never `?`) |
| Tunnel or subway | leave clouds, say so in recap; bridge a gap only if under 60 s and 150 m | `recap.gap` |
| Drive or taxi mid-walk | stop clearing, resume on foot | `ribbon.vehicle`, `recap.vehicle` |
| Low Power Mode | calmer map, still recording | `ribbon.lowPower` |
| App closed by iOS | restart on relaunch if possible, else say when it stopped | `ribbon.resumed`, `ribbon.stopped` |
| Permission changed mid-walk | stop, keep what was saved | `notification.stopped.*` |
| Storage full | keep in memory, warn | `ribbon.storageFull` |

**M08 Recap.** The first three walks show the full card; later ones show a low card (new distance, finds, Done) that swipes up for the rest. **Done is the main button, pinned at the bottom.** "Make a postcard" is secondary. A new explorer level is one plain row (`recap.levelUp`). No sales here, except a quiet `satchel.unlock` button once the free distance is used up (4.13). Apple's rating prompt may be requested after the third saved walk or first finished quest, iOS decides.

```text
+----------------------------------+      low card, later walks
| Walk saved                       |      +------------------------------+
| [ map of the new path, 1 s      ]|      | 420 m of new streets    [^]  |
| [ replay, tap to skip           ]|      | [!] 1 story  [F] 2 spots     |
|   420 m of new streets           |      | [           Done           ] |
|   Gastown: 31% to 33%            |      +------------------------------+
|   Distance 1.2 km   Time 14 min  |
|   Found [!] 1 story  [F] 2 spots |
|   Quest [======----] 1.1 of 2 km |
|   You reached level 4            |
|   (^) A campfire lit near        |
|       Water St                   |
|   7.4 km of free streets left    |
|   Tell me when a story is     [ ]|   (first recap with a story)
|   Fix the map                    |
|   Make a postcard                |
| [             Done             ] |
+----------------------------------+
```

The second walk's recap (and the tenth, if ignored) carries `auto.row`. The story offer appears once. Neither appears again. A walk under 100 m and 3 minutes (start value) shows `recap.tooShort.*` and is not listed. A walk over old ground shows `recap.noNew.*`, still warmly.

Strings: `home.*`, `walkbar.*`, `walk.*`, `recap.*`, `auto.*`, `live.*`.

### 4.6 One big moment per opening

Many things can be waiting when the app opens. At most **one** big moment plays; the rest wait as quiet things in the world.

| Order | What | If something higher is showing |
|---|---|---|
| 1 | What you tapped (story notification, widget, Live Activity), a purchase you just made, or an unfinished step of the first-launch flow | |
| 2 | A problem that stops recording | ribbon, always shown |
| 3 | A walk you have not seen: a short replay, then its recap. Inside it only the biggest celebration plays (full area, then quest, then level); the others are plain rows | the pet holds an envelope (`recap.envelope.a11y`) |
| 4 | A new campfire catching | a smoke wisp until you next stand near it on screen |
| 5 | New week, new season, new neighbourhood | the flag, season art and signpost simply appear, silently |

While a walk is recording there is no replay and nothing big: the camera stays on you and new ground fades in. The replay lasts up to 3 s the first three times, then about 1 s, can be skipped, and never delays a notification's card.

### 4.7 Place search and place card

Open from the Satchel. Results appear as you type, in groups: your places, stories, food and local spots, streets and areas. Tapping a result closes the drawer, cloud-wipes the view there and opens its card. Your explorer stays where you are.

```text
typing                              nothing typed / nothing found
+----------------------------------+ +----------------------------------+
| [Q  clock|              ]   [x]  | | [Q  |                   ]   [x]  |
| Searching Vancouver.             | | Recent                   Clear   |
| Your places                      | |  (clock) steam clock             |
|  o  Clock corner        120 m N  | |  (clock) Maple Street Cafe       |
| Stories                          | |                                  |
|  ?  Something hidden   200 m NE  | | or, after typing:                |
| Food and local spots             | |  (pet tilts its head)            |
|  F  Clock Cafe         350 m E   | |  Nothing called "zzz"            |
|     Still under the clouds       | |  Try a shorter word, or a        |
| Streets and areas                | |  street name.                    |
|     Clock Lane         900 m W   | |                                  |
|        (iPhone keyboard)         | |        (iPhone keyboard)         |
+----------------------------------+ +----------------------------------+
```

Recent searches stay on the phone. Search runs on the phone over a place list built from OpenStreetMap for each launch city plus whatever the map has loaded. It does not use Apple's place search: Apple's license ties that data to Apple maps (seen quoted on Apple's developer forum, found by web search; confirm). Outside launch cities the scope line says `search.scope.loaded`.

```text
+----------------------------------+
| [F]  Maple Street Cafe      [x]  |
|      Cafe . 350 m northeast      |
|      Still under the clouds      |
|  123 Maple St                    |
|  Copy address                    |
|  Hours: Mo-Fr 7:00-17:00         |
|  Hours may be out of date.       |
|  [ Save as pin ]                 |
|  Light a campfire here           |
|  Report a problem                |
|  From OpenStreetMap              |
+----------------------------------+
```

The card holds: icon, name in the local language (with the reader's language under it when the data has one), category, distance and direction, visited state, address and opening hours when OpenStreetMap has them, "copy address", story link, save as pin, light a campfire, report (opens an email draft; nothing is sent until you send it, `report.note`). **No directions, no route line, no "open in maps" button.**

Strings: `search.*`, `place.*`, `direction.*`, `report.*`, `distance.fromCenter`.

### 4.8 Stories

True, sourced, written natively per language. Limits: card teaser up to 80 words or 450 characters (Japanese: 140 characters); full story up to 300 words (Japanese: 700 characters).

- **Each launch city: 30 stories at launch** (start value), with at least one within about 400 m of each busy central neighbourhood, so a first walk can reach one.
- **Outside launch cities:** plaques and memorials from OpenStreetMap appear as local spots, with their inscription and credit (`place.category.plaque`, `place.inscription`). No promise of stories.
- While you walk, nothing opens by itself: the marker flips, one soft cue plays if the app is on screen, a ribbon says `story.nearby`, and the story waits in the recap. While cycling there is no ribbon.
- **Stories can be read from anywhere; the stamp needs a visit.** A story you can see (`!`), or pick in search or Nearby, opens wherever you are. Without location, all of them do.

```text
card (half height)                  full story (swipe up, or "Read the story")
+----------------------------------+ +----------------------------------+
| [!] The clock keeper        [x]  | | < Back   The clock keeper   [x]  |
| That "antique" steam clock? It   | | [ pixel picture of the place ]   |
| was built in 1977 to cover a     | | Text, up to 300 words, in one    |
| steam vent in the sidewalk.      | | column with generous line space. |
| Read the story                >  | | (stamp) Found in person, Dec 27  |
| (stamp) Found in person, Dec 27  | | Source: <publisher>              |
| [        Keep walking         ]  | | View source                      |
+----------------------------------+ | Something wrong?                 |
                                     +----------------------------------+

```

"Something wrong?" opens an email draft with the story's ID and app version; nothing else is sent. A missing translation says `story.otherLanguage`.

Strings: `story.*`.

### 4.9 Journal

An explorer level sits above three tabs (kept for now; the owner is being asked).

**Explorer level** (start values). It grows with new streets cleared on foot, wheelchair or bike: level 2 at 0.5 km, level 3 at 1.5 km, 4 at 3 km, 5 at 5 km, then one every 3 km. Money buys none of it, it unlocks nothing, and it never goes down; only "Delete everything" resets it. It shows at the top of the journal (`journal.level`, `journal.level.next`) and as one recap row (`recap.levelUp`), not on the home screen.

**Stamps:** areas, parks, curated spots, food you stopped at, quests; empty slots show what is left without naming it. **Stories:** everything read, found or not. **Walks:** every saved walk.

```text
Stamps                 Stories                    Walks
+--------------------+ +------------------------+ +----------------------+
| Journal       [x]  | | Journal           [x]  | | Journal         [x]  |
| Level 3  [====--]  | | Level 3      [====--]  | | Level 3     [====--] |
| [Stamps] Stories W | | Stamps [Stories] Walks | | Stamps Stories[Walks]|
| Areas      2 of 22 | | ! The clock keeper     | | Dec 27    420 m new >|
| [Gas][Stan][ ][ ]  | |   Found Dec 27         | | Dec 24    1.1 km new>|
| Parks       1 of 9 | | ? Something hidden     | | Dec 20    no new    >|
| [tree][ ][ ][ ]    | |   Read, not found yet  | |                      |
| Local spots     3  | |                        | |                      |
| Food            4  | |                        | |                      |
+--------------------+ +------------------------+ +----------------------+

walk detail
+----------------------------------+
| < Walks    Walk on Dec 27        |
| [ map of this walk's ground     ]|
| New streets 420 m   Time 14 min  |
| Distance 1.2 km                  |
| Found [!] 1  [F] 2               |
| [ Show on map ]                  |
| Fix the map                      |
| Delete this walk                 |
+----------------------------------+
```

Deleting a walk returns clouds only to ground no other walk cleared (`journal.walk.delete.body`).

Strings: `journal.*`.

### 4.10 Weekly quest

One quest, new each Monday, made on the phone from what is near your usual places and sized from recent weeks so it is reachable (`quest.type.*`). Swap once a week. An unfinished quest is quietly replaced: no "failed", no streak, no countdown. Reward: a journal stamp; finishing your first quest also unlocks the Explorer crown (`quest.crown`). A finished quest is announced in the recap, not over the map.

```text
+----------------------------------+
| This week                   [x]  |
|  [Q] Clear 2 km of new streets   |
|  [===========-------]            |
|  1.1 km of 2 km                  |
|  New quest on Monday             |
|  [         Swap quest         ]  |
|  Tell me on Mondays         [ ]  |
+----------------------------------+
```

Strings: `quest.*`.

### 4.11 My places: campfires and pins

One list, so Home is never marked twice. A place with both a fire and a pin is one marker: the flame with the pin's badge.

**Campfires.** A visit is a walk that **starts or ends** there, or a stop of 15 minutes during recording. Three visit days light a fire (start values). Or light one yourself from a pin or place card (`place.lightCampfire`). At most 5; with 5, lighting another asks which to put out. A put-out place never relights on its own.

```text
My places                            campfire card
+----------------------------------+ +----------------------------------+
| My places                   [x]  | | (^) Home                    [x]  |
| Campfires                        | | 41 visits                        |
|  (^) Home                     >  | | [          Jump here          ]  |
|  (^) Fire near Water St       >  | | Rename                           |
| Pins                             | | Keep out of postcards      [on]  |
|  o  Maple Street Cafe         >  | | Put out                          |
|  o  Where we met              >  | | Worked out on this iPhone.       |
| [       Pin where I am        ]  | | Never shown in postcards.        |
+----------------------------------+ +----------------------------------+

pin card                             empty state
+----------------------------------+ +----------------------------------+
| o  Where we met             [x]  | |  (cold ring of stones)           |
| Memory . 210 m west              | |  No places yet                   |
| "First coffee after the rain"    | |  Press and hold the map, or      |
| Light a campfire here            | |  keep coming back and a fire     |
| Keep out of postcards      [on]  | |  lights on its own.              |
| Edit          Delete             | | [       Pin where I am        ]  |
+----------------------------------+ +----------------------------------+
```

Tapping a flame on the map **always opens its card**. "Jump here" (or tapping a fire in My places, the Satchel or the atlas) moves the view there with a cloud wipe; the pet-head "Back to me" returns. It moves the view, not you, so it clears nothing. "Put out" offers Undo.

**New pin.** Press and hold empty ground: a pin grows **above** your finger with "Keep holding" over it, so your finger never hides them. The New pin card says that closing it without saving removes the pin (`pin.discardNote`). Save sits above the keyboard, including the Japanese suggestion bar. If you typed something, closing asks `pin.discard.title` first. Pins never leave the phone except inside your own backup. No photos in 1.0.

```text
+----------------------------------+
| New pin                     [x]  |
|  [Home]   Cafe    Memory         |
|  Name [                       ]  |
|  Note [ What happened here?   ]  |
|  Only you can see this.          |
|  Closing without saving removes  |
|  this pin.                       |
| [             Save            ]  |   <- stays above the keyboard
|        (iPhone keyboard)         |
+----------------------------------+
```

Strings: `places.*`, `campfire.*`, `pin.*`.

### 4.12 Postcard (share picture)

A framed picture of your explored map, drawn fresh by the app (never a screenshot), in the current season and time of day, 1080 x 1350 from whole art pixels (360 x 450 m).

**Why not a cloud over home.** A cloud big enough to hide home (250 m radius) is wider than the whole picture, and in a wider view a hole where all walks meet points straight at home. So instead:

1. **Private places:** Home (your Home pin, or the place walks most often start and end), plus any pin or fire marked "Keep out of postcards" (work, school).
2. The frame **never includes ground within 300 m** (start value) of a private place. Among allowed frames, the app picks the one with the most cleared ground, the same way every time.
3. If no allowed frame has enough cleared ground, the card shows the explorer, pet and percent over clouds, and says `postcard.tooCloseToHome`. No mystery blank.
4. Never drawn: pins, campfires, your position, walk lines, prints, street names, weather. Area name off by default. No location data in the file.

"Hide private places" is on by default. Turning it off **always asks first** (`postcard.showPrivate.*`).

```text
+----------------------------------+
| Postcard                    [x]  |
|  +==========================+    |
|  |~~~~~##...##~~~~~~~~~~~~~~|    |
|  |~~~~............~~~~~~~~~~|    |
|  |~~~~##..""..##..##~~~~~~~~|    |
|  | [(@p)  3.1% explored]    |    |
|  | (c) map credit, printed  |    |
|  +==========================+    |
|  Hide private places      [on ]  |
|  Ground near home is left out.   |
|  Show area name           [off]  |
| [         Share picture       ]  |
+----------------------------------+
```

The share button opens Apple's share sheet. The map credit is printed into the picture (`postcard.credit`) because a link cannot be tapped in an image. A whole-city postcard (1.1) will shade each neighbourhood by percent band, with no walk shapes and no holes.

Strings: `postcard.*`, `common.share`.

### 4.13 Wardrobe, sets and unlock

**What is free and what costs money.** Prices are parked: every number is a placeholder. The app always shows the price from Apple's store, so lower prices in some countries need no app change.

| | What you get | US placeholder |
|---|---|---|
| Free | Everything in the app for the first 10 km of new streets | $0 |
| The app | Everything, everywhere, no limit | $6.99 |
| The app and one set | pick Rain Day, Trailhead or Starlight | $8.99 |
| The app and all three sets | | $9.99 |
| One set, later | for people who already have the app | $2.99 |

Money buys looks and the removal of the distance limit. Never clouds, percent, stamps, stories or quest progress.

**The free distance.** Only new streets cleared on foot, wheelchair or bike count; driving, trains, buses and ferries never do. The amount left appears quietly in the Satchel and recap, never as a countdown or over the map. Unlock is available from day one. When it runs out: the cleared map stays; new walks are **still recorded and saved**, and all appear on unlock. A ribbon once per walk says `ribbon.demoSaved`, and the recap says `recap.demoSaved`. After unlocking, every saved walk opens in one replay. Search, reading, pins, backup and everything else keep working. No pop-up.

**Unlock screen (owner decision).** Three offers in a cinema-popcorn ladder: the middle one costs nearly as much as the biggest, so the biggest is the obvious buy. Done honestly:

- The biggest offer has a brighter, still frame, the tag `unlock.appAll.badge` and its real contents, and it is selected when the screen opens. The other two are fully readable and one tap away.
- The button always shows the price of what is selected.
- No timers, no crossed-out or invented old prices, no "limited" wording, no pulsing, no sound.
- `unlock.counts` says what uses up the free distance.

```text
+----------------------------------+
| Unlock Mosswalk             [x]  |
| [ explorer wearing the choice  ] |
| One payment. No ads. No          |
| subscription.                    |
| ( ) The app            $6.99     |
|     Every street, no limit.      |
| ( ) App + one set      $8.99     |
|     [Rain] [Trail] [Starlight]   |
| #============================#   |
| # (o) App + all sets   $9.99 #   |
| #     Everything included    #   |
| #     Rain Day, Trailhead,   #   |
| #     Starlight              #   |
| #============================#   |
| [      Unlock for $9.99      ]   |
|  Only new streets on foot,       |
|  wheelchair or bike count.       |
|  7.4 km of free streets left     |
|  Restore purchases               |
+----------------------------------+
```

Purchase states: loading (blank price tag shapes, button off), `shop.unavailable`, cancelled (say nothing), `shop.pending` (Ask to Buy), `shop.failed`, success (`shop.thanks.*`: the look is put on the explorer), `shop.restore.done`, `shop.restore.none`. After buying, the screen closes itself and the Unlock row disappears.

**Wardrobe and Sets.** Set items and the quest crown can be tried on by anyone and are tagged before you tap (`creator.lockedTag`, `creator.lockedQuestTag`).

```text
Sets tab, not owned                  Sets tab, one set owned
+----------------------------------+ +----------------------------------+
| Wardrobe                    [x]  | | Wardrobe                    [x]  |
| [ preview: trying Trailhead     ]| | [ preview                       ]|
|  Explorer   Pet   [Sets]         | |  Explorer   Pet   [Sets]         |
|  [Rain Day] [Trailhead] [Starl.] | |  [Rain Day v] [Trailhead] [Starl]|
|  [ See unlock offers          ]  | |  [ Get Trailhead for $2.99    ]  |
|  [ Keep this look ]              | |  [ Keep this look ]              |
+----------------------------------+ +----------------------------------+
```

- A person who has not bought the app sees one button to Unlock. A person who has the app is offered single sets only, so nothing is ever bought twice.
- **A locked part never stays on by accident.** On "Keep this look", Close or swipe down, locked parts go back to what you had, and one line says so: "{item} comes with the {set} set, so it was not kept." (`wardrobe.revertSet`, `wardrobe.revertQuest`). No sales screen, no silent swap.
- Build note: 8 non-consumable products (app; app plus each set; app plus all; each set alone). StoreKit has no upgrade price for one-time purchases (decision 2).

Strings: `wardrobe.*`, `unlock.*`, `set.*`, `shop.*`.

### 4.14 Settings, notifications, privacy, backup, delete

```text
+----------------------------------+
| Settings                    [x]  |
| Recording                        |
|  Walk button               ( o)  |
|  Automatic                 (  )  |
|  Tap to finish             [off] |
|  Save battery              [off] |
| Sound and feel                   |
|  Sound effects             [on ] |
|  Ambient sound   While walking > |
|  Haptics                   [on ] |
| Map                              |
|  Live weather              [on ] |
|  Day and night   Follow sun   >  |
|  Calm map                  [off] |
|  Plain text font           [off] |
|  Left-handed layout        [off] |
|  Units       iPhone setting   >  |
|  Language                     >  |
|  Notifications                >  |
|  Privacy                      >  |
|  Backup and restore           >  |
|  Restore purchases               |
| Help: report, rate, credits,     |
|  privacy policy, terms, version  |
+----------------------------------+
```

Ambient sound has three choices: While walking (the default), Always, Off (`settings.ambience.*`). It never starts just because the app opened, unless you chose Always. Language opens iOS Settings (Apple keeps a per-app language choice).

**Notifications page (M21).** All local (no server), all off until you turn one on.

```text
+----------------------------------+      permission denied:
| < Back      Notifications        |      +------------------------------+
|  Recording problems        [off] |      | Notifications are off for    |
|  Walk saved                [off] |      | Mosswalk.                    |
|  Monday quest              [off] |      | [ Open Settings ]            |
|  Story nearby              [off] |      | switches shown off           |
|  Story alerts: one per walk at   |      +------------------------------+
|  most, three a day.              |
+----------------------------------+
```

| Notification | When | Limit |
|---|---|---|
| Recording problems | recording stopped or permission changed | once per problem |
| Walk saved | an automatic or self-ended walk closes | 1 a day, silent |
| Monday quest | Monday morning | 1 a week, silent |
| Story nearby | during a walk, if chosen; never while cycling or riding | 1 per walk, 3 a day, 10 minutes apart, never the same story twice |

No "we miss you" or streak messages. A story's name never appears on the Lock Screen.

```text
+----------------------------------+
| < Back          Privacy          |
| No ads. No account. No tracking. |
| Stays on this iPhone             |
|  Walks, cleared ground, pins,    |
|  campfires, journal, explorer.   |
| Leaves this iPhone               |
|  Map pictures: the map service   |
|  sees your internet address and  |
|  which area you load.            |
|  Weather: Apple gets a rough     |
|  location.                       |
|  Purchases: handled by Apple.    |
|  Backup: your own iCloud, if on. |
|  Reports: only the email you     |
|  send.                           |
|  Pause all recording      [off]  |
|  Delete walk history             |
|  Delete all pins                 |
|  Bring all clouds back           |
|  Delete everything               |
+----------------------------------+
```

The app does not claim "nothing leaves your phone". Because map pictures load for the area on screen, a map left open during a walk tells the map service roughly where you are. Weather is requested with a location rounded to about 1 km. A "download my city" option (1.1) will avoid most tile requests.

**Backup and restore.** When on, a snapshot goes to your own iCloud after walks, at most daily, keeping the last three. "Save a copy to Files" first says `backup.export.warning` (the file holds your home and walks). "Restore from a file" works without iCloud. On a new phone the welcome screen offers restore. Restoring over data asks to combine or replace. Backup is free, and the free-distance counter travels with it.

```text
+----------------------------------+
| < Back    Backup and restore     |
|  Back up to my iCloud     [on ]  |
|  Last backup: Dec 27, 9:12       |
| [         Back up now         ]  |
| [    Save a copy to Files     ]  |
|  Restore from iCloud          >  |
|  Restore from a file          >  |
|  +----------------------------+  |
|  | Restore this backup?       |  |
|  | Dec 20, 18 km of streets   |  |
|  | [ Combine both           ] |  |
|  | [ Replace what is here   ] |  |
|  |   Cancel                   |  |
|  +----------------------------+  |
+----------------------------------+
```

**Delete.** "Delete walk history" forgets routes and times but keeps cleared ground. "Bring all clouds back" resets cleared ground. Each explains what goes and asks to confirm. **"Delete everything" must be held** for 1.5 s (`privacy.delete.hold`); with VoiceOver or Switch Control it opens a confirm window instead. A checkbox covers iCloud copies. Purchases belong to the Apple Account and can be restored.

Strings: `settings.*`, `privacy.*`, `backup.*`, `notification.*`.

### 4.15 Fix the map (GPS drift)

Free, always. Open from the recap or a walk's detail page.

- **Put clouds back:** one finger paints, two fingers move the map.
- **Cancel** and **Done** are both visible. Undo steps back; nothing changes until Done; Cancel with changes asks `fix.discard.title`.
- Without painting: delete a whole walk from the journal (the VoiceOver path).
- **Fill a gap** (1.1): only along a recorded walk, points at most 300 m apart, listed as added by hand.

```text
+----------------------------------+
| Cancel      Fix the map     Done |
| Paint over places you did not go.|
|~~~~~~~~##.....:..............~~~~|
|~~~~~~~~##...:..##~~~~~~~~(  )~~~~|
| [            Undo             ]  |
+----------------------------------+
```

Strings: `fix.*`, `common.cancel`, `common.done`, `common.undo`. Version 1.0 is "Put clouds back" only; `fix.gap`, `fix.hint.gap`, `fix.gap.tooFar`, `fix.byHand` and `journal.byHand` wait for 1.1.

### 4.16 Widget and Live Activity

```text
Small widget          Lock Screen Live Activity      Dynamic Island compact
+------------+        +----------------------------+  ( (p)        1.2 km )
|    (p)     |        | (p) Walking         14 min |  minimal:  ( p )
| Vancouver  |        |     1.2 km . New 420 m     |
|   1.4%     |        |     [       Finish       ] |
+------------+        +----------------------------+
```

- The widget and Live Activity show the pet and numbers. **No map pictures and no place detail.** The widget shows the city; its settings can switch to the neighbourhood. A tap opens the map.
- The Live Activity starts when you tap Walk, says "Finding you" until the first fix, updates about every 50 m (start value) and changes the pet's pose at each update.
- "Finish" needs two taps; "Tap again to finish" goes back to "Finish" after 5 s, so a later pocket touch cannot end the walk.
- **Staleness:** while walking, 5 minutes without an update shows `live.stale`. After 60 s still the app sends a "Resting" update, with a longer limit (until the 30-minute auto-finish), so a cafe stop does not look like a failure.
- The pixel art must also read when the iPhone tints or clears widgets. In the Clear style iOS may put its own glass behind a widget; check on a device that our solid background can stay.
- **Version 1.0 has one small widget, and it has no Walk button.** Medium and Lock Screen widgets, the quest widget, a Walk button on a widget and Shortcuts come in 1.1 (`widget.walk`, `widget.quest.*`, `widget.questProgress` and `intent.startWalk` wait for them).

Strings: `widget.*`, `live.*`, `intent.*`.

## 5. Empty, loading, error, permission-denied and offline states

### Empty

| Where | What you see | Keys | Way forward |
|---|---|---|---|
| Journal, stamps | blank slots | `journal.empty.stamps.*` | walk |
| Journal, stories | one line | `journal.empty.stories` | |
| Journal, walks | one line | `journal.empty.walks` | Walk |
| My places | cold ring of stones | `places.empty.*` | press and hold, or Pin where I am |
| Quest, first day or unknown area | card | `quest.none.*` | walk once |
| Stories in an uncovered city | card | `story.none.*` | plaques and memorials |
| No story close by | line | `story.nearest` | |
| Search, nothing typed | recent searches | `search.recent` | |
| Search, no results | line, pet tilts its head | `search.empty.*` | change words |
| Nearby list | line | `nearby.empty` | |
| Postcard before any walk | card, button off | `postcard.empty.*` | walk once |
| Postcard, everything near home | explorer over clouds | `postcard.tooCloseToHome` | walk further |
| Fix the map, no walks | line | `fix.none` | |

### Loading

No bare spinners. The shape of the result appears first.

| Where | Loading picture | Keys |
|---|---|---|
| App start | saved map tiles under clouds, at once; then detail fades in | |
| Map tiles | cloud where a tile is not ready | `ribbon.mapNotLoaded` |
| Finding you | drifting clouds, pet sniffing | `reveal.waiting`, `walkbar.finding` |
| Prices | blank price tag shapes | `common.loading` |
| Postcard | card outline painting row by row | `postcard.rendering` |
| Backup, restore | progress bar | `backup.working`, `backup.restoring` |

### Errors

| Problem | What you see | Keys | Way out |
|---|---|---|---|
| Map service down | clouds and a ribbon; walking still records | `ribbon.mapError` | retries quietly |
| Weather fails | season's default sky, no message on the map | `credits.weather.unavailable` | retries hourly |
| Saved data cannot open | full card; nothing deleted | `error.data.*` | `common.retry`, restore |
| Purchase fails | line under the button | `shop.failed`, `shop.unavailable` | `common.retry` |
| Restore finds nothing | line | `shop.restore.none` | |
| Backup problems | card | `backup.error.*`, `backup.none` | Files export |
| Postcard fails | line | `postcard.error` | `common.retry` |
| Link does not open | line | `error.link` | |
| Storage full | ribbon | `ribbon.storageFull` | free space |

### Permission denied or limited

| Permission | Effect | Keys | Way back |
|---|---|---|---|
| Location denied, restricted or Services off | S06 mode, Walk hidden | `ribbon.locationOff`, `ribbon.locationRestricted`, `ribbon.servicesOff` | ribbon or the Satchel row |
| Precise off | no clearing | `ribbon.precise` | allow for now, or Settings |
| While Using, but automatic chosen | Walk button works | `auto.denied.*`, `home.auto.needsPermission` | `common.openSettings` |
| Motion denied | only under 15 km/h counts, no automatic | `ribbon.motionOff` | Settings |
| Notifications denied | switches show off | `settings.notifications.denied` | `common.openSettings` |
| Add to Photos denied | share still works to other apps | Apple's own message | Settings |
| iCloud signed out | backup to Files only | `backup.error.icloudOff` | sign in |
| Quests without location | card | `quest.needsLocation` | |

### Offline

| Feature | Offline behaviour |
|---|---|
| First launch | sample, explorer and pet work; your first patch clears, pictures fill in once online |
| Walking and clearing | works fully (`ribbon.offline`) |
| Map drawing | areas seen before draw; others stay cloud until online |
| Search | what is on the phone (`search.scope.offline`) |
| Stories | ship with the app, work |
| Weather | last known for an hour, then season default |
| Store | unavailable, said plainly |
| iCloud backup | waits and sends later; Files export works |

## 6. Motion, sound and haptics

`INTERACTIONS.md` lists every interaction, timing, vibration and sound. The rules the rest of this file relies on:

- **Motion:** buttons and switches swap pixel frames; cards, ribbons and chips use quick springs with little or no bounce; sprites step in whole pixels. Cards slide up from the bottom; small windows rise 4 units; nothing grows out of a marker. The values are the tokens in `INTERACTIONS.md` section 2.
- **One action, one sound:** a card's sound replaces the button's click.
- **Scrolling lists** give press feedback on release, or after 80 ms without movement.
- **Controls never move or hide** while you drag the map.
- **Ambience** never starts just because the app opened.
- **About 60 recordings,** varied in pitch and loudness at play time.
- Haptics play only with the app on screen. `.start` and `.stop` feedback types do nothing on iPhone; do not use them.

## 7. Dark Mode and night

The map follows the sun. The chrome (buttons, cards, drawers) has two skins:

- **Night skin when either** the iPhone is in Dark Mode **or** the map is in night light. "Day and night: Always day" makes the chrome follow only the iPhone setting. The swap never happens while a card is open.

| Part | Day | Night | Contrast of text at night |
|---|---|---|---|
| Floating buttons, chip, stats strip | cream fill, ink text | ink fill, cream text, sand trim | 14.3:1 |
| Walk button | mint fill, ink text | same | 6.6:1 |
| Cards and drawers | cream fill | ink fill, cream text, sand-trim frame | 14.3:1 |
| Inner panels, text fields | white or cream | dark grey-violet (`ink.1`), cream text | 8.7:1 |
| Links | violet | light violet (`violet.hi`) | 5.6:1 |
| Progress bar | orange on sand | orange on `ink.1`, sand-trim border | 5.0:1 |
| Map credit backing | cream | ink, cream text | 14.3:1 |

Apple's permission, purchase, share and keyboard screens follow iOS.

## 8. Accessibility

**VoiceOver on a map.** A hand-drawn map is one picture to iOS unless the app describes it.

- Focus order: area chip, **Walk**, map summary, up to 10 markers nearest first, Back to me if shown, Satchel, map credit. Walk comes before the markers.
- Magic Tap (two-finger double tap) starts a walk; during a walk it opens the finish dialog.
- Map summary: `map.a11y.summary`, plus time and weather words. Each marker: `marker.a11y`.
- Rotors (jump lists): stories, food, local spots, campfires, pins. Map actions: `map.action.*`.
- New ground is announced at most every 30 s. Recording state changes are announced once. Decorative sprites are hidden. Messages do not vanish on a timer.
- The chip, Walk, Satchel and Back to me stop growing before they cover the map, so they support the **Large Content Viewer** (press and hold shows a big version).
- The **Nearby list** does everything the map does and is open to everyone from the Satchel.

```text
+----------------------------------+
| Nearby                      [x]  |
|  You are near Water St in        |
|  Gastown, 31% explored.          |
| [All] Stories Food Spots Pins >  |   <- chips scroll sideways
|  ?  Something hidden             |
|     60 m north                   |
|  F  Maple Street Cafe            |
|     120 m east . visited         |
|  ^  Fire near Water St           |
|     340 m west                   |
| [             Walk             ] |
+----------------------------------+
```

Strings: `nearby.*`, `marker.*`, `state.*`, `map.*`, `a11y.*`, `common.*`.

**Text size.** Dynamic Type to the largest sizes, pixel fonts included (tied to system text styles; 18 pt minimum, Japanese 16). Drawers scroll; side-by-side items stack; grids drop to two columns. "Plain text font" swaps to the system font.

**Reduce Motion** (the iPhone setting, or "Calm map"): view jumps cut with a short fade; clouds stay still and new ground crossfades; traffic, birds, particles off; explorer and pet still step (that is information); replay shows the path at once.

**Color and sight.** Every marker differs by shape and icon, not only color. Palette contrast: ink on cream 14.3:1, ink on mint 6.6:1, ink on gold 10.5:1, focus ring on cream 3.8:1. Weak spots: progress fill on its day track is 1.4:1, so bars have an ink border and a number; cloud against ground is only 1.1 to 2.0:1 by color, so Increase Contrast adds a 2-pixel ink outline round explored ground.

**Hearing, touch, thinking.** No information by sound alone. Targets at least 48 pt. Every hold has a tap alternative. One-thumb reach, mirrored layout for left-handers. One quest, no countdowns, undo where something can be lost.

Test with VoiceOver on a real phone, then declare support in the App Store's accessibility labels.

## 9. Languages and text

- Launch: English (US), English (Canada), Japanese, US Spanish, Brazilian Portuguese, Canadian French with informal *tu* (the last three are the defaults until the owner says otherwise).
- English (Canada) differs: colour, neighbourhood, centre, kilometres. Units default to metric.
- **Room for longer words.** Leave 35% spare width. Creator tabs and Nearby chips scroll sideways; the walk button fills the width left of the Satchel while recording and wraps to two lines. Measured in Jersey 15 (`src_strings/measure_widths.py`): creator tabs at 22 pt need about 460 pt of 361 in French and 400 in Portuguese; "Maintenir pour terminer" is about 240 pt at 27 pt and wraps to two lines (`home_v2_fit.png`). No words drawn inside images.
- **Japanese.** Use DotGothic16 at 16, 21.3 or 32 pt (15 and 17 pt give uneven strokes; check on device). Check line breaks: no line may start with small kana or punctuation; translators set the breaks in big titles (for example `welcome.tagline`). Story limits are in characters (4.8). Never validate or shake a text field while the Japanese keyboard is composing.
- Latin text uses Jersey 15; Japanese screens use DotGothic16 for everything, digits included (section 12).
- Dates, distances, percents and prices are formatted by iOS, then dropped into `{placeholders}`. Keys ending `_one` and `_other` are plural pairs; move them into an Xcode String Catalog.
- Stories and place names are content, not interface strings. Native speakers check every language, including permission texts.

## 10. Privacy and App Review checklist

| Guideline | Asks | How this design meets it |
|---|---|---|
| 1.4.5 | do not push risky use | nothing needs looking at while moving; safety line on first walk |
| 2.4.2 | no heavy battery drain | rest when still, no drawing in background, Save battery; measure before launch |
| 2.5.4 | background use only for its purpose | location runs only for walk recording |
| 3.1.1 | unlocks use in-app purchase | StoreKit, Restore purchases, limit stated on the first screen |
| 4.10 | do not sell built-in features | GPS, widget, backup are free |
| 5.1.1(i) | privacy policy | link in app and on the store page |
| 5.1.1(ii) | consent, can be withdrawn | pause, delete, Settings links; buying never needs data access |
| 5.1.1(iv) | respect a "no" | one-button explainer, S06 mode, dismissible ribbon |
| 5.1.2(i) | never require location, push or tracking | stories readable without location; nothing is rewarded for a permission |
| 5.1.5 | location only where it matters, with consent | asked in context |

Also required: purpose texts for location, motion, Photos and temporary precise location; our privacy manifest; an honest App Privacy label (with no ad or analytics software it may be "Data Not Collected"; check whether the map service's short-lived logs count); Apple Weather mark and legal link; age rating questionnaire; launch screen entry; build with the iOS 26 SDK now and the iOS 27 SDK from April 2027; iPhone Duo screenshots from April 2027. Confirm that a distance-limited free tier is not treated as a "trial" needing Apple's trial item. Get a short legal check on Quebec's privacy law and Japan's rules on sending user data to outside services. Neither was researched.

## 11. Visible map data credit

One string everywhere: `map.attribution`; when City of Vancouver open data is on screen, `map.attribution.city` adds it.

| Place | Credit |
|---|---|
| Every live map, including welcome and fix mode | 11 pt system font, solid backing, bottom left above the home indicator, always visible without tapping; tap opens Credits |
| When live weather is on screen | Apple Weather mark beside it |
| Above a resting card or drawer | the credit moves up with it, never hidden |
| Postcard | `postcard.credit` printed into the image |
| Credits page | `credits.*` |
| Widget and Live Activity | show no map, so no credit |

A library's default "(i)" button alone would not meet OpenStreetMap's rule. If the place list built from OpenStreetMap ships with the app, ask a lawyer what its license requires us to publish.

## 12. Build notes and risks (SwiftUI, iOS 26+)

| Need | Approach |
|---|---|
| Map drawing | one custom view with sharp pixel scaling (SpriteKit or Metal inside SwiftUI); choose after a speed test |
| Drawers and cards | **first prototype Apple's sheets** with an opaque `presentationBackground`, detents and `presentationBackgroundInteraction`; build our own panels if any glass shows. Custom panels must add VoiceOver modal behaviour and the escape gesture |
| Buttons, switches, dialogs | custom styles; standard iOS 26 ones turn glassy, and Apple's opt-out ends with the iOS 27 SDK |
| Location | `CLLocationUpdate.liveUpdates(.fitness)`, `CLBackgroundActivitySession`, `CLServiceSession`, restart on relaunch |
| Automatic wake | significant-location-change and visit monitoring, then motion |
| Vehicle detection | `CMMotionActivityManager` live and from history at walk end, plus speed |
| Heading | Core Location compass, only while standing and on screen |
| Live Activity, widget | ActivityKit, App Intents, WidgetKit |
| Purchases | StoreKit 2, 8 non-consumables |
| Weather | WeatherKit |
| Backup | the player's own iCloud; file export and import |

**Pixel font: Jersey 15, with DotGothic16 for Japanese.** Both are under the SIL Open Font License 1.1, which allows bundling in a paid app; show each license text in Credits.

| Font | Copyright line | File and license in `fonts/` |
|---|---|---|
| Jersey 15 | 2023 The Soft Type Project Authors | `Jersey15-Regular.ttf`, `Jersey15-OFL.txt` |
| DotGothic16 | 2020 The DotGothic16 Project Authors | `DotGothic16-Regular.ttf`, `DotGothic16-OFL.txt` |

- **Why the change.** In Pixelify Sans "fi" joined into a shape like "A", 5 looked like S, and 7 and % looked odd. Turning ligatures off fixed only "fi".
- **Proof.** `font_test.png` compares the candidates. Jersey 15 shows all of those clearly, has no ligatures, and has every character in the English, Spanish, Portuguese and French strings. VT323 still joins "fi"; Jersey 10 has a weaker %; DotGothic16 alone is thin for Latin text; Departure Mono is very wide; Geist Pixel and Fusion Pixel were readable runners-up.
- **Sizes.** Latin: 18 pt minimum, 22 body, 27 titles and main buttons, 36 hero. It is sharpest at 18, 27 and 36 on a 3x iPhone; 22 is very slightly soft. Japanese: 16, 21.3, 32.
- **Limits.** Digits differ in width, so give a changing number a fixed box. Capital I and small l, and zero and capital O, look nearly alike, so never mix them in a code. Not yet tried on a phone.

Art still to order: lantern lit and unlit, signal bars, feet ring, heading wedge, accuracy ring, pet-head edge bubble, pet envelope, boot and paw prints, signpost, squished cloud, half-cleared dither, fan picker tiles, bag with magnifier (with a light outline for the dark button at night), dark card set, highlighted-offer frame, kippah, the atlas drawing style.

Biggest risks, in order: (1) drawing this quality of map for any city on the phone, fast enough; (2) reliable recording with the screen off, and its battery cost; (3) telling vehicles apart without annoying cyclists; (4) the atlas art; (5) neighbourhood shapes, street totals and place lists per city; (6) 30 good stories per city in six languages; (7) the free map service has no uptime promise.

## 13. Version 1.0 cut line

One person builds this. Everything below the line waits.

| 1.0 (launch) | 1.1 (soon after) |
|---|---|
| map with names, clouds, Area atlas | City zoom level, whole-city postcard |
| Walk button and automatic recording | "download my city" for offline and privacy |
| explorer creator, 3 pets, wheelchair, white cane | passers-by, buses, bikes, boats, seaplane |
| 30 stories per launch city, places, search, Nearby, new-neighbourhood signpost | flags when you finish a whole street |
| journal with explorer level, weekly quest, My places | medium, Lock Screen and quest widgets, widget Walk button, Shortcuts |
| postcard (one patch, home left out) | umbrella, scarf and pet raincoat in real weather; snow footprints |
| free 10 km, unlock, 3 sets | Fill a gap |
| backup, restore, delete, Put clouds back | backup password; paths you walk often sprout moss (never in postcards) |
| small widget, Live Activity | memory-pin anniversary glint; seasonal stamp variants; press the postcard stamp yourself |
| day and night, seasons, live weather; cars and birds | campfire sound that pans toward you |
| accessibility as above, six language versions | |

**Later:** Apple Watch, importing old walks, more cities, secrets and monthly events, time-lapse, yearly recap, photos on pins, iPad. Out of scope by decision: ads, accounts, friends, leaderboards, directions, drive mode, inventory, fights.

## 14. Decisions for the owner

Already decided and applied: no ads and no paid advertising; prices parked; three offers with the biggest highlighted; first 10 km free with unlock at any time; driving, trains and buses never count; explorer levels kept for now.

| # | Question | Recommendation, or the default in use |
|---|---|---|
| 1 | Keep explorer levels? | Kept for now (4.9). The thresholds are start values. |
| 2 | Prices, when you set them: Apple has no upgrade price. With today's placeholders, buying the app first and all three sets later costs $8.97 more, though the bundle costs only $3 more. | Price single sets so that buying later does not feel like a trap. |
| 3 | The highlighted biggest offer is also selected when the screen opens. Keep that? | Yes; the button shows its full price and one tap changes it. |
| 4 | You said "about a block cleared per walk". A 48 m radius clears a strip about one block wide, so 1 km opens roughly 10 hectares. Which did you mean? | Keep "one block wide"; else about 25 m. |
| 5 | Stories readable anywhere, stamp needs a visit | Default in use. |
| 6 | With Motion off, only movement under 15 km/h counts, so a bus crawling in traffic could slip through. Accept that, or clear nothing without Motion? | Accept. Trains, buses and ferries also need testing with Motion on. |
| 7 | May the zoomed-out view be a second, simpler art style? | Yes. |
| 8 | Languages | US Spanish, Brazilian Portuguese, Canadian French (*tu*): default in use. |
| 9 | Launch cities, 30 stories each | Vancouver, one US city, Tokyo: default in use. Which US city? |
| 10 | Is the 1.0 cut line right? Automatic recording and all six languages stay in 1.0 because you decided them. | Keep the line as drawn. |
| 11 | North always up? | Yes. |
| 12 | What is the app called? | Still open. |
| 13 | Square pixel frames or rounded pixel pills? | Rounded pills (C), see the pictures. |

## 15. Where the other documents stand

- `INTERACTIONS.md`: checked against this file; no known differences.
- `CHROME.md` and `chrome_compare*.png`: superseded by the `home_v2_*.png` mock-ups.
- The art rulebook (`../art/ART_BIBLE.md`) still names Pixelify Sans and the old sizes (15, 17, 20, 26 pt). Use section 12.
- The non-English strings are drafts for native speakers to check.

## 16. Rejected notes

- **Tilt parallax on the clouds:** not in 1.0. It runs motion sensors all the time, can bother people, and clouds that move in whole pixels would jitter.
- **A "bag plus Search places" pill:** a second wide control would crowd the walk button, which needs that width in French. The bag carries a magnifier and a first-run label instead.
- **Offline city download in 1.0:** moved to 1.1 to keep launch small; the privacy page says what map requests reveal meanwhile.
- **Encrypting the Files backup in 1.0:** 1.1. 1.0 warns before saving.
- **Launching with only one unlock and no sets:** not adopted, since the art for three sets exists and your note asks for the offers. Decision 2 covers the price side.
- **Staging automatic recording or languages:** not cut without you; they were your decisions.
- **Haptics on every zoom movement:** only when a pinch settles, and on entering the atlas.

## 17. Plain-language glossary

| Word | Meaning |
|---|---|
| UX (user experience) | how the app behaves and feels to use |
| Information architecture | the plan of where everything lives |
| Screen inventory | the list of all screens |
| Flow | the steps a person goes through to get something done |
| Wireframe | a rough layout drawing without the real art |
| Chrome | the app's own buttons, panels and frames, as opposed to the map |
| SwiftUI | Apple's toolkit for building app screens |
| Fix (location) | one position reading from the phone |
| Atlas view | the zoomed-out, simplified map |
| Drawer or sheet | a panel that slides up from the bottom |
| Card | a small panel about one thing |
| Chip | a small rounded label you can tap |
| Ribbon | a one-line status message |
| Marker | an icon pinned to a place on the map |
| Sprite | a small pixel-art picture that can animate |
| Dither | a checkerboard pattern that fakes a fade in pixel art |
| Provisional | shown, but not counted until checked |
| Hysteresis | waiting for a clear change before reacting, to stop flicker |
| Touch target | the area that reacts to a tap, often bigger than the picture |
| Freemium, unlock | free to start, one payment to remove the limit |
| Non-consumable | something bought once and kept |
| Decoy effect | adding an offer mainly to make another look better |
| Haptic | a tap or buzz you feel |
| Ligature | two letters a font draws as one joined shape |
| Mock-up | a picture of a screen, made before the app exists |
| Spring | a natural-feeling way of moving on screen |
| Live Activity | a live status on the Lock Screen |
| Dynamic Island | the black area at the top of newer iPhones that can show live status |
| Widget | a small window of the app on the Home Screen |
| VoiceOver | the iPhone's screen reader |
| Magic Tap | a two-finger double tap VoiceOver users use for the main action |
| Large Content Viewer | a big pop-up of a button for people with large text |
| Dynamic Type | the iPhone's text size setting |
| Reduce Motion | the iPhone setting that calms animation |
| Contrast ratio | how different two colors are in brightness; higher reads better |
| Localization | adapting the app to a language and region |
| Composing (IME) | the Japanese keyboard still turning typed sounds into characters |
| String key | the internal name of one piece of screen text |
| Attribution (credit) | the required "who made this data" line |
| Onboarding | the first-time experience |
| GPS drift | the phone thinking it is somewhere slightly wrong |

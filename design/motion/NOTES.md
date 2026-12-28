**Feel:** a warm, bright pixel map that is a map first and only lightly a game (chunky pixel type and art, opened on walks), so motion is short, stepped and small, with its play saved for rare moments.

**Motion idea:** clouds part, and things drop into place in pixel steps. Used for the opening, newly cleared ground, the explorer landing, new markers and the first weekly quest.

Timing tokens (in `app/web/css/app.css`): press 100 ms, small 160 ms, medium 280 ms, large 400 ms, exits 180 ms; `--enter: cubic-bezier(.2,.8,.2,1)`.

| Moment | What happens | Timing | What it's called, and why |
|---|---|---|---|
| Launch | The iPhone launch screen and loading screen are the colour of the cloud veil; clouds then part over the map | 180 ms fade, then 700 ms part | *Launch hand-over*: by day, no colour flash between the phone and the app. After dark the launch screen is still the day colour, then the map turns to night (the night follows the sun, which a launch screen cannot) |
| Slow start | Three dots, only after 0.7 s | stepped | *Delayed loader*: a flash of loader feels slower |
| Welcome card | Title, line, button, link arrive in turn; taps work from the start | 280 ms, up to 130 ms apart | *Stagger*: shows reading order |
| Buttons, rows | Pill buttons sink 3 px in pixel steps; rows dim; icon buttons shrink | 100 ms | *Press feedback*: the tap registered |
| Switch | Knob steps across; light impact | 160 ms | *State change* |
| Cards | Rise in; leave downwards; follow a finger on the title bar | 280 / 180 ms | *Sheet with swipe to dismiss*: things leave the way they came |
| Page inside a card | Slides from the right, back from the left | 280 ms | *Push and pop*: orientation |
| Finding you | Toast with stepping dots | until found | *Indeterminate status* |
| Arrival | Explorer waits for the flight and the clouds, then falls, squashes, settles; light impact on touchdown | 380 ms | *Drop and settle*: "this is you" |
| New marker or pin | Drops 12 art pixels and settles | 320 ms, 40 ms apart | *Drop-in*: new things are noticed, panning stays still |
| New ground (zoom 12 and closer) | Six small clouds hop off and thin away; soft cloud sound; light impact | 600 ms, at most every 1.2 s (sound 9 s, haptic 30 s) | *Signature moment* |
| Pin deleted | A cloud puff where it was (after the existing confirm) | 600 ms | *Exit*: shows what went |
| Story text | Skeleton lines after 250 ms, one slow shine, cross-fade; on failure, words and "Try again" | 1.4 s sweep, 280 ms | *Skeleton*: same place as the text to come |
| Story found | Marker stamp sound, success haptic, the "You were here" stamp lands | 280 ms | *Stamp*: proof that stays |
| Weekly bar | Fills in steps when the menu opens | 400 ms | *Fill*: progress at a glance |
| First weekly quest | Clouds and badges fly out; quest sound; success haptic | 1.2 s, once | *Celebration*: rare, never blocks |
| Postcard | Placeholder and moving pixel bar, then the picture prints top to bottom; on failure, words and "Try again" | 560 ms print | *Indeterminate bar*: the length of the wait is unknown |
| Empty lists | Your pet arrives once beside the words | 400 ms | *Empty state* |
| Locked hat | Tile shakes; the reason appears | 340 ms | *Shake*: points, the words explain |
| Errors | Toast drops and shakes; error haptic | 280 + 340 ms | *Error shake* |
| Risky confirm | Dialog rises; warning haptic | 280 ms | *Warning* |
| No connection | A line slides in from the top and leaves when solved (new strings, six languages) | 280 ms | *Offline banner* |

**Sounds (three, synthesised, wood, paper and bell):** cloud (soft filtered whoosh with a low note), stamp (thud and two marimba notes; story found, pin saved, backup restored), quest (four rising marimba notes and a bell, under 0.6 s). Off switch in Settings; audio session set to "ambient" so the silent switch and other audio are respected.

**Haptics:** light (switch, marker opened, arrival, cleared ground, share), medium (long press), selection (pickers), success, warning, error. Native generators in `AppModel.swift`.

**Changed from your usual:**
- Press is a 3 px pixel sink, not a 0.96 shrink: it is how these pill buttons already move.
- Tap, open, close, print, fire and pin sounds were removed, and ordinary button taps no longer vibrate.
- No logo zoom: there is no logo mark, and the cloud reveal is the app's own opening.
- No onboarding pages, shrinking title or card-grows-into-page: the app has none of the places they belong.
- Delete keeps its confirm dialog instead of Undo (changing it would change how pins work).

**Reduce Motion:** nothing travels, drops, shakes, shines, puffs or bursts. Cards, toasts and pictures fade in 200 ms; messages, haptics and sounds stay; the map engine already stops its own movement.

**Not tested:** the Swift changes have not been compiled, and nothing has run on an iPhone (haptic feel, silent switch, launch screen).

# Interactions, motion, haptics and sound

Design only, for iPhone, iOS 26 or later, SwiftUI. "Mosswalk" is a placeholder name: keep it in one text string.

**This file is the single source for touch, motion, haptics and sound.** `UX_SPEC.md` decides layout, screens and what ships. The two were checked against each other on 2026-12-27. Rows marked (1.1) are not in version 1.0.

**The rule for the whole app: the map does the talking.** At rest the map shows three controls:

- the **area chip** (top centre): face, area name, percent and bar. Tap for the area atlas.
- **Walk** (bottom centre). With automatic recording, a status chip takes its place.
- the **satchel** (bottom right): a bag with a small magnifier on it, so it promises search.

"Back to me" is not a fourth button: it is your pet's head peeking in from the edge, only when the map has been moved away. Ribbons (one-line messages) sit under the chip. The map credit is small required text. Controls never move or hide while you drag. Everything else is something in the world you can touch, or a card that answers something that happened.

Short names in the tables are defined later: motion in section 2, haptics in section 8, sounds in section 9. "fps" means drawn frames a second. "U" is the art rulebook's interface pixel (3 pt).

## 1. Audit: every interaction

Screen and button names follow the wireframes and on-screen text in this folder.

**One action, one sound.** A button that opens or closes a card makes no sound of its own: the card's sound is the sound. A button with its own sound (Walk, a pin, a stamp) plays only that. In scrolling lists and grids, press feedback waits for release, or for 80 ms without movement, so a scroll never clicks.

### 1.0 Everywhere

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Any screen | Any pixel button | Touch, release | `pressIn`, `pressOut`; sliding off cancels | tap on main buttons, none on minor ones | ui.tap (see the rule above) |
| Any card | Open | A tap that calls for it | Slides up, `card`; a marker that opened it hops once and stays visible above | none of its own | card.open |
| Any card | Close, x or swipe down | Tap, swipe | `exit`, or `cardFlick` if flicked | none | card.close |
| Any switch | Switch | Tap | Pixel knob moves in 2 frames | on / off | ui.toggle |
| Any choice row or chips | Segment, tab, filter chip | Tap | Marker glides, `snap`; a row too wide for the screen scrolls sideways | tick | ui.tick |
| Any text field | Keyboard | Tap, drag down | Apple keyboard; drag to dismiss; the main button stays above it | none | none |
| Any confirm window | Destructive yes | Tap | Our pixel window; `exit` | thunk | data.erase |
| Any confirm window | Cancel or keep | Tap | `exit` | none | card.close |
| Map | A ribbon that only informs | Swipe up | Leaves, `exit` | none | none |

### 1.1 First open

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Launch | System launch image | App opens | Still image of fog. No logo animation | none | none |
| Launch | Map loading | Tiles not drawn yet | Fog is the placeholder; streets appear with `dissolve` | none | none |
| Launch, returning | Explorer and pet | App opens | Straight to the map; both stand up (2 frames). No sound on launch | none | none |
| Welcome | Entrance, first launch only | Screen first shown | Map, then title card, then button, 40 ms apart, rising 4U | none | fog.first, soft |
| Welcome | Sample walk | Screen shown | Loop: explorer and dog clear a street, a "?" turns into "!", and a real story card peeks up for 3 s | none | none |
| Welcome | Free-distance line | Screen shown | Plain text under the button (see 1.9). No animation | none | none |
| Welcome | Make your explorer / Restore a backup | Tap | Pressed frame; screen change `smooth` | tap | ui.tap |
| Your explorer | Tabs: face, hair, hats, clothes, extras | Tap | Marker glides, `snap`; the row scrolls sideways when words do not fit | tick | ui.tick |
| Your explorer | Style tiles | Tap | Look swaps instantly; 1 px hop for 1 frame | tick | creator.ratchet (note follows tile position) |
| Your explorer | Colour swatches | Tap | Swatch sinks 1U; recolour is instant | tick | ui.tick |
| Your explorer | Surprise me | Tap | 6 quick looks, 100 ms each, then rests | thunk at rest | creator.shuffle |
| Your explorer | Name field | Typing | Empty is fine (the default name is used). Over the limit, the counter turns rose. Never checked while the Japanese keyboard still shows underlined text | none | none |
| Your explorer | Next: your pet | Tap | Explorer waves; screen leaves `smooth`. Name too long: 3 stepped shakes of 1U and a line saying why, instead | tap / nope | creator.done / ui.nope |
| Who walks with you | Pet tile or coat | Tap | That pet hops (3 frames). Dog, cat and raccoon are all free, so nothing can be locked | pet | pet.voice |
| Who walks with you | Show me my street | Tap | Pet trots to the explorer (4 frames) | thunk | creator.done |
| Show the map where you are | Continue | Tap | Pressed frame, then Apple's dialog | tap | ui.tap |
| No location | Look around / Turn location on | Tap | Card leaves `exit`; fog stays | tap | card.close |
| No location | Find your city | Tap, then a city | City list card slides up; choosing one cloud-wipes there | tap, settle | card.open, camp.whoosh |
| Reveal | Looking for you | Waiting for a fix | Clouds drift; pet sniffs | none | none |
| Reveal | First parting | Fix arrives | First fog parting (11.1), then one "?" glints a short walk away and the pet turns to it | see 11.1 | fog.first |
| Reveal | Start looking | Tap | Card leaves `exit` | tap | card.close |

### 1.2 Map at rest and area atlas

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Map | Map | Drag | Follows the finger exactly; glides on after release | none | none |
| Map | City edge | Drag past it | Stretches, returns `smooth` | none | none |
| Map | Zoom | Pinch | Follows fingers; settles to the nearest clean step, `smooth` | tick when it settles on a new step | none |
| Map | Zoom | Double tap (in), two-finger tap (out) | One clean step around the touch, `smooth` | tick | none |
| Map | Zoom, one thumb | Double tap, hold, drag up or down | Follows the thumb; settles as a pinch does. Same direction as Apple Maps (check on a phone) | tick | none |
| Map | Rotation | Two-finger twist | Nothing. North stays up | none | none |
| Map | Zoom buttons (with VoiceOver or Switch Control) | Tap | One step, `smooth` | tick | ui.tap |
| Map | Street and building names | Always on | Which names at which zoom is for the UX spec. Placed only when the map comes to rest, so they never jitter; fade in `fadeFast`; never time out | none | none |
| Map | Building | Tap | Its name appears, `fadeFast`, until the next touch | none | none |
| Map | Area chip | Tap | Change to the area atlas (below) | tap | camp.whoosh |
| Map | Area chip bar | Percent changes | Fills in steps to the true share of **that area**, at least 1U once above zero, nothing at zero. No street total for this area: new distance in words, no bar | none | none |
| Atlas | Arrive | Pinch out past the last step | Dithers across to the zoomed-out drawing, 3 steps | notch | camp.whoosh |
| Atlas | An area | Tap | Cloud wipe down into it | tick | camp.whoosh |
| Atlas | Way back | Pinch to zoom in, or the pet's head | Cloud wipe home | locked on arrival | cam.home |
| Map | Pet's head ("Back to me") | Map moved away; tap | Peeks in from the edge toward you (4.3). Tap: glide `smooth`, or cloud wipe if over 2 screens away | locked on arrival | cam.home |
| Map | Satchel button | Tap | Satchel slides up, `card` | tap | card.open |
| Map | Your explorer | Tap | Waves (4 frames at 8 fps) while the Wardrobe slides up | pet | hero.hey |
| Map | Pet | Tap | Hops (3 frames), one heart (at most one each 2 s) | pet | pet.voice |
| Map | Pet carrying an envelope | Tap | Envelope opens (2 frames); the waiting recap slides up | settle | card.open |
| Map | Fogged ground | Tap | Clouds squish aside under the finger and spring back (3 frames). Nothing clears. The first time, a ribbon: "Walk here to clear it" | squish | fog.tap |
| Map | Map and weather credit | Tap | Opens the legal page | none | none |
| Map | Time of day | Clock | 30-minute colour ramp, updated once a minute; windows light one by one | none | Ambience crossfades over 2 s, if playing |
| Map | Weather and season | Data or date changes | Particles build over 2 s; new season art appears behind a cloud wipe on next open, if nothing bigger is waiting (section 12) | none | Ambience crossfades over 2 s, if playing |
| Map | New area | First time you walk across its edge | A small wooden signpost rises with the name (3 frames) and leaves after 50 m. Its stamp waits for the recap | settle | none |

### 1.3 Walking, running, cycling

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Map | Walk | Tap | Sinks 1U, widens, says "Finding you" (section 5). Skipped when the fix is already good | tap | ui.tap |
| Map | Walk | First good fix | Lantern lights; label becomes "Hold to finish"; ribbon "Safe to pocket" | done | walk.start (instead of ui.tap when the fix is instant) |
| Map | Walk, location not yet allowed or "Allow Once" ran out | Tap | Apple's dialog | tap | ui.tap |
| Map | Walk, precise location off | Tap | Apple's one-time precise request. If refused, an explain card with a link to Settings; nothing starts | tap | card.open |
| Map | Walk, location denied, restricted or switched off | State | Walk is hidden. A plain, swipeable ribbon offers the way back; the satchel keeps a "Turn location on" row | none | none |
| Walking | Explorer and pet | Position update | Smoothed movement (section 4); walk 8 fps, run and cycle 12 fps | none | none |
| Walking | Camera | Follows | Moves with the explorer (section 3); any drag releases it | none | none |
| Walking | Fog | Enough new ground | Fog parting (11.1) | puff, tapering (section 8) | fog.puff |
| Walking | Fog, phone not yet sure you are on foot or bike | New ground | Shows half-cleared (50% dither). Firms up into a normal parting once sure; closes again if it was a ride | none | none |
| Walking | New-distance number | After a parting | Counts up in steps, 400 ms at most | none | none |
| Walking | Trail | Walking | Small boot and paw prints every 8 m, even on old streets; the oldest fade | none | none |
| Walking | Standing still | 3 s, 20 s, 60 s, 2 min | Idle frames; explorer and pet sit; "Resting" (lantern shows zz); pet sleeps | none | none |
| Walking | Vehicle speed | Phone senses a ride | Explorer sits, pet sleeps; lantern shows a bus; ribbon once per trip | none | none |
| Walking | Weak signal | Poor accuracy | Signal-bars bubble, dashed accuracy ring, ribbon | none | none |
| Walking | Ribbons that stop clearing while recording (location off, precise off, storage full, recording stopped) | Problem appears | Ribbon rises `snap`, stays until fixed; lantern shows "!" | caution | ui.caution |
| Walking | Ribbons that only inform (offline, map not loaded, motion off, low power, resumed) | State appears | Ribbon rises `snap` | none | none |
| Walking | Hold to finish | Touch and hold | `hold` fill in 8 steps; lifting early drains it | tap on touch, tick every 2nd step, done when full | walk.hold rising ticks, then walk.stop |
| Walking | Tap to finish (setting, VoiceOver, Magic Tap) | Tap | "Finish this walk?" window rises. With the setting on, the button reads "Finish" | tap | card.open |
| Walking | Walk ends by itself | 30 min still | Button returns to Walk; the pet picks up an envelope | none | none |

### 1.4 Finishing, recap and "Here is where you went"

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Recap, first three walks | Card | Walk finished | Tall card slides up, `card`; rows 40 ms apart, 4 at most | none | recap.done |
| Recap, from the fourth walk | Low card: new distance and finds | Walk finished | Slides up low. Swipe up for the rest, down to close | none | recap.done |
| Recap | Very short walk | Walk finished | Small card, no celebration | none | card.open |
| Recap | Done (main button, pinned to the bottom) / Make a postcard (second) | Tap | Card leaves `exit`; the postcard slides up if chosen | tap | card.close / card.open |
| Recap | Fix the map | Tap | Card leaves; edit mode | tap | card.close |
| Recap | A find in the list | Tap | Cloud wipe to it, its card opens | settle | camp.whoosh |
| Recap | Explorer level up | Level reached | One plain row, "You reached level 4"; the number steps up and the bar refills in steps | none (the recap has its own) | quest.step |
| Recap | "Record walks automatically" offer | 2nd walk, and once more on the 10th if ignored. Never again (Settings has it) | A quiet row, no animation | on | ui.toggle |
| Automatic | Turning it on | Switch | Explain sheet, Apple's Always dialog, then a pre-set "Alerts if recording stops" switch and Apple's notification dialog | on | ui.toggle |
| Map | Replay of a finished walk | First open after it ended with the phone away | Fog parts along the route (11.1) | up to 3 puff, then trail | fog.puff |
| Map | Glance during a walk | App comes to the screen | No replay. New ground fades in (`dissolve`); the camera stays on you | none | none |
| Map | Tap to skip | Any touch | Jumps to the finished state at once | none | none |
| Automatic | Status chip | Waiting, recording, paused, needs permission | Its own lantern and words for each (section 5) | none | none |
| Automatic | Status chip | Tap | Auto sheet slides up, `card` | tap | card.open |
| Auto sheet | Pause until tomorrow / Resume | Tap | Chip icon swaps (2 frames) | off / on | ui.toggle |
| Auto sheet | Start a walk now / Turn off automatic | Tap | Sheet leaves; chip becomes "Finding you" or Walk | tap | walk.start / ui.toggle |

### 1.5 Stories, places, search, nearby

Marker states and their single discovery moment are in section 7.

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Map | Any marker | Always | 1 px bob, 1.2 s, stepped. A hidden "?" also glints (2 frames every 4 s) | none | none |
| Map | Hidden "?" | Tap | Ribbon: "Something is hidden up ahead" | none | fog.tap |
| Map | Story marker or "A story is nearby" ribbon | Tap | Card slides up; map glides so the marker stays above it | settle | card.open |
| Story card | Card | Drag | Follows finger; settles half or full, `cardFlick` | settle at rest | none |
| Story card | "Found in person" stamp | First open after visiting | Stamp drops in 2 frames | thunk | stamp |
| Story card | Read the story | Tap | Same card steps up to full height for the whole text; swipe down returns | tick | none |
| Story card | View source / Keep walking | Tap | Browser; or card leaves `exit` | none | none / card.close |
| Story card | Something wrong? | Send | Label becomes a check (2 frames) | done | ui.done |
| Place card | Address and opening hours (when OpenStreetMap has them), Copy address | Tap | Label becomes a check | tick | ui.tick |
| Place card | Save as pin | Tap | Pin drops onto the place (3 frames); label becomes "Saved" | thunk | pin.drop |
| Place card | Report a problem | Send | Label becomes a check | done | ui.done |
| Search | Empty field | Opens | Recent searches listed, with Clear | none | none |
| Search | Field and x | Type, clear | Results swap with no animation | none | none |
| Search | A result | Tap | Sheet leaves; cloud wipe to it; place card slides up | tap | camp.whoosh |
| Search | Nothing found | No match | Pet tilts its head (2 frames) | none | none |
| Nearby list | Filter chips (scroll sideways) and rows | Tap | Marker glides; row opens its card | tick | ui.tick / card.open |
| Nearby list | Walk | Tap | As the map Walk button | tap | ui.tap |
| Map | No stories in this city yet | Nothing within reach | Pet sniffs about (4 frames) now and then | none | none |

### 1.6 Satchel, weekly quest, journal

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Satchel | Search, This week, My places, Journal, Postcard, Wardrobe, Unlock, Settings | Tap | Next card slides over it, `card` | tap | card.open |
| Satchel | Nearby (for everyone, not only VoiceOver) / My city | Tap | Nearby list slides up / satchel leaves and the atlas dithers in | tap | card.open / camp.whoosh |
| Satchel | Campfire picture | Tap | Satchel leaves; jump (11.3) | tap | camp.whoosh |
| Map | Quest progress | Passes a quarter (25, 50, 75%) | One pip fills; flag waves once if on screen. Waits 1.5 s after any fog puff | tick | quest.step |
| Map | Quest flag | Tap | Quest card slides up | settle | card.open |
| Recap | Quest done | Recap of the finishing walk | Celebration on the recap card (11.4) | cheer | quest.fanfare |
| Atlas | An area reaches 100% | Recap, then the first atlas view after it, once per area | Its clouds burst outward in 6 steps; area name banner | cheer | quest.fanfare |
| Quest | Swap quest (once a week) | Tap | Old card flips out, new in, 4 stepped frames | thunk | creator.shuffle |
| Quest | Tell me on Mondays | Switch | Knob moves; Apple's dialog if first time | on / off | ui.toggle |
| Map | New week | First open from Monday | New flag drops in (3 frames). The old quest just leaves; no "missed" message | none | none |
| Journal | Tabs: stamps, stories, walks | Tap | Marker glides, `snap` | tick | ui.tick |
| Journal | Level and counts | Opens | Bar fills in 8 steps, once per visit | none | none |
| Journal | Stamp or story | Tap | Card slides up | settle | card.open |
| Journal | Empty stamp | Tap | Wiggles 1 px for 2 frames | none | fog.tap |
| Journal, walks | A walk | Tap | Walk detail page: small map, date, distance, new streets; Show on map, Fix the map, Delete this walk | tick | card.open |
| Walk detail | Show on map | Tap | Cloud wipe; that route's ground outlines in violet | tap | camp.whoosh |
| Walk detail | Delete this walk | Confirm | Clouds return over its ground, `dissolve` backwards | thunk | data.erase |

### 1.7 Campfires and pins

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Map | New campfire | First time on screen, standing still | Fire catches (11.3), once ever | kindle | camp.kindle |
| Map | Campfire | Always | Burns, 4 frames at 8 fps; glow shows through cloud | none | camp.crackle when zoomed close and ambience is on; louder and panned as it nears the screen centre |
| Map | Campfire | Tap (always the same) | Its card slides up: Jump here (if not centred), Rename, Keep out of postcards, Put out | settle | card.open |
| Campfire card, atlas | Jump here | Tap | Jump there (11.3) | tap, settle | camp.whoosh |
| My places, satchel | A fire | Tap | Jump there (11.3) | tap, settle | camp.whoosh |
| Campfire card | Rename | Save | Keyboard, then name `fadeFast` | tick | ui.tick |
| Campfire card | Put out | Tap (no confirm) | Flame shrinks (3 frames), smoke (4 frames); ribbon with **Undo** | settle | camp.out |
| Map | Drop a pin (the only thing press and hold does) | Hold empty ground 0.45 s | The pin grows **above** the finger (3 frames) under the words "Keep holding", then lands where you pressed. Lifting or moving cancels | thunk on commit | pin.drop |
| New pin | Home, cafe, memory | Tap | Chosen chip swaps onto the pin | tick | ui.tick |
| New pin | Save (always above the keyboard, Japanese suggestion bar included) | Tap | Card leaves; pin hops once | thunk | pin.drop |
| New pin | x or swipe down | Tap | The pin lifts and vanishes. If you typed something, "Discard this pin?" first | none | card.close |
| My places | Pin where I am | Tap | As dropping a pin | thunk | pin.drop |
| My places | A row | Tap | Cloud wipe to it; pin card slides up | tap | camp.whoosh |
| Map | Existing pin | Tap | Card slides up | settle | card.open |
| Pin card | Delete | Confirm | Pin lifts and vanishes (3 frames) | thunk | pin.lift |

### 1.8 Postcard

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Postcard | Postcard | Opens | Prints and stamps (11.5) | thunk on stamp | share.print, stamp |
| Postcard (1.1) | This area / Whole city | Tap | Picture reprints in 4 strips | tick | share.print |
| Postcard | Hide private places (on at start), turning **off** | Switch | **Asks first** ("Show your home area?"). Only "Show it" moves the knob and redraws the picture, `dissolve` | off | ui.toggle |
| Postcard | Hide private places, turning on | Switch | Redraws with private ground left out, `dissolve`, no question | on | ui.toggle |
| Postcard | Show area name (off at start) | Switch | Caption strip appears or goes, `fadeFast` | on / off | ui.toggle |
| Postcard | Share picture | Tap | Apple's share sheet (saving is in there). No "Shared!" after: we cannot know | tap | ui.tap |

### 1.9 Wardrobe, free distance and sets (no ads anywhere)

Owner decisions: **no ads of any kind and no paid advertising**; **prices are parked**, so every price here is a placeholder (first 10 km of new streets free, then $6.99; with 1 set $8.99; with all 3 sets $9.99; one set later $2.99). Real prices always come from Apple's store.

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Wardrobe | Tabs: explorer, pet, sets | Tap | Marker glides | tick | ui.tick |
| Wardrobe | Item (set items are marked before you tap) | Tap | Tried on; explorer turns once | tick | ui.tick |
| Wardrobe | Keep this look, or closing, with a set item on | Tap | Set item comes off (2 frames) and one line says so: "{item} comes with the {set} set, so it was not kept." Never silent, never a sales card | tick | ui.tick |
| Wardrobe | Keep this look | Tap | Explorer waves | thunk | creator.done |
| Sets | An offer | Tap | Selection moves, `snap`; explorer tries it on | tick | ui.tick |
| Unlock | The biggest offer: highlighted, and selected at first | Screen shown | A still, brighter frame and the tag "Everything included". No pulse, shine, timer, sound or vibration | none | none |
| Sets | Buy (price from Apple's store) | Tap | Same-width label becomes 3 stepped dots; Apple's payment sheet | tap | ui.tap |
| Sets | Purchase confirmed | Store verifies it | New items on the explorer, 4-frame sparkle | done (drop if Apple's sheet already buzzes) | shop.thanks |
| Sets | Owned | Screen shown | Check mark instead of a price | none | none |
| Sets | Cancelled | Person cancels | Button returns. Nothing else | none | none |
| Sets | Waiting for approval | Family approval needed | Small clock and one line | none | none |
| Sets | Failed or store unreachable | Error | Plain line under the button | nope | ui.nope |
| Sets | Restore purchases | Result | Dots, then check or "none found" | done if found, else none | ui.done |
| Satchel, recap | Free distance left | Opens | A plain number, e.g. "6.2 km of free streets left". Never on the map | none | none |
| Walking | Free distance used up | Crossing the limit | No pop-up. Ribbon once per walk: "Free distance used. Walks are still saved." The trail goes on; clouds stay closed | none | none |
| Recap, after the limit | Saved walk | Walk finished | "1.2 km saved under the clouds", a quiet Unlock button; Done stays the main one | none | recap.done |
| Map | After unlocking | Purchase confirmed, card closed | Every saved walk opens in one replay (11.1, catch-up), tap to skip | up to 3 puff, then trail | fog.first |

Bundles show only before the first purchase. Afterwards, only the sets you do not own: Apple's store has no upgrade price for one-time buys, so a bundle would charge twice.

The unlock screen is drawn once, in `UX_SPEC.md` 4.13: three offers, the biggest highlighted, one "Unlock for {price}" button, restore, and the free distance left. Cars, trains, buses and ferries never use up the free distance.

### 1.10 Fix the map, settings, privacy, backup

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Fix the map | How you get there | Recap, or a walk in the journal. Not press and hold | Edit mode slides in, `smooth` | tap | card.open |
| Fix the map | Cancel (always visible, top) | Tap | Leaves; asks first if anything changed | none | card.close |
| Fix the map | Put clouds back | Paint with one finger; two fingers move the map | Fog dithers on under the finger | tick, 8 a second at most | fix.brush, 4 a second at most |
| Fix the map (1.1) | Fill a gap | Tap start, tap end | Two markers drop; gap clears with `dissolve` | thunk | fog.puff |
| Fix the map (1.1) | Points too far apart | Second tap | Second marker shakes | nope | ui.nope |
| Fix the map | Undo / Done | Tap | Stroke dithers back / tools leave `exit` | tap / done | ui.tap / ui.done |
| Settings | Walk button or Automatic | Tap | Marker moves; explain sheet for Automatic | tick | ui.tick |
| Settings | Ambient sound: While walking (start), Always, Off | Tap | Marker moves | tick | ui.tick |
| Settings | Left-handed layout | Switch | Satchel moves to the bottom left; Walk fills the space to its right | on / off | ui.toggle |
| Settings | Other switches and choices | Tap | Frame swap | on / off, or tick | ui.toggle |
| Settings | Rate the app | Tap | Apple's page | none | none |
| Notifications | Each switch | Switch | Knob moves; Apple's dialog the first time one is turned on. If notifications are off in iOS, a line with a Settings link | on / off | ui.toggle |
| Privacy | Pause all recording | Switch | Lantern and chip change | on / off | ui.toggle |
| Privacy | Delete history, delete pins, bring all clouds back | Confirm | Clouds roll back where relevant | thunk | data.erase |
| Privacy | **Delete everything** | **Hold 1.5 s** (VoiceOver and Switch Control: a confirm window) | Fill in 8 steps; lifting drains it | tick each 2nd step, thunk when full | walk.hold, data.erase |
| Backup | Back up now / Save a copy to Files | Finished or failed | Dots, then check or message | done / nope | ui.done / ui.nope |
| Backup | Restore: combine or replace | Confirm, finish | Bar fills in steps | done / nope | ui.done / ui.nope |
| Recap | Apple rating prompt | Third saved walk or first quest, after the card closes | Apple's | none | none |

### 1.11 Outside the app

| Screen | Element | Trigger | Motion | Haptic | Sound |
|---|---|---|---|---|---|
| Lock Screen | "A story is nearby" notice | Automatic recording, phone away | Apple's banner | Apple's standard | notify.found |
| Lock Screen | "Recording stopped" or "Location setting changed" | Problem | Apple's banner | Apple's standard | Apple's default |
| Lock Screen | "Walk saved", "A new week" | If switched on | Listed silently | none | none |
| Live Activity | Appears | Walk tapped | Apple's | none of ours | none |
| Live Activity | Finding you, Walking, Resting, Vehicle, stale | Quiet update | Pet picture swaps pose; numbers change | none | none |
| Live Activity | Story nearby | Alerting update | Expands; marker picture slides in | Apple's standard | notify.found |
| Live Activity | Finish, then "Tap again to finish" | Two taps within 5 s, else it goes back to "Finish" | Button label changes; then "Walk saved" | none of ours | none |
| Widget | Body | Tap | Opens the app on the map | none of ours | none |
| Widget (1.1) | Walk | Tap | Opens the app and starts a walk ("Finding you" first) | tap once open | ui.tap |

## 2. Motion tokens

One shared list. Screens use these names, never their own numbers.

| Token | SwiftUI value | Use |
|---|---|---|
| `pressIn` | no animation: swap to the pressed frame on touch-down | every pixel button |
| `pressOut` | `.easeOut(duration: 0.08)` | button release |
| `snap` | `.spring(duration: 0.25, bounce: 0.1)` | chips, ribbons, tab marker, Walk button widening |
| `smooth` | `.spring(duration: 0.35, bounce: 0)` | camera glides, zoom settle, screen changes |
| `card` | `.spring(duration: 0.40, bounce: 0)` | cards sliding up |
| `cardFlick` | `.spring(duration: 0.40, bounce: 0.15)` | only after a finger flick |
| `fadeFast` | `.easeOut(duration: 0.12)` | messages, labels |
| `exit` | `.easeOut(duration: 0.18)` | anything leaving (quicker than arriving) |
| `xfade` | `.easeInOut(duration: 0.20)` | stands in for movement under Reduce Motion |
| `clock` | one shared 24 fps beat | looping sprites; each changes frame at its own rate from the art rulebook (1 to 12 fps), and all those rates fit into 24 |
| `step10` | 100 ms per step, timed from when the effect starts | one-off effects |
| `dissolve` | dither 75%, 50%, 0%: 3 steps of 100 ms | new ground appearing |
| `wipe` | 220 ms close, 60 ms covered, 220 ms open, drawn at 24 fps | long map jumps |
| `hold` | 0.8 s, button fills in 8 steps of 100 ms | finishing a walk without accidents |

Rules:

- **Nothing locks.** A touch during any animation takes over or skips to the end. No chains of timed delays that block input; multi-step moments are one timeline that can be cancelled.
- **Pixel art is never scaled or rotated by animation.** No `scaleEffect` or `rotationEffect` on sprites or pixel windows: it makes uneven pixels. The press style is "face down 1U", not the usual shrink. The Walk button widens by redrawing its frame at the new width, not by stretching it.
- Cards slide up from the bottom and leave the same way. Small windows (confirm, tips) rise 4U while fading in. Nothing "grows" out of a marker.
- No SF Symbol effects or blurred rolling numbers inside pixel windows. Icons swap frames; numbers count in steps.
- Stagger only on first open and the recap: 40 ms apart, 4 items at most.
- **Try Apple's sheet first** for cards and drawers: an opaque pixel background (`presentationBackground`), fixed heights (`presentationDetents`) and a live map behind (`presentationBackgroundInteraction`). It brings dragging, VoiceOver behaviour and keyboard handling for free. Draw our own panel if, on a phone, the sheet shows any frosted glass (never mixed with pixel art) or its shape fights the pixel art.
- Set `CADisableMinimumFrameDurationOnPhone` to YES so finger-driven motion can run at 120 Hz on ProMotion phones.

## 3. Stepped pixel frames or springs

**In one line: the world steps, your finger and the interface glide.**

| Thing | How it moves |
|---|---|
| Character, pet, passers-by, cars, buses, boats, seaplane, birds | Drawn frames; positions snap to whole map pixels |
| Fog dissolve and drift, weather, particles, confetti, campfire, smoke, trees, water, windows, marker bob | Drawn frames |
| Map while dragging or pinching | 1:1 with the finger, whole screen pixels, no animation |
| Map after release, zoom settle, back to me | Spring (`smooth`); after a throw, it slows naturally |
| Cards, ribbons, chips, tab marker | Springs; position rounded to whole screen pixels |
| Buttons and switches | Frame swaps |
| Lock Screen and system dialogs | Apple's own timing |

Why:

1. A spring passes through in-between positions and wobbles very slightly at the end. On a sprite that reads as shimmer.
2. Pixel art is drawn frame by frame. Blending between frames makes mush; stepping keeps it crisp and gives the cozy game feel.
3. A dragged map that steps at 8 fps would feel broken. Anything under a finger must be continuous.

**The one tricky case, the camera that follows you.** Plan: camera and walker move together, one whole map pixel at a time, as old handheld games do. At walking pace that is about 1.4 small steps a second at normal zoom. If it looks jerky on a real phone, keep the walker fixed on screen and slide the ground by screen pixels instead.

**"No overshoot" or a little bounce?** The interface does not overshoot (bounce 0 to 0.1, more only after a flick). The pixel world may hop and squash, because those are drawn frames of 1 to 2 px, not spring physics.

## 4. You on the map

### 4.1 Moving without twitching

GPS wanders even when you stand still. These rules change only the drawing; what clears is decided by the accepted location fixes (UX spec). Numbers are first guesses to tune.

- **Still zone:** when idle, ignore moves smaller than the reported accuracy (at least 5 m, at most 15 m). Leave idle only after two fixes in a row outside it, or when the motion sensor says you are walking.
- **Steady pace:** glide at one speed from fix to fix, about one fix behind. A jump over 60 m is not run across: a small cloud puff, then you are there.
- **Facing:** turn only when the new direction has differed by more than 60 degrees for 2 s, so the sprite never flickers on a diagonal.
- **Idle and sit:** idle frames after 3 s in the still zone; sit after 20 s.
- The pet and camera follow this smoothed path, never the raw one.

### 4.2 Where am I, which way am I facing

- A 1 px paper-white ring under your feet, always, so a red hat does not vanish into a red roof.
- A small pixel wedge on the ground shows where the phone points. Hidden when the compass is unsure.
- Standing still, the explorer turns to face that way (4 directions). No compass button needed.
- Weak signal: a dashed ring the size of the uncertainty, plus a signal-bars bubble. ("?" is only for hidden things.)

### 4.3 The pet's head: "Back to me"

- Appears when you have moved the map and your explorer is outside the middle half of the screen.
- Your pet's head in a 48 pt pixel bubble, at the screen edge nearest you, with a small pointer. It slides along the edge as you pan and stays clear of the chip, buttons, ribbons and credit.
- The first three times it carries the words "Back to me". VoiceOver always calls it that.

### 4.4 The pet as a living compass

Stand still for 3 s and the pet turns toward the nearest hidden "?" (within 300 m) and sniffs. While you walk, the sniffing quickens as you get closer. No arrow, no route, no sound.

## 5. The Walk button and recording status

One design everywhere: a button with a **lantern**, plus a small stats strip under the area chip while recording. The lantern is the recording signal. The explorer's pose is mood, never status.

```text
Ready          Finding you       Recording         Holding           Resting
+----------+   +-------------+   +-------------+   +-------------+   +-------------+
| [ ] Walk |   | [~] Finding |   | [*] Hold to |   |#[*] Keep####|   | [z] Hold to |
+----------+   |     you     |   |     finish  |   |#####holding |   |     finish  |
               +-------------+   +-------------+   +-------------+   +-------------+
 [ ] unlit      [~] flickers      [*] lit           # fills, 8 steps  [z] lit, with zz

Stats strip while recording, under the chip:  [street] 420 m  [boot] 1.2 km  [glass] 14 min
```

| State | Lantern | Words | How it changes |
|---|---|---|---|
| Ready | unlit | Walk | centred pill |
| Finding you | flickers, 2 fps | "Finding you", "Hold to cancel" | pet sniffs. Holding cancels (VoiceOver: a tap); nothing is saved |
| Recording | lit | Hold to finish | fills the width left of the satchel; words may take two lines |
| Holding | lit | Keep holding | 8-step fill |
| Resting (60 s still) | lit, zz | strip says "Resting" | nothing to do; it picks up by itself |
| Vehicle | lit, small bus | ribbon | clouds stay |
| Weak signal | lit | ribbon, signal-bars bubble | recovers by itself |
| Needs attention | "!" | ribbon says what | tap the ribbon to fix |

- **First good fix** (30 m or better): lantern lights, walk.start, a "done" tap and "Safe to pocket". Until then, do not say it is safe.
- No fix after 10 s: ribbon "Still looking. Open sky helps." If there is still no fix after 2 minutes with the phone away, the Live Activity says "Open to check recording".
- Stats have icons, and time reads "14 min", never "14:05". VoiceOver reads them as one sentence.
- Automatic mode uses the same lanterns on its chip: unlit with a small A "Auto is on"; lit "Auto: recording"; pause bars "Auto paused"; "!" "Auto needs permission".
- VoiceOver speaks each change, and the button's value is "Recording", "Finding you" or "Resting".

## 6. Touch

### 6.1 Targets and stacked things

Sprites can be small (at normal zoom a marker is 32 x 40 pt and the pet 32 x 32 pt; half that zoomed out), so every touchable thing has an invisible target of at least 48 x 48 pt.

| Under the finger | What happens |
|---|---|
| One thing | It opens |
| Only explorer and pet | The nearer one wins; a tie goes to the pet, so the Wardrobe does not open by accident |
| Two or more things (at home: explorer, pet, Home pin, campfire) | A small **fan picker**: each thing as a 48 pt tile with icon and name, in an arc above the finger. Order: story, food or spot, quest, campfire, pin, pet, explorer. Tap outside to close. Haptic tick |
| More than 5 things | Zoom in one step instead |
| Anything, while a card is open | The first tap only closes the card |

- Markers react at once. Double-tap zoom and drag zoom work only on ground with nothing to tap.
- Press and hold on empty ground drops a pin. It does nothing else.

### 6.2 Things that cannot be taken back

| Action | Guard |
|---|---|
| Finish a walk | Hold 0.8 s (or a confirm window) |
| Show home on a postcard | Asks first |
| Delete a walk, pins, history; bring all clouds back | Confirm window |
| Delete everything | Hold 1.5 s |
| Put out a campfire | Undo |
| Finish from the Lock Screen | Second tap within 5 s |

## 7. Markers: one table of states

Each marker has **one** discovery moment, once ever. Ground clears 48 m around you (40 m cycling), so discovery is tied to the clouds parting, not to a second, smaller circle.

| Kind | Hidden, under cloud | Discovery: the clouds part over it | Visit | After that |
|---|---|---|---|---|
| Story | mist "?" with a gold glint | "?" flips to gold "!"; full moment (11.2) | Within 30 m: a silent tick appears on the marker. The stamp drops when its card is first open | Tap opens the card. No more cues |
| Food, and ordinary local spots (from OpenStreetMap) | "?" | Silent flip with a 3 px rise | You stop there (within 30 m, 2 min): tick and stamp, listed in the recap. Passing does nothing | Nothing |
| Local picks (spots chosen by hand) | "?" | Silent flip | First time within 30 m: spot.found, settle, stamp | Nothing |
| Quest flag | never hidden | none | Within 30 m: quest done, announced in the recap | Nothing |
| Pins, campfires | never hidden | none | none | none |

- Only the 3 nearest hidden things show a "?". When one is found, the next fades in silently about 2 s later.
- **Find cues are rationed:** at most one a minute. Several at once become one vibration, one sound and "3 things found". A story outranks a pick.
- Cycling or in a vehicle: no ribbon and no cue; the recap lists finds.
- Without location: everything shows its real icon and can be read; no discovery and no stamps.

## 8. Haptic vocabulary

A haptic is a vibration you feel. Each is named by what it means; screens ask for the meaning, and one shared helper picks the pattern.

| Name | Means | Pattern |
|---|---|---|
| tap | You pressed a main button | `.sensoryFeedback(.press(.button))` |
| tick | A value changed | `.selection` |
| on / off | A switch flipped | `.selection(.on)` / `.selection(.off)` |
| settle | Something came to rest | `.impact(flexibility: .soft, intensity: 0.6)` |
| puff | Fog opened | `.impact(flexibility: .soft, intensity: 0.4)` |
| street | A street you had never opened | `.impact(flexibility: .soft, intensity: 0.7)` |
| squish | You poked a cloud | `.impact(flexibility: .soft, intensity: 0.3)` |
| pet | Your companion noticed you | `.impact(flexibility: .soft, intensity: 0.55)` |
| thunk | You placed or put on something | `.impact(weight: .medium, intensity: 0.8)` |
| notch | You crossed into the atlas | `.impact(flexibility: .rigid, intensity: 0.7)` |
| locked | The map is back on you | `.alignment` |
| trail | That was your walk | `.pathComplete` |
| done | It worked | `.success` |
| caution | Something needs you | `.warning` |
| nope | That did not work | `.error` |
| found | You discovered something | Core Haptics, below |
| kindle | A campfire caught | Core Haptics, below |
| cheer | A quest or a whole area is complete | Core Haptics, below |

Core Haptics is Apple's tool for designing your own vibration. It is used for three rare moments only. Save each as an AHAP file. Intensity (strength) and sharpness (dull thud to crisp click) run from 0 to 1.

| Pattern | Events: time in s, type, intensity, sharpness | If it cannot play |
|---|---|---|
| found | 0.00 transient 0.45, 0.35. 0.10 transient 0.80, 0.65 | `.impact(weight: .medium)` |
| kindle | 0.00 continuous 0.45 s, sharpness 0.10, intensity swells 0.2 to 0.6 by 0.25 s then fades. Crackles: 0.14 transient 0.30, 0.85; 0.23 transient 0.22, 0.90; 0.34 transient 0.28, 0.85 | `.impact(flexibility: .soft)` |
| cheer | 0.00 transient 0.50, 0.40. 0.12 transient 0.65, 0.50. 0.24 transient 1.00, 0.60. 0.30 continuous 0.35 s, 0.35, 0.20, fading | `.success` |

Rules:

- No haptics while dragging, pinching or scrolling, or for idle life and GPS updates. One tick when zoom settles on a new step.
- One haptic per moment, on the same frame as its picture and sound.
- **Walking feedback tapers.** Fog parts about every 17 s on new ground, roughly 40 times a kilometre. Only the first 5 partings of a walk vibrate; later ones are sound only. A new street name gets "street", at most once a minute. Quest pips tick at quarters only, never on the same beat as a puff.
- A button's picture and haptic fire on touch-down (in scrolling lists, on release); the action happens on release; sliding off cancels.
- Haptics play only while the app is on screen.
- The "Haptics" switch turns off all of them, including Core Haptics (it is not confirmed that Core Haptics follows the iPhone's own setting).
- Never the only signal: every haptic has something visible.

## 9. Sound

**One sound world:** wood, paper, felt, small bells and soft air, with a light handheld-game colour. Warm, short, never arcade-shrill. No voices or words, so nothing needs translating. All tuned sounds share one scale (D major pentatonic), so overlapping sounds never clash. Opposite actions sound like mirror images (open rises, close falls).

**About 60 recordings, not hundreds.** Each sound has 1 to 4 files; the app makes 8 to 12 versions of the frequent ones at play time by changing pitch, level and start point (the (Not Boring) method).

| Sound | What you hear | Files | Changed at play time | Peak dBFS |
|---|---|---|---|---|
| ui.tap | Wooden tok | 3 | pitch ±50 cents, level | -14 |
| ui.tick | Tiny click | 2 | pitch ±50, level | -18 |
| ui.toggle | Click up, click down | 2 | ±30 | -16 |
| ui.done, ui.nope, ui.caution | Two-note rise; soft bonk; low double knock | 3 | level | -12 |
| creator.ratchet | One marimba note | 1 | pitched up the scale by tile | -14 |
| creator.shuffle, creator.done | Card riffle; little flourish | 2 | ±30 | -12 |
| card.open, card.close | Paper slide up, down | 4 | ±60, level | -16 |
| walk.start, walk.stop | Two boot steps, rising; falling pair | 2 | level | -10 |
| walk.hold | A tick | 1 | climbs the scale with each step | -16 |
| cam.home | Soft "there you are" plink | 1 | level | -14 |
| fog.puff | Cottony "fwuh" | 3 | scale step (below), level, start point | -18 |
| fog.tap, fog.first | Muffled pat; long airy opening | 2 | ±100 | -20, -10 |
| recap.done | Gentle three notes | 1 | none | -10 |
| story.found | Two marimba notes | 2 | level | -8 |
| spot.found | Glass bell | 2 | ±20 | -12 |
| stamp | Rubber stamp on paper | 2 | ±60 | -12 |
| quest.step, quest.fanfare | Flag flutter; 1.2 s fanfare | 2 | ±60 / none | -14, -8 |
| camp.kindle, camp.whoosh (out, in), camp.out | Match and whoomp; air; hiss | 4 | ±80 | -10 |
| pin.drop, pin.lift | Soft thock; mirror pop | 3 | ±60 | -12 |
| pet.voice | One voice per species (mew, boof, chirp...) | 6 | ±150 | -14 |
| hero.hey | Cheerful two-note hum | 1 | ±30 | -14 |
| share.print | Little printer ticks | 1 | ±30 | -16 |
| shop.thanks | Warm sparkle | 1 | none | -10 |
| fix.brush, data.erase | Soft brush; low whump | 2 | ±100 | -24, -12 |
| notify.found | 1.2 s story chime for alerts | 1 | none (baked in) | -8 |
| Loops: camp.crackle, birds by day, crickets by night, rain, snow hush, lapping water | Ambience, 40 s each | 6 | crossfade 2 s | -28 to -32 |

Levels are starting points to balance by ear on a phone speaker.

**You can hear that you are discovering.** Each parting on new ground plays fog.puff one step higher up the scale, to one octave, and holds there. After 60 s on old ground or standing still it starts again from the bottom.

**Keeping repeats fresh:** shuffle through every version before any repeats, never the same one twice in a row; touch sounds start at once; at night effects play 3 dB softer; at most 4 sounds at once, rewards win over taps. A cent is a hundredth of the step between two piano keys.

**Ambience never starts on launch.** By default it plays only while a walk is recording and the app is on screen, so opening the app in a quiet room or on a train is silent.

**Silent mode, music and other people's audio.** Use the `.ambient` audio category, set before the first sound.

| Situation | What happens |
|---|---|
| iPhone on silent, or screen locked | All app sound off. Vibration follows the phone's settings and our switch |
| Music or podcast playing | It keeps playing. Our ambience turns off (`secondaryAudioShouldBeSilencedHint`); effects drop 6 dB |
| VoiceOver on | Ambience off; effects 6 dB softer |
| Phone call or interruption | Stop; ambience returns only if nothing else is playing |
| Headphones pulled out | Ambience stops, so it does not burst from the speaker |

The app never changes the phone's volume. There is no "play even when silent" option. Settings has separate switches for sound effects and ambience.

Build: `AVAudioEngine` with a few player nodes; pitch through `AVAudioUnitVarispeed`; short effects as uncompressed CAF; pause the engine after 10 s of silence.

## 10. Idle life on the map

Frames are how often the picture changes. Position is how often a moving thing steps to a new spot. Under cloud nothing moves: exploring is the reward. **Above** the cloud the city stays alive (birds cross, cloud shadows slide, campfire glow bleeds through) without revealing anything hidden.

| Thing | Frames | Movement and cap | When | Battery saver |
|---|---|---|---|---|
| Your explorer | idle 2 at 2 fps | Sits after 20 s still | Always | Same |
| Pet | idle 2 at 3 fps; sleep 2 at 1 fps | Sits after 20 s still, sleeps after 2 min; sniffs toward "?" (4.4) | Always | No sniffing |
| At your campfire | sit, sleep | Still for 5 s within 20 m: explorer sits by the fire, pet curls up | Your own fires | Same |
| Water sparkle | 1 fps | One 2x1 glint per 40x40 px | Always | Off |
| Trees | 2 at 1.5 fps | Crown shifts 1 px, each tree out of step | Always | Still |
| Fog | still texture | Drifts 2 px a second | Always | Still |
| Cloud shadows | still | 6 px a second | Overcast | Off |
| Cars | 1 | 18 to 26 px a second, 12 at most, positions at 24 fps | Day and dusk; fewer at night | Off |
| Birds | 2 at 6 fps | 3 to 5, every 20 to 40 s | Daytime | Off |
| Steam and chimney smoke | 4 at 4 fps | 4 puffs at most; chimneys in autumn, winter, evenings | Always | Still |
| Lit windows | swap | Light one every 200 ms at dusk, go dark the same way at dawn | Dusk, night, dawn | All at once |
| Campfires | 4 at 8 fps | Night light pool is two flat discs | Always | 2 fps |
| Marker bob | 1 px, 1.2 s | All markers on screen | Always | Still |
| Rain, snow, leaves | stepped at 24 fps | Rain 120, snow 90, leaves or petals 30 at most | Live weather and season | Off; colour tint only |
| Later (section 15): bus, bikes, boats, seaplane, passers-by | 1 to 8 fps | As the art rulebook says | Day | Off |

Cap: 25 animated sprites on screen (particles counted separately). When over, drop birds first, then cars.

**Power states**

| State | When | What runs |
|---|---|---|
| Full | App on screen, normal | Everything above |
| Saver | Low Power Mode, phone running hot, or map untouched for 2 min and not walking | Beat drops to 8 fps (run and cycle play at 8); compass turning off; the "Battery saver" column |
| Still | Phone very hot | One still picture, redrawn only on change |
| Off | Screen locked or app not on screen | No drawing, sound or vibration. Only location and fog bookkeeping |

Battery rules: draw ground and buildings once and reuse them; redraw only the moving layer; never stop the screen from auto-locking. Starting targets to measure on the oldest supported iPhone, not measured facts: recording with screen off under 4% battery an hour; walking with the screen on under 12% an hour; a day of automatic recording with one hour of walking under 8% in total; idle map under 10% of one processor core. Automatic recording is woken by iOS significant-location and visit events, then confirmed by the motion sensor (to be proven on a phone).

## 11. Signature moments

### 11.1 Fog parting

**Live** (app on screen). Fires when at least 24 m of new ground has opened and 6 s have passed since the last one.

| Time | You see | You feel and hear |
|---|---|---|
| 0 ms | New ground at 75% dither | puff (first 5 of a walk; skipped if a new street name or a story follows), fog.puff |
| 100, 200 ms | 50%, then clear | |
| 200 to 500 ms | Edge clouds roll outward 2 px in 3 steps | |
| 200 to 800 ms | 4 to 8 small mist squares drift off and vanish | |
| 300 ms | New street name appears (in Japan, where most streets have none, the block or neighbourhood name); a marker underneath flips | street, if the name is new, in place of puff |

**Catch-up** (only for a walk that has **ended**, first opened afterwards). The camera holds still on the stretch with the most new ground. The fog is as it was before the walk. Walker and pet dash along the route (run frames), fog opening behind them, under the words "Here is where you went" and "Tap to skip": 1.2 to 3 s the first three times, about 1 s after that. Up to 5 puff sounds and 3 puff haptics, then trail and the recap card. Once per walk. It never delays a card you asked for by tapping a notification.

**During** a walk there is no replay: the camera stays on you and the new ground simply fades in.

**First ever**, on the person's own street: fog covers everything; three rings open at 200, 500 and 800 ms (16, 32, 48 m), each with a puff haptic while fog.first plays across them; the explorer drops in (3 frames, settle); the pet pops out and calls at 1100 ms; one "?" glints a short walk away and the pet turns to it; the "There you are" card with "Start looking" rises at 1400 ms. No sales screen or extra question comes before this.

### 11.2 Story discovery

While hidden, a story is a mist "?" with a gold glint. It becomes itself when the clouds part over it. Once per story.

| Time | You see | You feel and hear |
|---|---|---|
| 0 ms | "?" flips to a gold "!" and jumps 3 px (4-frame sparkle) | found (in place of puff), story.found |
| 125 ms | Pet turns to face it and sits | pet.voice, soft |
| 250 ms | Ribbon rises: "A story is nearby". It stays until touched or 100 m past | |
| On tap | Card slides up; map shifts so the marker stays in view | settle, card.open |
| Card at rest, only if you have been within 30 m | "Found in person" stamp drops onto it, first time only | thunk, stamp |

The card never opens by itself: nobody should be made to read while crossing a street. The text appears all at once (no typewriter effect). The stamp also lands in the journal. While cycling there is no ribbon; the story waits for the recap. Nothing expires.

### 11.3 Campfire

**Lighting.** No pop-up over the map; the walk recap has one line, "A campfire lit near (street, or neighbourhood)". The next time the spot is on screen and you are standing still: a wisp of smoke (4 frames), the flame grows through 3 sizes, kindle, camp.kindle. Once ever. It has a neutral name until the person renames it. What counts as a visit is in the UX spec.

**Jumping** (Jump here, or a fire in the list or satchel):

| Time | You see | You feel and hear |
|---|---|---|
| 0 ms | Flame flares (2 frames) | tap, camp.whoosh |
| 0 to 220 ms | Pixel clouds close from the edges | |
| 220 to 280 ms | Covered; the map moves | |
| 280 to 500 ms | Clouds open on the new place | camp.whoosh (second file) |
| 500 ms | "Looking at (place)" ribbon; the pet's head peeks in, pointing home | settle |

A cloud wipe, not a long camera flight: pixel art cannot zoom smoothly, it hides map loading, and it reuses the fog the person already knows. The jump moves the view only. Your character stays where you really are and no fog clears.

### 11.4 Weekly quest done

Shown on the recap card when the walk ends, never over the map while you move. The reward is a journal stamp. An area reaching 100% uses the same pattern and fanfare. The first finished quest also adds the line `quest.crown`.

| Time | You see | You feel and hear |
|---|---|---|
| 0 ms | Pixel banner "Quest done" slides down over the recap card, `smooth`; flag waves | cheer starts, quest.fanfare |
| 0 to 1200 ms | Up to 40 square confetti around the banner, `step10`, palette colours | |
| 240 ms | The stamp lands in the banner, on the third beat of the vibration | stamp |
| 250 ms | Explorer waves twice; pet hops | pet.voice |
| 600 ms | "A stamp for your journal." | |

Tap the banner to close it at any point; the stamp is kept. No streaks, no countdown, no "you missed last week".

### 11.5 Share postcard

| Time | You see | You feel and hear |
|---|---|---|
| 0 ms | Postcard window slides up, `card` | card.open |
| 150 to 950 ms | The map prints top to bottom in 8 strips (`step10`), in today's season and time | share.print |
| 1000 ms | A stamp with percent explored lands on the corner by itself. Pressing it down yourself is (1.1) | thunk, stamp |

"Share picture" is there and tappable from the start. Pins, campfires, your position, walk lines and prints are never drawn. Home is kept out as the UX spec sets out; a single round hole in the middle of your walks is not safe. The map credit is printed on the picture, which is drawn fresh, never a stretched screenshot.

## 12. When several things happen at once

One launch can bring a replay, a recap, a level, a finished quest, a full area, a new week, a season change, a new campfire and a tapped notification. **At most one big moment per opening** (a replay with its recap counts as one; anything with a custom vibration or a cloud wipe is big).

| Order | What | If something higher is showing |
|---|---|---|
| 1 | What you tapped: a story notification, widget, Live Activity, or a purchase you just made | n/a |
| 2 | A problem that stops recording | Ribbon, always shown |
| 3 | A walk you have not seen: replay, then recap. Inside it only the biggest celebration plays (full area, then quest, then level); the others are plain rows | The pet holds an envelope |
| 4 | A new campfire catching | A wisp of smoke until you next stand near it on screen |
| 5 | New week, new season, new neighbourhood | Flag, season art and signpost simply appear, silently |

Nothing is lost by waiting, and nothing big ever opens over the map during a walk.

## 13. Discovery while the phone is in a pocket

Vibrations from the app play only while it is on screen ([Apple](https://developer.apple.com/documentation/applepencil/playing-haptic-feedback-in-your-app)). With the phone away, only Apple's notification or Live Activity can tap you, and Apple chooses the vibration. A Live Activity is the live card on the Lock Screen and in the Dynamic Island (the black pill at the top of newer iPhones).

| Situation | What happens |
|---|---|
| App on screen | In-app moment (11.2) |
| Walk tapped, phone away | Live Activity is already running. With "Story nearby" on, a story sends one alerting update. No separate notification |
| Automatic recording, phone away | A local notification. The app cannot start a Live Activity by itself from the background (that needs a server, which we do not have) |
| Live Activities off | A local notification instead |
| "Story nearby" alerts off | No alert; the Live Activity updates quietly. A glinting marker on opening |
| Cycling or vehicle | Never alert for a story. Finds wait for the recap |

**What may tap you:** a story within reach (only after the person says yes), and a recording problem, so a walk is not silently lost. "Walk saved" and "A new week" are optional and silent (`.passive`). Food, spots, fog and campfires never notify.

**Limit for stories:** one alert per walk, three a day at most, 10 minutes apart, never twice for the same story; no "come back" reminders. Story and problem notices use the `.active` level. Never time-sensitive or critical.

**When to ask:** Apple's notification dialog appears only when the person turns a switch on. "Story nearby" is offered once, on the first recap that holds a story. "Alerts if recording stops" is offered when turning on automatic recording.

**Words:** "A story is nearby. Something to read when you stop." The story's name stays off the Lock Screen, because a place name tells onlookers where you are. Home and pin names never appear. Tapping opens the map at the marker with its card. Nothing expires.

**Live Activity layout**

| Part | Shows |
|---|---|
| Small (island) | Pet head and distance |
| Expanded | Head, "Walking", time, new distance, Finish |
| Lock Screen | The same on an opaque cream card, 14 pt margins |
| Standing still 60 s | A "Resting" update is sent **before** updates stop, so a cafe stop does not look like a failure |
| Walking, no update for 5 min | "Open to check recording". A resting card is not marked stale until the walk would have ended itself (30 min) |
| After finishing | "Walk saved" for 15 minutes |

Sprites change pose only when the data updates: Apple allows no looping animation there (changes last 2 s at most, none on the Always-On display). It runs up to 8 hours. Distances follow the person's units (feet and miles in the US; metres in Canada and Japan).

## 14. Calm, spoken, translated, dark

### 14.1 Reduce Motion

An iPhone setting for people who feel unwell or distracted with movement. Here it means calmer, not dead: colour changes and fades stay.

| Normal | With Reduce Motion |
|---|---|
| Cards slide, chips move | `xfade` in place |
| Map glides and cloud wipes | Instant move under `xfade` |
| Catch-up replay | No replay. New ground fades in with a violet outline until the card closes |
| Welcome sample walk | A still picture |
| First-ever rings | Circle fades in once |
| Live fog parting | Fades in; no rolling edge, no mist squares |
| Clouds squish under a finger | A brief lighter patch |
| Traffic, birds, weather, cloud drift, tree sway, smoke | Off or still; weather shows as a colour tint |
| Character and pet | Still step and turn (that is information); no hops, waves or sniffing loop |
| Marker bob, "?" glint | Still; the glint is a steady dot |
| Confetti, sparkle, hearts | None; the banner and reward fade in |
| Name-field shake | Rose-coloured outline and message |
| Fire growing, signpost, envelope | Appear in place |
| Live Activity changes | No transitions |

The app's own "Calm map" switch does the same for the map only. Haptics and sound stay on (they have their own switches). Hold fills still fill, because the fill is information.

### 14.2 VoiceOver, hands and eyes

- **Order:** area chip, **Walk** (or status chip), map summary, up to 10 markers nearest first, Back to me, satchel, credit. Walk comes before the markers.
- **Magic Tap** (two-finger double tap) starts a walk; while recording it opens "Finish this walk?".
- Every marker is labelled with type, name, state, distance and direction. Discoveries and quest results are spoken. Rotors (VoiceOver's jump lists) cover stories, food, local spots, campfires and pins, nearest first. Press and hold, pinch and campfire jump have custom actions. Each stacked thing is its own item, so the fan picker is never needed.
- Without location, distances and directions are measured from the middle of the map, and the words say so.
- The **Nearby** list is in the satchel for everyone and does what the map does.
- Buttons and tabs that stop growing with text size show Apple's large preview on a long press (Large Content Viewer).
- **Colour and contrast:** marker type is told by shape as well as colour; Increase Contrast adds a second outline. Nothing flashes.

### 14.3 Languages and screen shapes

- French, Spanish and Portuguese run long. Creator tabs and filter chips scroll sideways; the recording button fills the width left of the satchel and may wrap to two lines; cards grow and scroll; ribbons wrap to two lines.
- Area chip: the area name is cut with an ellipsis on one line, the percent never. Campfire names get two lines, then an ellipsis.
- Japanese input: never check, shake or trim a field while the keyboard still shows underlined text.
- Design for portrait, but hard-code no sizes: iOS 27 can resize iPhone apps and iPhone Duo unfolds. On a wide screen, cards dock as a panel about 360 pt wide on one side, the map keeps you in the open part, and nothing sits on the hinge.

### 14.4 Night and Dark Mode

The dark control set (style D in `home_v2_night.png`; colours in `UX_SPEC.md` section 7) covers buttons **and** cards, drawers and ribbons: ink fill, paper text, sand trim, mint main button. It is used when the map is in night light **or** the iPhone is in Dark Mode. The swap never happens while a card is open.

## 15. What can wait

A version 1.0 cut line for the items in this file. Decided features (automatic recording, the languages, character and pet, weather) are not up for staging here.

| In 1.0 | Can move to 1.1 |
|---|---|
| Everything in sections 1 to 9 and 11 to 14 except rows marked (1.1) | Bus, bikes, boats, seaplane, passers-by; Fill a gap; whole-city view and postcard; a Walk button on a widget |
| Explorer, pet, cars, birds, trees, water, windows, fire, weather | Weather outfits: umbrella, scarf, pet shaking dry, prints in snow |
| Fan picker, lantern states, pet's head, envelope, trail | Panning campfire crackle; pressing your own postcard stamp (auto-stamp in 1.0) |
| 60 sound files, 3 custom vibrations | Slight tilt drift of the cloud texture only (never the cleared edge); off with Reduce Motion |
| | Moss and flowers on streets you walk often; a quiet glint on a memory pin's anniversary; flags on a street you have finished |

## 16. For you to decide, what was matched, and what to test

### Choices for you

Already decided: no ads and no paid advertising; the biggest unlock offer is highlighted, honestly; explorer levels stay for now; no frosted glass with pixel art.

| Choice | Recommendation, used in this file |
|---|---|
| Without Motion access, can fast stretches count? | No: above about 15 km/h clears nothing. With Motion on, the sensor's "in a vehicle" signal is the main test, with speed as backup |
| Campfires rarely light in Walk mode | Count where a walk starts and ends as visits |
| Back to me as your pet's head? | Yes: one button fewer, more life |
| A little bounce? | Calm interface, hopping characters |
| Ambient sound? | Only while walking |
| Should the map rotate? | No, north stays up: rotating breaks pixel art |
| Finish a walk by holding, or one tap? | Hold, with a "tap instead" setting |
| Story alerts with the phone away? | Ask once; off unless you say yes |
| A Live Activity during walks? | Yes |
| Animated logo splash (in your motion standard)? | Skip for now: no logo yet, and the fog is a nicer loading screen |

### Still to match outside these files

- Art: the list is in `UX_SPEC.md` section 12.
- Art rulebook: it names Pixelify Sans (now Jersey 15) and an 8 fps clock while asking for 12 fps run and cycle, so this file uses a 24 fps beat.
- Your motion standard: buttons sink one pixel instead of shrinking; fog replaces shimmering placeholders; icons swap frames instead of using Apple's symbol effects; numbers count in steps.

### Test on a real iPhone before building further

Follow-camera stepping; the still zone against real GPS wander; strength of puff, street and tap; time to first fix after tapping Walk; Core Haptics with system haptics off; whether a Live Activity alert vibrates, and what it does on silent; battery over a one-hour walk; that press and hold does not fight map dragging; that the fan picker appears at the right moments; that automatic recording wakes reliably; and Jersey 15 at 18 and 22 pt outdoors.

## Glossary

| Word | Plain meaning |
|---|---|
| Alerting update | A change to the Lock Screen card that also calls your attention |
| Ambient (audio) | Background sound; also Apple's setting that respects silent mode and your music |
| Bounce | How far a spring goes past its target before settling |
| Card, sheet | A panel that slides up over the map; "sheet" is Apple's ready-made one |
| Chip, ribbon | A small floating label or button; a thin message strip |
| Cloud wipe | Clouds cover the screen, the map moves, clouds open |
| Core Haptics | Apple's tool for designing custom vibrations (saved as AHAP files) |
| dB, dBFS | Loudness steps; dBFS counts down from the loudest a file can hold |
| Dither | A checkerboard of pixels that fakes a soft fade |
| Fan picker | Small tiles that spread out so you can choose between things in one spot |
| Fix | One reading of where the phone is |
| fps, frame | Pictures per second; one of those pictures |
| Haptic | A vibration that means something |
| Hz | Times per second; a 120 Hz screen redraws 120 times a second |
| Live Activity | A live card on the Lock Screen for something in progress |
| Magic Tap | A VoiceOver shortcut: tap twice with two fingers |
| Map pixel | One square of the drawn map, about one metre |
| Pentatonic, scale step | A five-note scale whose notes always sound good together; one note of it |
| Pip | A small dot that fills to show progress |
| pt (point) | The iPhone's unit of size on screen |
| Reduce Motion | iPhone setting that calms movement |
| Spring | Motion that behaves like a weight on a spring: quick, natural, interruptible |
| Sprite | A small pixel drawing such as the character or a car |
| Stagger, stepped | Items appearing one just after another; moving in distinct frames, like a flip book |
| Still zone | A small circle where GPS wander is ignored |
| Token | A named setting reused everywhere, so changes happen in one place |
| VoiceOver | The iPhone's screen reader |
| Widget | A small panel for the app on the Home or Lock Screen |

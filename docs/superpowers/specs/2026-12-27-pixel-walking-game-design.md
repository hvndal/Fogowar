# Pixel walking game: design (draft for review)

Working title: Fogowar. Look and feel: the "Pixel town walker" prototype (`design/rpg.src.html`), expanded.

The full current design is in `design/v2/`. Where it differs from this note, it is newer.

## Why
Make exploring your own city on foot feel like a cozy RPG. The main hook is uncovering new streets.

## Decisions (from the owner)
- **Map:** the real city as a 2D pixel-art world, the whole city, not just downtown. No 3D. Not a navigation app.
- **Map first:** keep it a live map, not a screen of buttons. Movement and life belong on the map.
- **Movement:** walking, running and cycling clear fog. Driving does not. No drive mode.
- **Fog:** soft cloud fog with the map faintly visible. One walk uncovers about a block.
- **Tracking:** the player chooses (press Walk, or record automatically), with privacy respected.
- **Character:** deep creator (faces, hair, outfits) and a pet that follows, both at launch.
- **To find:** true local stories, and food and local spots.
- **Goals:** a weekly quest.
- **My places:** private pins for home, café and memories.
- **Campfires (fast travel):** the places visited most become campfires automatically. Tapping one jumps the map there. Worked out on the phone only; the player can rename or remove them.
- **Social:** solo only. No accounts.
- **Sharing:** a picture of the explored map.
- **World:** day and night, seasons, live weather.
- **Money:** no ads of any kind, and no budget for paid advertising. Free download, one-time unlock, cosmetic bundles. See "Pricing" below.
- **Platform:** iPhone only.

## Proposed by Claude, not yet confirmed
- Walks, pins and progress stay on the phone.
- Fog never returns.
- Stories are gathered from open sources before release, fact-checked, credited, and shipped inside the app.
- Food and local spots come from OpenStreetMap data, also shipped or downloaded with the map.
- Weather uses Apple WeatherKit (500,000 calls a month included with the developer membership; Apple attribution required). It is the one live weather service in the app.
- Activity type (walk, bike, drive) comes from the phone's motion data.

## Approaches considered
- **Look:** 3D voxel record, fogged glass, 1930s film, candy vector map, 2D pixel RPG. Chosen: 2D pixel RPG.
- **Map drawing:** pre-rendered city images (looks as tested, but storage and hosting grow with every city) or drawing on the phone from free vector tiles (works anywhere, untested). Proposed: draw on the phone, pending a speed test.

## Open
- Name.
- Which cities get hand-written stories first.

## Biggest risk
Drawing this quality of pixel map on the phone for any city. Test this before anything else. Places without building heights will look plainer.

## Non-goals
Navigation, driving, action points, boss fights, habit tracking, inventory, accounts, leaderboards.

## For the next session (owner's note, 2026-12-27: do not start until asked)
- **Scope then:** design of the app only, not the build. The owner plans to start next month and will give more instructions.
- **How:** run it in Ultracode (the owner turns it on or asks for it).
- **Tools wanted:** Figma, Lottie animations, micro-interactions, sounds, full UI and UX.
- **Markets:** Canada, the US and Japan first.
- **Languages:** English, Japanese, Spanish, Portuguese and French only for now. Localize per region, so US English and Canadian English are separate.
- **To ask:** which Spanish, Portuguese and French regions; the app name.

## Design plan (not started)
1. Settle the name, the language regions and the art style guide.
2. Map out every screen and the path between them: first open, character and pet, map, walk, story, quest, campfires, recap picture, Pro and item sets, settings and privacy.
3. Design the screens in Figma as a shared set of pixel components, with room for longer translated text and Japanese fonts.
4. Design motion (Lottie or pixel sprite sheets, whichever suits each moment), sounds and vibration.
5. Write the text per language region and have native speakers check it.
6. Build a clickable prototype and test it with a few people.

## Skills to consider next session (from the owner's screenshots; nothing installed or checked yet)
Use only if relevant. Stars and licences are as shown in the screenshots. Before installing any, find the real source, read its instructions and confirm the licence.

| Skill | Shown as best for | Stars | Licence | Fit for this app |
|---|---|---|---|---|
| emilkowalski/skills | Taste, gestures, choreography (web and Expo) | 68.6k | MIT | Likely: motion taste |
| LottieFiles motion design | Timing, easing, Lottie | 5.2k | MIT | Likely |
| ShipSwift | Ready SwiftUI animated components | 3.3k | MIT | Likely at build time |
| (#4, name cut off: "rossark-mo...") | Not visible | | | Ask the owner |
| genjutsu | Planning look and motion before building | 1.1k | Non-standard, check | Maybe |
| swiftui-microinteractions | One-off SwiftUI effects | 142 | MIT | Likely at build time |
| web-animation-skills | Websites and page transitions | 155 | MIT | Only for a landing page |
| detail.design skill | Small finishing details | 70 | None stated | Ideas only unless licensed |
| rive-animator | Art that reacts to touch | 5 | MIT | Maybe: pet and character |
| skeleton-loading | Loading screens | 0 | MIT | Maybe |

## Growth and launch ideas (from the owner's private Drive folder, read 2026-12-27)
Docs: iOS ASO Playbook & Gap Tracker; iOS App & Game Growth/Ads/Monetization Playbook; Indie App Growth & ASO Playbook (100+ X posts, which its author marks as unverified anecdotes, and which has a section on a fog map app); Per-App ASO & Launch Audit Template. Figures in them are not re-checked. Read the originals before relying on any.

**Affects the design**
- Paywall and every screen localized; re-research search keywords per country instead of translating.
- No account. Fast first win: show the fog clearing on the player's own street.
- Shareable outputs: map picture card (chosen), later a yearly recap.
- Ask for a rating right after a win (first fog reveal, quest done). One doc says never during onboarding, another suggests asking there; follow "after a real win".
- Manual "Rate the app" button in Settings.
- Home-screen widget and a Live Activity during a walk (not yet decided).
- Screenshot 1 shows the result (a partly cleared city with a big percentage); large headlines; real app UI.
- A monthly seasonal in-app event; custom skins fit this.
- Submit an App Store featuring nomination well before launch.

**For launch, not design**
- Title and subtitle as plain search phrases; use extra indexed locales.
- Custom product pages and short video clips, all free. No paid ads.
- Review keyword ranks every 3 to 4 weeks.

**Conflicts to settle with the owner**
- One doc assumes a $3.99 lifetime unlock; the owner chose about $6 to $7 with bundles (see Pricing).
- The docs favour 20+ store languages; the owner chose English, Japanese, Spanish, Portuguese and French for now. The store listing could cover more languages than the app without changing that, if the owner wants.
- Settled: no ads, so no ad tracking.
- Age-rating questionnaire and other store deadlines in the docs need checking at launch time.

## Pricing (owner's update, 2026-12-27)
**Parked: the owner will set prices later.** Treat the numbers below as placeholders in designs. **Firm: no ads of any kind.** This replaces every earlier mention of ads or reward ads, here and in other notes.

Owner: about $6 to $7 buys just the base app, bundles go on top, sold the way a cinema prices popcorn, perhaps with a demo first. Confirmed by the owner: a 10 km demo, a $6.99 app, and buying at any time.

| Offer | US price | What you get |
|---|---|---|
| Demo | $0 | Everything in the base app for the first 10 km of new streets |
| The app | $6.99 | The base app, whole world, no limit |
| App + 1 set | $8.99 | Base app plus one themed set (the middle option) |
| App + 3 sets (highlighted) | $9.99 | Base app plus the 3 launch sets |
| One set later | $2.99 | For people who already have the app |

- Free to download, so a demo is possible. A 7-day demo is the alternative; Apple then requires a free "7-day Trial" purchase item and clear terms up front (App Review Guideline 3.1.1).
- "Unlock" is available from the first day, not only when the demo ends. Show the distance left quietly.
- Only new streets cleared on foot or by bike count toward the 10 km. Driving, trains and buses must not (needs testing on real phones).
- Say the demo limit on the first screens.
- When the demo ends: the cleared map stays visible, new walks are still saved on the phone, and they all appear on unlock.
- The middle option sits close to the top price so the top looks like the better deal (the "decoy effect"). Check the sales split after launch.
- No countdowns, fake "was" prices or pop-ups over the map. Keep the earlier regional discounts.

# Pixel walking game: design (draft for review)

Working title: Fogowar. Look and feel: the "Pixel town walker" prototype (`design/rpg.src.html`), expanded.

## Why
Make exploring your own city on foot feel like a cozy RPG. The main hook is uncovering new streets.

## Decisions (from the owner)
- **Map:** the real city as a 2D pixel-art world, the whole city, not just downtown. No 3D. Not a navigation app.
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
- **Money:** free with optional reward ads. About $6 once removes ads and adds outfits, pets and a starter cosmetic set. More themed sets sold separately. Lower prices in tier 2 and tier 3 countries (30% less, then a further 20% off that).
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

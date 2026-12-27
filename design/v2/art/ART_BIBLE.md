# Art bible: pixel map app

One hand, one palette, one pixel. Expand the current prototype; do not change its direction.
Files here: `palette.json` (all colours and numbers), `pix.py` (helpers), `ref.json` + `ref_sprites.py`
(golden reference: copy it), `out/` (review renders). Where this file and `palette.json` differ, `palette.json` wins (for fog numbers, `world/fog.py`).

## 0. Never
- No frosted glass, blur, Liquid Glass or system materials behind or over pixel art. Bars and sheets are opaque pixel chrome. System permission and share dialogs are the only exception.
- No gradients, anti-aliasing, soft shadows, or semi-transparent pixels in sprites (alpha is for fog, weather, scrims).
- No mascot. The player's character is the character. No sweets or candy imagery.
- No copied characters, logos, brand signage or game assets. No Indigenous art or public artwork without clearance.

## 1. Palette (locked, 56 colours)
- Ramps: ink 2, stone 2, paper 2, sand 5, earth 7, rose 4, orange 4, gold 4, leaf 4, mint 2, teal 3, water 6, blue 3, violet 3, mist 3, glass 2.
- Name colours (`leaf.lo`), never type hex. No new colours. Shade by moving along a ramp.
- Reserved: `leaf.*` vegetation (and the mint top's glint). `sand.*` ground (`sand.trim` also UI). `gold.hi` light and glints.
  `mist.*` cloud shade, snow, silver. `ink.0` outline and text.
- Swappable parts use roles only: `skin|hair|top|pants|hat|bag|fur` + `.hi/.mid/.lo`, `shoes.hi/.lo`.
  Options: skin 5, hair 8, top/hat 8, pants 5, bag 9, fur 6.
- Seasons swap `leaf.*`/`sand.*` legend entries, so vegetation art must name those directly.

## 2. Pixel grid and scaling
- 1 world pixel = 1 map metre. One world pixel size on screen for map, sprites, fog and weather (no mixed pixel sizes).
- Device px per world px `k`: @3x 3 / 6 / 9 (default 6); @2x 2 / 4 / 6 (default 4). Rest only on those steps.
  During a pinch, fractional is allowed (nearest-neighbour), then settle to a step.
- Sprites sit on whole world pixels. Never rotate or non-integer scale a sprite. Left = mirrored right.
- UI pixel `U` = 3 pt. All chrome and icons are multiples of `U`.

## 3. Line and light
- Outline: 1 px `ink.0`, 4-neighbour (open corners), on every sprite, building and prop (not clouds). Bake it into frames. Keep a 1 px empty margin.
- Overlays (hair, hat, bag): ink only against empty canvas, never over the body (`pix.outline(rows, over=body)`). Edge on skin = the part's `.lo`.
- Light from upper-left. `.hi` glint on top/left, `.lo` on bottom/right. 2 to 3 tones per material plus 1 to 2 glint pixels.
- No pillow shading, no dither shading, no orphan pixels (glints, sparks, flowers excepted).
- Feet shadow: flat ellipse in the ground's dark tone (`sand.deep`, `leaf.deep`, `ink.1` on road). Buildings cast `sand.deep`/x0.66 at offset (+7,+6).

## 4. Sizes, frames, fps
Anchor = the pixel placed on the map position (sole line for standing things). These are the sizes in the sprite files.

| Asset (file) | Canvas | Anchor | Animations: frames @ fps |
|---|---|---|---|
| Character (`character.json`) | 24x32 | 12,30 | idle 2@2, walk 4@8, run 4@12, cycle 4@12, wave 4@8, sit 2@2 |
| Wheelchair / white cane | 24x32 | 12,30 | chairidle 2@2, chairroll, chaircycle, chairwave 4@8; caneidle 2@2, canewalk 4@8 |
| Pet (`pets.json`) | 16x16 | 8,14 | idle 2@3, walk 4@8, sit 2@2, sniff 2@4, sleep 2@1, happy 4@8 (effects 12x12) |
| Campfire, most-visited places (`icons.json`) | 24x24 | 12,22 | lit 6@8, embers 4@4, ignite 4@8, unlit 1 |
| Map marker | 16x20 | 8,18 | 4 frames @3..8 (read story and home: 1) |
| "You are here" ring | 30x16 | 15,6 | 4@6, untinted, drawn before the player |
| UI icon (app icon) | 12x12 (32x32) | 6,6 | 1; drawn at `U` = 36 pt |
| Trees (`world/props.json`): maple S/M/L; fir S/M | 18x20 / 22x26 / 26x29; 14x17 / 18x25 | base | sway 2@1.5 |
| Poplar; willow; cherry, amber, Japanese maple | 14x23; 22x18; 18x20 / 22x26 | base | sway 2@1.5 |
| Car E-W / N-S; bus E / N-S | 14x10 / 10x14; 22x11 / 11x22 | centre | 1 |
| Bike+rider; seaplane (moored) | 14x14; 36x30 | 7,11; 18,14 | 2@8 (1) |
| Ferry, sailboat / tug | 24x14, 24x16 / 25x14 | waterline | 2@2 |
| Moored boat E; S and N: motor, sail, cabin, row | 18x16; 9x23 | 8,10; 4,12 | 1 |
| Bird, smoke, steam, fountain | 7x5, 8x8, 12x10, 22x13 | | 2@6, 4@2, 4@4, 2@4 |
| Landmarks as sprites: steam clock, sail, lookout, dome, pavilion | 32x48, 30x36, 40x30, 26x28, 32x18 | base centre | clock 2@1, others 1 |
| Fog clouds (`world/fog_clouds.png`) | three sizes per layer | in `fog_clouds.json` | drift, no frames |

Passers-by are not drawn yet. The stadium, Science World, the convention centre and Canada Place are painted with the
buildings (`world/buildings.py`), not sprites.

- Character: `character.json` is the source of truth (layers, colours, head offsets; `char/loader.py` composes it).
  `ref.json` is the hand to copy: head 12 px wide, top y6, 2 px eyes with a white glint, 2 px mouth, sole line y30.
- Directions: `down`, `up`, `right` (left = mirrored right). Layer order per view: `character.json` `manifest.layers`.
- Moored boats must read as boats and never as sweets: flat stern (most with an outboard), a pointed bow, benches, a
  cockpit or a cabin you look down on, a shadow on the water. No thin tail or stick. End-on boats (S, N) are about
  twice as long as wide, white with a shaded right side, colour only on the deck cover, cabin or boom, and lie bow-in
  (the pointed end toward the walkway).
- Pet trails 10 px behind, 250 ms lag. Player and pet always draw above buildings.

Markers, told apart by shape and colour: story `!` gold bubble, food bowl orange, cafe cup, local spot star rose,
landmark shield teal, quest flag violet, memory heart mint, home, unfound secret `?` mist, locked.

Landmarks: original 3/4-view drawing on the real footprint, height up to x1.3, no signage.

## 5. Map tiles
- Ground tiles 32x32, seamless: flat base + 2 px clusters in two noise tones.

| Surface | Base | Noise (coverage each) |
|---|---|---|
| Paving | `sand.mid` | `sand.lo`, `sand.hi` 3.5% |
| Grass | `leaf.mid` | `leaf.lo`, `leaf.hi` 3% |
| Water | `water.mid` | `water.hi`, `water.deep` 2% |

- Shore, from land outward: 2 px `water.foam`, 3 px `water.shine`.
- Road widths: motorway/trunk/primary 20, secondary 17, tertiary 15, residential 11, named path 4 (`sand.hi`).
- Road cross-section: `sand.hi` sidewalk 3 px each side, 1 px `stone.hi` kerb, `stone.mid` asphalt. Dash `gold.mid` 1 px, 6 on 8 off, width 15+ only.
- Buildings: 3/4 view, wall height `5 + min(h,110)*0.34`, 1 px lit roof edge top and left.
  - Low (h <= 24 m), roof/wall: `rose.mid/lo`, `orange.mid/lo`, `violet.mid/lo`, `teal.mid/lo`, `gold.lo/deep`, `blue.hi/mid`. Roof stripe every 4 rows. Windows 2x2 on a 6x7 grid, `gold.hi`.
  - Tall, roof/wall: `mist.hi/lo`, `water.sky`/`glass.lo`, `earth.1`/`sand.deep`, `paper.white`/`glass.mid`. Windows 2x3 on a 4x5 grid, `blue.lo`, 20% `gold.hi`. Roof box `glass.mid`.
  - Pick the ramp by hash of building id (stable forever).
- Draw order: ground, water, roads, building shadows, buildings and props (sorted by base y), vehicles, campfires, fog,
  weather, pet and player, markers, street names, UI. Never draw a campfire or marker over a landmark.

## 6. Time of day and season
Time: `out = src*mul/255 + add` (clamp). Values in `palette.json` `times`; `pix.tint()` is the reference.

| | hours | mul | add |
|---|---|---|---|
| dawn | 5-8 | 255,224,222 | 10,4,16 |
| day | 8-17 | 255,255,255 | 0,0,0 |
| dusk | 17-20 | 255,208,186 | 10,0,20 |
| night | 20-5 | 108,116,158 | 10,8,30 |

- Use local sunrise/sunset when known; ramp between states over 30 min, update once a minute.
- Never tinted: markers, labels, UI, lit windows, lamps, flames, the here-ring. Player and pet: 45% strength.
  Fog: 80% strength (moonlit clouds, lighter than the streets).
- `world/export.py` bakes `dusk.png` and `night.png`, plus `lights.png` (every lit pixel, to switch on in patches):
  - Windows: low buildings' windows and shopfronts glow `gold.hi` / `gold.mid`; towers show about 1 window in 5 lit
    by day and turn on about 40% of the rest after dark.
  - Street lamps, bare ground only: night = two hard 2:1 ellipses (13 x 6.5 and 7 x 3.5 px) warmed with gold;
    dusk = one (8 x 4). Shop windows spill onto the pavement. Lights reflect in water as broken vertical streaks.
- Player lantern at night: two hard discs r 24 and 15 px (squashed 1.25), ground mixed 35% back to a warm day colour
  (`loader.lantern_pool`). A lit campfire gets the same two discs. No soft falloff.

| Season | Trees | Ground | Extra |
|---|---|---|---|
| spring | 45% blossom (rose ramp) | as summer | petals |
| summer | green | as drawn | none |
| autumn | 80% gold/orange/rose | grass darker, gold and brown leaf litter | falling leaves |
| winter | 100% snow-capped, teal underside | snow drifts in clumps, ploughed slush at kerbs | a few fat drifts on the upwind side of each roof |

Summer and winter are rendered on the real map (`winter.png`). Spring and autumn exist only as palette swaps, shown on
the reference scene (`out/ref_scene_seasons.png`). Season maps (`palette.json` `seasons`): `trees` on tree sprites
only, `ground` on ground tiles only. Never on roofs, UI or character.

Weather (specified, not yet rendered), drawn above fog, in world pixels:
- Rain: 1x4 `water.sky` at 70%, 220 px/s, slant 1:4, max 120; tint mul 200,205,225.
- Snow: 1x1 and 2x2 `paper.white`, 30 px/s, sway 4 px, max 90. Petals/leaves 2x2, 25 px/s, max 30.
- Overcast: cloud shadows, `ink.0` at 14%, hard-edged, 64 to 128 px, 6 px/s.

## 7. Fog
A warm sea of overlapping cloud banks, never a flat veil, a wallpaper tile, a hard circle or a streak.
There is one fog: `world/fog.py` (`compose(cleared, t, ox, oy)`; `pix.fog_layer()` only forwards to it). Palette
colours only; composed into one buffer where a later cloud replaces what is under it, so alpha never stacks.

1. Base `earth.1`, alpha 228: the warm gaps between clouds. The map stays faintly readable there.
2. Back layer: cloud stamps (`paper.cream` body, `paper.white` lit upper-left, `earth.1` shade and shadow), drifting 1 px/s.
3. Top layer: bigger, sparser banks (`mist.hi` shade and soft lilac shadow), drifting 2 px/s.
4. Explored edge: cumulus heads (lumps r 3..12) along the boundary, each lit upper-left, with a few small fillers so no
   straight cut shows. 1 px `mist.mid` under the heads that hang over the map.
5. Ground shadow: `ink.0` at alpha 52, offset 3,5, on the explored side. No dithering anywhere in the fog.

- No repeat: each cloud's place, shape and bank thickness come from `h32(cell_x, cell_y, salt)` and two octaves of
  value noise, so it is infinite and identical on every launch. Ship `world/fog_clouds.png` + `fog_clouds.json`
  (rebuilt by `python3 fog.py stamps`). Never flip a stamp: the light would move to the other side.
- Edge lumps are hashed from map coordinates and stay put while the camera moves.
- Reveal radius: walk/run 48 m, cycle 40 m, breathing a few metres so it is never a compass circle.
- New ground: fade the changed area over 300 ms in 3 steps.
- Numbers are mirrored in `palette.json` `fog`; if they differ, `fog.py` is right.

## 8. What makes it alive
One 8 fps master tick, phase offset by position hash so nothing moves in unison. Hidden under fog (exploring is the reward).
- Always: tree sway, pet idle, marker bob, water sparkle (2x1 `water.foam`, 1 per 40x40 px, 1 fps).
- Cars: max 12 visible, 18-26 px/s on roads. Bus 14, bike 8, boats max 3 at 6 px/s, seaplane every 90 s.
- Birds: 3 to 5, 4x3 px, 2@6, every 20-40 s. Steam 4@4 at steam vents. Windows light one by one at dusk (every 200 ms).
- Cap: 25 animated sprites on screen. Pause in background. Reduce Motion: no particles, traffic or drift; character still steps.

## 9. UI chrome
- Floating map controls (PROVISIONAL, the owner has not chosen): stepped pixel pills, 1U ink outline, 1U highlight on
  top, 2U edge underneath (`capsule()` in `world/mock.py`), as UX_SPEC recommends. Night skin: ink fill, cream text,
  sand trim; the green button stays mint. Cards and windows keep the square frame.
- Walk button at rest: the walk boot (`icon.walk`) and the word. A lantern means "recording": draw it only when it is
  unmistakably lit (a small unlit one reads as a tin can).
- Window: `ui.window` 9-slice (insets 4): `ink.0` 1U, `paper.white` 1U, `sand.trim` 1U, fill `paper.cream`, corners cut 1U. Engine adds a hard 1U shadow, `ink.0` 40%.
- Button: `ui.button` cream with `sand.trim` bevel; primary `ui.button.go` mint. Pressed frame = face down 1U, instant; release 80 ms. Hit target 48x48 pt minimum.
- Text `ink.0` on cream, mint, gold. Never white on mint or gold.
- Font: Jersey 15 (UX_SPEC), DotGothic16 for Japanese, both OFL. Sizes 18 min, 22 body, 27 titles and buttons, 36 hero.
- Map names: `paper.white` with a 4 pt `ink.0` stroke, 18 pt, turned to the street's angle, never upside down, only
  where the whole name lies on visible road (`data.json` `names`, `road_mask.png`). A name part that Jersey 15 cannot
  draw is set whole in GNU Unifont (OFL); `python3 world/glyphs.py` checks every name in `data.json`.
- Progress: 4U track `sand.hi`, 1U ink border, fill `orange.hi`. Divider: 1U `sand.trim`, 2 on 2 off. Scrim: flat `ink.0` 55%. Focus: 2 pt `violet.mid`.
- Share picture: render the map at an integer `k` (1080x1350 = 360x450 world px at k=3), current season and time, `ui.window` caption strip. Never resample a screenshot.

## 10. Sprite files and hand-in
```
{"legend":{"a":"skin.mid"},
 "sprites":{"name":{"w":24,"h":32,"fps":8,"anchor":[12,30],"frames":[["....aa....", ...]]}},
 "swaps":{"top":{"sun":{"top.hi":"gold.hi","top.mid":"gold.mid","top.lo":"gold.lo"}}}}
```
- `.` = transparent. Legend values are palette names or roles. Optional: `head`, `attach`, `emissive` (names that stay lit), `slice`.
- Loader: swap the legend name, resolve `roles`, look up `ramps`. Outlines are already in the frames.
- Author with `pix.add()` / `pix.save()` (validates) and review with `pix.sheet_png()`.
- Before hand-in: saved without errors; contact sheet looked at; reads at 1x on `sand.mid`, `leaf.mid`, `stone.mid` and fog; checked at night; anchors and frame counts match section 4.

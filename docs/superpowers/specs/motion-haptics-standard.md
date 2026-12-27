# Motion, haptics and micro-interaction standard (reference for later)

The owner supplied this as general design guidance used across apps. **It is not a task to run now.** Apply it when this app is designed and built, adjusted for a map-first pixel game.

## Direction
- Taut, quiet, architectural motion (the precision of Figma, Linear, Things 3). No cartoonish overshoot, sluggish fades or bare full-screen spinners.
- Everything stays interruptible at 120Hz using SwiftUI springs. No `asyncAfter` chains that lock the UI.
- Respect Reduce Motion: fall back to clean opacity crossfades.
- A motion pass leaves layout, colours, typography and business logic alone.

## Steps
1. **Audit first:** a table of Screen, Element, Trigger, Motion, Haptic, before any code.
2. **Shared tokens:** a snappy spring, a smooth zero-bounce spring and fast fades. A haptic wrapper named by meaning: tap, selection tick, soft settle, success/warning/error. No haptics on passive scrolls or minor links.
3. **Micro-interactions:** global press style; async buttons morph in place without width jumps; active tabs or pills glide (`matchedGeometryEffect`); SF Symbol effects (replace, bounce, pulse); numbers roll (`.contentTransition(.numericText())`); shake plus error haptic on invalid input; interactive keyboard dismissal.
4. **Loading:** layout-matched placeholder skeletons with a subtle shimmer instead of spinners. Splash: 2 to 4 segments of the logo drawn as SwiftUI shapes in a crisp loop.
5. **Entry:** a quick 3-layer staggered entrance on first launch only, never on tab switches; animated step progress; restrained ambient motion on hero art.
6. **Figma:** design all of it there too.

## How to work with the owner
Question weak choices, ask when something is missing, say what comparable apps do, and teach design vocabulary along the way (the owner is not a designer).

## To settle before applying it to this game
- **Feel:** "no overshoot" fits the interface; a cozy pixel world may want a little. Not decided.
- **Pixel art:** sprites and map pixels should move in whole-pixel steps at a fixed frame rate. Smooth springs can make them shimmer.
- **Haptics need the app on screen.** Apple's feedback APIs play only when the app is in the foreground, so a discovery with the phone pocketed needs a notification instead. Source: https://developer.apple.com/documentation/applepencil/playing-haptic-feedback-in-your-app
- **Logo splash:** there is no name or logo yet.
- **Tabs and pills:** a map-first screen may not need a tab bar at all.
- **Map loading:** the fog itself could be the placeholder, instead of a grey skeleton.

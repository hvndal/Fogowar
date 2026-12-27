# Current design (version 2)

Design only, no app code yet. Nothing here has been tried on a phone.

- `ux/UX_SPEC.md`: screens, flows, states, accessibility, what ships in 1.0 and what waits.
- `ux/INTERACTIONS.md`: motion, haptics and sound.
- `ux/strings.*.json`: interface text in English (US, Canada), Japanese, US Spanish, Brazilian Portuguese and Canadian French. Non-English text needs a native speaker check.
- `ux/images/`: home screen mock-ups.
- `ux/fonts/`: Jersey 15 and DotGothic16, both under the SIL Open Font License (licence files included).

- `art/`: map art (day, dusk, night, winter), fog, pets and the palette. `art/screens/` shows the home screen. Character art and icons are still being revised.
- `proto/`: source of the tappable phone prototype (`build.py` puts it together from `src/`, the art and the strings; the built page is not stored here).

Map data © OpenStreetMap contributors (ODbL, https://www.openstreetmap.org/copyright). Building heights from City of Vancouver open data. The fallback font for rare letters is GNU Unifont (not included here).

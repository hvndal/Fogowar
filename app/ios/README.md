# Mosswalk on iPhone

A small native shell around the web app in `app/web`. It bundles that folder, so there is no server to
run, and adds what a web page cannot do: recording with the phone locked, telling walking from driving,
haptics and the share sheet.

It has only been built and tested by CI in the iPhone simulator. Nothing here has run on a real iPhone.

## Putting it on an iPhone

You need:

- a Mac with Xcode 16 or newer (free from the Mac App Store)
- an iPhone with iOS 17 or newer, and a cable
- an Apple ID. A free one works, but the app stops opening after 7 days and has to be installed
  again. The Apple Developer Program (paid, yearly) removes that limit and is required for TestFlight
  and the App Store.

Steps:

1. Open `app/ios/Mosswalk.xcodeproj`.
2. Click the blue Mosswalk project, then the Mosswalk target, then **Signing & Capabilities**.
3. Under **Team**, add your Apple ID and choose it.
4. Change **Bundle Identifier** from `com.example.mosswalk` to something of your own. It is a
   placeholder and has to be unique.
5. Plug in the iPhone and trust the Mac when asked. Turn on **Settings, Privacy & Security, Developer
   Mode** on the iPhone (it appears once the phone has met Xcode).
6. Pick the iPhone at the top of Xcode and press the Run button.
7. With a free Apple ID, the first launch may be blocked: open **Settings, General, VPN & Device
   Management** on the iPhone and trust your own developer profile.

Without a Mac there is no way to install it from this repository: CI builds an unsigned simulator copy,
which an iPhone will not accept.

## What to check on a real phone

The simulator cannot show these:

- Start a walk, lock the phone, walk for 10 minutes, open the app: the clouds cleared along the way.
- Take a bus or car ride: nothing should clear. One exception by design: the first position after you
  open the app is always passed on so the map can find you, and in slow traffic that one spot can clear.
- Ride a bike: clouds clear. If they do not, check that Motion is allowed. Without it only travel
  under 15 km/h counts.
- Sit somewhere for 30 minutes: the place counts towards a campfire.
- Battery use over an hour of walking and a day of sitting still.
- Haptics, and sharing the map picture.

## How location works

- iOS asks **While Using the App** when the page first asks for your location. That is enough to record
  with the screen locked; iOS shows its blue location indicator while it does.
- **Always** is asked for once, and only after recording has been used with the screen off. It lets
  iOS start the app again if it closes it in the middle of a walk. It can be refused.
- Pause in the app stops location and motion completely.
- Positions gathered while the app is off screen wait in a file on the phone (kept out of backups)
  until the page confirms it has saved them.

## Before the App Store

- Choose the final name and bundle identifier.
- Publish a privacy policy and fill in Apple's privacy questions. The app has no accounts, ads or
  analytics, but the map tiles (openfreemap.org) and Wikipedia see which area is being looked at.
  `PrivacyInfo.xcprivacy` currently declares that nothing is collected; confirm that answer.
- Explain background location to App Review: it records the user's own walk, only while turned on.
- Have native speakers check the permission texts in the `InfoPlist.strings` files.

## CI

`.github/workflows/ios.yml` runs when something under `app/` changes. It builds without signing, runs
the tests, launches the app in a simulator and keeps two downloads: **screenshot** and **logs**.

## Files

| File | What it does |
|---|---|
| `Mosswalk/LocationRecorder.swift` | location, motion, permissions, battery saving |
| `Mosswalk/TravelFilter.swift` | which positions count (no driving) |
| `Mosswalk/FixQueue.swift`, `Delivery.swift` | holding positions on disk and handing them to the page |
| `Mosswalk/AppModel.swift` | the web view, the bridge, haptics, sharing |
| `Mosswalk/AppSchemeHandler.swift`, `WebFiles.swift` | serving the bundled web folder |
| `MosswalkTests/` | tests |

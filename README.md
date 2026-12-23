# Croaker — Modern 16:9 Widescreen Arcade

A modern, high-DPI `23 × 13` (`16:9` widescreen) arcade reimagining of classic Frogger with **7 recessed lily pad bays**, wider panoramic highway & river lanes, 3 selectable visual themes, and a zero-asset procedural Web Audio engine—built as both a **single self-contained HTML5 game** and a **native macOS desktop application** from the exact same codebase.

## Play & Download

- **Play Online (GitHub Pages)**: [**Play Croaker in Your Browser →**](https://avdezign.github.io/croaker/)
- **Download macOS App (Apple Silicon `.dmg`)**: [**Croaker-16x9-arm64.dmg**](https://github.com/avdezign/croaker/releases/download/v1.1.0/Croaker-16x9-arm64.dmg)
- **Download macOS App (Apple Silicon `.zip`)**: [**Croaker-16x9-macOS-v1.1.0.zip**](https://github.com/avdezign/croaker/releases/download/v1.1.0/Croaker-16x9-macOS-v1.1.0.zip)
- **All Releases**: [v1.1.0 Release Page](https://github.com/avdezign/croaker/releases/tag/v1.1.0)

---

## Features

- **Expanded `16:9` Widescreen (`23 × 13` Grid)**: Panoramic 5-lane highway and 5-lane river (+4 extra columns on both left and right wings) with crisp `devicePixelRatio`-aware vector rendering, headlights/taillights, exhaust trails, water currents, splash ripples, hit-stop, screen shake, and floating score popups.
- **7 Lily Pad Bays per Level**: Park all **7** frogs across the top goal row (`Pads 0/7` and total `Hops` live HUD counters) to clear the level, with bonus glowing fireflies (`+200`), a **No Left/Right Straight-Shot Bonus (`+300`)** for crossing without using horizontal movement keys, rare **River Mini-Frog** rescues on logs (at most once per level) that ride piggyback to a lily pad for an **Extra Life (`+1UP`)**, and higher-level bay gators.
- **3 Selectable Visual Themes** (`T` key or in-game HUD switcher):
  - **Twilight Pond** — luminous dusk river, fireflies & warm headlights
  - **Neon Synthwave** — midnight asphalt, cyan/magenta glow & bioluminescent currents
  - **Crisp Daylight** — sunlit emerald banks, cobalt river & vibrant vector cars
- **Difficulty Presets**:
  - **Easy**: 5 lives, 55s timer, slower currents/traffic, generous turtle surface times
  - **Normal**: 3 lives, 40s timer, balanced arcade pacing
  - **Hard**: 2 lives, 30s timer, faster traffic/currents, tighter turtle dive windows
- **Fair Physics & Controls**: Clamped delta-time loop (consistent speed on 60Hz & 120Hz+ ProMotion displays), forgiving vehicle hitboxes, lockstep river log/turtle riding without sub-pixel drift, diving turtle bubble/color telegraphs, and anti-repeat input protection.
- **Zero-Asset Procedural Web Audio**: Synthesized frog hops, water splashes, proximity vehicle whooshes & honks, collision crunches, lily pad chimes, level-up fanfares, low-time warning ticks, and a toggleable **Chill Lo-Fi Synth Pulse** background loop.

### Controls

| Action | Keyboard | Touch / Mouse | macOS Menu Bar |
| --- | --- | --- | --- |
| Hop | `Arrow Keys` or `W A S D` | Swipe or Tap | — |
| Pause / Resume | `P` or `Esc` | Pause button | `Game → Pause / Resume` (`⌘P`) |
| Instant Restart | `R` | Restart button | `Game → Restart Run` (`⇧⌘R`) |
| Reload Game | — | — | `Game → Reload` (`⌘R`) |
| Switch Theme | `T` | Theme button | — |
| Toggle Mute | `U` | Mute button | `Game → Toggle Mute` (`⇧⌘M`) |
| Toggle Music | `M` | Music button | `Game → Toggle Background Music` (`⇧⌘B`) |
| Toggle Fullscreen | — | — | `View → Toggle Fullscreen` (`⌃⌘F`) |
| Quit App (macOS) | `Q` (on menu screens) | **Quit Croaker** button | `Croaker 16:9 → Quit Croaker 16:9` (`⌘Q`) |

---

## Project Structure

```text
croaker/
├── index.html                   # Complete standalone HTML5 game (inline CSS, JS, Canvas, Web Audio; zero CDNs)
├── README.md                    # Documentation & download links
└── macos-app/                   # Electron macOS desktop wrapper (loads ../index.html without duplicating code)
    ├── package.json             # Dependencies & build scripts
    ├── main.js                  # Native macOS BrowserWindow, Dock icon, IPC, Menu Bar & clean quit
    ├── preload.js               # Context-isolated IPC bridge synced with window.CroakerAPI
    ├── assets/
    │   ├── icon.png             # Generated 1024×1024 Neon Arcade Emblem master icon
    │   └── icon.icns            # Multi-resolution Retina macOS icon
    └── scripts/
        ├── generate-icon.js     # Zero-dependency analytical SDF PNG + Apple ICNS generator
        └── build-mac.js         # Ad-hoc signed Croaker 16x9.app + Croaker-16x9-<arch>.dmg build script
```

---

## Running Locally

### HTML5 Version
No server or build step needed—just open `index.html` in any modern browser:

```bash
open index.html
```

### macOS Desktop App (Dev & Build)

**Prerequisites**: macOS (`arm64` or `x64`), Node.js v18+, npm v9+, and built-in macOS tools (`sips`, `codesign`, `hdiutil`).

```bash
cd macos-app
npm install

# Run directly in development mode (loads ../index.html)
npm start

# Build ad-hoc signed Croaker 16x9.app and Croaker-16x9-<arch>.dmg
npm run build
```

> **Note on First Launch of the macOS Download**:
> The downloadable `.dmg` and `.zip` builds are **locally ad-hoc signed** rather than notarized with a paid Apple Developer ID certificate. On macOS Sequoia (15+) / Tahoe (26+), macOS may show *"Apple could not verify 'Croaker 16x9' is free of malware..."* on first launch.
>
> To approve the app once:
> 1. Drag **Croaker 16x9.app** into `/Applications` and double-click it once.
> 2. Click **Done** on the Gatekeeper dialog, open **System Settings → Privacy & Security**, scroll to **Security**, and click **Open Anyway** next to *"Croaker 16x9 was blocked to protect your Mac"*.

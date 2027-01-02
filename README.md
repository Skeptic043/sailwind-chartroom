# Sailwind Chartroom

A charting desk for Sailwind. Mark islands, plot and save routes, narrow down islands from mission directions, navigate by dead reckoning, follow your boat live with [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) or Coordinate Viewer, and publish your worlds, routes and races on [Chartroom Voyages](https://skeptic043.github.io/sailwind-chartroom-voyages/).

New to Chartroom? See the [visual guide](GUIDE.md) or run `Help` > `Tutorial` inside the app.

## Screenshots

![Sailwind Chartroom using the Sailwind theme](assets/screenshots/sailwind-theme.webp)

![Sailwind Chartroom using the dark theme](assets/screenshots/dark-theme.png)

## Install

### Windows

1. Download `SailwindChartroom-<version>.zip` from the [latest release](https://github.com/Skeptic043/sailwind-chartroom/releases/latest) and extract it anywhere.
2. Run `Sailwind Chartroom.exe`.

Chartroom needs 64-bit Windows 10 or 11. It is not code-signed, so Windows may warn you the first time it opens. Choose `More info`, then `Run anyway`.

### macOS

1. Download `SailwindChartroom-macos-universal-<version>.zip` from the [latest release](https://github.com/Skeptic043/sailwind-chartroom/releases/latest) and double-click it to unpack.
2. Drag `Sailwind Chartroom` into your `Applications` folder and open it.
3. Because Chartroom is not signed with an Apple developer account, macOS will say it cannot check the app. Click `Done`.
4. Open `System Settings` > `Privacy & Security`, scroll to the message about Sailwind Chartroom, click `Open Anyway`, then confirm.

Steps 3 and 4 are only needed the first time. Chartroom needs macOS 13 or later and runs on Apple silicon or Intel.

### Linux

1. Download `SailwindChartroom-linux-x64-<version>.flatpak` from the [latest release](https://github.com/Skeptic043/sailwind-chartroom/releases/latest).
2. Double-click the file to install it with your software center (such as Discover on SteamOS/KDE), or install it from a terminal with `flatpak install --user ./SailwindChartroom-linux-x64-<version>.flatpak`.
3. Open `Sailwind Chartroom` from your application launcher.

## Updating

Chartroom checks for new versions when it starts and can update itself on Windows and macOS (on Linux, it opens the GitHub release page so you can install the new `.flatpak`). You can also choose `Help` > `Check for updates`, or turn off automatic checks in `File` > `Settings`.

## Mobile device link & Chartroom at Sea live sync

Use Chartroom in the browser of a phone or tablet on the same Wi-Fi without installing an app. Open `File` > `Mobile device link`, turn on `Allow mobile devices on this network`, and scan the code or enter the address and one-time code on your device. Both devices stay in sync while Chartroom is open on your computer. Windows needs Chartroom allowed on private networks, and connections do not work on Public or guest Wi-Fi.

To sync in-game charts live with [Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea), open `File` > `Game link` and enable `Connect to Sailwind`, then open a chart's `Sync` menu in Sailwind and turn on `Sync with desktop app`. While Sailwind is closed, synced charts stay read-only with a `Make editable copy` option.

## Sharing charts and drawings

Use `File` > `Export chart PNG` to save the whole chart. Editable PNGs include hidden items, notes and voyage data. Uncheck `Include editable data` to share just the visible layers.

Select the strokes you want to share and choose `File` > `Export drawing`. The PNG contains only those strokes on a transparent background. Use `Edit` > `Group drawings` to move them together and `Ungroup drawing` to edit individual strokes again.

Send the original PNG so the other player can edit it in Chartroom or Chartroom at Sea. Some sites remove the editable data. On desktop, `Import chart PNG` opens a new chart and `Import drawing` lets you place the drawing on the current chart.

## Sharing and racing

[Chartroom Voyages](https://skeptic043.github.io/sailwind-chartroom-voyages/) hosts shared voyages, worlds, heatmaps and race boards. If you want the in-game Chartroom Voyages boards at capital harbors to browse, track and enter races directly inside Sailwind, install [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder); Sailwind Chartroom is an optional desktop companion that adds full route customization, open-water race marks and detailed track trimming. The `Voyage` menu's `Chartroom Voyages` commands work with the site: `Browse voyages & races`, `Share voyage` and `Enter a race` (and `Publish as race` in the `Route` panel turns a planned route into a race). Sharing a voyage or publishing a race also publishes its world if the site doesn't have it yet. Submissions require a GitHub account and are made in your browser. Chartroom only saves the file and opens the correct form.

## Companion tools

![Sailwind Chartroom ecosystem](https://raw.githubusercontent.com/Skeptic043/sailwind-chartroom/main/assets/ecosystem.png)

[Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea) · [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) · [Chartroom Voyages](https://skeptic043.github.io/sailwind-chartroom-voyages/)

## Credits

- Island outlines and large amounts of inspiration come from the [Sailwind Web Map](https://github.com/MoffKalast/Sailwind-Map) by MoffKalast and Sycosys/Fizzygig, used under the MIT License. See [THIRD-PARTY-NOTICES.md](https://github.com/Skeptic043/sailwind-chartroom/blob/main/THIRD-PARTY-NOTICES.md).
- FluffyJesus provided the 42 island maps from [Terra Incognita](https://github.com/FluffyJesus/Terra_Incognita) for Chartroom's placeable outlines.
- The Bottleneck Isle outline is traced from [Better Ports](https://github.com/winterspices/BetterPorts) by winterspices.
- The Cape Mercy outline is traced from [Cape Mercy](https://github.com/UnpaidNPC-SD/cape-mercy) by UnpaidNPC-SD, used under the MIT License. See [THIRD-PARTY-NOTICES.md](https://github.com/Skeptic043/sailwind-chartroom/blob/main/THIRD-PARTY-NOTICES.md).
- The Huelva outline is traced from [Age of Exploration](https://thunderstore.io/c/sailwind/p/WinterSpicesEnterprises/AgeOfExploration/) by winterspices.
- The Puerto Monteblanco outline is traced from [The Tartessian Isles](https://github.com/FluffyJesus/The-Tartessian-Isles) by FluffyJesus, used under the MIT License. See [THIRD-PARTY-NOTICES.md](https://github.com/Skeptic043/sailwind-chartroom/blob/main/THIRD-PARTY-NOTICES.md).
- Reads tracks from [Coordinate Viewer](https://github.com/AppSailwindMods/CoordinateViewer) as well as [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder).
- `Climate winds` uses the seasonal wind model from [Climate](https://github.com/bryon82/SailwindClimate) by bryon82, used under the MIT License. See [THIRD-PARTY-NOTICES.md](https://github.com/Skeptic043/sailwind-chartroom/blob/main/THIRD-PARTY-NOTICES.md).
- Boat markers include boats from [Age of Exploration](https://thunderstore.io/c/sailwind/p/WinterSpicesEnterprises/AgeOfExploration/) and [HMS Leopard](https://github.com/winterspices/HMSLeopard) by winterspices, [Dinghies](https://thunderstore.io/c/sailwind/p/Pr0SkyNesis/Dinghies/) and [Paraw](https://github.com/alesparise/FFLParaw-Sailwind-Mod) by Pr0SkyNesis/alesparise, [Old Chronian](https://github.com/Aquilarts/OldChronian) by Aquilartz, Happy Bay Boat by jazzpirat, [San Juan](https://github.com/FluffyJesus/San_Juan) and [Harun al-Rashid](https://github.com/FluffyJesus/Harun-Al-Rashid) by FluffyJesus, [Shattered Seas](https://github.com/TheOriginOfAllEvil/Shattered-Seas-Expansion) by TheOriginOfAllEvil, and [Swan](https://github.com/Regnion/Swan-class_Sloop-of-War) by Regnion, and [The Starling](https://github.com/Dixiecapt/The-Starling) by Dixiecapt.
- The Sailwind theme's paper is [old paper](https://opengameart.org/content/old-paper) by Flixberry Entertainment, and its tool scrolls are [Scroll UI Container](https://opengameart.org/content/scroll-ui-container) by Chloe Wolfe, both CC0.
- Textured brush tips for `Draw` (Dry ink, Charcoal, Dry bristle, Stippling, Sponge, and Splatter) come from [David Revoy's Deevad 25.01 bundle](https://www.davidrevoy.com/), used under CC0. See [THIRD-PARTY-NOTICES.md](https://github.com/Skeptic043/sailwind-chartroom/blob/main/THIRD-PARTY-NOTICES.md).
- Chartroom is fan-made and not affiliated with the developers of Sailwind.

## AI Use

AI was used to write all of the code in this project. The idea comes from the Sailwind Web Map; the improvements, design direction, testing, debugging, and release decisions are my own. If you prefer not to use tools developed with AI assistance, I understand and respect that choice.

## Links

[Report an issue](https://github.com/Skeptic043/sailwind-chartroom/issues) · [Source code](https://github.com/Skeptic043/sailwind-chartroom) · [Release notes](https://github.com/Skeptic043/sailwind-chartroom/blob/main/CHANGELOG.md) · [Build instructions](https://github.com/Skeptic043/sailwind-chartroom/blob/main/BUILDING.md) · [License](https://github.com/Skeptic043/sailwind-chartroom/blob/main/LICENSE) · [Support on Ko-fi](https://ko-fi.com/skeptic043) · skeptic043

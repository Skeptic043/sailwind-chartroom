# Changelog

## 0.20.0

### New
- Hide or show individual items on the chart with the new eye button in `Chart items`, with a `Restore All` button to show all hidden items (thanks Dixit on Discord for the suggestion)
- Single-clicking an item in `Chart items` selects it without moving the chart, and double-clicking centers the chart on it (thanks Dixit on Discord for the suggestion)
- Added `Dim unselected items of the same type` and a `Dimmed item opacity` slider under `Settings` -> `Navigation` (thanks Dixit on Discord for the suggestion)
- Rough areas can be selected now by clicking the dotted edge. They can also be assigned a color, and the area fill can be disabled. Rough areas also now have their own group in `Chart items` (thanks Dixit on Discord)
- Kept `Measure` lines can now be named (thanks Dixit on Discord)
- Choose which ports, landfalls, and mission hints are plotted in the `Voyage` menu
- Moved tools, route settings, and Voyage Recorder options to the `Navigation` tab in `Settings`
- Added Puerto Monteblanco from [The Tartessian Isles](https://github.com/FluffyJesus/The-Tartessian-Isles) to the island library and `Map` menu

## 0.19.0

### New
- With `Trade winds` or `Climate winds` enabled, you can now see a breakdown of how much of your route / measure line is upwind, downwind or crosswind. `Climate winds` breaks down the average wind strength in knots expected, and accounts for the passage of time based on entered speed and [TimeScale](https://github.com/NANDbrew/TimeScale) (if installed) settings (thanks Trepnick on Discord for the suggestion)
- Moved the tools to a separate toolbar that stays available when the `Inspector` panel is closed, with an expand toggle and delayed hover drawer
- Added a `Tool bar` setting under `Settings` -> `General` -> `Tools`, plus a `Tools` toggle button in the top bar for horizontal positions (thanks Dixit on Discord for the suggestion)
- Added a `Right-click tool` setting under `Settings` -> `General` -> `Tools`
- Added settings to toggle visibility of `Game clock %`, `Circumnavigation`, and `Copy for SailMaster` on the `Route` panel. Found under `Settings` -> `General` -> `Route panel`
- Floating panels can now be resized
- Added lightweight per-session diagnostic logs on Windows, improved startup error reporting, and added a reload prompt if the WebView2 chart renderer crashes

### Changed
- Moved `Recorded track` display toggles from `View` to `Voyage` and placed `Voyage` before `Map` to match [Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea) (thanks Dixit on Discord for the suggestion)
- Windows system DLLs used by the Settings window now load strictly from System32 to avoid conflicts with DLLs in the same folder

## 0.18.2

### New
- Port and landfall locations now automatically detect boats at an island when you arrive. Needs [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) 0.5.6 or newer
- Navigator fixes from [Virtual Crew](https://github.com/JohnGilb/SailwindVirtualCrew) 0.4.2 update in place as your navigator continues working
- Added `Heerenjacht` and `Lemsteraak` from Lowland Craft to the boat library
- Added `Cygnet`, `Ship's Cutter` and `Swan Cutter` from [Swan](https://github.com/Regnion/Swan-class_Sloop-of-War) to the boat library

## 0.17.20

#### New
- Added [Cape Mercy](https://github.com/UnpaidNPC-SD/cape-mercy) to the island library and `Map` menu, with an `Ice sheet` subtoggle (thanks Cap'n Beaver on Discord for the suggestion)
- Added [The Starling](https://github.com/Dixiecapt/The-Starling) to the boat library

#### Changed
- Mod islands on the `Map` menu (`Bottleneck Isle`, `Cape Mercy`, `Huelva`, and `Tamarack`) can now be switched on without enabling `Show map` first

## 0.17.17

#### New
- Added [Harun al-Rashid](https://github.com/FluffyJesus/Harun-Al-Rashid) to the boat library

## 0.17.16

#### New
- `Navigator's track` draws your Virtual Crew navigator's dead reckoning as a dashed line. Needs Voyage Recorder 0.5.3 with `Navigator fixes` on
- Click a leg of `Navigator's track` to name or delete it
- Sort `Chart items` by `Oldest first`, `A to Z` or `Newest first`

#### Fixed
- Fixed phones, tablets and Chartroom at Sea being unable to connect after a device lost its connection at the wrong moment until Chartroom was restarted

## 0.17.13

#### New
- Click a `Chart items` heading to collapse its group (thank you HerpDerp on Discord for the suggestion)
- Added `Hide from list`, which moves the selected items to a `Hidden from list` group
- Added Shift-click and Ctrl-click support In `Chart items`

## 0.17.11

#### Fixed
- Synced [Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea) charts now keep the save's island positions (vanilla or [Scrambled Seas](https://github.com/NANDbrew/scrambled-seas)) separately from recordings and chart content, including when a recording is cleared, a conflict is resolved, or a chart is cloned with `Make editable copy` (thanks Trepnick on Discord for the report)

## 0.17.9

#### New
- Added the [Swan](https://github.com/Regnion/Swan-class_Sloop-of-War) to the boat markers
- Added an `Oil` appearance for artwork
- Note and encounter popouts can be resized
- Route legs show the compass point beside the bearing (thank you Dixit on Discord for the suggestion)

#### Fixed
- Clicking the chart straight after typing in a field, such as a location's `Notes`, no longer loses what you typed (thank you Dixit and HerpDerp on Discord for the report)
- `Game clock %` is now set from [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) recordings and synced [Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea) charts, so mission search areas land where they're supposed to with the [TimeScale](https://github.com/NANDbrew/TimeScale) mod (thank you Dixit on Discord for the report)

## 0.17.4

#### New
- Added a visual [guide](https://github.com/Skeptic043/sailwind-chartroom/blob/main/GUIDE.md) with short looping clips covering locations, measuring, routing, search areas, and dead reckoning

#### Changed
- Updated `Help` > `Tutorial` to cover `File` (PNG sharing, `Mobile device link`, and `Game link` for [Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea)) and highlight both `View` and `Map` together

#### Fixed
- Raised the `Rough area` radius and dead reckoning uncertainty caps to `252,000 nm` to match `Search area` so large areas no longer snap back to `500 nm`

## 0.17.2

#### New
- Added PNG import and export for charts and drawings to `File`, and editable PNGs open in both Chartroom and Chartroom at Sea
- Added `Group drawings` and `Ungroup drawing` to `Edit` so you can move and export groups of strokes together
- Drawing exports include only the selected strokes on a transparent background

## 0.17.0

#### New
- Added 2 new themes, a `Paper texture` setting, a `Sharp corners` option, and changable UI colors (thanks HerpDerp on Discord for the suggestion)
- Revamped the settings menu, adding a `Theme` and `Shortcuts` tab

#### Changed
- Renamed the `Sailwind paper` theme to `Sailwind`
- Plain route exports and shares now omit real-world timestamps and default `Loaded mods` off, while `Enter a race` shifts real-world timestamps to elapsed seconds starting at zero
- Personal `Notes` are hidden when exporting for public upload (`Share voyage` and `Enter a race`) and remain available for local `Save voyage to file`

#### Fixed
- Fixed the bottom of the compass rose and chart overlay clipping when the game sync status bar is shown

## 0.16.4

#### New
- Live sync with [Chartroom at Sea](https://github.com/Skeptic043/Chartroom-at-Sea) via `File` > `Game link`
- `Automatically swap charts to follow Chartroom at Sea` and `Automatically swap mobile devices to follow desktop` settings to keep active charts synced across devices
- Charts created in game with Chartroom at Sea lock when the game is closed, staying read-only until Sailwind is reopened
- Stylus pressure sensitivity for `Draw` on supported tablets and pen displays
- Added a slider alongside the number input for `Thickness` in the `Draw` tool

#### Changed
- `Draw` brush thickness now always matches the current zoom level instead of staying anchored to the first stroke's zoom
- On phones, tapping `Done` or starting a stroke now collapses the `Draw` sheet while keeping `Draw` selected

## 0.15.3

#### New
- `Draw` tool (`P` by default) offering 16 different brush choices
- `Add Art` tool to import PNG, JPEG, WebP, GIF, and BMP images with `Original`, `Parchment`, and `Ink` styles

#### Changed
- Moved `Compass points` from under the search area tool to `Settings` > `Tools`

## 0.14.11

#### New
- Added a new `Map` menu and moved several options from `View` into the new menu

#### Changed
- Submenus such as `Help` > `Text` open in place when clicked instead of as hover flyouts beside the menu
- Mod islands stay hidden until you switch them on in `Map`

## 0.14.9

#### New
- `Huelva` island and port outline and `Cagafuego` ship marker from [Age of Exploration](https://thunderstore.io/c/sailwind/p/WinterSpicesEnterprises/AgeOfExploration/)
- `Mod islands` submenu under `Show map` in `View`, with automatic detection for [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) sessions so [Tamarack Island & Dalkey Reef](https://github.com/Dixiecapt/Tamarack-Island) and Huelva appear on the map when installed (thanks Cap'n Beaver on Discord for the report)

#### Changed
- Desktop submenus (`Help` > `Text` and `View` > `Mod islands`) open as hover flyouts beside their menu row

## 0.14.8

#### New
- `Vanilla map` and `Imported map` have merged to become `Show map` in `View`. `Show map` displays the vanilla map, and automatically changes to display a Scrambled Seas map when importing a world file or [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) has recorded a location
- `Terra Incognita islands` in `View` displays all Terra Incognita islands in your world seed when detected
- Voyages you share or save to file contain Terra Incognita island placements when detected
- Multi-select in `Manage charts` to move or delete several charts at once, along with an `Open` button and arrow-key navigation

#### Changed
- Search areas recorded from missions and island hints stay hidden if you have `Show map` enabled
- Wind direction arrows on your recorded track grow as you zoom in for easier viewing up close
- The Linux Flatpak uses the GNOME 50 runtime instead of GNOME 48 (thank you to Nhbdy on Discord for the report)

## 0.14.3

#### New
- Interactive first-boot `Tutorial` covering Chartroom's basics, also available anytime under `Help` > `Tutorial`
- Selecting one or more navigator fixes highlights their overlapping possible area and offers `Plot location` to place a track position and hide the used fixes until that position is deleted (thanks StormCleric on Discord for the suggestion)
- `Mark position on track` under `Voyage` to manually place a track position on a known landmark (thanks StormCleric on Discord for the suggestion)
- Hover tooltips across the `File`, `Edit`, `View`, `Voyage`, and `Help` menus explaining what each option does

#### Changed
- Clarified in `README.md` that [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) adds the in-game [Chartroom Voyages](https://skeptic043.github.io/sailwind-chartroom-voyages/) harbor boards while Chartroom is the optional desktop companion

## 0.14.0

#### New
- Chartroom is now offered as a Linux flatpak alongside it's Windows and MacOS releases. Please report any issues you run into, as this is the first Linux release

## 0.13.0

#### Added
- Navigator fix labels include a day and time tag (`D-143 @ 14:32` with a chronometer, or a rough time such as `D-143 around noon` or `D-143 sometime during day` without one, following the sun height and sky conditions recorded by [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder)) (thanks StormCleric on Discord for the suggestion)
- Opt-in `Only show this many navigator fixes per tool` setting in `Settings` to show only the most recent fixes of each tool type on the chart
- Individual `Show label on chart` toggle in the navigator fix panel to hide a fix's text label while keeping its line or icon visible

#### Changed
- Overlapping navigator fix labels give way to each other, and the selected fix box shows a compact `±` spread
- `Seasons` in `Settings` sits under a `Mods` heading

## 0.12.12

#### Added
- Recorded wind arrows are coloured by the time of year, and the `Key` panel can show or hide any season's wind (thank you StormCleric on Discord for the suggestion)
- `Seasons` in `Settings` can be set to follow [Climate](https://github.com/bryon82/SailwindClimate)'s calendar or [Realistic Skies](https://github.com/KingCam77/Realistic-Skies)'s calendar
- `Climate winds` under `View` shows Climate's seasonal winds, coloured and sized by strength (with a `Colourblind colours` option), with a slider to move through the year. A new `Winds` button on the top bar shows and hides the panel, and normal trade winds are removed in the vanilla area with `Climate Winds` enabled
- `Navigator fixes` under `View` shows your [Virtual Crew](https://github.com/JohnGilb/SailwindVirtualCrew) navigator's position readings from [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder) as the reading they gave, and how far off it could be when you select one (thank you StormCleric on Discord for the suggestion)

#### Changed
- The recorded track panel was reworked to show more information and be more readable at a glance
- Recorded track positions start locked instead of unlocked

#### Fixed
- Recorded positions past 180° with Border Expander's free sailing are kept and charted instead of being dropped (Thanks HerpDerp on Discord for the report)
- Wind speed now shows wind speed at the same number as the [Windicators](https://github.com/NANDbrew/Windicators) anemometer shows instead of a higher number

## 0.12.4

#### Added
- `Show redundant areas` sub-toggle under `View` -> `Search areas` (off by default) to show the overlapping outer sections of same-name search areas
- `San Juan` in the boat library
- `Tamarack` (the Dalkey Islands chain and barrier reef from [Tamarack Island & Dalkey Reef](https://github.com/Dixiecapt/Tamarack-Island)) in `Mod Islands`, with automatic landfall plotting from [Voyage Recorder](https://github.com/Skeptic043/sailwind-voyage-recorder)

#### Changed
- Boat markers now scale across a wider size range so larger ships like the `Jong` stand out clearly from smaller boats like the `Dhow`, and ship silhouettes across the library were refined
- Improved panning, zooming, and pointer responsiveness on charts with many overlapping search areas

## 0.12.0

#### Added
- `Import` now shows an in-app `Import map or chart` picker listing discovered Scrambled Seas saves and files from your last-used import folder, with a `Browse…` button for manual selection (Windows and macOS)
- Per-chart `Navigation mods` opt-in in `Equipment` supporting Kemy's Navigation Tools (`Bearing Compass`, `Binnacle`), Realistic Skies (with a `Choose difficulty` dialog for `Chronometers`, `Magellan`, and `Vanilla`, seasonal solar rules, unavailable-tool graying, and dashed uncertainty circles for rough fixes), and Windicators (`Wind Compass`, `Anemometer`, `Telltales / weathervanes`)
- Under `Equipment`, click `History` to open a history of the equipment on hand when previous readings were taken
- With equipment mode on, horizontal and vertical lines will show for readings where you only have the tools for a latitude and longitude reading respectively, with intermittent wind markers showing along the lines

#### Changed
- Removed duplicate `Clock` from `Equipment` (existing charts using `Clock` migrate automatically to `Chronometer`)
- `Equipment` checkboxes and mod difficulty buttons now wrap cleanly on narrow sidebars

#### Fixed
- Scrambled Seas discovery now finds Sailwind Mod Synchronizer packs inside `instance\BepInEx\plugins`

## 0.11.6

### Sailwind Chartroom

#### Fixed
- Recorded positions now show the wind as `Wind from` instead of where it blows to. Thank you to Cap'n Beaver on Discord for the report
- Reaching any part of Fire Fish Town, Kicia Bay or Sen'na, by landing, passing close or visiting its port, now charts the island along with the lagoon islets normally around it. Thank you to @silvan78 for the report
- Fire Fish Lagoon islets in an imported Scrambled Seas world now move with the island they belong to instead of the nearest one
- `Follow live` stops when a new game starts in the same save slot, so a new world doesn't mix into the chart
- `Follow live` keeps updating when a sync app such as Google Drive stops Windows from reporting changes to the recording. Thank you to StormCleric on Discord for the report

### Chartroom Voyages

#### Changed
- `Create a race` now suggests a Voyage Recorder `Interval` of 60 seconds or lower for marks under 2 nm

#### Fixed
- Fire Fish Lagoon islets in Scrambled Seas worlds now move with the island they belong to instead of the nearest one

## 0.11.2

### Sailwind Chartroom

#### Added
- `Pick start` and `Pick end` buttons in `Enter a race`, `Share voyage`, and `Save voyage to file` let you click directly on your recorded track on the chart to choose a run
- `Browse voyages & races` now lists each world's races with a `Show on chart` toggle so you can view race checkpoints before or while sailing
- `Import chart, map or Scrambled Seas world` on Windows now opens by default in your Scrambled Seas plugin folder across Sailwind Mod Synchronizer, Thunderstore, r2modman, and Steam installs when found

#### Changed
- Clarified sailed-track vs. planned-route wording in the `Voyage` menu (`Save voyage to file`, `Compare a voyage`, `Browse voyages & races`, `Share voyage`), kept `Publish as race` in the `Route` panel, and updated `Enter a race` wording and button spacing
- Race checkpoint checks now count a sailing leg that passes straight through an island or mark between two logged positions, ignoring long recording gaps

### Chartroom Voyages

#### Added
- `Create a race` now offers `2 nm`, `3 nm`, and `5 nm` radius presets for custom marks and suggests `Use island` when a vanilla mark sits near an island

#### Changed
- Race checkpoint checks now count a sailing leg that passes straight through an island or mark between two logged positions, ignoring long recording gaps
- Updated `Submit` page wording to `Share a voyage` to match Chartroom

## 0.11.1

### Sailwind Chartroom

#### Added
- `Enter a race` now draws the selected race's flags, mark circles, and fixed-order path on the chart and live-checks your track selection as you move the sliders
- `Enter a race` now has an `Auto-find run` button that scans your track for the fastest valid run and snaps the `Start` and `End` sliders to it

#### Changed
- `Enter a race` automatically locks required `Include` checkboxes (`Port visits`, `Boat`, `Hull damage`) for the selected race and shortens its action button to `Save and open`
- `Publish route as race` now labels each stop in the summary as `(island)` or `(mark, 3 nm)` so accidental open-water marks are easy to spot
- Race check errors now distinguish islands from open-water marks (including radius) and whether the run never reached a stop or never left it

### Chartroom Voyages

#### Added
- `Create a race` now has a `Quick-add island` search that recognizes names, punctuation-free spelling, and initials such as `FFT` for Fire Fish Town
- `Create a race` now lets you drop a `.voyage.json` file into `Test a run` to verify a course before publishing, and adds a `Return to start` shortcut for loop races
- Original course authors can now update their race in place with `Edit race` without creating a duplicate course, keeping previous versions in `Edit history`

#### Changed
- Clicking near an island on the `Create a race` map now snaps to that island (hold `Shift` to place an open-water mark), with hover tooltips, `Island` / `Mark` badges, mark radius rings, and fixed-order path lines
- Renaming a vanilla open-water mark to an island name now offers a one-click `Use island` switch, and marks smaller than `1.5 nm` show a small-radius warning
- Race check errors now distinguish islands from open-water marks (including radius) and whether the run never reached a stop or never left it

## 0.11.0

### Sailwind Chartroom

#### Added
- `File` > `Mobile device link` lets phones and tablets on the same Wi-Fi open Chartroom in their browser with a touch layout, QR code pairing, and two-way chart sync while Chartroom stays open on your computer
- Older Voyage Recorder logs without world metadata can now declare a world in `Voyage` > `Publish world/route`, `Enter a race`, and `Save route to file` (Vanilla Sailwind, Scrambled Seas XML, or a World Generator link when publishing)

#### Changed
- On Windows, `Publish world/route` and `Enter a race` now wait until the file is saved before highlighting it in Explorer and opening the GitHub form, and race entries show the timed result after saving
- `Enter a race` now shows each race's world name when the recording has no recorded world and checks declared worlds locally before saving

#### Fixed
- Updated the remaining `File` menu reference in voyage validation messages to `Voyage`

### Chartroom Voyages

#### Added
- `Publish a route` now has a `World (for older recordings)` option so older routes without world metadata can be published and counted toward the world's heatmap
- Added a `Submit` page with a race picker and a `Publish a route` button on world pages, and race boards now display their race id

#### Changed
- Race entries now accept a race's display name or board link in `Course id`
- Rejected GitHub submissions now re-run automatically when you edit your first post instead of requiring a new issue

#### Fixed
- Updated remaining `File` menu references in Chartroom Voyages forms and validation messages to `Voyage`

## 0.10.2

### Added
- `Share View settings across charts` allows your View tab options to persist either per chart or globally
- The measure line now has a `Speed (kn)` field for proper measurement
- Runs recorded with Voyage Recorder before 0.2.2 can enter races on Chartroom Voyages. The race board will note what the recording didn't include.

### Changed
- Chart marks no longer rely on color alone and all have unique shapes. Thank you to aram12_ on Discord for the suggestion
  - Night positions on the track are hollow rings, and all positions are a little larger
  - Saved measure lines have their own patterns: red is a solid line, blue is a dashed line and green a dash-dot line
  - Race flags have their own shapes: a start flag, a pennant for checkpoints and a chequered flag for the finish
  - Compared voyages use colors that color-blind players should be able to tell apart
  - The save status dot changes shape while saving and when a save fails
- Zoomed out, the track shows fewer position dots, and the rest fill in as you zoom in

### Fixed
- Search areas farther than 5000 nm no longer shrink back to 5000 nm when Chartroom restarts. Thank you to Alex on Discord for the report

## 0.9.26

### Added
- Islands can now be automatically charted with the new `Island landfalls` setting in [Voyage Recorder 0.2.8](https://github.com/Skeptic043/sailwind-voyage-recorder/releases/latest)
- Landfalls clear nearby matching search areas and rough areas when automatic clearing is enabled
- Automatically charted Terra Incognita islands use short names such as Volcanic Bay #13

## 0.9.18

### Added
- 42 island outlines from Fluffy's [Terra Incognita](https://github.com/FluffyJesus/Terra_Incognita) mod join the mod islands pool for use with locations. Thank you to FluffyJesus for providing the island icons, and M.I.D.N for the suggestion

## 0.9.17

### Fixed
- `Game clock %` distances now match the game's with the TimeScale mod

## 0.9.14

### Added
- `Game clock %` in `Chart details`, the route panel and the dead reckoning panel (for users of the [TimeScale](https://github.com/NANDbrew/TimeScale/releases/latest) mod)

### Changed
- The save status at the top right is just a colored dot, with its status in the tooltip, so the buttons beside it no longer shift while saving
- Naming a location after a search area or rough area removes that area
- Placing a location selects it's name to allow typing a name without clicking the text box first

## 0.9.12

### Fixed
- On Mac, Escape closes menus, notes and the publish or save route panel after clicking something in them

## 0.9.11

### Added
- `View` > `Recorded track` can hide the lines connecting recorded positions
- `View` > `Recorded track` can hide Voyage Recorder locations recorded automatically or manually, including their wind and everything else recorded with them

### Changed
- Recorded track, route file and Chartroom Voyages commands moved from `File` to the new `Voyage` menu
- Renamed `Wind along the track` to `Wind direction`
- Removed `Save chart` (charts autosave)
- Movable panels don't get hidden behind sidebars when they are opened, closed or resized
- Menus and panel buttons now fit in narrow windows

## 0.9.8

### Added
- The `Add note` tool (`N`) places a note on the chart
- Notes written with Voyage Recorder appear on the chart when following or importing a recording
- The `Add encounter` tool (`E`) marks Random Encounters sightings: flotsam, whales, dense fog, fishing bonanza, intense storm, and fog or flotsam with whales
- Locations, encounters and note icons can be tiny, small, normal or large size, with a default icon size in `Settings`
- `Equipment` in the chart tools can limit recorded positions to what your instruments could reveal, with positions being only hidden until the feature is disabled again
- `Hotkeys` beside `Tools` and `Items` on the top of the application shows a small movable panel with Voyage Recorder's keys
- `Route` beside `Tools` and `Items` on the top of the application shows or hides the route panel
- `Key` beside `Tools` and `Items` on the top of the application, or `View` > `Track key`, shows a movable panel explaining each line, dot, arrow and flag on your track
- The `File` menu's `Share and race` section holds everything that works with Chartroom Voyages
- `File` > `Manage charts` shows your charts and folders as a tree, to rename, reorder, delete and move charts between folders
- `Save route to file` saves part of your Voyage Recorder track as a file
- Select the beginning and end of a track together (hold shift to select multiple) to `Connect` them together manually into one track
- Race starts, checkpoints and finishes marked with Voyage Recorder show as colored flags on your track
- `Compare a route` draws other players' routes beside yours with their wind, port visits and notes, `Go to` brings one into view, and `Show location by time elapsed` shows the route at a normal or sped up pace
- `Publish world/route` sends a route to [Chartroom Voyages](https://skeptic043.github.io/sailwind-chartroom-voyages/), publishing its world too if the site doesn't have it yet, and `Enter a race` checks a run against its race before sending it
- `Publish as race` under a planned route, or `Publish route as race` in the `File` menu, turns the route into a race anyone can enter, publishing its world too if the site doesn't have it yet
- `Browse worlds and routes` adds other players' routes as comparisons and can show a world's heatmap on the chart

### Changed
- Search areas now snap to an 8, 16 or 32-point compass instead of 16, 32, or 64
- Text is no longer able to be highlighted
- Very fast sailing, such as with the [propeller mod](https://github.com/DogEggz01/Propeller), no longer breaks your track into pieces
- Wind on your track is drawn in the same way as the wind markers for consistency
- The route panel can now be moved

## 0.8.11

### Changed
- Following or importing a Voyage Recorder recording only adds the latest game in that save slot, leaving out the track, ports and search areas of earlier games (needs Voyage Recorder 0.1.9)

## 0.8.9

### Added
- Follows recordings from Voyage Recorder, a new companion mod. `Follow live (Voyage Recorder)` automatically finds and lists your recordings
- Following a recording picks up where the chart left off and offers to add positions recorded while Chartroom wasn't following
- Separate `View` options to show or hide Coordinate Viewer and Voyage Recorder positions
- Search areas can switch between snapping to a 16, 32 or 64-point compass
- While using Voyage Recorder:
  - With `Port visits` on in Voyage Recorder, ports you stop at become locations in Chartroom
  - Reaching a port clears its search areas and rough areas. Turn this off with `Clear search areas and rough areas for ports you reach` in `Settings`
  - With `Missions` on in Voyage Recorder, `Search area` markers are added automatically as you scroll through the missions in your mission book or on a port's mission board
  - Recorded positions can show the current boat, its course and speed, wind direction and strength, and hull damage, as chosen in Voyage Recorder's config

### Changed
- `Coordinate Viewer` in the `File` and `View` menus is now `Recorded track`, since it covers both Coordinate Viewer and Voyage Recorder
- The last position of a recorded track sits above islands and locations
- Recorded wind is drawn as a larger feathered arrow on recorded tracks

### Fixed
- Bottleneck Isle ends up in the right place when importing a Scrambled Seas save map

## 0.8.0

### Added
- `Dead reckoning` tool (D)
- Select at least two Coordinate Viewer positions to see their distance and average speed. You can also save them as a route
- Use the `Tools` and `Items` buttons in the top bar to show or hide the side panels without opening the `View` menu
- Recorded wind appears along the Coordinate Viewer track and has its own toggle in `View`
- The `View` menu can show or hide DR positions

### Changed
- Coordinate Viewer positions keep their exact game time instead of rounding to the nearest minute
- The track leaves a gap after a jump, such as reloading a save or starting a new game in the same slot, instead of drawing across the chart
- Long Coordinate Viewer tracks draw faster, and undo no longer copies the whole track for every edit
- `Imported track` in the `View` menu is now `Coordinate Viewer track`. The final position is labelled `Last position`
- Wind indicators are centered on the point you place them instead of rotating around the placed location
- The route bar no longer shows the bearing of the first leg
- Paired fields stack in narrow side panels instead of squeezing together

### Fixed
- Corrected Coordinate Viewer wind directions. Coordinate Viewer records wind as an angle from east, but Chartroom treated it as a compass bearing. Charts from earlier versions are corrected when loaded
- A track crossing the chart’s east and west edges no longer draws a line across the whole chart

## 0.7.1

### Added
- `Circumnavigation` toggle in the route panel: routes take the short way around the world, wrapping across the chart's east and west edges
- Lock button for placed chart items
- `Lock selected` and `Unlock selected` in the `Edit` menu
- Several boats can be marked at one location

### Changed
- Zoom in much further

Thanks to cap'n beaver and herpderp for suggesting deeper zoom, cap'n beaver for several boats per island, and daniel prates for locking locations

## 0.6.13

### Added
- `Follow live` under `Coordinate Viewer` in the `File` menu adds your position to the chart each time Coordinate Viewer records it
- `Copy for SailMaster` in the route panel copies a route to paste into SailMaster's route box
- Coordinate Viewer positions can be selected, edited and deleted
- Islands on an imported Scrambled Seas map can be selected to add notes or remove them
- `Imported map` toggle in the `View` menu for charts imported from Scrambled Seas

### Changed
- Coordinate Viewer options have their own section in the `File` menu
- `Vanilla map` always shows the game's own map, separately from an imported one

### Fixed
- Coordinate Viewer positions show above route lines instead of behind them

## 0.6.10

### Added
- View toggles for chart tools that didn't have one yet, along with various sub-toggles
- Measure lines can now be saved in 3 colors: red, blue and green
- A new `Add waypoints` button that allows you to add waypoints to the end of a saved route
- Day and time entries for waypoints and wind indicators
- Import Scrambled Seas worlds from the scramble XML file
- `Border Expander winds` toggle under `Trade winds`, for its two southern trade winds

### Changed
- The `View` menu follows the order of the chart tools
- Checkboxes in the `View` menu no longer unnecessarily close the `View` menu (how annoying was that?)
- Charts reach 180° east and west for wider Scrambled Seas worlds
- `Trade winds` have their own toggle in the `View` menu instead of being locked under the `Vanilla map` toggle
- `Bigger text`, `Smaller text` and `Match Windows text size` moved to a `Text` submenu in `Help`

### Fixed
- Long messages, such as import errors, stay on screen long enough to read

Thanks to yogos for suggesting the search area toggles, kept lines, adding to saved routes, day and time for waypoints and winds, and the `Measure line` toggle

## 0.6.5

### Added
- A new `Island outlines` toggle in the View menu
- Small icons on each chart tool

### Changed
- The measure line stays on the chart until you delete it or measure a new one
- Drag either end of a selected measure line to adjust it
- The View menu's `Bearing lines and fixes` toggle is now `Measure line` and applies to measure lines

### Removed
- Clear bearing lines from the File menu

### Fixed
- Route speed arrows step in whole and half knots instead of 3.1, 3.6, 4.1

## 0.6.3

### Added
- Bottleneck Isle from Better Ports in the island library

### Changed
- Reworked region filters for island selection to make more sense
- Boats are sorted by region then size, with mod boats being grouped together

### Fixed
- Rock of Despair is no longer marked as a secret island

## 0.6.1

### Added
- Sailwind Chartroom is now available for macOS users
- Vanilla map toggle in the View menu along with optional secret islands and trade winds toggles
- The unnamed Fire Fish Lagoon islands can be placed one at a time
- 32-point compass for directions and snapping, such as NbE and SWbS
- Search areas can show an island chosen from the island library
- Overlapping search areas for the same place share one island where they meet
- Locations can hide their name on the chart

### Fixed
- Sen’na and Fire Fish Town outlines sit on their location instead of off to one side
- Fire Fish Lagoon rocks and small islands were added to the island selection that were previously missing
- Nearby names (such as On’na and Sen’na) both show unless the text would overlap

## 0.5.5

### Initial Release
- Chart locations, rough areas, search areas, routes, winds, boats and Coordinate Viewer tracks
- Island library with native island outlines
- Saved routes stay on the chart and can be edited
- Resolving a search clears every search with the same name
- Automatic saving with a copy from the previous launch
- Import and export of charts, backups and location lists
- Chartroom and Sailwind paper themes, each in light and dark
- Settings window for tool shortcuts, theme, interface size and update checks
- Update checks and one-click updates

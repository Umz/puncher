# Platform Punch Off — TODO

## Next up (open items)
In rough priority order. Completed work is kept below for reference.

**Release checklist:** `env.js` → `GAME_ENV = 'prod'` and `SCREENSHOT_KEYS = false`; `itcn.v5.js` → `DEV_TEST = false`; `npm run build`; zip the contents of `dist/` (index.html at the zip root).

1. [ ] **Play-test on real hardware** (desktop, phone, a TV browser). Check the new contact timing and blast-off feel at the fastest lane speeds (260 ms Normal, 182 ms Hard).
2. [ ] **Combat balance play-test:** meter gains (15 / 25 / 20), 2 %/s regen and the enemy's 50/50 special/stun choice are first guesses. Also decide whether later opponents should get tougher now that HP no longer scales by round (e.g. more damage, faster enemy meter).
3. [ ] **ITCN mode play-test:** reaction times (Normal 1050 / Alt 700 ms), the 30 % tough chance and the crowd spacing are first guesses (GDD §23). Test with a real partner message; the dev path is `ItcnLink.setLive(true); ItcnLink.receive({ character: 'alt' })`.

## ITCN mode: Dike Nwaanyi (GDD §23)
- [x] Partner message `{ character: 'normal' | 'alt' }` unlocks Dike / Nwaanyi on the character select while the link is live.
- [x] Player holds the middle; 30 / 50 / 100 opponents on Easy / Normal / Hard jump in from both sides and queue; one attacks at a time.
- [x] Normal: marker on the next attacker, more time. Alt: no marker, closest attacks, 30 % need 2 hits (blocked or sent to the back of the queue).
- [x] Up: super clears the facing side. Down: stuns everyone for 3 s.
- [x] HUD shows only the player. Classic's ITCN intro plays first; Dike's "…" ending after 30.
- [x] Trophies: Warrior always, Dike Nwaanyi on Alt.
- [x] Harder: at most 4 on the platform, 100 ms less reaction time (Normal 1050 / Alt 700 ms; floors 620 / 400 ms), player panel centred.

## Boss battle: Classic (GDD §22)
- [x] Classic appears after 10 wins with 300 % HP; round box shows Boss.
- [x] Intro cutscene by difficulty and character (typed dialogue box, Select to advance, Esc to skip), then Get Ready.
- [x] Ending line by character, then Complete! → main menu. Completed difficulties get a ★ in Options.
- [x] ITCN dialogue and Dike's ending stored for later.

## Combat: percentage damage, specials and stuns (GDD §21)
- [x] 15 % per hit for both fighters; both start each round at 100 % (opponent HP no longer scales by round).
- [x] Difficulty sets the player's hit damage: Easy 15 %, Normal 12 %, Hard 9 %, so harder levels need more hits per round (7 / 9 / 12). Opponents still hit for 15 %.
- [x] Classic doesn't regenerate on Hard.
- [x] Special bars for both. Player: PERFECT +15, BONUS +25. Enemy: +20 per player mistake.
- [x] Back always blocks: perfect wrong-key block = no damage; imperfect wrong-key block = 5 % chip; correct perfect block = PERFECT + meter.
- [x] Constant regeneration: 2 % per second for both during the fight.
- [x] Up / Down icons above the lane box when the player's bar is full (clickable).
- [x] Special (Up): charge with rising sparks, slow-motion zoomed head dive (first swim frame) with a beam trail, 50 % damage.
- [x] Stun (Down): three stomps with violent screen and platform shake. Enemy stunned = next 3 keys free Forward attacks; player stunned = next 3 keys crossed, guaranteed hits.
- [x] Enemy AI uses a full bar (50/50 special or stun).
- [x] HUD: health % and special bars moved directly beneath the platform, grouped around centre.
- [x] Swipe up / down for special / stun on touch.
- [x] Opponents warp in behind the round box and drop onto the platform (Smash Bros. style), with a landing thud.
- [x] Heal shield centred on the player's body, allowing for the transparent padding in both the sprite and the shield frames.
- [x] How to Play: "Does" column (Special Attack, Stun Attack, Defend, Attack, Pause).

## Assets
- [x] Fixed: after quitting to the main menu the hidden round kept running (ITCN crowds kept attacking, deaths were recorded, the HUD could reappear over the menu). The round now freezes while on the menu.
- [x] Fixed: resuming from pause in ITCN mode threw an error (it tried to re-time a key lane that mode doesn't have), leaving the game stuck.
- [x] Removed unused `game_start.ogg` and `DEV_TEST_SETUP`.
- [x] Q / E screenshot keys behind `SCREENSHOT_KEYS` in `env.js` (off by default).
- [x] Polish items (special/stun sounds, boss feel, platform fragment art, fairy reactions, Space pack leftovers) handled outside this list. Credits for the purchased Space Shooter Pack not required.
- [x] Removed `allsheet.png` / `allsheet.json` (v1 atlas). The hit spark, dust and platform rock are now pixel art drawn in code (`src/graphics/pixelArt.js`), same pixels and colours.

## Background life & finishing FX (Space Shooter Pack)
- [x] Distant platforms drift left with the clouds every 9–20 s (max 2 at once), small and hazed blue. Each carries nobody (35%), one idle fighter (35%) or two fighters trading punches and kicks (30%) (GDD §20).
- [x] Distant platforms have depth: smaller (further) ones always sit behind bigger (closer) ones, move slower, and are darker in the haze.
- [x] Ship launch: the pack's ship rises out of the far cloud layer and climbs off into space, shrinking, with an animated engine flame. First after 8–15 s, then every 25–45 s.
- [x] Bean bolts streak right-to-left across the sky with the wind (every 1.4–3.8 s).
- [x] Shoter 3, 4, 11 and 12 sparks rise upward out of the clouds and fade (every 0.7–1.9 s).
- [x] Onda ring on the final (knockout) hit, at the point of contact.
- [x] Heal: when the next opponent lands and the player leaves the victory pose, a shield bubble and white flash play and the player's HUD refills to 100% at that moment.

## Fairy spectators
- [ ] **Hidden for now:** may not fit the game lore well enough. The implementation is retained and can be re-enabled with `FAIRY.ENABLED`.
- [x] Fairies (`bg_fairy.png`) can fly in from off-screen left and right, then float around the platform, facing the fight, drifting and blinking (GDD §19).

## Project structure
- [x] `src/` grouped by purpose: `config/`, `audio/`, `data/`, `input/`, `graphics/`, `utils/`, `objects/`, `scenes/`, `states/`, and `ui/` (see README). Removed the old flat copies and empty legacy `system/` files.

## Menus & dialogs
- [x] **Keep Going** between rounds uses the pixel-window style: a centred-title banner near the top, no buttons.
- [x] **Game Over** uses the same window as **Quit?**, with a centred title, no X or `[ESC]` (Esc/Back are ignored), and **Yes** / **No** instead of the tick and cross. Yes retries the round; No returns to the main menu.
- [x] **Options** on the home screen (Music, Sound FX, Difficulty).
- [x] Difficulty can only be changed from the home screen. In the pause menu it's shown but locked.
- [x] One shared window module (`src/ui/menuWindow.js`) for pause, options, game over and banners; the old tick/cross screen is removed.
- [x] Pause zoom raised to 4.5× so the hanging fragments and glow stay out of the paused view.

## Background
- [x] Removed the image behind the clouds (v1 statue).
- [x] Sky: gradient from dark to light blue, with star clusters in both top corners (some twinkle).
- [x] Cloud tops: bright white pixel rim plus a soft glow, for a strong edge against the sky.
- [x] Platform rocks drop from anywhere along the underside, edge to edge, less often (every 2.6 s, was 1.2 s).
- [x] Bottom-aligned cloud layers 6, 5, and 2 scroll at increasing speeds; layer 6 uses `clouds/6.png` with a glow/rim effect, and layer 2 renders in front of the fighters.
- [x] Floating platform (suggestions 1, 4, 5, 6):
  - **Gentle bob:** ±3 px over 3.6 s, whole pixels. The platform, fighters, their shadows and the rock spawn points move together.
  - **Underside detail:** four rock fragments hovering beneath, out of time with the bob, plus a warm glow pulsing under the platform. The fragments are placeholder art drawn in the platform's own underside colours; replace them with real art when it's ready.
  - **Wind wisps:** faint blue-white streaks rising past both edges.

## Fighters & character select
- [x] Characters stand centred on the platform's top surface, with a small drop shadow beneath each. *(Anchored on the body centre and feet, measured from the sprite sheets. The shadow shrinks and fades as a fighter leaves the ground.)*
- [x] Characters touch each other with the attack animations. *(The lunge stops exactly where the punch or kick frame's leading edge meets the defender's body. The defender ducks or reels and is pushed back at the moment of impact. Attacks are 70% punches, 30% kicks.)*
- [x] Defeated characters blast off the platform, Smash Bros. style. *(Hitstop flash, then a spinning launch up and away with a spark trail. An orange glow and burst fire at the screen edge where they leave.)*
- [x] The winner holds the victory pose until the next opponent has landed on the platform.
- [x] Player names confirmed: **Ugo** and **Ganiru**.
- [x] Character descriptions on the select screen. Ugo: *Calm and collected, with a keen eye and sharp reflexes.* Ganiru: *Strong and stoic, with powerful hands and legs.*
- [x] Character select after **Start Game**: choose **Ugo** or **Ganiru**. *(Animated cards; Left/Right, Enter, Esc; mouse/touch. It remembers the last pick, and the choice sets the sprite, HUD name and head.)*

## Main menu and loading
- [x] Create a splash screen with the game icon, Umz Games logo, and centered content. Show `Loading..` while assets load; when loading completes, show `Press SPACE to Play` and wait for keyboard or pointer/touch input before opening the main menu. Use that interaction to unlock/start audio. *(Any key works, not just Space, so TV remotes can start it.)*
- [x] Play `public/assets/sounds/interconnect-splash.mp3` when the splash screen is touched/clicked. *(Also plays when it's dismissed with a key.)*
- [x] Center the main-menu game logo horizontally, position it 15% from the top, and limit its maximum size to 20%.
- [x] Put the main menu inside a simple pixel-UI-style box, using a brown similar to the platform color. Refine the styling later.
- [x] Make unselected menu items flat and grayscale. Style the active item in the theme color with a 5px vertical black drop shadow and a slow swaying animation.
- [x] Use these menu items: **Start Game**, **How to Play**, and **Credits**.
- [x] Use Bungee Inline for menu items.
- [x] Use Bungee for submenu titles. *(Also the in‑game Try Again / Keep Going title.)*
- [x] Add full keyboard navigation for the main menu and submenus. Put an **X** button and an `[ESC]` hint at the top of each submenu.
- [x] Style submenus as pixel-style windows matching the main menu, with a title bar and separate content area.
- [x] Use Kanit for all other text.
- [x] Read the version from `env.js` and remove the hard-coded version value from `src/config/constants.js`.

## HUD — character-focused redesign
- [x] Each character's head at the bottom of the screen, facing the other fighter, with a large damage percentage (100% → 0%, white → orange → red → dark red). *(Names are shown by the round box.)*
- [x] Scrolling key lane above the characters in a 60% black bar with fading edges and a hit box. Keys are grayscale until they're in the box. *(GDD §15.)*
- [x] Round number in a pixel-style box, one circle below it per victory.
- [x] Character names left and right of the round box, angled slightly outward.
- [x] **PERFECT** and **BONUS** feedback that jumps outward from the player.
- [x] Touch/mouse drag trail that becomes a direction arrow, then fades.
- [x] Pause button (red box, **||** in Bungee) centred above and overlapping the round box.
- [x] Pause screen: zoom to an empty view, **Resume** / **Options** (sound sliders, Easy/Normal/Hard) / **Quit** (with confirmation). On resume, the camera returns with a **Get Ready** 3–2–1 countdown. *(GDD §16.)*
- [x] Difficulty curve: 500 ms start, −40 ms per win, 260 ms floor, reset on menu restart (GDD §7).

## Step 1 — Rebuild
- [x] Extract the v1 game logic from the minified bundle and document it (`GDD.md`)
- [x] Port to Phaser 4.2.1
- [x] DOM UI built in JS (`src/ui/ui.js`)
- [x] Migrate v3 APIs (`tweens.chain`, `setTintMode(FILL)`, `add.particles`)
- [x] Fix v1 input/listener bugs (GDD §12)
- [x] Headless smoke tests

## Step 2 — Improve
- [x] Touch / mouse fight controls (swipe)
- [x] Opponent display names (random name per opponent sprite)
- [x] **PC numpad and WASD:** numpad 8/2/4/6/5 (PC layout, 8 = up) and W/A/S/D alongside arrows and remote digits. Numpad and top-row digits are different key codes, so they don't conflict. NumLock off works too.
- [x] **Auto-pause:** pause instantly when the window loses focus or the tab is hidden. Losing focus during the resume countdown goes back to the pause menu.
- [x] Footer logo: fine as it is (no change).

## Step 3 — Rebrand & interconnect
- [x] ITCN pairing widget with connection UI, IndexedDB identity, status/message polling, and API sends; gameplay is ITCN mode (GDD §23).
- [x] Apply the current Umz Games brand (logo, palette, type) — needs the brand kit
- [x] Shared Umz Games shell: boot splash, settings, cross‑promo / game hub links
- [x] Shared save / profile and leaderboard integration *(local stats and settings are saved separately)*
- [x] Analytics events (round reached, retries, play time; the local save tracks these)
- [x] Version 2 store/portal listing and release build (minify, cache‑busting). Page set up on GameJolt.
- [x] GameJolt trophies: the private key ships in the client; accepted risk at this scale.
- [x] Build uses relative paths (`base: './'`, `assets/...`) so it runs from the portal's subfolder; favicon linked.

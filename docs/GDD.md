# Platform Punch Off — GDD (v2 rebuild baseline)

Status: **v2 in progress**. The v1 `allsheet.png` atlas is gone; its last three uses (spark, dust, rock) are drawn in code. §§1–12 started as the v1 game *as shipped* (reverse‑engineered from the v1 bundle) and are updated where v2 changes behaviour. §13 is the v2 front end (splash + main menu); §14–16 are the v2 HUD, key lane and pause. Improvements belong in `TODO.md` until they are agreed, then move here.

## 1. Concept
One‑button‑pair reaction fighter. Two pixel fighters stand on a floating platform in the sky. An arrow appears; press the matching direction before the timer runs out. Win a round by draining the opponent's health; each win raises difficulty. Built for Smart TV remotes (arrows / number keys / OK / Back).

## 2. Platform & tech
| Item | Value |
|---|---|
| Engine | Phaser **4.2.1** (was Phaser 3.5x) |
| Language | Plain JavaScript ES modules, bundled with Vite 6 (`npm run dev` / `npm run build`). `base: './'` and `assets/...` URLs are relative, so `dist/` runs from any folder |
| Renderer | `Phaser.AUTO`, `pixelArt: true` |
| UI | DOM overlays created in JS (`src/ui/ui.js`), styled by `src/css/style.css` |
| Resolution | 320 px high. Width 640, or `ceil(320 × aspect)` if window aspect > 2 (measured once at load) |
| Scaling | `Scale.FIT`, centred. Letterbox shows the top sky colour (#0f1846) above and the cloud colour (#dbfbff) below, split at 50 % |
| Fonts | Google Fonts: *Bungee Inline* (main‑menu items), *Bungee* (submenu and choice titles, X button), *Kanit* (everything else) |
| Version | `VERSION` in `src/config/env.js`, shown bottom‑right of the menu |
| Save | `src/config/gamesave.v2.js` uses IndexedDB (`{GAME_ENV}-Puncher`) for progress, play time, retries, deaths, rounds, completion counts, character selections, the last selected character and settings; controlled by `PERSIST_LOCAL_DATA` |

Play time counts active gameplay, including ready screens and combat cinematics, but excludes paused, hidden, and menu time. A round is counted when its fight starts (including retries and the boss); retries are counted only when the player chooses to retry.

## 3. Controls
| Action | Keys |
|---|---|
| Back (defend) | ←, `A`, numpad `4`, remote `4` |
| Forward (attack) | →, `D`, numpad `6`, remote `6` |
| Up (special attack, full bar) | ↑, `W`, numpad `8`, remote `2`, or the HUD Up icon |
| Down (stun attack, full bar) | ↓, `S`, numpad `2`, remote `8`, or the HUD Down icon |
| Select | Enter, Space, numpad `5`, remote `5` |
| Back | Backspace (in a fight: pause) |
| Pause | Esc, P, Backspace, the HUD **\|\|** button, or automatically when the window loses focus or the tab is hidden |
| Freeze frame for manual screenshots | `Q` freezes the active game frame in place; `E` resumes. Only when `SCREENSHOT_KEYS = true` in `env.js` (off for release) |
| Swipe | Drag left = Back, right = Forward, up = Special, down = Stun (touch or mouse, during a fight) |
| Close submenu | Esc, Backspace, or Select (activates X) |
| Splash | Any key, click or tap |

- **Remote digits** are the top‑row key codes TV remotes send, laid out like a phone keypad (2 = up).
- **PC numpad** keys are separate codes in the keyboard layout (8 = up), so the two don't conflict. With NumLock off the numpad sends arrow keys, and numpad 5 sends "Clear" (code 12), which is bound to Select.
- Menu items, submenu X buttons, the Retry/Quit choices, the pause menu and the character cards are also clickable. Fight input on touch/mouse is the swipe (§15.3).

## 4. Scenes
| Scene | Role |
|---|---|
| Preload | Loads the character sheets, platform, clouds, Space Shooter strips and sounds, builds the animations, draws the code textures (`wind-circle`, shadow, blast glow, and the pixel-art spark / dust / rock from `graphics/pixelArt.js`), launches Background, then hands over to the splash (§13.1). Menu launches after the splash closes |
| Background | Gradient sky, corner star clusters, glowing scrolling clouds, dust and wind particles. Its camera is the one that shakes on hits |
| Game | Platform, two fighters, hit particles, state machine, pause (§16) |
| Menu | Logo + Start Game / How to Play / Credits, submenus, version, brand (§13) |

## 5. Screen flow
**Splash** (§13.1) → **Menu**
- **Start Game** → **Character select** (§17) → Game. First time: start the Game scene. After an exit: unhide the Game scene, reset run (`restartFromMenu`) and advance its state.
- **How to Play** / **Credits** → submenu (§13.3).
- **Esc / Back** on the main menu → selection returns to Start Game.
- v1's **Exit** item and the highscore line were removed in v2.

## 6. Game state machine (loops Ready → Fight → Choice → Ready)
### Ready (1500 ms)
- `resetRound()`: tween in any fighter with alpha 0 (a new random opponent if the opponent died), refill HP to max, update the HUD (round, wins, names, heads, percentages), show it, save.
- "Get Ready." blinks (0.75 s CSS blink).
- At 1500 ms: play `game_battle_start` and go to Fight.

### Fight (v2: scrolling key lane — full spec in §15)
- Keys scroll right→left into a hit box. The key **in the box** is the one to press.
- **Key sequence:** random Left/Right with an anti‑streak rule (literal port of v1 `setNextButton`). In practice the same key never appears 3 times in a row.
- **Outcomes:** judged on the key in the box. Damage, meters, specials and stuns are in §21.
- v1's Backspace forfeit is gone: Backspace now pauses, and Quit is in the pause menu.
- `playTime` accumulates while in this state (not while paused).

### Round end (checked after every exchange)
- **Win:** `roundsWon++`, highscore = max(highscore, roundsWon), timer gets harder. On the final impact the opponent blasts off (§8.3), random `game_die1–4` as it leaves the screen, and the player holds the victory pose.
- **Lose:** the player blasts off, `game_die5`, and the opponent holds the victory pose.
- Then: `roundsPlayed++`; hide the HUD; go to Choice. Both fighters start every round at 100 % (§21); the v1 HP scaling by round is gone.

### Choice
Both use the shared pixel window (`src/ui/menuWindow.js`, §16.2) with a centred title and no X or `[ESC]`.
- **After a win:** a **Keep Going** banner near the top ("Next opponent incoming..") for 3000 ms. No buttons and no input; the winner's victory pose stays visible below. Then Ready.
- **After a loss:** **Game Over** window, centred: "You almost had it. Try again?" with **Yes** (default) / **No**, side by side.
  - Yes = retry the **same round** (roundsWon is kept, `retries++`).
  - No = exit to Menu (music stops, `menu_close`, Game scene hidden but still running).
  - Left/Right (or Up/Down) to choose, Select to confirm, or click/tap. Esc and Back do nothing: a choice is required.

## 7. Difficulty
Round 1 starts at a **500 ms** key interval on Normal. Each win reduces the interval by **40 ms**, down to a **260 ms** floor, so the controls scroll faster and the hit window tightens as the run progresses. Easy/Normal/Hard multiply the interval by 1.5/1/0.7 (§16.3).

The player's hit damage also drops with difficulty, so harder levels need more hits per round:

| Difficulty | Player hit damage | Hits to clear 100 % | Hits to clear Classic (300 %) |
|---|---|---|---|
| Easy | 15 % | 7 | 20 |
| Normal | 12 % | 9 | 25 |
| Hard | 9 % | 12 | 34 |

(Before regeneration, specials and stun free hits.) Opponents always hit the player for 15 %. On **Hard, Classic doesn't regenerate**, so his 34 hits stay 34; specials (50 %) shorten the fight. Values: `DIFFICULTY[key].hitDamage` / `.bossRegen`.

Starting or restarting a run resets both the interval and the counter to the Round 1 value.

## 8. Fighters
- **Player:** chosen on the character select screen, **Ugo** (`player_ugo.png`) or **Ganiru** (`player_ganiru.png`). The default is Ugo, and the last pick is remembered for the session.
- **Opponents** pick a random sprite and name group: `enemy_topless.png` → Max, Maddox, Mack, Miles, Mitch; `enemy_topless_cap.png` → Richy, Rup, Robbie, Rocky, Ryan; `enemy_green_top.png` → Pete, Pablo, Pat, Parker, Porty; `enemy_green_bally.png` → Barry, Bally, Bobby, Bret, Brando. The name and head are shown in the HUD. The boss, **Classic** (`boss_jem.png`), appears after 10 wins (§22).
- **Sheets:** 6×6 grids of 32 px frames. Idle 0–3, run 6–11, jump 12–14, swim 18–23, punch 24–26, kick 27–28, hit 30, win 31, KO 32, duck 33.

### 8.1 Placement (`src/utils/spriteMetrics.js`)
- Each sheet is measured from its pixels: idle body centre and feet, and the reach of the punch frame (26) and kick frame (28) past the body centre.
- Fighters are scaled ×2, anchored on the body centre at the feet, and stand on the centre of the platform's top surface: 17 px below the image top, x = platform centre ±28 (56 px between body centres). The opponent faces left. Phaser 4 mirrors a flipped sprite inside its frame box, so its origin x is mirrored as well (`1 − centre/32`).
- **Drop shadow:** a 26×6 black ellipse at 35 % under each fighter, on the surface. It shrinks and fades with height (gone at 50 px) and follows the fighter's alpha and warp scale.

### 8.2 Exchanges
- Health and round logic resolve when the key is judged. The visuals play out at the moment of contact.
- **Strike:** 70 % punch, 30 % kick. The attacker lunges (80 ms, ease‑in) until the punch or kick frame's leading edge meets the defender's body edge. The animation is timed so the reach frame shows on contact. It holds for 50 ms, then steps back (100 ms) to idle.
- **Impact:**
  - Blocked: the defender ducks and is pushed back 3 px (`game_block`).
  - Hit: the defender takes the hit pose, flashes #cccccc for 150 ms, is pushed back 6 px, with sparks off the front edge, a shake and `game_punch`.
- If a new exchange starts before a strike lands, the pending impact resolves immediately, so no hit is lost at fast lane speeds.

### 8.3 Knockout (Smash‑style blast‑off)
- 110 ms hitstop: hit pose and white flash, with a doubled screen shake.
- **Launch:** the KO frame spins (2.5 turns) around the body's middle. The fighter travels 650 ms away from the opponent and off the screen side, rising 30 % of the screen height. A spark trail follows. The shadow disappears as it lifts off.
- **Exit:** an orange additive glow expands at the screen edge, with an 80‑particle burst, a 260 ms shake and the death sound.
- **Winner:** holds the victory pose (frame 31) from the end of its last move until the next fighter has finished warping onto the platform, then goes back to idle.

### 8.4 Warp in
- **Player:** the body is reset (position, angle, anchor, tint), then alpha 0→1 and scaleX 0→2 over 500 ms Circ.Out, with `game_warp`.
- **Opponents (Smash Bros. style drop):** the warp appears at the screen centre with its feet at y 26, behind the HUD round box: jump frame, white flash, alpha 0→1 and scaleX 0→2 over 300 ms, with `game_warp`. It hovers up 6 px (160 ms), then falls onto its spot (380 ms Quad.easeIn, legs-down frame 14), drifting from the centre to its x. Landing: duck pose for 140 ms, a dust burst, a light shake, a 3 px platform jolt and `game_block`. The shadow fades in as it falls. Timings are in `TUNING.DROP_*`.

## 9. FX
| FX | Config |
|---|---|
| Wind | Visible soft white dot drifting left at 0.07×W px/s. Every 2.5 s it teleports to a random spot in the top half with vy = ±0.15×speed. A trail emitter follows it (50 ms, 1.5 s life, scale 1→0, alpha .5→0) |
| Dust | `px-dust` (4×2 pixel rock, drawn in code) across the screen every 500 ms, drift up‑left, spin 0→360, alpha .5→0, 2.5 s |
| Platform crumble | `px-rock` (7×4 pixel rock in the platform's colours, drawn in code) from a random point along the platform's underside contour (edge to edge, measured from the image), one every 2600 ms, slight sideways drift and spin, gravity 120 |
| Hit sparks | 70 × `px-spark` (3×3 orange plus with a yellow core, drawn in code) burst at the struck fighter's facing edge, 0.4–0.6×W px/s horizontal, ±96 vertical, 750 ms |
| Shake | Background camera, 100 ms, 0.02 intensity (doubled on a knockout; 260 ms / 0.035 at the blast edge) |
| KO trail | `px-spark` every 18 ms behind a blasted fighter, scale 1.2→0, 380 ms |
| KO edge burst | 80 × `px-spark` radial burst + `blast-glow` (tinted #ffb347, additive) at the exit point |
| Sky | Vertical gradient (1 px canvas texture stretched): `#0f1846` top → `#203f8c` 30 % → `#4a86d6` 55 % → `#8ac6f4` 75 %. The v1 statue is removed |
| Stars | 46 per top corner, seeded so they're identical every visit. Placed within 170 px of the corner, densest near it and fading with distance. ~14 % are 5×5 four‑point sparkles near the corner, the rest 1 px dots. White/warm/cool tints; sparkles and ~25 % of dots twinkle (alpha yoyo 0.7–2.2 s) |
| Clouds | Bottom-aligned parallax order is 6, 5, 2 (layers 4 and 3 are unused). Tiles repeat and scroll horizontally only. Layer 6 (`clouds/6.png`) scrolls at 6 px/s with a soft white glow and crisp silver rim; layer 5 scrolls at 8 px/s and layer 2 at 14 px/s. Layers 6 and 5 sit behind the platform and fighters; layer 2 renders in front |

## 10. Audio
| Key | Volume | Use |
|---|---|---|
| mus_fight | 1, loop | Starts with Game; stops on exit to menu |
| interconnect-splash (.mp3) | 1 | Splash dismissed (key, click or tap) |
| menu_move / click / play / close | 1 | Menu & choice. `menu_close` also plays when a submenu closes |
| game_battle_start | .3 | Fight begins; also when play resumes after the countdown |
| game_punch / block | 1 | Exchanges |
| game_warp | 1 | Fighter warp‑in |
| game_die1‑5 | .3 | Knocked‑out fighter leaves the screen (die5 when it's the player) |

Volumes are multiplied by the **Music** (mus_fight) or **Sound FX** (everything else) setting. No more than 5 concurrent instances of any one key.

## 11. HUD (DOM)
v1's HP bars and single arrow were replaced in v2 — see §14.

## 12. Fixes applied in the port (bugs, not design)
| v1 bug | Effect in v1 | Port |
|---|---|---|
| `off("keydown-SPACEBAR")` (wrong name) | Space handlers from the Choice screen pile up. After several losses, one Space press retries several times and skips states | Controls are tracked and removed correctly |
| DOM `addEventListener` re‑added each time Menu relaunches | After the first exit to menu, clicking Play fires twice and skips "Get Ready" | One `onclick` per element |
| `Jukebox.stop(key)` received a string | Music restart guard never fired | Fixed (no audible change) |
| Copy typos ("avaialble", "charactrers") | — | Fixed |

## 13. v2 front end
Palette (sampled from the art): platform `#763020`, highlight `#aa482b`, shade `#4e1f17`, outline `#14080b`, theme orange `#da9637`, ink `#3d1a23`, idle gray `#a3a3a3`. Defined as CSS variables in `:root`.

### 13.1 Splash (`src/ui/splash.js`, DOM)
- Black full screen. Centred column: game icon (`puncher-icon.png`, ≤ 35vmin / 256 px), Umz Games logo (≤ 50vw / 256 px), status line in Kanit.
- While Phaser preloads: `Loading..`. When preload completes: `Press SPACE to Play` (blinking).
- **Any key** (modifier keys and key repeats ignored), **click** or **tap** dismisses it. Within that gesture: resume the Web Audio context and play `interconnect-splash.mp3` (2.95 s).
- Events are allowed to propagate so Phaser's own unlock listener also runs and clears `sound.locked`.
- 0.5 s fade, then the Menu scene starts. The delay also stops the dismissing key from selecting a menu item.

### 13.2 Main menu
- Game logo: centred horizontally, top edge at 15 % of screen height, max height 20 % (max width 90 %).
- Items in a pixel‑UI box (`.pixel-box`): platform‑brown fill, 4 px hard outline with notched corners, 4 px light top‑left and dark bottom‑right bevel, soft drop shadow. Centred at 62 % height.
- **Start Game**, **How to Play**, **Options**, **Credits** in Bungee Inline, uppercase. **Options** opens the shared window in options mode (§16.3); the logo and menu hide while it's open.
- Unselected items: flat gray, no shadow. Selected item: theme orange, `0 5px 0 #000` text shadow, ±3° sway over 2.4 s (disabled under `prefers-reduced-motion`).
- Keys: Up/Down (wrapping), Select, Esc/Back → Start Game. Mouse: click an item.
- Footer: Umz Games brand + © centred at the bottom, version bottom‑right.

### 13.3 Submenus (How to Play, Credits)
- Top row of the panel: `[ESC]` hint and an **X** button (pixel style, Bungee). Title in Bungee.
- While open, Up/Down scroll the panel (40 px steps; the panel is capped at 85vh). Esc, Backspace or Select closes it, and the main‑menu selection stays on the item that opened it.
- Mouse: X or the dimmed backdrop closes it. Clicks inside the panel don't.

## 14. v2 HUD (`src/ui/hud.js`, DOM)
Character‑focused, Smash‑style: information sits near the fighters.

**Layer.** `#hud-container` is sized and positioned over the game canvas (ResizeObserver + window resize). `--u` = one game pixel in CSS px, so the HUD scales with the art. All sizes below are game px.

| Element | Spec |
|---|---|
| Round box | Pixel box (platform brown) at the top centre, 14 from the top. "Round N" in Bungee, 9 px, white |
| Win circles | One orange circle (4 px) per win in this run, below the round box. Wraps at ~10 per row |
| Pause button | Red pixel box with **||** in Bungee, centred above and overlapping the round box. Only shown in Ready/Fight |
| Names | Left of the round box (player "UGO", rotated −6°) and right of it (opponent key, +6°). Kanit, white with an ink outline |
| Fighter panels | Either side of the platform, 104 from the screen centre, top at y 140 (level with the fighters). Head + health % on one row, special bar below. Player on the left (right-aligned), opponent on the right |
| Heads | Cropped from the first idle frame in each character sheet at ×2. Player facing right, opponent mirrored |
| Health % | Beside each head, Bungee 16 px with an outline, on the side nearer the centre. `round(hp)`, 100 % → 0 %. Colour blends white (100 %) → orange (67 %) → red (33 %) → dark red (0 %). Bumps when it drops (not on regeneration) |
| Special bars | 82 × 6, dark track, 1 px outline. Player: orange, fills left→right. Opponent: red, fills right→left. A full bar flashes |
| Up / Down icons | `hud_up` / `hud_down` at 14 px, side by side above the lane box, bobbing, only while the player's bar is full. Clickable / tappable |
| Get Ready | Bungee, white with an outline, blinking, at 72 % height |
| Countdown | Bungee 40 px, orange, at 58 % height (resume only) |

The HUD shows during Ready and Fight and hides at round end, during the pause zoom and in menus.

**Dev preview:** `?hudPreview=1` (Vite dev only) shows a static HUD (round 3, 2 wins, 100 % vs 67 %, a lane of keys). Space plays PERFECT + BONUS, dragging shows the swipe trail, Esc returns to the menu.

## 15. Key lane (`FightState` + `Hud.lane`)
### 15.1 Layout
- A black bar at 60 % opacity, 180 × 18, centred at 40 % of the height (above the fighters). Both ends fade out.
- Hit box: 20 × 18 orange outline, its centre 40 from the lane's left edge.
- Keys: `hud_left` / `hud_right` at 12 px. Grayscale until they're inside the box, then full colour. A hit key bursts out; a wrong or missed key drops out tinted red.

### 15.2 Timing
- `interval` = response time (§7) × difficulty time scale (Easy 1.5, Normal 1, Hard 0.7).
- Keys are scheduled on a fight clock `interval` apart and travel `40 px` per interval, so exactly one key is ever in the box.
- A key's hit window is ±`interval`/2 around its arrival at the box centre. The windows tile, so the box always holds one live key, as in v1.
- The first press inside a window resolves that key (§6 outcomes). Presses with no key in the box are ignored.
- 8 keys are kept queued. A fight starts with the first key one spacing right of the box.
- Pausing freezes the clock. On resume, the queued keys are re‑timed from the current clock, which picks up any difficulty change.

### 15.3 Swipe input (`src/input/swipe.js`)
- During a fight, a touch or mouse drag of ≥ 24 CSS px is Back or Forward when mostly horizontal, and Up (special) or Down (stun) when clearly vertical (|dy| > 1.25 |dx|). Drags that start on buttons or menus are ignored. `touch-action: none` on the page.
- While dragging: a white trail with a dark edge that fades after 160 ms.
- On release: an orange arrow along the swipe pointing in the detected direction, which fades over 260 ms.

### 15.4 Feedback pop‑ups
- **PERFECT:** correct press within the central third of the hit window (±`interval`/6). Orange.
- **BONUS:** every 5th correct press in a row. Yellow, 140 ms after any PERFECT and 12 px lower. Wrong presses and misses reset the streak.
- Both start at the player and jump outward (left, slightly up), then fade (900 ms). Visual only, with no score effect yet.

## 16. Pause
### 16.1 Flow
1. **Pause** (Ready or Fight only): Esc / P / Backspace / ||. Tweens, animations and the scene clock pause, and the HUD hides.
2. Game and Background cameras zoom to 4.5× and pan so the view's bottom edge meets the bottom of the world (open cloud; the platform, its fragments and glow out of view). This takes 600 ms, Sine in/out.
3. The pause window opens when the camera arrives.
4. **Resume:** the window closes and the lane is re‑timed. The cameras return (600 ms) while "Get Ready" blinks over a 3‑2‑1 countdown (a tick each second). The HUD returns when the camera lands. Play continues at 0 with `game_battle_start`.
5. **Auto‑pause:** if the window loses focus or the tab is hidden (Phaser `BLUR` / `HIDDEN`) during Ready or Fight, the game pauses at once. The camera snaps to the paused view and the menu opens. If that happens during the resume countdown, the countdown is cancelled and the pause menu reopens.
6. **Quit → Yes:** the cameras reset instantly, the game unpauses and goes to the main menu. Start Game then begins a fresh run at Ready.

### 16.2 Shared window (`src/ui/menuWindow.js`)
One pixel window in the submenu style is used for every in‑game dialog. Items use the main‑menu look (Bungee Inline, gray idle, orange + sway when selected).

| Mode | Title bar | Content | Esc / Back |
|---|---|---|---|
| `pause` | "Paused", `[ESC]` + X | Resume / Options / Quit | Resume (from a sub‑view: back to Paused) |
| `options` (main menu) | "Options", `[ESC]` + X | Music, Sound FX, Difficulty, Back | Closes, back to the main menu |
| `gameover` | Centred title, no X / `[ESC]` | Message + Yes / No | Ignored |
| `banner` | Centred title, no X / `[ESC]` | Message only, near the top, no input | — |

- **Quit?** (from Paused): "Quit to the main menu? This run will end." **Yes** / **No**, side by side, with No selected by default. Esc = back to Paused.
- Keyboard: Up/Down select, Left/Right adjust or move, Select activates. Mouse/touch: hover selects, click activates.

### 16.3 Options (`src/data/settings.js`, saved locally)
Available from the main menu and from the pause menu.
| Row | Control | Effect |
|---|---|---|
| Music | Slider 0–100 % (Left/Right ±10 %, drag in 5 % steps) | Applied live to the playing music |
| Sound FX | Slider 0–100 % | All other sounds. Plays a tick at the new level |
| Difficulty | Easy / Normal / Hard | Lane interval × 1.5 / 1 / 0.7. **Only changeable from the main menu's Options.** In the pause menu the row shows the current setting (other buttons hidden and disabled) with "Change it from the main menu", and it can't be selected |
| Back | — | Pause: returns to Paused. Main menu: closes Options |

## 17. Character select (`src/ui/characterSelect.js`, DOM)
- Opens after **Start Game**. The logo and menu hide while it's open.
- Pixel window in the submenu style: title "Choose Your Fighter", `[ESC]` and X.
- Under the cards, the selected fighter's description:
  - Ugo: *Calm and collected, with a keen eye and sharp reflexes.*
  - Ganiru: *Strong and stoic, with powerful hands and legs.*
- Two cards: **Ugo** and **Ganiru**. Each shows the sheet's idle frames, animated with CSS (`steps(4)`, 0.5 s), on a small shadow, with the name in Bungee Inline.
  - Selected card: colour, animating, orange name and outline.
  - Other card: grayscale and still.
- **Keys:** Left/Right (and Up/Down, WASD, numpad) move between cards, Select confirms, and Esc or Back returns to the main menu. **Pointer:** hover selects, click or tap confirms, and clicking the backdrop cancels.
- **Confirm:** the card shows the victory pose for 350 ms, then the run starts with that character. On a replay from the menu, the new character warps in.
- The last confirmed choice is stored in `src/config/gamesave.v2.js` and restored for the next selection.

## 18. Floating platform (`src/objects/FloatingPlatform.js`)
One bob value drives everything, so the platform reads as hovering. All values are in `FLOAT` (constants).

| Element | Spec |
|---|---|
| Bob | `sin(t / 3.6 s) × 3 px`, rounded to whole pixels. Applied to the platform image, both fighters (`Fighter.bobY`, unless airborne in a knockout) and their drop shadows, and to rock spawn points. It freezes while paused. The HUD and lane don't move |
| Lift glow | `blast-glow` tinted #ffb050, 2.2×0.32, just below the underside (depth 3.8, behind the platform), alpha pulsing 0.55–1.0 over 2.2 s and riding the bob |
| Fragments | 4 pixel rock chunks (placeholders generated from the platform's darkest colours), ×2, 7–13 px under the underside at x −64, −28, +26, +60. Each follows 60 % of the bob plus its own drift (2–3 px, 2.6–3.7 s) and sway (6–9°) |
| Wind wisps | `wind-circle` particles tinted #cfe8ff, stretched (scaleY 1.3→2.4, scaleX 0.35→0.15), rising 45–75 px/s from just below each platform edge, alpha 0.55→0, 2 s life, one every 260 ms (depth 3) |

## 19. Fairy spectators (`src/objects/FairyCrowd.js`)
- **Status:** hidden for now; may not fit the game lore well enough. Re-enable with `FAIRY.ENABLED`.
- **Sheet:** `bg_fairy.png`, 24 px frames, 5 columns × 6 rows. Animations (`fairy-*`):

  | Row | Animation | Frames | Use |
  |---|---|---|---|
  | 1 | idle | 4 @ 6 fps, loop | Watching |
  | 2 | move | 4 @ 10 fps, loop | Flying |
  | 3 | blink | 2 @ 8 fps, once | Every 2.5–7 s while idle |
  | 4 | cheer | 4 @ 10 fps | Not used yet |
  | 5 | heal | 4 @ 8 fps | Not used yet |
  | 6 | hurt | 1 | Not used yet |

- **Crowd size:** `min(4 × round, 20)`, set when each round starts (Ready). Retrying a round keeps the count. A new run from the menu returns to 4, and the extras fly off.
- **Arrival:** new fairies fly in from off‑screen, alternating left and right, 260 ms apart, taking 1.8–2.6 s (Sine in/out) to reach their spot.
- **Spots:** alternate sides and layers (behind / in front), spread apart, around the platform centre at 96–250 px to either side.
  - **Behind** (depth 3.5, behind the platform): 110 px above to 40 px below the platform centre, scale 1, hazy tint #c4cde6.
  - **In front** (depth 8, in front of the platform and fighters, under the front cloud layer): 22–52 px below the centre (beside the lower platform), scale 1.5. They're kept below the fighters and away from the key lane so they never block the fight.
  - Nothing goes below y 236, so fairies stay out of the zoomed pause view.
- **Watching:**
  - While idle each fairy faces the platform centre (the sheet faces right; flipped on the right side) and bobs ±2 px.
  - Every 2.2–5.2 s it drifts to a new point within 26 px of its spot, facing the way it flies.
- **Pause:** fairies use tweens and scene timers, so they freeze with the game. The bob stops too.

## 20. Background life & finishing FX (`src/graphics/Backdrop.js`)
All of this runs in the Background scene, so it keeps going on the menu and while the game is paused. Art comes from the Space Shooter Pack, cut into strips under `public/assets/fx/` and `public/assets/ship/`. Tuning is in `BACKDROP` and `SPACE_SHEETS`/`SPACE_ANIMS` (`constants.js`).

| Element | Behaviour |
|---|---|
| Distant platforms (`DistantPlatform.js`) | Every 9–20 s (max 2 alive), entering on the right and drifting left with the clouds, ±2 px bob. Each gets a random **nearness** (0 = furthest, 1 = closest) that sets everything else: scale 0.3→0.7×, depth 1.1→1.9 (always between cloud layers 6 and 5, so smaller platforms are always behind bigger ones), speed 5→16 px/s (parallax: a closer one can overtake a further one), and a haze tint from dark `#46527d` (far) to `#8fa3d6` (near), applied to the platform and its occupants. They stay opaque, so overlaps read cleanly. y 70–175. Occupants: none 35%, one 35% (random enemy sprite, idle, random facing), two 30% (facing each other), at the platform's scale |
| Distant battle | Every 0.65–1.3 s a random occupant punches (70%) or kicks with a small lunge; 110 ms later the other shows the hit or duck frame for 260 ms |
| Ship (`SpaceShip.js`) | Starts at y 262 at a random x, behind cloud layer 6 (depth 0.5), and climbs to y −40 over 6.5 s (Quad ease-in), drifting ±50 px and shrinking 0.55→0.14×. The flame strip follows under the engines. First launch after 8–15 s, then every 25–45 s |
| Bean bolts | Arrowhead frames 2–3 of `bean`, flipped to point left, 0.45–0.75×, additive, alpha 0.55–0.85. Right to left at 170–260 px/s, y 14–190, every 1.4–3.8 s |
| Shoter sparks | Random shoter 3/4/11/12, 0.4–0.7×, additive. They rise from y 210–340 to y 30–150 at 28–60 px/s, fading in over the first quarter and out over the rest. Every 0.7–1.9 s |

Finishing FX (Game scene):
- **Onda:** on the knockout hit, the 5-frame onda ring plays at the defender's front edge, 2.5×, depth 6.5.
- **Heal:** the shield is centred on the player's visible body (half the body height above the feet), using the bubble's own centre in its frame (the art fills rows 0–56 of 64), not the frame centre. A win leaves the player's HUD at the HP they finished on. When the next opponent finishes warping in and the player drops the victory pose, the shield bubble (0.8→0.95→1.15×, ~0.9 s) and a double white flash play, and the HUD refills to 100%.

## 21. Combat (`FightState`, `GameScene` combat section)
Health is a percentage for both fighters. All values are in `TUNING` (constants).

### 21.1 Damage and recovery
| Event | Effect |
|---|---|
| Forward on a Forward key | Player's attack lands: opponent −15 / 12 / 9 % (Easy / Normal / Hard, §7) |
| Back on a Back key | Blocked, no damage |
| Back on a Forward key, **perfect** | Still a block (Back always blocks): no damage, no meter change |
| Back on a Forward key, not perfect | Blocked, but 5 % chip damage. Counts as a mistake (enemy meter) |
| Forward on a Back key, or a key leaving the box | Player hit: −15 %. Counts as a mistake (enemy meter) |
| Regeneration | Both fighters +2 % per second during the fight (not in Ready, pauses or cinematics). Exception: Classic on Hard (§22) |

Every round starts at 100 % for both. The winner's heal (§20) still refills the player.

### 21.2 Special meters (0–100)
- **Player:** PERFECT (attack or correct block) +15, BONUS (every 5th correct press in a row) +25. Carries over between rounds in a run; empties on a new run.
- **Enemy:** +20 for each player mistake (miss, wrong key, imperfect wrong-key block). Empties for each new opponent.
- A full bar is spent on Up (special) or Down (stun). The player chooses; the enemy uses its bar 600 ms after it fills (50 / 50 special or stun), but never while a stun is still in play.
- The trade-off: the special does more damage straight away; the stun's free attacks can be PERFECTs, which refill the player's bar.

### 21.3 Special attack (Up): head dive, 50 % damage
1. The lane hides and freezes. Both cameras zoom to 1.7× on the fighters (320 ms).
2. **Charge (520 ms):** the attacker crouches and leans back, flashing yellow, with rising `shoter` sparks around it.
3. **Dive:** slow motion (×0.3 for tweens, timers and animations in both scenes). The attacker holds the first swim frame (head first, E. Honda style) and dives across the platform until its head meets the defender, with a `bean` beam trail behind it.
4. **Impact:** normal speed, −50 %, hit sparks, a 4× onda ring, a heavy shake and a white camera flash. A knockout blasts the defender off as usual.
5. The attacker bounces back to its spot, the cameras zoom out and the lane re-times from the current clock.

### 21.4 Stun attack (Down)
- The attacker jumps up and down three times (jump frame up, duck frame on landing). Each landing is harder than the last: a violent screen shake (both cameras), a platform quake (`FloatingPlatform.jolt`, up to ~9 px of rattle on top of the bob), dust and a thud.
- The first landing stuns the defender: hit pose, swaying ±6°, until the stun keys have passed.
- **Enemy stunned:** the next 3 keys become glowing Forward keys, 3 free attacks. Forward lands a hit (PERFECT / BONUS still fill the bar). A wrong key or miss costs nothing.
- **Player stunned:** the next 3 keys become crossed keys. Input is ignored, and each one is a guaranteed enemy hit (−15 %) as it reaches the box centre. These hits don't fill the enemy meter.

### 21.5 Cinematic rules
- Strikes still travelling land before a special or stun starts, so their impacts can't cut into it.
- Pause is unavailable during a cinematic. An auto-pause (blur / hidden tab) that arrives during one is applied as soon as it ends.

## 22. Boss: Classic (`BOSS` in constants, `src/data/dialogue.js`, `src/ui/dialogue.js`)
- **When:** after 10 wins (round 11). The round box shows **Boss**. Classic uses `boss_jem.png` (same 6×6 sheet layout as the other fighters) and drops in from behind the round box like every opponent (§8.4).
- **Health:** 300 % (the HUD shows 300 % → 0 %; its colour follows the fraction left). Everything else uses the normal rules (§21): the player's hits do 15 / 12 / 9 % by difficulty, his hits on the player 15 %, 50 % special, 2 %/s regeneration (none for Classic on Hard), the same special/stun AI.
- **Cutscene:** once Classic has landed, the Ready state holds while the intro plays: Classic, player, Classic, player. Lines depend on the difficulty (Easy / Normal / Hard; the script's "Medium" is Normal) and the character, with `[PLAYER]` replaced by the character's name. "Get Ready." and the timer start when it ends. Pause is unavailable while it's open.
- **Dialogue box:** pixel box at the bottom of the screen (340 × 52 game px). The speaker's head and name sit on their side (player left, name orange; Classic right, mirrored, name red). The text types out at 45 characters a second. Select, click or tap finishes the line, then moves to the next. Esc or Back skips the rest.
- **Retry:** losing to Classic → Game Over → Yes replays the boss round, including the cutscene (skippable).
- **Win:** after the blast-off (1.6 s) the player's ending line plays, then a **Complete!** window: "You beat Classic on Easy! Next challenge: Normal." (Normal → Hard; Hard: "Game complete!"), with **Continue** → main menu. The difficulty completion is saved and gets a ★ in Options. The aim is to complete Easy, then Normal, then Hard.
- **New run after the boss:** Classic is swapped back for a regular opponent.
- Classic's four ITCN lines (`BOSS_INTRO_ITCN`) and Dike's ending (`ENDING.dike`) are used by ITCN mode (§23).

## 23. ITCN mode: Dike Nwaanyi (`MobState`, `src/data/itcnLink.js`, `MOB` in constants)
Only available while there is a **live interconnection**.

### 23.1 Unlock and character select
- When the game interconnects, the partner game (Dike Nwaanyi) sends `{ character: 'normal' | 'alt' }`. `ItcnLink` stores it (also in localStorage, so a reload while still connected keeps it) and tracks whether the link is live (`onConnected` / `onDisconnected`). A disconnect forgets the character.
- While live with a known character, the character select shows a third card with an **ITCN** badge:
  - `normal` → **Dike** (`player_dike.png`): "Markers show who strikes next."
  - `alt` → **Nwaanyi** (`player_dike_alt.png`): "No markers, and some take two hits."
- Picking it starts ITCN mode. Dike / Nwaanyi are not saved as the last pick (`Run`), because they only exist while connected. A run in progress carries on if the link drops; the card is gone next time.

### 23.2 Flow
1. **Intro:** the player warps into the **middle** of the platform. Classic drops in beside them and says his four ITCN lines (Select / click to advance, Esc skips), then jumps off-screen.
2. **Get Ready**, then the wave: **30 opponents on Easy, 50 on Normal, or 100 on Hard** (`MOB.TOTAL`). The round box counts down the remaining opponents.
3. **Cleared:** victory pose → ending line (speaker Dike or Nwaanyi, text "…") → **Complete!** shows the number cleared → Continue → main menu.
4. **Knocked out:** Game Over → Yes restarts the full wave (intro included, skippable); No → main menu.

### 23.3 The crowd
- Opponents (randomly using `enemy_girl1.png` or `enemy_girl2.png`) **jump in** from off-screen on the left and right (520 ms arc) and queue on each side at 40 / 62 / 84 px from the centre, with **at most 4 on the platform** at once (both sides together; the spawner fills the emptier side, so usually 2 + 2). When the front one goes, the rest shuffle up.
- One opponent at a time **attacks**: it runs from its spot to 26 px from the player over the reaction time, then strikes (−15 % unless the player acts first). Then a short gap (180–420 ms) before the next.
- **Press the attacker's direction** (Back = left, Forward = right; or swipe) before it arrives: the player turns, strikes, and the opponent blasts off the platform (one hit; no HP shown for them).
  - Pressing in the last 35 % of its approach is **PERFECT** (+15 meter); every 5th correct hit in a row is **BONUS** (+25).
  - The wrong direction: the attacker strikes at once. Presses with no attacker are ignored.
- **Reaction time:** Normal 1050 ms, Alt 700 ms, × the difficulty time scale (Easy 1.5 / Normal 1 / Hard 0.7). It shortens by 1.5 % per opponent cleared, down to 620 / 400 ms (× time scale).
- Player health regenerates at 2 %/s as usual.

| | Normal (Dike) | Alt (Nwaanyi) |
|---|---|---|
| Who attacks next | Random front opponent, shown by a bobbing marker (`hud_down`) above it | No marker. Each front opponent stands at a random 36–58 px; **the closest one attacks** |
| Reaction time | 1050 ms | 700 ms |
| Tough opponents | None | 30 % take 2 hits. The first hit is either **blocked** (they duck and stay) or **knocks them to the back of their queue** (they jump over the others), 50 / 50 |

### 23.4 Specials (full bar)
- **Up — super attack:** charge (rising sparks), then a slow-motion zoomed head dive through **every opponent on the side the player is facing**, each blasting off with an onda ring as the dive passes (including any still jumping in). Then the player bounces back to the middle.
- **Down — stun:** three stomps (violent screen + platform shake). From the first landing every opponent on the platform is stunned for **3 s**: no attacks, and the player can hit the front opponent on **either side** freely (counts toward the streak / BONUS, no PERFECT).
- Pause is unavailable while either plays.

### 23.5 HUD
- Only the player: Dike or Nwaanyi's head, health % and special bar, **centred** horizontally. The opponent panel, opponent name, key lane and win circles are hidden (`#hud-container.is-itcn`).
- Up / Down icons appear above the player when the bar is full.

### 23.6 Trophies (GameJolt)
- On clearing the wave: **Warrior** always; **Dike Nwaanyi** as well if it was Alt. Like the Interconnected trophy, they're skipped on simulated (dev test) connections.


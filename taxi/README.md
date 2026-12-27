# Lantern Cab

An original 3D arcade taxi game for Android. Pick up the odd citizens of
Wickport, follow the lantern trail over the hills to one of twelve landmarks,
and drift, jump and squeeze past traffic for tips before the clock runs out.

## Playing

| | Touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Steer | stick left / right | arrows / A D | left stick |
| Gas | stick up, further is harder | up / W | RT (analogue) or A |
| Brake, then reverse | stick down | down / S | LT (analogue) or B |
| Drift | Drift | Space | RB |
| Glow (boost) | Glow | Shift | X |
| Horn | Horn | H | Y |
| Look back | Look back | C | LB |

The menus have steering sensitivity, swapped sides for left-handers, an
optional Auto gas, and a **Controls** switch that replaces the stick with a
steering slider and analogue Gas and Brake pedals.

- Stop in a ring to pick someone up. Teal is a short hop, yellow is
  cross-town, pink is a long haul.
- Near misses, drifts and air time build a combo, charge Glow, and pay tips
  while someone is aboard. A hard crash ends the combo.
- **Start shift** is against the clock; **Free drive** has none.

## Building

```bash
./gradlew :taxi:installDebug        # build and install on a connected device
./gradlew :taxi:assembleDebug       # taxi/build/outputs/apk/debug/taxi-debug.apk
node --test taxi/webtest/*.test.mjs # map, routing, handling and scoring tests
```

Needs Android 8.0+ and WebGL 2. The app works offline and has no internet
permission.

## How it works

A small Kotlin activity hosts a full-screen WebView; the game is plain
JavaScript modules on three.js in `src/main/assets/www`, with no build step. To
work on it in a desktop browser, serve that folder
(`python3 -m http.server -d taxi/src/main/assets/www`).

| File in `js/` | Job |
| --- | --- |
| `citymap.js` | Hills, block plan, colliders, routing (pure logic) |
| `vehicle.js` | Cab handling (pure logic): speed, grip and gravity live here |
| `rules.js` | Money, clocks, ranks (pure logic): balance lives here |
| `people.js` | Invents passengers: name, story and matching look (pure logic) |
| `figure.js` | Builds each person's mesh from that look |
| `scenery.js`, `models.js` | Meshes, all generated in code and merged into few draw calls |
| `traffic.js` | Cars and pedestrians |
| `audio.js` | Synthesised effects and music |
| `main.js` | Game loop, camera, HUD |

`vendor/three.min.js` is a tree-shaken bundle of three.js 0.188.0 (MIT). Fonts
are Bungee and Barlow Semi Condensed (OFL). Licences sit beside each.

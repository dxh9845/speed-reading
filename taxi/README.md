# Lantern Cab

An original 3D arcade taxi game for Android. Pick up the town's odder citizens,
follow the lantern trail along winding roads to one of twelve landmarks,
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

## Playing

- **Passengers** have a temper and a mood, shown by the face on the fare card.
  Crashes lower it, other cars worst of all; stunts raise it. It sets the tip,
  and at zero they walk out without paying.
- **Jobs** are signed over people's heads: rush, smooth ride, stunts, and groups
  with up to three stops.
- **Moves:** drift, Glow, hop, and a launch (hold Drift while stopped, let go).
- **Modes:** arcade clock, 3, 5 or 10 minutes, a 90-second stunt run, free drive.
- **Cabs:** Ember (balanced), Skipper (nimble), Big Bertha (fast and heavy).
- **Shortcuts** are alleys through blocks, between green gateposts and dashed
  green on the map.

Prices, moods, jobs, modes and cabs are all tables in `js/rules.js`; passengers
and their lines are in `js/people.js`.

## Towns

| Town | Roads |
| --- | --- |
| Wickport | A hill grid with rounded corners and a diagonal boulevard, at dusk |
| Cinder Coil | One road wound twice around a volcano, steep short cuts, an islet over two bridges, in the morning |
| Marrowmere | Two round towns joined by bridges and a dirt track over the marsh, at night |
| Uncharted | Generated: a new town with new roads, hills, rivers and light on every tap |

Roads come as wide avenues, streets, narrow lanes and slippery dirt. A few are
closed for repairs each shift, in different places; the trail routes round them.

To add a town, write a function in `js/maps.js` that returns junctions, roads
(with `via` points to bend through), a coastline, hills and districts, and list
it in `MAPS`. Buildings, traffic, landmarks, ramps and bridges are placed for
you, and the tests report roads that are too short, sharp, steep or close.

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
| `maps.js` | The towns, as data, and the town generator (pure logic) |
| `citymap.js` | Turns a town into land, roads, colliders and routes (pure logic) |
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

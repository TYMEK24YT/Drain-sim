# Contributing

Thank you for helping. Small pull requests are the easiest to review.

```
npm install
npm start          # http://127.0.0.1:8124
npm run check      # bundles everything and checks the translations
npm run build      # writes DrainSim.html, the whole game in one file
npm run format     # prettier
```

There is no framework and no build step while you work: the browser loads `js/*.js` as modules.

## Add or fix a language

English texts are the keys. Every language is one file, `locales/<code>.json`.

1. Copy `locales/pl.json` (it has every text) to `locales/<code>.json`, for example `locales/sw.json`.
2. Translate the values. Keep the parts in braces, like `{n}`.
3. Run `npm run locales`. It prints how much is translated and packs the files.

You can leave texts out: the game shows English for them, or lets the browser translate them.
The first versions of most files were not checked by native speakers, so corrections are very welcome.

## Add a place

Places live in `js/levels.js`, `js/places.js`, `js/house.js`, `js/dam.js` and `js/metro.js`. One place is one object:

```js
{ id: 'pond', name: 'Pond', sub: 'A short line for the menu', reward: 500,
  goal: .06,                 // won when less than 6% of the water is left
  time: 'day',               // day, sunset, night, storm
  limit: 300,                // seconds on the harder levels
  n0: 0,                     // how many pipes are burst at the start
  abs: [.6, .3, .27], sc: [.055, .085, .078],   // colour of the water: absorption, scattering
  spawn: [0, 12, 0],         // x, z, direction
  intro: 'What the player should do.',
  build(B) {
    B.field((x, z) => [Math.hypot(x, z) < 8 ? -1.2 : .1, MAT.grass]);  // height and material
    B.water(-8, -8, 8, 8, -.1);     // rectangle and water level
    B.mask(0, -8, -8, 8, 8);        // water here counts
    B.drain(0, 0); B.sewer(10, 6);
    B.people = [[6, 9, { path: [[4, 9], [9, 9]] }]];
    B.plane(.1, MAT.grass); B.hills(); B.forest(60, 32, 85, .1);
  } }
```

Units are metres. The map is 51.2 m wide with the middle at (0, 0). Add a 640×336 picture as `assets/levels/<id>.jpg` and its line in `js/thumbs.js`.

Without code: make a place in the in-game editor, export it to a file and attach the file to an issue.

## Add a thing to the tablet

One entry in `js/objects.js`. It appears in the sandbox, in the level editor and in the `spawn` command.

## Add a console command

One line in `COMMANDS` in `js/console.js`: name, arguments, help text, function.

## Where things are

| File | What |
| --- | --- |
| `flow.js` | the water: shallow water equations and fine ripples on the GPU |
| `gfx.js` | materials, ground, water surface, underwater view, post processing |
| `spray.js` | drops and streams |
| `things.js` | player, floating things, pumps, sandbags, leaves, explosives |
| `gear.js` | freezer, sponges, blower, jackhammer, models of upgraded tools |
| `vehicles.js`, `models.js` | cars and boats, traffic |
| `people.js`, `human.js` | people: behaviour and bodies |
| `build.js` | helpers used by every place |
| `spawner.js`, `tablet.js`, `editor.js`, `objects.js` | sandbox tablet and level editor |
| `main.js` | game loop, tools, menu |

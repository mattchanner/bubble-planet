# Bubble Planet

A chain-reaction puzzle on the surface of a small, spinning planet. Pop a red bubble and its four bullets
fly off around the planet; anything they hit grows a stage (blue, yellow, green, red), and reds pop in turn.
Clear every bubble before you run out of taps.

A 3D offshoot of [Bubble Blast](https://github.com/mattchanner/bubble-blast-clone). Early days: six levels.

## Run it

    npm install
    npm run dev

`npm test` checks the planet's geometry and that every level can be cleared at par. `npm run build` type-checks
and writes the site to `build/`.

## Playing

- Tap a bubble to hit it. Tap again while a chain is running to speed it up.
- Drag to spin the planet, or use the arrow keys for quarter turns.
- Hover over a bubble, or press and hold on a phone, to see what it would hit.
- Chase sets whether the camera follows the chain.
- Add `#3` to the address to open level 3.

## Code

- `src/Planet.ts`: the rules and the planet's surface, with no drawing.
- `src/PlanetView.ts`: the Three.js view and camera.
- `src/main.ts`: the game loop, input and on-screen text.
- `src/levels.ts`: the levels. `src/solve.ts` finds a short solution, for the tests.

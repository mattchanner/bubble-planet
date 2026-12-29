# Bubble Planet

A chain-reaction puzzle on the surface of a small, spinning planet. Pop a red bubble and its four bullets
fly off around the planet; anything they hit grows a stage (blue, yellow, green, red), and reds pop in turn.
Clear every bubble before you run out of taps.

**Play it: https://mattchanner.github.io/bubble-planet/**

A 3D offshoot of [Bubble Blast](https://github.com/mattchanner/bubble-blast-clone). Early days: forty-two levels.

## Run it

    npm install
    npm run dev

`npm test` checks the planet's geometry and that every level can be cleared at par. `npm run build` type-checks
and writes the site to `build/`.

## Playing

- Point at a bubble to see how a tap would leave the planet: small bubbles would pop, glowing ones would grow.
- Click to go ahead. On a phone, tap once to see the result and again to go ahead. Tap while a chain is running to speed it up.
- Whirlpools turn any bullet that crosses them to its right.
- Bullets fly half way round, as far as the spot exactly opposite.
- Drag to spin the planet, or use the arrow keys. Its top always stays at the top.
- Or play by keyboard: W, A, S and D pick a bubble, Enter pops it, and H, U and R are Hint, Undo and Restart.
- The small planet shows the side you cannot see. Tap it to go there.
- Hint rings a good next tap in gold, or tells you if it is time to undo.
- The moon moves on one place after each tap. Bullets that reach it bounce straight back.
- Volcanoes swallow bullets. The first to hit one after each tap makes it erupt, sending out four of its own.
- Tough bubbles have a shell on. The first hit only cracks it off; after that they are ordinary bubbles.
- The daily planet is the same for everyone, and gets harder from Monday to Sunday. Clear it on days in a row to build a streak.
- Three stars for clearing a level at par, two for one tap over, one beyond that. Hint and Undo cap it at two.
- The front page's planet blooms as you clear levels. Progress is kept in your browser.
- After one visit it works offline, and can be added to a phone's home screen.
- Add `#3` to the address to open level 3.

## Code

- `src/Planet.ts`: the rules and the planet's surface, with no drawing.
- `src/PlanetView.ts`: the Three.js view and camera.
- `src/main.ts`: the game loop, input and on-screen text.
- `src/levels.ts`: the levels. `src/dailies.ts`: the puzzles `src/Daily.ts` picks each day's planet from. `src/solve.ts` finds a short solution, for the tests.

import { describe, expect, it } from 'vitest';
import { FIRST_POOL, LEVELS } from './levels';
import { aim, angleBetween, CELLS, cellAt, forecast, LAP, next, PlanetSim, parseLevel, parsePools, REACH } from './Planet';
import { carelessWins, hint, previewWins, solve } from './solve';

describe('the surface', () => {
    it('brings a bullet home after one lap, whichever way it goes', () => {
        for (let cell = 0; cell < CELLS.length; cell++) {
            for (let direction = 0; direction < 4; direction++) {
                let at = { cell, direction };
                const seen = new Set<number>();
                for (let i = 0; i < LAP; i++) {
                    seen.add(at.cell);
                    at = next(at.cell, at.direction);
                }
                expect(at).toEqual({ cell, direction });
                expect(seen.size).toBe(LAP);
            }
        }
    });

    it('carries on straight over an edge', () => {
        // Right off the front's middle row, onto the right face's middle row.
        const right = CELLS[cellAt('F', 1, 1)].directions.findIndex(d => d.x === 1);
        const edge = next(cellAt('F', 1, 1), right);
        expect(edge.cell).toBe(cellAt('F', 2, 1));
        expect(next(edge.cell, edge.direction).cell).toBe(cellAt('R', 0, 1));
    });
});

describe('distance round the planet', () => {
    it('is nothing to itself and furthest to the spot opposite', () => {
        expect(angleBetween(cellAt('F', 0, 0), cellAt('F', 0, 0))).toBeCloseTo(0);
        expect(angleBetween(cellAt('F', 1, 1), cellAt('R', 1, 1))).toBeCloseTo(Math.PI / 2);
        expect(angleBetween(cellAt('F', 1, 1), cellAt('B', 1, 1))).toBeCloseTo(Math.PI);
    });
});

describe('bullets', () => {
    it('all meet on the far side, popping even a blue bubble', () => {
        const sim = new PlanetSim(parseLevel({ F: '....r....', B: '....b....' }));
        sim.tap(cellAt('F', 1, 1));
        sim.settle();
        expect(sim.isClear()).toBe(true);
    });

    it('stop half way round when there is nothing to hit', () => {
        const sim = new PlanetSim(parseLevel({ F: '....r....' }));
        sim.tap(cellAt('F', 1, 1));
        let steps = 0;
        while (!sim.isSettled()) { sim.step(); steps++; }
        expect(REACH).toBe(LAP / 2);
        expect(steps).toBe(REACH);
    });

    it('are previewed only as far as they reach', () => {
        // Along the front's top row the back's top row is 4 to 6 steps away one way, and out of reach beyond that.
        const near = parseLevel({ F: '..r......', B: '..b......' });
        const far = parseLevel({ F: '..r......', L: 'b........' });
        expect(aim(near, cellAt('F', 2, 0)).targets).toContain(cellAt('B', 2, 0));
        expect(aim(far, cellAt('F', 2, 0)).targets).toEqual([cellAt('L', 0, 0)]);
        expect(aim(parseLevel({ F: '..r......' }), cellAt('F', 2, 0)).paths).toHaveLength(4 * REACH);
    });
});

describe('whirlpools', () => {
    const faces = { F: '....r....', R: '....o..r.' };
    const start = parseLevel(faces);
    const pools = parsePools(faces);

    it('are read from the level and hold no bubble', () => {
        expect([...pools]).toEqual([cellAt('R', 1, 1)]);
        expect(start[cellAt('R', 1, 1)]).toBeNull();
    });

    it('turn a bullet to its right', () => {
        // Going right from the front it meets the pool on the next side, and turns down into the red.
        expect(forecast(start, cellAt('F', 1, 1)).left).toBe(1);
        expect(forecast(start, cellAt('F', 1, 1), pools).left).toBe(0);
    });

    it('turn it to its right whichever way it comes', () => {
        for (let direction = 0; direction < 4; direction++) {
            // Four pools at the corners of a square on one side bring a bullet back where it began.
            const ring = new Set([cellAt('F', 0, 0), cellAt('F', 2, 0), cellAt('F', 0, 2), cellAt('F', 2, 2)]);
            const sim = new PlanetSim(parseLevel({}), ring);
            sim.bullets.push({ id: 1, cell: cellAt('F', 0, 0), direction, stepsLeft: 99 });
            const seen = new Set<number>();
            for (let i = 0; i < 40; i++) { sim.step(); seen.add(sim.bullets[0].cell); }
            expect(seen.size).toBeGreaterThan(0);
            expect(sim.bullets).toHaveLength(1);
        }
        // Heading right along the top row: right turns go clockwise, so down the right-hand column next.
        const sim = new PlanetSim(parseLevel({}), new Set([cellAt('F', 2, 0)]));
        const right = CELLS[cellAt('F', 0, 0)].directions.findIndex(d => d.x === 1);
        sim.bullets.push({ id: 1, cell: cellAt('F', 0, 0), direction: right, stepsLeft: 6 });
        sim.step(); sim.step(); sim.step();
        expect(sim.bullets[0].cell).toBe(cellAt('F', 2, 1));
    });

    it('bend the preview the same way', () => {
        const { targets, paths } = aim(start, cellAt('F', 1, 1), pools);
        expect(targets).toEqual([cellAt('R', 1, 2)]);
        expect(paths).toContain(cellAt('R', 1, 1));
    });
});

describe('the forecast', () => {
    const start = parseLevel({ F: '....r....', R: '....r....', B: '....y....' });

    it('is exactly what the tap goes on to do', () => {
        for (const cell of [cellAt('F', 1, 1), cellAt('R', 1, 1), cellAt('B', 1, 1)]) {
            const sim = new PlanetSim([...start]);
            sim.tap(cell);
            sim.settle();
            expect(forecast(start, cell).after).toEqual(sim.state);
        }
    });

    it('counts the whole chain, not just the first hits', () => {
        // Front pops right; between them their bullets finish off the back.
        expect(forecast(start, cellAt('F', 1, 1))).toMatchObject({ pops: 3, grows: 0, left: 0 });
    });

    it('covers bubbles that only grow, and leaves the planet alone', () => {
        const before = [...start];
        expect(forecast(start, cellAt('B', 1, 1))).toMatchObject({ pops: 0, grows: 1, left: 3 });
        expect(start).toEqual(before);
    });
});

describe('hints', () => {
    it.each(LEVELS.map(l => [l.name, l] as const))('followed all the way, clear %s', (_, level) => {
        const sim = new PlanetSim(parseLevel(level.faces), parsePools(level.faces));
        for (let taps = level.taps; !sim.isClear(); taps--) {
            const cell = hint(sim.state, taps, parsePools(level.faces));
            expect(cell).not.toBeNull();
            sim.tap(cell!);
            sim.settle();
        }
    });

    it('own up when there are too few taps left', () => {
        expect(hint(parseLevel({ F: '....b....' }), 3)).toBeNull();
        expect(hint(parseLevel({ F: '....b....' }), 4)).toBe(cellAt('F', 1, 1));
    });
});

describe('levels', () => {
    it.each(LEVELS.map(l => [l.name, l] as const))('%s can be cleared at par', (_, level) => {
        const taps = solve(parseLevel(level.faces), parsePools(level.faces));
        expect(taps.length).toBe(level.par);
        expect([1, 2]).toContain(level.taps - level.par);
    }, 20_000);

    const taught = LEVELS.filter((_, i) => i >= 3 && i !== FIRST_POOL);
    // The first three teach, and so does the first whirlpool. After that, popping whatever is red should not be enough.
    it.each(taught.map(l => [l.name, l] as const))('%s needs some thought', (_, level) => {
        expect(carelessWins(parseLevel(level.faces), level.taps, parsePools(level.faces))).toBeLessThan(0.3);
    });

    it.each([['at first', 0, FIRST_POOL], ['again with whirlpools', FIRST_POOL + 1, LEVELS.length]] as const)('get harder gradually %s, and never brutal', (_, from, to) => {
        const run = LEVELS.slice(from, to);
        const wins = run.map(l => previewWins(parseLevel(l.faces), l.taps, parsePools(l.faces)));
        for (let i = 1; i < wins.length; i++) {
            expect(wins[i], `${run[i].name} after ${run[i - 1].name}`).toBeLessThan(wins[i - 1] + 0.06);
            expect(wins[i], `${run[i].name} after ${run[i - 1].name}`).toBeGreaterThan(wins[i - 1] - 0.2);
        }
        expect(wins.at(-1)).toBeGreaterThan(0.2);
    });

    it.each(LEVELS.slice(FIRST_POOL).map(l => [l.name, l] as const))('%s relies on its whirlpools', (_, level) => {
        expect(solve(parseLevel(level.faces)).length).toBeGreaterThan(level.par);
    });
});

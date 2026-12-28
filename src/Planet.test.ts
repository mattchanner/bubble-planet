import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { aim, angleBetween, CELLS, cellAt, forecast, LAP, next, PlanetSim, parseLevel, REACH } from './Planet';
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
        const sim = new PlanetSim(parseLevel(level.faces));
        for (let taps = level.taps; !sim.isClear(); taps--) {
            const cell = hint(sim.state, taps);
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
        const taps = solve(parseLevel(level.faces));
        expect(taps.length).toBe(level.par);
        expect([1, 2]).toContain(level.taps - level.par);
    }, 20_000);

    // The first three teach. After that, popping whatever is red should not be enough.
    it.each(LEVELS.slice(3).map(l => [l.name, l] as const))('%s needs some thought', (_, level) => {
        expect(carelessWins(parseLevel(level.faces), level.taps)).toBeLessThan(0.3);
    });

    it('get harder gradually, and never brutal', () => {
        const wins = LEVELS.map(l => previewWins(parseLevel(l.faces), l.taps));
        for (let i = 1; i < wins.length; i++) {
            expect(wins[i], `${LEVELS[i].name} after ${LEVELS[i - 1].name}`).toBeLessThan(wins[i - 1] + 0.06);
            expect(wins[i], `${LEVELS[i].name} after ${LEVELS[i - 1].name}`).toBeGreaterThan(wins[i - 1] - 0.2);
        }
        expect(wins.at(-1)).toBeGreaterThan(0.2);
    });
});

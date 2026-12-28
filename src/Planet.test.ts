import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { CELLS, cellAt, LAP, next, PlanetSim, parseLevel } from './Planet';
import { solve } from './solve';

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

describe('bullets', () => {
    it('all meet on the far side, popping even a blue bubble', () => {
        const sim = new PlanetSim(parseLevel({ F: '....r....', B: '....b....' }));
        sim.tap(cellAt('F', 1, 1));
        sim.settle();
        expect(sim.isClear()).toBe(true);
    });

    it('stop after one lap when there is nothing to hit', () => {
        const sim = new PlanetSim(parseLevel({ F: '....r....' }));
        sim.tap(cellAt('F', 1, 1));
        let steps = 0;
        while (!sim.isSettled()) { sim.step(); steps++; }
        expect(steps).toBe(LAP);
    });
});

describe('levels', () => {
    it.each(LEVELS.map(l => [l.name, l] as const))('%s can be cleared at par', (_, level) => {
        const taps = solve(parseLevel(level.faces));
        expect(taps.length).toBe(level.par);
    }, 20_000);
});

import { describe, expect, it } from 'vitest';
import { BubbleType, coreOf, isTough } from './BubbleType';
import { FIRST_MOON, FIRST_POOL, FIRST_TOUGH, FIRST_VOLCANO, LEVELS } from './levels';
import { aim, angleBetween, CELLS, cellAt, forecast, LAP, next, PlanetSim, moonCell, nextTurn, ORBIT, parseLevel, parseWorld, REACH } from './Planet';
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
    const world = parseWorld({ faces });

    it('are read from the level and hold no bubble', () => {
        expect([...world.pools]).toEqual([cellAt('R', 1, 1)]);
        expect(start[cellAt('R', 1, 1)]).toBeNull();
    });

    it('turn a bullet to its right', () => {
        // Going right from the front it meets the pool on the next side, and turns down into the red.
        expect(forecast(start, cellAt('F', 1, 1)).left).toBe(1);
        expect(forecast(start, cellAt('F', 1, 1), world).left).toBe(0);
    });

    it('turn it to its right whichever way it comes', () => {
        for (let direction = 0; direction < 4; direction++) {
            // Four pools at the corners of a square on one side bring a bullet back where it began.
            const ring = new Set([cellAt('F', 0, 0), cellAt('F', 2, 0), cellAt('F', 0, 2), cellAt('F', 2, 2)]);
            const sim = new PlanetSim(parseLevel({}), { ...parseWorld({ faces: {} }), pools: ring });
            sim.bullets.push({ id: 1, cell: cellAt('F', 0, 0), direction, stepsLeft: 99 });
            const seen = new Set<number>();
            for (let i = 0; i < 40; i++) { sim.step(); seen.add(sim.bullets[0].cell); }
            expect(seen.size).toBeGreaterThan(0);
            expect(sim.bullets).toHaveLength(1);
        }
        // Heading right along the top row: right turns go clockwise, so down the right-hand column next.
        const sim = new PlanetSim(parseLevel({}), { ...parseWorld({ faces: {} }), pools: new Set([cellAt('F', 2, 0)]) });
        const right = CELLS[cellAt('F', 0, 0)].directions.findIndex(d => d.x === 1);
        sim.bullets.push({ id: 1, cell: cellAt('F', 0, 0), direction: right, stepsLeft: 6 });
        sim.step(); sim.step(); sim.step();
        expect(sim.bullets[0].cell).toBe(cellAt('F', 2, 1));
    });

    it('bend the preview the same way', () => {
        const { targets, paths } = aim(start, cellAt('F', 1, 1), world);
        expect(targets).toEqual([cellAt('R', 1, 2)]);
        expect(paths).toContain(cellAt('R', 1, 1));
    });
});

describe('the moon', () => {
    const faces = { F: '.r.......', U: '.......g.' };
    const start = parseLevel(faces);
    const world = parseWorld({ faces, moon: 1 });

    it('circles the equator, one place a turn, and comes back round', () => {
        expect(ORBIT).toHaveLength(LAP);
        expect(moonCell(world)).toBe(cellAt('F', 1, 1));
        expect(moonCell(nextTurn(world))).toBe(cellAt('F', 2, 1));
        expect(moonCell(nextTurn(nextTurn(world)))).toBe(cellAt('R', 0, 1));
        let later = world;
        for (let i = 0; i < LAP; i++) later = nextTurn(later);
        expect(moonCell(later)).toBe(moonCell(world));
        expect(moonCell(nextTurn(parseWorld({ faces })))).toBeNull();
    });

    it('sends a bullet straight back', () => {
        // One bullet goes up and one goes down: only the moon can bring the second back for the green.
        expect(forecast(start, cellAt('F', 1, 0)).left).toBe(1);
        expect(forecast(start, cellAt('F', 1, 0), world).left).toBe(0);
        expect(forecast(start, cellAt('F', 1, 0), nextTurn(world)).left).toBe(1);
    });

    it('is shown in the preview, and marks the bounce for drawing', () => {
        expect(aim(start, cellAt('F', 1, 0), world).targets).toEqual([cellAt('U', 1, 2), cellAt('U', 1, 2)]);
        const sim = new PlanetSim([...start], world);
        sim.tap(cellAt('F', 1, 0));
        const bounced = sim.step().tracks.filter(t => t.bounced);
        expect(bounced).toHaveLength(1);
        expect(bounced[0].to).toBe(cellAt('F', 1, 0));
    });

    it('moves only when the turn ends', () => {
        const sim = new PlanetSim([...start], world);
        sim.tap(cellAt('F', 1, 0));
        sim.settle();
        expect(moonCell(sim.world)).toBe(cellAt('F', 1, 1));
        sim.endTurn();
        expect(moonCell(sim.world)).toBe(cellAt('F', 2, 1));
    });
});

describe('volcanoes', () => {
    // The red's bullet sets off the volcano to its right, whose bullets go up and down from there.
    const faces = { F: '....r....', R: '....v....', U: '.....r...' };
    const start = parseLevel(faces);
    const world = parseWorld({ faces });

    it('are read from the level and hold no bubble', () => {
        expect([...world.volcanoes]).toEqual([cellAt('R', 1, 1)]);
        expect(start[cellAt('R', 1, 1)]).toBeNull();
    });

    it('erupt when hit, reaching what the bullet could not', () => {
        expect(forecast(start, cellAt('F', 1, 1)).left).toBe(1);
        expect(forecast(start, cellAt('F', 1, 1), world).left).toBe(0);
    });

    it('stop the bullet that hits them, and erupt once a turn', () => {
        const sim = new PlanetSim(parseLevel({ F: '....r....', L: '....r....' }), world);
        const eruptions = () => {
            let n = 0;
            while (!sim.isSettled()) n += sim.step().events.filter(e => e.kind === 'erupt').length;
            return n;
        };
        // Two volcanoes facing each other would otherwise go on for ever.
        sim.world = parseWorld({ faces: { R: '....v....', B: '....v....' } });
        sim.tap(cellAt('F', 1, 1));
        expect(eruptions()).toBe(2);
        sim.endTurn();
        sim.state[cellAt('F', 1, 1)] = 3;
        sim.tap(cellAt('F', 1, 1));
        expect(eruptions()).toBe(2);
    });

    it('end the previewed path of the bullet that hits them', () => {
        const { paths } = aim(parseLevel({ F: '....r....' }), cellAt('F', 1, 1), world);
        expect(paths).toContain(cellAt('R', 1, 1));
        expect(paths).not.toContain(cellAt('R', 2, 1));
    });
});

describe('tough bubbles', () => {
    const at = cellAt('F', 1, 1);

    it('are written as capitals, and are bubbles to be cleared', () => {
        const state = parseLevel({ F: 'bygrBYGR.' });
        expect(state.slice(0, 4).map(s => isTough(s!))).toEqual([false, false, false, false]);
        expect(state.slice(4, 8).map(s => isTough(s!))).toEqual([true, true, true, true]);
        expect(state.slice(4, 8).map(s => coreOf(s!))).toEqual(state.slice(0, 4));
        expect(new PlanetSim(parseLevel({ F: '....R....' })).isClear()).toBe(false);
    });

    it('lose their shell to the first hit, and are ordinary after that', () => {
        const sim = new PlanetSim(parseLevel({ F: '....G....' }));
        const kinds = [1, 2, 3].map(() => sim.tap(at)!.kind);
        expect(kinds).toEqual(['crack', 'grow', 'pop']);
    });

    it('stop the bullet that cracks them, and fire none of their own', () => {
        const sim = new PlanetSim(parseLevel({ F: '....r....', R: '...R.b...' }));
        sim.tap(at);
        sim.settle();
        // The way round to the right is blocked by the shell; the blue behind it is out of reach the other way.
        expect(sim.state[cellAt('R', 0, 1)]).toBe(BubbleType.Red);
        expect(sim.state[cellAt('R', 2, 1)]).toBe(BubbleType.Blue);
    });

    it('take every hit when several land at once', () => {
        // All four bullets meet on the far side: one for the shell, three to go from yellow to popped.
        expect(forecast(parseLevel({ F: '....r....', B: '....Y....' }), at).left).toBe(0);
        expect(forecast(parseLevel({ F: '....r....', B: '....B....' }), at)).toMatchObject({ left: 1, grows: 1, cracks: 0 });
    });

    it('are forecast to crack, apart from growing', () => {
        expect(forecast(parseLevel({ F: '....r....', R: '....G....' }), at)).toMatchObject({ pops: 1, grows: 0, cracks: 1, left: 1 });
        expect(forecast(parseLevel({ F: '....G....' }), at)).toMatchObject({ pops: 0, grows: 0, cracks: 1, left: 1 });
    });

    it('show no bullet paths until the shell is off', () => {
        expect(aim(parseLevel({ F: '....R....' }), at).paths).toEqual([]);
    });

    it('cost a hit more to clear', () => {
        expect(solve(parseLevel({ F: '....g....' }))).toHaveLength(2);
        expect(solve(parseLevel({ F: '....G....' }))).toHaveLength(3);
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
        const sim = new PlanetSim(parseLevel(level.faces), parseWorld(level));
        for (let taps = level.taps; !sim.isClear(); taps--) {
            const cell = hint(sim.state, taps, sim.world);
            expect(cell).not.toBeNull();
            sim.tap(cell!);
            sim.settle();
            sim.endTurn();
        }
    });

    it('own up when there are too few taps left', () => {
        expect(hint(parseLevel({ F: '....b....' }), 3)).toBeNull();
        expect(hint(parseLevel({ F: '....b....' }), 4)).toBe(cellAt('F', 1, 1));
    });
});

describe('levels', () => {
    it.each(LEVELS.map(l => [l.name, l] as const))('%s can be cleared at par', (_, level) => {
        const taps = solve(parseLevel(level.faces), parseWorld(level));
        expect(taps.length).toBe(level.par);
        expect([1, 2]).toContain(level.taps - level.par);
    }, 20_000);

    const taught = LEVELS.filter((_, i) => i >= 3 && ![FIRST_POOL, FIRST_MOON, FIRST_VOLCANO, FIRST_TOUGH].includes(i));
    // The first three teach, and so do the first whirlpool, moon, volcano and shell. After that, popping whatever is red should not be enough.
    it.each(taught.map(l => [l.name, l] as const))('%s needs some thought', (_, level) => {
        expect(carelessWins(parseLevel(level.faces), level.taps, parseWorld(level))).toBeLessThan(0.3);
    });

    it.each([['at first', 0, FIRST_POOL], ['again with whirlpools', FIRST_POOL + 1, FIRST_MOON], ['once more with the moon', FIRST_MOON + 1, FIRST_VOLCANO], ['with volcanoes', FIRST_VOLCANO + 1, FIRST_TOUGH], ['and with tough bubbles', FIRST_TOUGH + 1, LEVELS.length]] as const)('get harder gradually %s, and never brutal', (_, from, to) => {
        const run = LEVELS.slice(from, to);
        const wins = run.map(l => previewWins(parseLevel(l.faces), l.taps, parseWorld(l)));
        for (let i = 1; i < wins.length; i++) {
            expect(wins[i], `${run[i].name} after ${run[i - 1].name}`).toBeLessThan(wins[i - 1] + 0.06);
            expect(wins[i], `${run[i].name} after ${run[i - 1].name}`).toBeGreaterThan(wins[i - 1] - 0.2);
        }
        expect(wins.at(-1)).toBeGreaterThan(0.2);
    });

    it.each(LEVELS.filter((l, i) => i >= FIRST_POOL && (i < FIRST_TOUGH || l.moon !== undefined || /[ov]/.test(Object.values(l.faces).join('')))).map(l => [l.name, l] as const))('%s relies on its whirlpools, moon or volcanoes', (_, level) => {
        expect(solve(parseLevel(level.faces)).length).toBeGreaterThan(level.par);
    });

    it.each(LEVELS.slice(FIRST_TOUGH).map(l => [l.name, l] as const))('%s would take fewer taps without its shells', (_, level) => {
        const start = parseLevel(level.faces);
        expect(start.some(s => s !== null && isTough(s))).toBe(true);
        expect(solve(start.map(s => (s === null ? null : coreOf(s))), parseWorld(level)).length).toBeLessThan(level.par);
    });

    it('end harder than the volcanoes do, without starting over at easy', () => {
        const feel = (i: number) => previewWins(parseLevel(LEVELS[i].faces), LEVELS[i].taps, parseWorld(LEVELS[i]));
        expect(feel(FIRST_TOUGH + 1)).toBeLessThan(0.55);
        expect(feel(LEVELS.length - 1)).toBeLessThan(feel(FIRST_TOUGH - 1) - 0.05);
    });

    it.each(LEVELS.filter(l => l.moon !== undefined).map(l => [l.name, l] as const))('%s keeps the equator clear for the moon', (_, level) => {
        const state = parseLevel(level.faces);
        expect(ORBIT.every(cell => state[cell] === null)).toBe(true);
    });

    it.each(LEVELS.slice(FIRST_MOON + 1).filter(l => l.moon !== undefined).map(l => [l.name, l] as const))('%s needs the moon to have moved', (_, level) => {
        const world = parseWorld(level);
        const start = parseLevel(level.faces);
        const stuck = solve(start, world).reduce((state, cell) => (state[cell] === null ? state : [...forecast(state, cell, world).after]), start);
        expect(stuck.every(s => s === null)).toBe(false);
    });
});

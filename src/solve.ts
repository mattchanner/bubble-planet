import { BubbleType, hitsToPop } from './BubbleType';
import { forecast, PlanetSim, PlanetState, World, nextTurn } from './Planet';

const hitsLeft = (state: PlanetState) => state.reduce<number>((sum, s) => sum + (s === null ? 0 : hitsToPop(s)), 0);

/** Taps that clear the planet: a wide beam search, so nearly always the fewest. */
export function solve(start: PlanetState, world?: World, width = 150): number[] {
    let now = world;
    let beam = [{ state: start, taps: [] as number[] }];
    for (;;) {
        const found = new Map<string, { state: PlanetState; taps: number[]; score: number }>();
        for (const node of beam) {
            for (let cell = 0; cell < node.state.length; cell++) {
                if (node.state[cell] === null) continue;
                const sim = new PlanetSim([...node.state], now);
                sim.tap(cell);
                sim.settle();
                const taps = [...node.taps, cell];
                if (sim.isClear()) return taps;
                const key = sim.state.map(s => s ?? '.').join('');
                if (!found.has(key)) found.set(key, { state: sim.state, taps, score: hitsLeft(sim.state) });
            }
        }
        beam = [...found.values()].sort((a, b) => a.score - b.score).slice(0, width);
        now = now && nextTurn(now);
    }
}

/** A tap that leads to clearing the planet with the taps left, or null if there seems to be no way. */
export function hint(state: PlanetState, tapsLeft: number, world?: World): number | null {
    const taps = solve(state, world);
    return taps.length <= tapsLeft ? taps[0] : null;
}

/** A repeatable stream of random numbers from 0 up to 1. */
function randomFrom(seed: number) {
    return () => (seed = Math.imul(seed, 48271) >>> 0) / 2 ** 32;
}

/**
 * How often someone who goes by the preview clears the planet in time, from 0 to 1. They lean towards
 * whichever tap leaves least to do, but do not plan ahead: a stand-in for how hard a level feels.
 */
export function previewWins(start: PlanetState, taps: number, world?: World, games = 1000): number {
    const random = randomFrom(7);
    const seen = new Map<string, { state: PlanetState; score: number }[]>();
    const worlds = [world];
    for (let t = 1; t < taps; t++) worlds.push(world && nextTurn(worlds[t - 1]!));
    const choices = (state: PlanetState, turn: number) => {
        const key = turn + ':' + state.map(s => s ?? '.').join('');
        let found = seen.get(key);
        if (!found) {
            found = state.flatMap((s, cell) => {
                if (s === null) return [];
                const { after } = forecast(state, cell, worlds[turn]);
                return [{ state: after, score: hitsLeft(after) }];
            });
            seen.set(key, found);
        }
        return found;
    };
    let wins = 0;
    for (let game = 0; game < games; game++) {
        let state = start;
        for (let t = 0; t < taps; t++) {
            const options = choices(state, t);
            const best = Math.min(...options.map(o => o.score));
            if (best === 0) {
                wins++;
                break;
            }
            const appeal = options.map(o => Math.exp((best - o.score) / 2));
            let pick = random() * appeal.reduce((a, b) => a + b);
            let i = 0;
            while ((pick -= appeal[i]) > 0 && i < options.length - 1) i++;
            state = options[i].state;
        }
    }
    return wins / games;
}

/** How often tapping any red bubble that is handy (or anything, if none is) clears the planet in time, from 0 to 1. */
export function carelessWins(start: PlanetState, taps: number, world?: World, games = 300): number {
    let seed = 1;
    const random = (n: number) => {
        seed = Math.imul(seed, 48271) >>> 0;
        return (seed >>> 8) % n;
    };
    let wins = 0;
    for (let game = 0; game < games; game++) {
        const sim = new PlanetSim([...start], world);
        for (let t = 0; t < taps && !sim.isClear(); t++) {
            const live = sim.state.flatMap((s, cell) => (s === null ? [] : [cell]));
            const reds = live.filter(cell => sim.state[cell] === BubbleType.Red);
            const choices = reds.length > 0 ? reds : live;
            sim.tap(choices[random(choices.length)]);
            sim.settle();
            sim.endTurn();
        }
        if (sim.isClear()) wins++;
    }
    return wins / games;
}

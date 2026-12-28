import { BubbleType } from './BubbleType';
import { PlanetSim, PlanetState } from './Planet';

const hitsLeft = (state: PlanetState) => state.reduce<number>((sum, s) => sum + (s === null ? 0 : BubbleType.Red - s + 1), 0);

/** Taps that clear the planet: a wide beam search, so nearly always the fewest. */
export function solve(start: PlanetState, width = 150): number[] {
    let beam = [{ state: start, taps: [] as number[] }];
    for (;;) {
        const found = new Map<string, { state: PlanetState; taps: number[]; score: number }>();
        for (const node of beam) {
            for (let cell = 0; cell < node.state.length; cell++) {
                if (node.state[cell] === null) continue;
                const sim = new PlanetSim([...node.state]);
                sim.tap(cell);
                sim.settle();
                const taps = [...node.taps, cell];
                if (sim.isClear()) return taps;
                const key = sim.state.map(s => s ?? '.').join('');
                if (!found.has(key)) found.set(key, { state: sim.state, taps, score: hitsLeft(sim.state) });
            }
        }
        beam = [...found.values()].sort((a, b) => a.score - b.score).slice(0, width);
    }
}

/** How often tapping any red bubble that is handy (or anything, if none is) clears the planet in time, from 0 to 1. */
export function carelessWins(start: PlanetState, taps: number, games = 300): number {
    let seed = 1;
    const random = (n: number) => {
        seed = Math.imul(seed, 48271) >>> 0;
        return (seed >>> 8) % n;
    };
    let wins = 0;
    for (let game = 0; game < games; game++) {
        const sim = new PlanetSim([...start]);
        for (let t = 0; t < taps && !sim.isClear(); t++) {
            const live = sim.state.flatMap((s, cell) => (s === null ? [] : [cell]));
            const reds = live.filter(cell => sim.state[cell] === BubbleType.Red);
            const choices = reds.length > 0 ? reds : live;
            sim.tap(choices[random(choices.length)]);
            sim.settle();
        }
        if (sim.isClear()) wins++;
    }
    return wins / games;
}

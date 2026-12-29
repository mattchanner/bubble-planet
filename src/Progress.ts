import { previousDay } from './Daily';
import { PlanetLevel } from './levels';

const KEY = 'bubble-planet';

export type Stars = 1 | 2 | 3;

/** Three for par, two for one over, one for getting there. Hints and undo cap it at two. */
export function starsFor(taps: number, par: number, helped: boolean): Stars {
    const stars = taps <= par ? 3 : taps === par + 1 ? 2 : 1;
    return helped && stars === 3 ? 2 : stars;
}

export interface DailyRecord { taps: number; stars: Stars }

interface Saved { best: Record<string, number>; stars: Record<string, number>; daily: Record<string, DailyRecord>; last: string | null; sound: boolean }

/** Named after the puzzle itself, so levels can be moved or renamed without losing track. */
const idOf = (level: PlanetLevel) => Object.entries(level.faces).map(([face, cells]) => face + cells).join('') + (level.moon === undefined ? '' : `@${level.moon}`);

/** What the player has done, kept in the browser. */
export class Progress {
    private readonly saved: Saved;

    constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>, private readonly levels: readonly PlanetLevel[]) {
        this.saved = this.read();
    }

    get soundOn() { return this.saved.sound; }

    setSound(on: boolean) {
        this.saved.sound = on;
        this.write();
    }

    /** Fewest taps a level has been cleared in, or null. */
    best(index: number): number | null {
        return this.saved.best[idOf(this.levels[index])] ?? null;
    }

    cleared(): number {
        return this.levels.filter((_, i) => this.best(i) !== null).length;
    }

    visit(index: number) {
        this.saved.last = idOf(this.levels[index]);
        this.write();
    }

    /** Most stars a level has earned, or 0. */
    stars(index: number): number {
        const best = this.best(index);
        if (best === null) return 0;
        // Levels cleared before there were stars go by their taps.
        return this.saved.stars[idOf(this.levels[index])] ?? starsFor(best, this.levels[index].par, false);
    }

    totalStars(): number {
        return this.levels.reduce((sum, _, i) => sum + this.stars(i), 0);
    }

    record(index: number, taps: number, stars: Stars) {
        const id = idOf(this.levels[index]);
        this.saved.stars[id] = Math.max(stars, this.stars(index));
        this.saved.best[id] = Math.min(taps, this.best(index) ?? Infinity);
        this.write();
    }

    /** The level to carry on with: the last one played or the next uncleared after it. */
    nextLevel(): number {
        const last = Math.max(0, this.levels.findIndex(l => idOf(l) === this.saved.last));
        for (let i = 0; i < this.levels.length; i++) {
            const index = (last + i) % this.levels.length;
            if (this.best(index) === null) return index;
        }
        return 0;
    }

    /** The best result for a day's planet, by date, or null. */
    daily(date: string): DailyRecord | null {
        return this.saved.daily[date] ?? null;
    }

    recordDaily(date: string, taps: number, stars: Stars) {
        const before = this.daily(date);
        this.saved.daily[date] = {
            taps: Math.min(taps, before?.taps ?? Infinity),
            stars: Math.max(stars, before?.stars ?? 1) as Stars,
        };
        this.write();
    }

    /** Daily planets cleared on days in a row, up to today. Today's need not be cleared yet. */
    streak(today: string): number {
        let date = this.daily(today) ? today : previousDay(today);
        let days = 0;
        for (; this.daily(date); date = previousDay(date)) days++;
        return days;
    }

    private read(): Saved {
        const fresh: Saved = { best: {}, stars: {}, daily: {}, last: null, sound: true };
        try {
            const found = JSON.parse(this.storage.getItem(KEY) ?? '{}') as Partial<Saved> | null;
            if (!found || typeof found !== 'object') return fresh;
            for (const part of ['best', 'stars'] as const) {
                for (const [id, n] of Object.entries(found[part] ?? {})) if (typeof n === 'number') fresh[part][id] = n;
            }
            for (const [date, r] of Object.entries(found.daily ?? {})) {
                if (typeof r?.taps === 'number' && [1, 2, 3].includes(r.stars)) fresh.daily[date] = { taps: r.taps, stars: r.stars };
            }
            if (typeof found.last === 'string') fresh.last = found.last;
            if (typeof found.sound === 'boolean') fresh.sound = found.sound;
        } catch { /* Damaged or blocked: start afresh. */ }
        return fresh;
    }

    private write() {
        try {
            this.storage.setItem(KEY, JSON.stringify(this.saved));
        } catch { /* Private browsing or full: carry on without saving. */ }
    }
}

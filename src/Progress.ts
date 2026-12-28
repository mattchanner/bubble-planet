import { PlanetLevel } from './levels';

const KEY = 'bubble-planet';

interface Saved { best: Record<string, number>; last: string | null; sound: boolean }

/** Named after the puzzle itself, so levels can be moved or renamed without losing track. */
const idOf = (level: PlanetLevel) => Object.entries(level.faces).map(([face, cells]) => face + cells).join('');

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

    record(index: number, taps: number) {
        this.saved.best[idOf(this.levels[index])] = Math.min(taps, this.best(index) ?? Infinity);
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

    private read(): Saved {
        const fresh: Saved = { best: {}, last: null, sound: true };
        try {
            const found = JSON.parse(this.storage.getItem(KEY) ?? '{}') as Partial<Saved> | null;
            if (!found || typeof found !== 'object') return fresh;
            if (found.best && typeof found.best === 'object') {
                for (const [id, taps] of Object.entries(found.best)) if (typeof taps === 'number') fresh.best[id] = taps;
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

import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { Progress, starsFor } from './Progress';

function fakeStorage(start: Record<string, string> = {}) {
    const items = { ...start };
    return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => { items[k] = v; } };
}

describe('stars', () => {
    it.each([[3, 3, false, 3], [2, 3, false, 3], [4, 3, false, 2], [5, 3, false, 1], [3, 3, true, 2], [4, 3, true, 2], [5, 3, true, 1]])(
        '%i taps on a par of %i, helped %s, earns %i', (taps, par, helped, stars) => {
            expect(starsFor(taps, par, helped)).toBe(stars);
        });
});

describe('progress', () => {
    it('starts with nothing cleared, at the first level', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        expect(progress.cleared()).toBe(0);
        expect(progress.nextLevel()).toBe(0);
        expect(progress.soundOn).toBe(true);
    });

    it('is still there next time', () => {
        const storage = fakeStorage();
        const before = new Progress(storage, LEVELS);
        before.record(0, 1, 1);
        before.setSound(false);
        const after = new Progress(storage, LEVELS);
        expect(after.best(0)).toBe(1);
        expect(after.nextLevel()).toBe(1);
        expect(after.soundOn).toBe(false);
    });

    it('keeps the fewest taps', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        progress.record(3, 4, 1);
        progress.record(3, 3, 1);
        progress.record(3, 4, 1);
        expect(progress.best(3)).toBe(3);
        expect(progress.cleared()).toBe(1);
    });

    it('goes back to the level last played, unless it is cleared', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        progress.visit(7);
        expect(progress.nextLevel()).toBe(7);
        progress.record(7, 4, 1);
        expect(progress.nextLevel()).toBe(8);
    });

    it('looks for an earlier level once the later ones are done, then starts over', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        const last = LEVELS.length - 1;
        progress.visit(last);
        progress.record(last, 6, 1);
        expect(progress.nextLevel()).toBe(0);
        LEVELS.forEach((_, i) => progress.record(i, 5, 1));
        expect(progress.nextLevel()).toBe(0);
    });

    it('belongs to the puzzle, so a level moved elsewhere stays cleared and a new one does not', () => {
        const storage = fakeStorage();
        new Progress(storage, LEVELS).record(4, 2, 1);
        const moved = [LEVELS[4], ...LEVELS.slice(0, 4)];
        expect(new Progress(storage, moved).best(0)).toBe(2);
        expect(new Progress(storage, moved).best(4)).toBeNull();
    });

    it('keeps the most stars, even from a different go than the fewest taps', () => {
        const storage = fakeStorage();
        const progress = new Progress(storage, LEVELS);
        progress.record(3, LEVELS[3].par + 1, 2);
        expect(progress.stars(3)).toBe(2);
        progress.record(3, LEVELS[3].par, 3);
        progress.record(3, LEVELS[3].par, 2);
        expect(progress.stars(3)).toBe(3);
        progress.record(0, 1, 2);
        expect(new Progress(storage, LEVELS).totalStars()).toBe(5);
        expect(progress.stars(1)).toBe(0);
    });

    it('gives levels cleared before there were stars what their taps deserve', () => {
        const storage = fakeStorage();
        new Progress(storage, LEVELS).record(3, LEVELS[3].par, 3);
        const old = JSON.parse(storage.items['bubble-planet']);
        delete old.stars;
        storage.items['bubble-planet'] = JSON.stringify(old);
        expect(new Progress(storage, LEVELS).stars(3)).toBe(3);
    });

    it.each(['not json', 'null', '[]', '{"best":7}'])('shrugs off a damaged save: %s', saved => {
        expect(new Progress(fakeStorage({ 'bubble-planet': saved }), LEVELS).cleared()).toBe(0);
    });

    it('plays on when nothing can be saved', () => {
        const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
        const progress = new Progress(broken, LEVELS);
        progress.record(0, 1, 1);
        expect(progress.best(0)).toBe(1);
    });
});

describe('daily progress', () => {
    it('keeps the best result for each day, apart from the levels', () => {
        const storage = fakeStorage();
        const progress = new Progress(storage, LEVELS);
        expect(progress.daily('2026-12-29')).toBeNull();
        progress.recordDaily('2026-12-29', 5, 1);
        progress.recordDaily('2026-12-29', 3, 2);
        progress.recordDaily('2026-12-29', 4, 1);
        expect(new Progress(storage, LEVELS).daily('2026-12-29')).toEqual({ taps: 3, stars: 2 });
        expect(progress.cleared()).toBe(0);
    });

    it('counts days in a row, giving until midnight for today', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        for (const day of ['2026-12-27', '2026-12-30', '2026-12-31', '2027-01-01']) progress.recordDaily(day, 3, 3);
        expect(progress.streak('2027-01-01')).toBe(3);
        expect(progress.streak('2027-01-02')).toBe(3);
        expect(progress.streak('2027-01-03')).toBe(0);
    });

    it('ignores damaged results', () => {
        const progress = new Progress(fakeStorage({ 'bubble-planet': JSON.stringify({ daily: { '2026-12-29': 'x', '2026-12-28': { taps: 3, stars: 3 } } }) }), LEVELS);
        expect(progress.daily('2026-12-29')).toBeNull();
        expect(progress.streak('2026-12-29')).toBe(1);
    });
});

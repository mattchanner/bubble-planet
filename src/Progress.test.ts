import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { Progress } from './Progress';

function fakeStorage(start: Record<string, string> = {}) {
    const items = { ...start };
    return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => { items[k] = v; } };
}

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
        before.record(0, 1);
        before.setSound(false);
        const after = new Progress(storage, LEVELS);
        expect(after.best(0)).toBe(1);
        expect(after.nextLevel()).toBe(1);
        expect(after.soundOn).toBe(false);
    });

    it('keeps the fewest taps', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        progress.record(3, 4);
        progress.record(3, 3);
        progress.record(3, 4);
        expect(progress.best(3)).toBe(3);
        expect(progress.cleared()).toBe(1);
    });

    it('goes back to the level last played, unless it is cleared', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        progress.visit(7);
        expect(progress.nextLevel()).toBe(7);
        progress.record(7, 4);
        expect(progress.nextLevel()).toBe(8);
    });

    it('looks for an earlier level once the later ones are done, then starts over', () => {
        const progress = new Progress(fakeStorage(), LEVELS);
        const last = LEVELS.length - 1;
        progress.visit(last);
        progress.record(last, 6);
        expect(progress.nextLevel()).toBe(0);
        LEVELS.forEach((_, i) => progress.record(i, 5));
        expect(progress.nextLevel()).toBe(0);
    });

    it('belongs to the puzzle, so a level moved elsewhere stays cleared and a new one does not', () => {
        const storage = fakeStorage();
        new Progress(storage, LEVELS).record(4, 2);
        const moved = [LEVELS[4], ...LEVELS.slice(0, 4)];
        expect(new Progress(storage, moved).best(0)).toBe(2);
        expect(new Progress(storage, moved).best(4)).toBeNull();
    });

    it.each(['not json', 'null', '[]', '{"best":7}'])('shrugs off a damaged save: %s', saved => {
        expect(new Progress(fakeStorage({ 'bubble-planet': saved }), LEVELS).cleared()).toBe(0);
    });

    it('plays on when nothing can be saved', () => {
        const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
        const progress = new Progress(broken, LEVELS);
        progress.record(0, 1);
        expect(progress.best(0)).toBe(1);
    });
});

import { describe, expect, it } from 'vitest';
import { dailyLevel, dateKey, formatDate, previousDay, shareText } from './Daily';
import { BANK } from './dailies';
import { parseLevel, parseWorld } from './Planet';
import { carelessWins, previewWins, solve } from './solve';

describe('daily dates', () => {
    it("use the player's own calendar date", () => {
        expect(dateKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
    });

    it('step back over year ends and leap days', () => {
        expect(previousDay('2027-01-01')).toBe('2026-12-31');
        expect(previousDay('2028-03-01')).toBe('2028-02-29');
    });

    it('read well', () => {
        expect(formatDate('2026-12-29')).toBe('Tuesday 29 December');
    });
});

describe('the daily planet', () => {
    const cellsOf = (key: string) => Object.values(dailyLevel(key).faces).join('') + dailyLevel(key).moon;

    it('is the same all day and different the next', () => {
        expect(cellsOf('2026-12-29')).toBe(cellsOf('2026-12-29'));
        expect(cellsOf('2026-12-30')).not.toBe(cellsOf('2026-12-29'));
    });

    it('goes from the first puzzles on Monday to the last on Sunday', () => {
        const kindOf = (key: string) => BANK.findIndex(kind => kind.some(([cells]) => cells === Object.values(dailyLevel(key).faces).join('')));
        expect(['2026-12-28', '2026-12-29', '2027-01-03', '2027-01-04'].map(kindOf)).toEqual([0, 1, 6, 0]);
    });

    it('explains whatever is on it, for anyone who has not met it yet', () => {
        let key = '2027-06-30';
        for (let i = 0; i < 182; i++, key = previousDay(key)) {
            const { tip, faces, moon } = dailyLevel(key);
            const cells = Object.values(faces).join('');
            expect(/whirlpools/i.test(tip), key).toBe(cells.includes('o'));
            expect(/moon/i.test(tip), key).toBe(moon !== undefined);
            expect(/volcanoes/i.test(tip), key).toBe(cells.includes('v'));
        }
    });

    it('does not repeat for half a year', () => {
        const seen = new Set<string>();
        let key = '2027-06-30';
        for (let i = 0; i < 182; i++, key = previousDay(key)) seen.add(cellsOf(key));
        expect(seen.size).toBe(182);
    });
});

describe('daily puzzles', () => {
    const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    // Each day's share of games won by going by the preview.
    const FEEL = [0.75, 0.65, 0.57, 0.5, 0.46, 0.4, 0.33];

    it.each(DAYS.map((name, day) => [name, day] as const))('on a %s can be cleared at par, take thought and feel right', (_, day) => {
        for (const [cells, par, moon] of BANK[day]) {
            const faces = Object.fromEntries(['F', 'R', 'B', 'L', 'U', 'D'].map((f, i) => [f, cells.slice(i * 9, i * 9 + 9)]));
            const [start, world, taps] = [parseLevel(faces), parseWorld({ faces, moon }), par + (day < 4 ? 1 : 2)];
            expect(solve(start, world).length, cells).toBe(par);
            expect(carelessWins(start, taps, world), cells).toBeLessThan(0.4);
            expect(Math.abs(previewWins(start, taps, world) - FEEL[day]), cells).toBeLessThan(0.1);
        }
    }, 30_000);
});

describe('sharing', () => {
    const result = { date: '2026-12-29', stars: 2, taps: 4, par: 3, chain: 7, streak: 3, url: 'https://example.com/#daily' } as const;

    it('says how it went without giving the answer away', () => {
        expect(shareText(result)).toBe('Bubble Planet, Tuesday 29 December\n★★☆ 4 taps, par 3\nLongest chain 7, 3-day streak\nhttps://example.com/#daily');
    });

    it('leaves out a streak of one', () => {
        expect(shareText({ ...result, streak: 1, taps: 1 })).toBe('Bubble Planet, Tuesday 29 December\n★★☆ 1 tap, par 3\nLongest chain 7\nhttps://example.com/#daily');
    });
});

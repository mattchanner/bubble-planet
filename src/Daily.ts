import { BANK } from './dailies';
import { PlanetLevel } from './levels';
import { Face } from './Planet';
import { Stars } from './Progress';

const FACES: readonly Face[] = ['F', 'R', 'B', 'L', 'U', 'D'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** From Friday on there are two taps to spare. */
const FRIDAY = 4;

/** The player's own calendar date as YYYY-MM-DD, which names that day's planet. */
export function dateKey(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const partsOf = (key: string) => key.split('-').map(Number);

export function previousDay(key: string): string {
    const [year, month, day] = partsOf(key);
    return dateKey(new Date(year, month - 1, day - 1));
}

/** Which week a date is in, counting from long ago, and its day from 0 for Monday. */
function weekAndDay(key: string): [week: number, day: number] {
    const [year, month, day] = partsOf(key);
    // The count starts on a Thursday.
    const days = Date.UTC(year, month - 1, day) / 86_400_000 + 3;
    return [Math.floor(days / 7), days % 7];
}

export function formatDate(key: string): string {
    const [, month, day] = partsOf(key);
    return `${DAYS[weekAndDay(key)[1]]} ${day} ${MONTHS[month - 1]}`;
}

/** What the things on a planet do, since a daily can come before the levels that introduce them. */
function tipFor(cells: string, moon?: number): string {
    const parts = [
        cells.includes('o') && 'whirlpools turn bullets right',
        moon !== undefined && 'the moon moves each tap and bounces them back',
        cells.includes('v') && 'volcanoes erupt when hit',
    ].filter(part => part !== false);
    const tip = parts.join(', ');
    return `${tip[0].toUpperCase()}${tip.slice(1)}.`;
}

/** The planet for a date: the same for everyone, and harder as the week goes on. */
export function dailyLevel(key: string): PlanetLevel {
    const [week, day] = weekAndDay(key);
    const [cells, par, moon] = BANK[day][week % BANK[day].length];
    return {
        name: formatDate(key),
        tip: tipFor(cells, moon),
        faces: Object.fromEntries(FACES.map((face, i) => [face, cells.slice(i * 9, i * 9 + 9)])),
        moon, par, taps: par + (day < FRIDAY ? 1 : 2),
    };
}

export interface DailyResult { date: string; stars: Stars; taps: number; par: number; chain: number; streak: number; url: string }

/** A result to send to friends. It says how it went, not how it was done. */
export function shareText({ date, stars, taps, par, chain, streak, url }: DailyResult): string {
    return [
        `Bubble Planet, ${formatDate(date)}`,
        `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${taps} ${taps === 1 ? 'tap' : 'taps'}, par ${par}`,
        `Longest chain ${chain}${streak > 1 ? `, ${streak}-day streak` : ''}`,
        url,
    ].join('\n');
}

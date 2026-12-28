import { Face } from './Planet';

export interface PlanetLevel {
    readonly name: string;
    readonly tip: string;
    readonly faces: Partial<Record<Face, string>>;
    readonly par: number;
    /** One more than par. */
    readonly taps: number;
}

export const LEVELS: readonly PlanetLevel[] = [
    {
        name: 'Round the back', tip: 'Pop the red bubble and watch where its bullets go.',
        faces: { F: '....r....', R: '....r....' }, par: 1, taps: 2,
    },
    {
        name: 'Far side', tip: 'Bullets fly half way round. All four meet on the opposite side.',
        faces: { F: '....r....', B: '....b....' }, par: 1, taps: 2,
    },
    {
        name: 'Long way home', tip: 'The small planet shows the other side. Tap it to go there.',
        faces: { F: '.r.......', B: '....g.rg.', L: '....g..g.', D: '.g.......' }, par: 2, taps: 3,
    },
    {
        name: 'Over the horizon', tip: 'The preview shows how a tap would leave things. Look for one that sets up the next.',
        faces: { F: '...r.....', R: '......g.r', B: '........y', L: '..g......', D: '......g.g' }, par: 2, taps: 3,
    },
    {
        name: 'Two for one', tip: 'Glowing bubbles would grow. Little ones would pop.',
        faces: { F: 'r......gr', B: '.....y...', L: 'ry..r..g.', D: '...g.....' }, par: 2, taps: 3,
    },
    {
        name: 'Patience', tip: 'A tap can also grow a bubble, ready for later.',
        faces: { F: '.g.....y.', R: '.y...g...', B: 'r........', U: 'g.....ggr', D: '.g......r' }, par: 3, taps: 4,
    },
    {
        name: 'Scattered', tip: 'The biggest chain is not always the best one.',
        faces: { F: 'rg....bg.', R: 'b.....g..', B: '......yy.', L: 'r........', U: '........r', D: '.y.......' }, par: 3, taps: 4,
    },
    {
        name: 'Crowded planet', tip: 'Which red do you need to save?',
        faces: { F: '..g.by..r', R: '.g.y....y', B: '..r....g.', U: '.......y.', D: 'r.r..r.y.' }, par: 3, taps: 4,
    },
    {
        name: 'Garden party', tip: 'Four good taps. Undo is there to be used.',
        faces: { F: '.r.....y.', R: '...rrr.b.', B: 'g......y.', L: '.b.y...y.', U: '..y......', D: '....gb...' }, par: 4, taps: 5,
    },
    {
        name: 'Full bloom', tip: 'Start with the one that is hardest to reach.',
        faces: { F: '..ggryyyr', B: '....y...y', U: 'y..b...y.', D: 'gb..r....' }, par: 5, taps: 6,
    },
];

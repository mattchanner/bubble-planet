import { Face } from './Planet';

export interface PlanetLevel {
    readonly name: string;
    readonly tip: string;
    readonly faces: Partial<Record<Face, string>>;
    readonly par: number;
    /** Par and one or two to spare. */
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
        faces: { F: '......y..', R: '.....rr..', L: '..r..g..y' }, par: 2, taps: 3,
    },
    {
        name: 'Over the horizon', tip: 'The preview shows how a tap would leave things. Look for one that sets up the next.',
        faces: { F: '...g..g..', R: '...g.....', B: '...g.....', L: '.r.......', U: '...y.....', D: 'r........' }, par: 3, taps: 4,
    },
    {
        name: 'Two for one', tip: 'Glowing bubbles would grow. Little ones would pop.',
        faces: { R: '.......r.', B: '....g..r.', L: 'r.....g..', U: '.......g.', D: '......r..' }, par: 2, taps: 3,
    },
    {
        name: 'Patience', tip: 'A tap can also grow a bubble, ready for later.',
        faces: { R: '...r...g.', B: '......y..', L: '...b...g.', U: '..y......', D: '..g..r...' }, par: 3, taps: 4,
    },
    {
        name: 'Small world', tip: 'No hurry: this one has two spare taps.',
        faces: { F: '.r....r..', B: '....gy..g', L: '...r.....', U: '...y.g...', D: '.....g...' }, par: 3, taps: 5,
    },
    {
        name: 'Round trip', tip: 'The biggest chain is not always the best one.',
        faces: { F: '........r', R: '...r...y.', L: '......y..', U: '.y....r..', D: '.r..gg...' }, par: 3, taps: 4,
    },
    {
        name: 'Scattered', tip: 'Try to leave the last few bubbles in line with each other.',
        faces: { F: 'g........', R: '.......g.', L: '.r..y...g', U: '....gyy..', D: '..r...r..' }, par: 3, taps: 4,
    },
    {
        name: 'Trade winds', tip: 'Two spare taps here. Growing a bubble can be worth one.',
        faces: { F: 'g....b.r.', B: 'y........', L: '.g..g....', D: '....g.ggr' }, par: 4, taps: 6,
    },
    {
        name: 'Crowded planet', tip: 'Which red do you need to save?',
        faces: { F: '.gy.ry.y.', B: 'ry.......', L: '...yr....', U: '..y.b....', D: '....g....' }, par: 3, taps: 4,
    },
    {
        name: 'Night and day', tip: 'Undo is there to be used.',
        faces: { F: '....r.y..', R: 'b.b......', B: 'y........', L: '.......gr', U: 'rgy...g.r', D: '.....g...' }, par: 4, taps: 6,
    },
    {
        name: 'Garden party', tip: 'Work out which bubble is hardest to reach.',
        faces: { F: '.y....gr.', R: '...r.....', B: '.bg......', L: '..g......', U: 'y..g..y..', D: '.....g...' }, par: 4, taps: 6,
    },
    {
        name: 'Full bloom', tip: 'Start with the one that is hardest to reach.',
        faces: { F: '..ggryyyr', B: '....y...y', U: 'y..b...y.', D: 'gb..r....' }, par: 5, taps: 7,
    },
];

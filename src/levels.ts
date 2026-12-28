import { Face } from './Planet';

export interface PlanetLevel {
    readonly name: string;
    readonly tip: string;
    readonly faces: Partial<Record<Face, string>>;
    readonly par: number;
    readonly taps: number;
}

export const LEVELS: readonly PlanetLevel[] = [
    {
        name: 'Round the back', tip: 'Tap the red bubble, then watch where its bullets go.',
        faces: { F: '....r....', R: '....r....' }, par: 1, taps: 2,
    },
    {
        name: 'Far side', tip: 'Four bullets, one planet. There is a blue bubble right round the back.',
        faces: { F: '....r....', B: '....b....' }, par: 1, taps: 2,
    },
    {
        name: 'Long way home', tip: 'Drag to spin. Look all the way round before you tap.',
        faces: { F: '...gy....', R: '........g', B: '......r..', L: '...r...r.', U: '.......g.', D: 'bg.......' }, par: 2, taps: 4,
    },
    {
        name: 'Over the horizon', tip: 'The best first tap may not be a red one.',
        faces: { F: '...b....y', R: '..rg..ry.', B: '.y.......', L: '.......y.', U: 'g.....r..', D: '.r...b..y' }, par: 3, taps: 5,
    },
    {
        name: 'Crowded planet', tip: 'One good chain can clear almost everything.',
        faces: { F: 'yyg.....g', R: '......b..', B: 'rry....yg', L: '....y.b..', U: '..g...b..', D: '.br...r..' }, par: 4, taps: 6,
    },
    {
        name: 'Full bloom', tip: 'No reds at all. Where would you start one?',
        faces: { F: '.y.g.g...', R: 'g.g..y...', B: '..gbg...b', L: 'bgg..g...', U: '.b..yg...', D: 'b..byy..g' }, par: 5, taps: 7,
    },
];

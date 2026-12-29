import { Face } from './Planet';

export interface PlanetLevel {
    readonly name: string;
    readonly tip: string;
    /** Nine cells a side: b, y, g and r are bubbles, in capitals if they have a shell on, o is a whirlpool, v is a volcano. */
    readonly faces: Partial<Record<Face, string>>;
    /** Where on its orbit the moon starts, if there is one. No bubble may sit on the equator with it. */
    readonly moon?: number;
    readonly par: number;
    /** Par and one or two to spare. */
    readonly taps: number;
}

/** Where the levels with whirlpools begin. */
export const FIRST_POOL = 14;
/** Where the levels with a moon begin. */
export const FIRST_MOON = 21;
/** Where the levels with volcanoes begin. */
export const FIRST_VOLCANO = 28;
/** Where the levels with tough bubbles begin. */
export const FIRST_TOUGH = 35;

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
    {
        name: 'Whirlpool', tip: 'Whirlpools turn bullets to their right. Pop the red on the left.',
        faces: { F: '....r....', R: '....o..r.' }, par: 1, taps: 2,
    },
    {
        name: 'Slipstream', tip: "Follow the preview's dots to see where a whirlpool sends a bullet.",
        faces: { F: '....g....', L: 'ro.......', U: '....g....', D: 'rr.......' }, par: 2, taps: 3,
    },
    {
        name: 'Two pools', tip: 'A whirlpool can reach places a straight line cannot.',
        faces: { F: '..o......', R: 'r........', B: 'g.g.....o', L: '........y', U: '.....r.g.' }, par: 2, taps: 3,
    },
    {
        name: 'Riptide', tip: 'Bullets always turn to their right, whichever way they come in.',
        faces: { F: '.......g.', R: '..r...r..', B: '.o.y.....', L: '.....y...', U: '.....r.go', D: '...r.....' }, par: 3, taps: 4,
    },
    {
        name: 'Maelstrom', tip: 'A bullet can cross more than one whirlpool.',
        faces: { F: '...g.....', R: '....o..o.', B: '........g', L: '....g.g.r', U: '......r..', D: '..ob.y.r.' }, par: 3, taps: 4,
    },
    {
        name: 'High seas', tip: "Turning uses up none of a bullet's reach, but the detour does.",
        faces: { F: '.gg....y.', R: '....y....', B: '....r.b..', L: 'o..r.....', U: '.gro..o..', D: '.y..g....' }, par: 3, taps: 4,
    },
    {
        name: 'Perfect storm', tip: 'Everything you have learned, all at once.',
        faces: { F: '..y...g..', R: '..ry...y.', B: '...g....o', L: 'ry.....y.', U: '...yoo..o', D: '.r...y...' }, par: 4, taps: 6,
    },
    {
        name: 'Moonrise', tip: 'Bullets bounce back off the moon. Pop the red just above it.',
        faces: { F: '.r.......', U: '.......g.' }, moon: 1, par: 1, taps: 2,
    },
    {
        name: 'Moonlight', tip: 'The dashed ring shows where the moon will be after this tap.',
        faces: { F: '......r..', R: '........r', B: '.r.......', U: '..g..y..r', D: '.y..r....' }, moon: 1, par: 2, taps: 3,
    },
    {
        name: 'New moon', tip: 'The moon moves after every tap, even one that only grows a bubble.',
        faces: { R: '.......g.', B: 'r.....g..', U: '...r.g...', D: '.....yg..' }, moon: 5, par: 2, taps: 3,
    },
    {
        name: 'Bad timing', tip: 'The right tap at the wrong moment is the wrong tap.',
        faces: { F: '......y..', B: 'r.......r', L: '........y', U: '..r.....y', D: '......y.b' }, moon: 3, par: 3, taps: 4,
    },
    {
        name: 'Waxing', tip: 'If the moon is not in place yet, find something else to do first.',
        faces: { R: '.y.....yy', B: 'r.......r', L: 'y........', U: '.r......g', D: '.r.......' }, moon: 4, par: 3, taps: 4,
    },
    {
        name: 'Blue moon', tip: 'Look for a bubble on the same line, behind where the bullet starts.',
        faces: { R: '.b....yr.', B: '........r', L: '.......r.', U: '.r.b.yr..', D: '...r...r.' }, moon: 3, par: 3, taps: 4,
    },
    {
        name: 'Total eclipse', tip: 'Plan where the moon will be, not where it is.',
        faces: { F: '..r......', B: '.g....byr', L: '......g..', U: '.......gr', D: '...g.gy.b' }, moon: 2, par: 4, taps: 6,
    },
    {
        name: 'Eruption', tip: 'A bullet that hits a volcano sets it off, and it fires four more.',
        faces: { F: '....r....', R: '....v....', U: '.....r...' }, par: 1, taps: 2,
    },
    {
        name: 'Hot springs', tip: 'A volcano erupts once each tap, however many bullets hit it.',
        faces: { F: '....v....', B: '.v..rg...', L: '....b....', U: '..r...y..', D: '..y.gg...' }, par: 2, taps: 3,
    },
    {
        name: 'Rumble', tip: 'Volcanoes stop bullets too, so they can shelter what is behind them.',
        faces: { F: '..r......', R: '.g......b', L: '...v..rg.', D: '......g..' }, par: 2, taps: 3,
    },
    {
        name: 'Smoke signals', tip: 'A dark crater has gone off. It is ready again for your next tap.',
        faces: { F: '.....y...', R: '.vg..g...', B: '.....b...', L: '.yr......', U: '...g....g', D: '...g...v.' }, par: 3, taps: 4,
    },
    {
        name: 'Ring of fire', tip: 'One volcano can set off another.',
        faces: { F: '..y..b..g', R: '...gbvb..', B: '....g....', L: '..r..b...', U: '..v..v...', D: '........r' }, par: 3, taps: 4,
    },
    {
        name: 'Lava flow', tip: 'Look at what lines up with each volcano before you tap.',
        faces: { R: '..b..g.vg', B: 'yv...y.yg', U: 'g.by.....', D: 'r....vg..' }, par: 4, taps: 6,
    },
    {
        name: 'Big bang', tip: 'Every volcano you can reach is worth four bullets.',
        faces: { F: '...b.....', R: '..v..vg..', B: 'g.gybb.r.', L: 'y........', U: '.vy.....v', D: '...gyb...' }, par: 4, taps: 6,
    },
    {
        name: 'Eggshell', tip: 'The first hit only cracks a shell. After that it is an ordinary bubble.',
        faces: { F: '....r....', R: '....R....' }, par: 2, taps: 3,
    },
    {
        name: 'Hard-boiled', tip: 'A shell stops a bullet. Spend a weak one on it, not your best.',
        faces: { F: '....b...r', R: '....r....', L: '....y....', U: '........g', D: '....RG.r.' }, par: 3, taps: 4,
    },
    {
        name: 'Thick skin', tip: 'A shell gives nothing back until it is off, so crack it early.',
        faces: { F: '....R....', B: 'r........', L: '.R.....g.', U: '.....G...', D: '..g.g.rr.' }, par: 3, taps: 4,
    },
    {
        name: 'Shellfish', tip: 'A whirlpool may reach a shell that nothing else can.',
        faces: { F: '.r..y....', R: '.R...g...', B: 'goR......', L: '..r......', U: 'g.....Rb.', D: 'o........' }, par: 3, taps: 4,
    },
    {
        name: 'Dark side', tip: 'A bullet off the moon can crack a shell from behind.',
        faces: { F: 'r........', R: '.R.......', B: '..b......', L: 'r......R.', U: '..y......', D: '....Yr.g.' }, moon: 6, par: 3, taps: 4,
    },
    {
        name: 'Pressure cooker', tip: 'An eruption can crack one shell and set off the next.',
        faces: { F: '.....vg.y', R: '....Y...y', B: '..v..y...', L: 'r...y....', U: 'y.R.....R', D: '......g..' }, par: 3, taps: 4,
    },
    {
        name: 'Tough as they come', tip: 'Two spare taps, and you may want them both.',
        faces: { F: 'y........', R: '.b.....ov', B: '........y', L: '..g.v.G.r', U: '.....rgYy', D: '...G...g.' }, par: 4, taps: 6,
    },
];

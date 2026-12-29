import { BubbleType, coreOf, isTough, Stage } from './BubbleType';

/** Cells along each edge of the cube. */
export const SIZE = 3;
/** Steps for a bullet to go right round. */
export const LAP = SIZE * 4;
/** Steps a bullet lasts: half way round, so its last chance is the spot exactly opposite. */
export const REACH = LAP / 2;

export interface Vec { readonly x: number; readonly y: number; readonly z: number }

const vec = (x: number, y: number, z: number): Vec => ({ x: x || 0, y: y || 0, z: z || 0 });
const add = (a: Vec, b: Vec, k = 1) => vec(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
const neg = (a: Vec) => vec(-a.x, -a.y, -a.z);
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;
const id = (a: Vec) => `${a.x},${a.y},${a.z}`;

export type Face = 'F' | 'R' | 'B' | 'L' | 'U' | 'D';

/** Each face seen from outside: which way it points, and which ways its text reads. */
const FACES: Record<Face, { normal: Vec; right: Vec; down: Vec }> = {
    F: { normal: vec(0, 0, 1), right: vec(1, 0, 0), down: vec(0, -1, 0) },
    R: { normal: vec(1, 0, 0), right: vec(0, 0, -1), down: vec(0, -1, 0) },
    B: { normal: vec(0, 0, -1), right: vec(-1, 0, 0), down: vec(0, -1, 0) },
    L: { normal: vec(-1, 0, 0), right: vec(0, 0, 1), down: vec(0, -1, 0) },
    U: { normal: vec(0, 1, 0), right: vec(1, 0, 0), down: vec(0, 0, 1) },
    D: { normal: vec(0, -1, 0), right: vec(1, 0, 0), down: vec(0, 0, -1) },
};
const FACE_NAMES = Object.keys(FACES) as Face[];

export interface CellInfo {
    /** Centre of the cell on a cube reaching from -SIZE to SIZE, so cells are 2 wide. */
    readonly centre: Vec;
    readonly normal: Vec;
    readonly directions: readonly Vec[];
}

export const CELLS: readonly CellInfo[] = FACE_NAMES.flatMap(face => {
    const { normal, right, down } = FACES[face];
    return Array.from({ length: SIZE * SIZE }, (_, i) => {
        const col = (i % SIZE) * 2 - (SIZE - 1);
        const row = Math.floor(i / SIZE) * 2 - (SIZE - 1);
        const centre = add(add(vec(normal.x * SIZE, normal.y * SIZE, normal.z * SIZE), right, col), down, row);
        return { centre, normal, directions: [right, neg(right), down, neg(down)] };
    });
});

export function cellAt(face: Face, col: number, row: number) {
    return FACE_NAMES.indexOf(face) * SIZE * SIZE + row * SIZE + col;
}

/** How far round the planet two cells are from each other, from 0 to pi. */
export function angleBetween(a: number, b: number): number {
    const [p, q] = [CELLS[a].centre, CELLS[b].centre];
    return Math.acos(Math.max(-1, Math.min(1, dot(p, q) / Math.sqrt(dot(p, p) * dot(q, q)))));
}

export interface Heading { cell: number; direction: number }

const byCentre = new Map(CELLS.map((c, i) => [id(c.centre), i]));

const NEXT: readonly Heading[][] = CELLS.map(({ centre, normal, directions }) => directions.map(d => {
    let to = add(centre, d, 2);
    let heading = d;
    if (dot(to, d) > SIZE) {
        // Over the edge: the way we were going now points out of the planet, and we head down the far side.
        to = add(add(centre, d), normal, -1);
        heading = neg(normal);
    }
    const cell = byCentre.get(id(to))!;
    return { cell, direction: CELLS[cell].directions.findIndex(v => id(v) === id(heading)) };
}));

/** One step straight ahead from a cell, over an edge if need be. */
export function next(cell: number, direction: number): Heading {
    return NEXT[cell][direction];
}

const cross = (a: Vec, b: Vec) => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
/** Per cell and direction, the direction to the right of it, looking down at the planet. */
const RIGHT = CELLS.map(({ normal, directions }) => directions.map(d => directions.findIndex(v => id(v) === id(cross(d, normal)))));

/** Cells with a whirlpool, which turns every bullet that crosses it to its right. */
export type Pools = ReadonlySet<number>;

/** The cells the moon passes over, in order: once round the equator. */
export const ORBIT: readonly number[] = (() => {
    const cells: number[] = [];
    const start = cellAt('F', 0, (SIZE - 1) / 2);
    let at: Heading = { cell: start, direction: CELLS[start].directions.findIndex(d => d.x === 1) };
    for (let i = 0; i < LAP; i++) {
        cells.push(at.cell);
        at = next(at.cell, at.direction);
    }
    return cells;
})();

/** Everything on a planet besides its bubbles. `moon` is a place on the orbit, or null for none. */
export interface World {
    readonly pools: Pools;
    readonly moon: number | null;
    /** Cells that swallow bullets. The first to hit one each turn makes it fire four of its own. */
    readonly volcanoes: ReadonlySet<number>;
}
const PLAIN: World = { pools: new Set(), moon: null, volcanoes: new Set() };

export function moonCell({ moon }: World): number | null {
    return moon === null ? null : ORBIT[moon];
}

/** The world after a tap has played out: the moon moves on one place. */
export function nextTurn(world: World): World {
    return world.moon === null ? world : { ...world, moon: (world.moon + 1) % ORBIT.length };
}

/** One step on for a bullet: straight ahead, then turned if it lands in a whirlpool. The moon sends it back. */
function advance({ cell, direction }: Heading, { pools, moon }: World): Heading {
    const to = next(cell, direction);
    if (moon !== null && to.cell === ORBIT[moon]) return { cell, direction: RIGHT[cell][RIGHT[cell][direction]] };
    return pools.has(to.cell) ? { cell: to.cell, direction: RIGHT[to.cell][to.direction] } : to;
}

/** Stage per cell, or null where empty. */
export type PlanetState = Array<Stage | null>;

export function parseLevel(faces: Partial<Record<Face, string>>): PlanetState {
    return FACE_NAMES.flatMap(face => [...(faces[face] ?? '.........')].map(ch => {
        // Capitals have a shell on.
        const stage = 'bygrBYGR'.indexOf(ch);
        return stage < 0 ? null : stage;
    }));
}

export function parseWorld({ faces, moon = null }: { faces: Partial<Record<Face, string>>; moon?: number | null }): World {
    return { pools: cellsMarked(faces, 'o'), moon, volcanoes: cellsMarked(faces, 'v') };
}

function cellsMarked(faces: Partial<Record<Face, string>>, mark: string): ReadonlySet<number> {
    return new Set(FACE_NAMES.flatMap(face => [...(faces[face] ?? '.........')]).flatMap((ch, cell) => (ch === mark ? [cell] : [])));
}

export interface PlanetBullet extends Heading { readonly id: number; stepsLeft: number }
export interface PlanetEvent { kind: 'crack' | 'grow' | 'pop' | 'erupt'; cell: number }
export interface PlanetTrack { id: number; from: Heading; to: number; ended: boolean; bounced: boolean }

/** The same rules as the flat game, on a surface with no edges. */
export class PlanetSim {
    bullets: PlanetBullet[] = [];
    private nextId = 1;
    private readonly erupted = new Set<number>();

    constructor(public state: PlanetState, public world: World = PLAIN) {}

    isClear() { return this.state.every(s => s === null); }
    isSettled() { return this.bullets.length === 0; }

    tap(cell: number): PlanetEvent | null {
        return this.state[cell] === null ? null : this.hit(cell);
    }

    step(): { tracks: PlanetTrack[]; events: PlanetEvent[] } {
        const tracks: PlanetTrack[] = [];
        const events: PlanetEvent[] = [];
        const moving = this.bullets;
        const survivors: PlanetBullet[] = [];
        this.bullets = [];
        for (const bullet of moving) {
            const from = { cell: bullet.cell, direction: bullet.direction };
            const to = advance(from, this.world);
            const hit = this.state[to.cell] !== null;
            const volcano = this.world.volcanoes.has(to.cell);
            const ended = hit || volcano || bullet.stepsLeft <= 1;
            tracks.push({ id: bullet.id, from, to: to.cell, ended, bounced: to.cell === from.cell });
            if (hit) events.push(this.hit(to.cell));
            else if (volcano) {
                if (this.erupted.has(to.cell)) continue;
                this.erupted.add(to.cell);
                this.fire(to.cell);
                events.push({ kind: 'erupt', cell: to.cell });
            }
            else if (!ended) survivors.push({ ...bullet, ...to, stepsLeft: bullet.stepsLeft - 1 });
        }
        this.bullets = [...survivors, ...this.bullets];
        return { tracks, events };
    }

    /** Once the chain has run: whatever moves between taps, moves. */
    endTurn() {
        this.world = nextTurn(this.world);
        this.erupted.clear();
    }

    /** Runs the chain out. Returns how many bubbles popped. */
    settle(): number {
        let pops = 0;
        while (!this.isSettled()) pops += this.step().events.filter(e => e.kind === 'pop').length;
        return pops;
    }

    private hit(cell: number): PlanetEvent {
        const stage = this.state[cell]!;
        if (isTough(stage)) {
            this.state[cell] = coreOf(stage);
            return { kind: 'crack', cell };
        }
        if (stage !== BubbleType.Red) {
            this.state[cell] = stage + 1;
            return { kind: 'grow', cell };
        }
        this.state[cell] = null;
        this.fire(cell);
        return { kind: 'pop', cell };
    }

    private fire(cell: number) {
        for (let direction = 0; direction < 4; direction++) {
            this.bullets.push({ id: this.nextId++, cell, direction, stepsLeft: REACH });
        }
    }
}

export interface Forecast {
    /** The planet once the whole chain has run. */
    readonly after: PlanetState;
    readonly pops: number;
    /** Bubbles that end up bigger but do not pop. */
    readonly grows: number;
    /** Bubbles that only lose their shell. */
    readonly cracks: number;
    readonly left: number;
}

/** Everything a tap would lead to, without doing it. */
export function forecast(state: PlanetState, cell: number, world: World = PLAIN): Forecast {
    const sim = new PlanetSim([...state], world);
    sim.tap(cell);
    sim.settle();
    const after = sim.state;
    return {
        after,
        pops: state.filter((s, i) => s !== null && after[i] === null).length,
        grows: state.filter((s, i) => s !== null && after[i] !== null && coreOf(after[i]!) !== coreOf(s)).length,
        cracks: state.filter((s, i) => s !== null && isTough(s) && after[i] === coreOf(s)).length,
        left: after.filter(s => s !== null).length,
    };
}

/** The cells a tapped red bubble's bullets would cross and hit, as the planet stands now. */
export function aim(state: PlanetState, cell: number, world: World = PLAIN): { paths: number[]; targets: number[] } {
    const paths: number[] = [];
    const targets: number[] = [];
    if (state[cell] !== BubbleType.Red) return { paths, targets };
    for (let d = 0; d < 4; d++) {
        const target = firstAhead(state, { cell, direction: d }, REACH, world, cell, paths);
        if (target !== null) targets.push(target);
    }
    return { paths, targets };
}

/** The first bubble a bullet will reach in this many steps, or null. `ignore` counts as already popped. */
export function firstAhead(state: PlanetState, from: Heading, steps: number, world: World, ignore = -1, path: number[] = []): number | null {
    let at = from;
    for (let i = 0; i < steps; i++) {
        at = advance(at, world);
        if (at.cell !== ignore && state[at.cell] !== null) return at.cell;
        path.push(at.cell);
        if (world.volcanoes.has(at.cell)) return null;
    }
    return null;
}

import { Haptics } from './Haptics';
import { Sound } from './Sound';
import { BubbleType } from './BubbleType';
import { LEVELS } from './levels';
import { hint } from './solve';
import { aim, angleBetween, CELLS, forecast, parseLevel, PlanetEvent, PlanetSim, PlanetTrack, Pools, parsePools } from './Planet';
import { PlanetView } from './PlanetView';
import './planet.css';

const STEP_MS = 165;
const FAST_FORWARD = 4;
/** How fast the bullets that will clear the planet fly. */
const FINALE_SPEED = 0.28;
/** A press that moves further than this is a spin, not a tap. */
const DRAG_PX = 8;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const space = $('space');
const view = new PlanetView(space, $('far'));
const sound = new Sound(false);
const haptics = new Haptics(true);

let levelIndex = Math.min(LEVELS.length - 1, Math.max(0, Number(location.hash.slice(1)) - 1 || 0));
let sim = new PlanetSim([]);
let pools: Pools = new Set();
let tapsLeft = 0;
let bloomed = new Set<number>();
let history: Array<{ state: PlanetSim['state']; tapsLeft: number; bloomed: Set<number> }> = [];
let tracks: PlanetTrack[] = [];
let events: PlanetEvent[] = [];
let elapsed = 0;
let speed = 1;
/** The bullets now in the air are about to clear the planet. */
let finale = false;
let lastPop = 0;
let chain = 0;
let bestChain = 0;
let over = false;
let follow = false;

/** A word of praise for a long chain, or null for an ordinary one. */
function chainPraise(pops: number): string | null {
    if (pops >= 12) return 'Unbelievable!';
    if (pops >= 8) return 'Amazing!';
    if (pops >= 5) return 'Great!';
    return null;
}

const busy = () => tracks.length > 0;

function start(index: number) {
    levelIndex = index;
    window.history.replaceState(null, '', `#${index + 1}`);
    const level = LEVELS[index];
    pools = parsePools(level.faces);
    sim = new PlanetSim(parseLevel(level.faces), pools);
    tapsLeft = level.taps;
    bloomed = new Set();
    history = [];
    bestChain = 0;
    reset();
    view.goHome();
}

/** Redraws after the planet changed other than by a tap. */
function reset() {
    tracks = [];
    events = [];
    finale = false;
    view.setCloseUp(false);
    over = false;
    shown = hovered = null;
    $('result').hidden = true;
    view.setChasing(false);
    view.load(sim.state, bloomed, pools);
    showHud();
}

function showHud(message?: string) {
    const level = LEVELS[levelIndex];
    const left = sim.state.filter(s => s !== null).length;
    $('name').textContent = `${levelIndex + 1}. ${level.name}`;
    $('left').textContent = `${left} ${left === 1 ? 'bubble' : 'bubbles'} left`;
    $('taps').textContent = String(tapsLeft);
    $('taps-label').textContent = tapsLeft === 1 ? 'tap left' : 'taps left';
    $('tip').textContent = message ?? (busy() ? 'Tap to speed up' : level.tip);
    $<HTMLButtonElement>('undo').disabled = busy() || history.length === 0 || sim.isClear();
    $<HTMLButtonElement>('hint').disabled = busy() || over || sim.isClear();
    $<HTMLButtonElement>('prev').disabled = levelIndex === 0;
    $<HTMLButtonElement>('next').disabled = levelIndex === LEVELS.length - 1;
}

function tap(cell: number) {
    if (over || busy() || tapsLeft === 0 || sim.state[cell] === null) return;
    history.push({ state: [...sim.state], tapsLeft, bloomed: new Set(bloomed) });
    tapsLeft--;
    chain = 0;
    speed = 1;
    shown = hovered = null;
    view.clearForecast();
    view.showHint(null);
    apply(sim.tap(cell)!);
    if (!sim.isSettled()) {
        view.setChasing(follow);
        beginStep();
    }
    afterChange();
}

function apply(event: PlanetEvent) {
    if (event.kind === 'grow') {
        const stage = sim.state[event.cell] as BubbleType | null;
        // Hit twice in one step and popped by the second: the pop is on its way.
        if (stage !== null) view.grow(event.cell, stage);
        sound.grow(stage ?? BubbleType.Red);
        return;
    }
    view.pop(event.cell, chain);
    lastPop = event.cell;
    bloomed.add(event.cell);
    sound.pop(chain);
    haptics.pop(chain);
    chain++;
    bestChain = Math.max(bestChain, chain);
    if (chain >= 2) {
        const banner = $('chain');
        $('chain-count').textContent = `×${chain}`;
        $('chain-word').textContent = chainPraise(chain) ?? 'Chain';
        banner.style.opacity = '1';
        banner.style.setProperty('--size', String(1 + Math.min(chain, 14) * 0.035));
        // Start the bump again for each pop.
        banner.getAnimations().forEach(a => { a.cancel(); a.play(); });
    }
}

function beginStep() {
    ({ tracks, events } = sim.step());
    elapsed = 0;
    const wasFinale = finale;
    finale = sim.isClear() && events.length > 0;
    if (finale !== wasFinale) view.setCloseUp(finale);
    if (finale && speed === 1) sound.holdBreath(STEP_MS / FINALE_SPEED / 1000);
    view.setBullets(sim.state, sim.bullets);
}

function finishStep() {
    for (const track of tracks) {
        if (track.ended) view.endBullet(track.id);
        // Life comes back wherever a bullet flies over bare ground.
        if (sim.state[track.to] === null) {
            bloomed.add(track.to);
            view.addBloom(track.to);
        }
    }
    const arrived = events;
    tracks = [];
    events = [];
    arrived.forEach(apply);
    if (!sim.isSettled()) beginStep();
    afterChange();
}

function afterChange() {
    showHud();
    if (busy()) return;
    view.setChasing(false);
    setTimeout(() => { if (!busy()) $('chain').style.opacity = '0'; }, 900);
    if (sim.isClear()) finish(true);
    else if (tapsLeft === 0) finish(false);
}

function finish(won: boolean) {
    over = true;
    $<HTMLButtonElement>('hint').disabled = true;
    const level = LEVELS[levelIndex];
    const used = level.taps - tapsLeft;
    const last = levelIndex === LEVELS.length - 1;
    if (won) {
        // The whole planet comes into flower, spreading from the last pop.
        CELLS.forEach((_, cell) => setTimeout(() => { if (over && sim.isClear()) view.addBloom(cell); }, 150 + angleBetween(lastPop, cell) * 320));
        view.celebrate();
        sound.win();
        haptics.win();
    } else {
        sound.lose();
    }
    setTimeout(() => {
        if (!over) return;
        const left = sim.state.filter(s => s !== null).length;
        $('result').classList.toggle('lost', !won);
        $('result-undo').hidden = won;
        $('result-title').textContent = won ? 'In full bloom!' : 'Out of taps';
        $('result-text').textContent = won
            ? `${used} ${used === 1 ? 'tap' : 'taps'}, par ${level.par}. Longest chain ${bestChain}.`
            : `${left} ${left === 1 ? 'bubble' : 'bubbles'} left. It can be done in ${level.par} ${level.par === 1 ? 'tap' : 'taps'}.`;
        $('result-go').textContent = !won ? 'Try again' : last ? 'Back to the first planet' : 'Next planet';
        $('result').hidden = false;
        $('result-go').focus({ preventScroll: true });
        view.wake();
    // After a win, time to watch the planet bloom and turn.
    }, won ? 2600 : 700);
}

view.onFrame = dt => {
    if (!busy()) return false;
    elapsed += dt * speed * (finale ? FINALE_SPEED : 1);
    while (busy() && elapsed >= STEP_MS) {
        const over = elapsed - STEP_MS;
        finishStep();
        elapsed = over;
    }
    if (busy()) view.moveBullets(tracks, elapsed / STEP_MS);
    return true;
};

// --- Input ------------------------------------------------------------------------------

/** The bubble whose result is on show, or null. */
let shown: number | null = null;

function preview(cell: number | null, lead = '') {
    if (busy() || over) return;
    if (cell === null || sim.state[cell] === null) {
        shown = null;
        view.clearForecast();
        showHud();
        return;
    }
    shown = cell;
    const { after, pops, grows, left } = forecast(sim.state, cell, pools);
    view.showForecast(cell, aim(sim.state, cell, pools).paths, after);
    const parts = [pops && `pops ${pops}`, grows && `grows ${grows}`].filter(Boolean).join(', ');
    showHud(lead + (left === 0 ? 'Clears the planet!' : `${parts[0].toUpperCase()}${parts.slice(1)}. Leaves ${left}.`));
}

function showHint() {
    if (busy() || over) return;
    const cell = hint(sim.state, tapsLeft, pools);
    view.showHint(cell);
    if (cell === null) {
        preview(null);
        showHud('No way to finish from here with the taps left. Undo and try another.');
    } else {
        // On show already, so on a phone one touch goes ahead.
        preview(cell, 'Try the one ringed in gold. ');
    }
}

let press: { id: number; x: number; y: number; cell: number | null; spinning: boolean } | null = null;
let hovered: number | null = null;

space.addEventListener('pointerdown', e => {
    if (press) return;
    sound.unlock();
    view.wake();
    space.setPointerCapture(e.pointerId);
    const cell = view.cellAt(e.clientX, e.clientY);
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, cell, spinning: false };
});

space.addEventListener('pointermove', e => {
    if (!press) {
        if (e.pointerType !== 'mouse') return;
        const cell = view.cellAt(e.clientX, e.clientY);
        if (cell !== hovered) preview(hovered = cell);
        view.wake();
        return;
    }
    if (e.pointerId !== press.id) return;
    const [dx, dy] = [e.clientX - press.x, e.clientY - press.y];
    if (!press.spinning) {
        if (Math.hypot(dx, dy) < DRAG_PX) return;
        press.spinning = true;
        view.startDrag();
    }
    press.x = e.clientX;
    press.y = e.clientY;
    view.drag(dx, dy);
});

const release = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const { spinning, cell } = press;
    press = null;
    if (spinning) view.endDrag();
    else if (e.type === 'pointerup') {
        if (busy()) speed = FAST_FORWARD;
        // A finger cannot hover, so the first touch shows the result and the second goes ahead.
        else if (cell === null || (e.pointerType !== 'mouse' && cell !== shown)) preview(cell);
        else tap(cell);
    }
};
space.addEventListener('pointerup', release);
space.addEventListener('pointercancel', release);

window.addEventListener('keydown', e => {
    const turn = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (turn) view.quarterTurn(turn[0], turn[1]);
});

$('far').onclick = () => view.flip();
$('undo').onclick = $('result-undo').onclick = () => {
    const before = history.pop();
    if (!before || busy()) return;
    sim = new PlanetSim(before.state, pools);
    ({ tapsLeft, bloomed } = before);
    reset();
};
$('hint').onclick = showHint;
$('restart').onclick = () => start(levelIndex);
$('prev').onclick = () => start(levelIndex - 1);
$('next').onclick = () => start(levelIndex + 1);
$('result-go').onclick = () => start(sim.isClear() ? (levelIndex + 1) % LEVELS.length : levelIndex);
$('follow').onclick = () => {
    follow = !follow;
    $('follow').setAttribute('aria-pressed', String(follow));
    if (busy()) view.setChasing(follow);
};

start(levelIndex);
// For trying things out in the console and in checks.
Object.assign(window, { planet: { view, tap, busy, state: () => sim.state } });

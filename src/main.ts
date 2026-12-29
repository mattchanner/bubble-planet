import { Haptics } from './Haptics';
import { Sound } from './Sound';
import { BubbleType, coreOf } from './BubbleType';
import { dailyLevel, dateKey, formatDate, shareText } from './Daily';
import { FIRST_MOON, FIRST_POOL, FIRST_TOUGH, FIRST_VOLCANO, LEVELS, PlanetLevel } from './levels';
import { hint } from './solve';
import { Progress, starsFor } from './Progress';
import { aim, angleBetween, CELLS, forecast, parseLevel, PlanetEvent, PlanetSim, PlanetTrack, parseWorld, World } from './Planet';
import { PlanetView } from './PlanetView';
import './planet.css';

const STEP_MS = 165;
const FAST_FORWARD = 4;
/** How fast the bullets that will clear the planet fly. */
const FINALE_SPEED = 0.28;
/** A press that moves further than this is a spin, not a tap. */
const DRAG_PX = 8;
/** Fingers are less steady, and hide what they point at. */
const TOUCH_DRAG_PX = 22;
const TOUCH_SLACK_PX = 18;
const MOUSE_SLACK_PX = 3;
/** A second touch this close to the first means the same bubble, even if a neighbour has swelled into the way. */
const SAME_TOUCH_PX = 16;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const space = $('space');
const view = new PlanetView(space, $('far'));
const progress = new Progress(safeStorage(), LEVELS);
const sound = new Sound(!progress.soundOn);
const haptics = new Haptics(true);

/** Just asking for the browser's storage can fail when it is blocked. */
function safeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
    try {
        return localStorage;
    } catch {
        return { getItem: () => null, setItem: () => {} };
    }
}

let atHome = false;
let levelIndex = 0;
let level: PlanetLevel = LEVELS[0];
/** The date of the daily planet being played, or null for an ordinary level. */
let day: string | null = null;
let sim = new PlanetSim([]);
let tapsLeft = 0;
let bloomed = new Set<number>();
let history: Array<{ state: PlanetSim['state']; world: World; tapsLeft: number; bloomed: Set<number> }> = [];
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
/** Whether a hint or undo has been used on this go. */
let helped = false;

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
    level = LEVELS[index];
    day = null;
    progress.visit(index);
    begin();
}

function startDaily() {
    day = dateKey(new Date());
    level = dailyLevel(day);
    begin();
}

/** Puts the address in step with what is being played. */
function showAddress() {
    window.history.replaceState(null, '', day ? '#daily' : `#${levelIndex + 1}`);
}

/** Plays the level from the top. */
function begin() {
    leaveHome();
    showAddress();
    sim = new PlanetSim(parseLevel(level.faces), parseWorld(level));
    tapsLeft = level.taps;
    bloomed = new Set();
    history = [];
    bestChain = 0;
    helped = false;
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
    view.load(sim.state, bloomed, sim.world);
    showHud();
}

function showHud(message?: string) {
    const left = sim.state.filter(s => s !== null).length;
    $('name').textContent = day ? level.name : `${levelIndex + 1}. ${level.name}`;
    $('left').textContent = `Par ${level.par}, ${left} ${left === 1 ? 'bubble' : 'bubbles'} left`;
    $('taps').textContent = String(tapsLeft);
    $('taps-label').textContent = tapsLeft === 1 ? 'tap left' : 'taps left';
    $('tip').textContent = message ?? (busy() ? 'Tap to speed up' : level.tip);
    $<HTMLButtonElement>('undo').disabled = busy() || history.length === 0 || sim.isClear();
    $<HTMLButtonElement>('hint').disabled = busy() || over || sim.isClear();
    $<HTMLButtonElement>('go-home').disabled = busy();
}

function tap(cell: number) {
    if (atHome || over || busy() || tapsLeft === 0 || sim.state[cell] === null) return;
    history.push({ state: [...sim.state], world: sim.world, tapsLeft, bloomed: new Set(bloomed) });
    tapsLeft--;
    chain = 0;
    speed = 1;
    shown = hovered = null;
    view.clearForecast();
    view.showHint(null);
    apply(sim.tap(cell)!);
    if (!sim.isSettled()) {
        beginStep();
    }
    afterChange();
}

function apply(event: PlanetEvent) {
    if (event.kind === 'grow') {
        const stage = sim.state[event.cell];
        // Hit twice in one step and popped by the second: the pop is on its way.
        if (stage !== null) view.grow(event.cell, stage);
        sound.grow(stage === null ? BubbleType.Red : coreOf(stage));
        return;
    }
    if (event.kind === 'crack') {
        view.crack(event.cell);
        sound.crack();
        return;
    }
    if (event.kind === 'erupt') {
        view.erupt(event.cell);
        sound.erupt();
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
    finale = sim.isClear() && events.some(e => e.kind === 'pop');
    if (finale !== wasFinale) view.setCloseUp(finale);
    if (finale && speed === 1) sound.holdBreath(STEP_MS / FINALE_SPEED / 1000);
    view.setBullets(sim.state, sim.bullets);
}

function finishStep() {
    for (const track of tracks) {
        if (track.ended) view.endBullet(track.id);
        if (track.bounced) sound.bounce();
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
    sim.endTurn();
    view.setMoon(sim.world);
    view.rearm();
    setTimeout(() => { if (!busy()) $('chain').style.opacity = '0'; }, 900);
    if (sim.isClear()) finish(true);
    else if (tapsLeft === 0) finish(false);
}

/** What the Share button sends. */
let sharing = '';

/** Three stars, the first `count` of them lit. */
function starRow(count: number): HTMLElement[] {
    return [1, 2, 3].map(n => {
        const star = document.createElement('i');
        star.textContent = '★';
        star.className = n <= count ? 'lit' : '';
        return star;
    });
}

function finish(won: boolean) {
    over = true;
    $<HTMLButtonElement>('hint').disabled = true;
    const used = level.taps - tapsLeft;
    const last = levelIndex === LEVELS.length - 1;
    const date = day;
    const stars = won ? starsFor(used, level.par, helped) : 0;
    if (won) {
        const earned = starsFor(used, level.par, helped);
        if (date) progress.recordDaily(date, used, earned);
        else progress.record(levelIndex, used, earned);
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
        $('result-share').hidden = !(won && date);
        $('result-share').textContent = 'Share result';
        if (won && date) sharing = shareText({ date, stars: starsFor(used, level.par, helped), taps: used, par: level.par, chain: bestChain, streak: progress.streak(date), url: `${location.origin}${location.pathname}#daily` });
        $('result-stars').hidden = !won;
        $('result-stars').replaceChildren(...starRow(stars));
        $('result-stars').setAttribute('aria-label', `${stars} of 3 stars`);
        for (let i = 0; i < stars; i++) setTimeout(() => { if (over) sound.star(i); }, 350 + i * 350);
        $('result-note').hidden = !(won && helped && used <= level.par);
        $('result-title').textContent = won ? 'In full bloom!' : 'Out of taps';
        $('result-text').textContent = won
            ? `${used} ${used === 1 ? 'tap' : 'taps'}, par ${level.par}. Longest chain ${bestChain}.`
            : `${left} ${left === 1 ? 'bubble' : 'bubbles'} left. It can be done in ${level.par} ${level.par === 1 ? 'tap' : 'taps'}.`;
        $('result-go').textContent = !won ? 'Try again' : day ? 'Home' : last ? 'Back to the first planet' : 'Next planet';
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

function preview(cell: number | null, lead = '', tail = '') {
    if (atHome || busy() || over) return;
    if (cell === null || sim.state[cell] === null) {
        shown = null;
        view.clearForecast();
        showHud();
        return;
    }
    shown = cell;
    const { after, pops, grows, cracks, left } = forecast(sim.state, cell, sim.world);
    view.showForecast(cell, aim(sim.state, cell, sim.world).paths, after);
    const parts = [pops && `pops ${pops}`, grows && `grows ${grows}`, cracks && `cracks ${cracks}`].filter(Boolean).join(', ');
    showHud(lead + (left === 0 ? 'Clears the planet!' : `${parts[0].toUpperCase()}${parts.slice(1)}. Leaves ${left}.`) + tail);
}

function showHint() {
    if (busy() || over) return;
    touched = null;
    const cell = hint(sim.state, tapsLeft, sim.world);
    view.showHint(cell);
    if (cell === null) {
        preview(null);
        showHud('No way to finish from here with the taps left. Undo and try another.');
    } else {
        helped = true;
        // On show already, so on a phone one touch goes ahead.
        preview(cell, 'Try the one ringed in gold. ');
    }
}

/** Where the bubble on show was touched, until the planet moves. */
let touched: { x: number; y: number } | null = null;

const slackFor = (e: PointerEvent) => (e.pointerType === 'mouse' ? MOUSE_SLACK_PX : TOUCH_SLACK_PX);

let press: { id: number; x: number; y: number; cell: number | null; spinning: boolean } | null = null;
let hovered: number | null = null;

space.addEventListener('pointerdown', e => {
    if (press) return;
    sound.unlock();
    view.wake();
    space.setPointerCapture(e.pointerId);
    const again = shown !== null && touched !== null && Math.hypot(e.clientX - touched.x, e.clientY - touched.y) < SAME_TOUCH_PX;
    const cell = again ? shown : view.bubbleAt(e.clientX, e.clientY, slackFor(e));
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, cell, spinning: false };
});

space.addEventListener('pointermove', e => {
    if (!press) {
        if (e.pointerType !== 'mouse') return;
        const cell = view.bubbleAt(e.clientX, e.clientY, slackFor(e));
        if (cell !== hovered) preview(hovered = cell);
        view.wake();
        return;
    }
    if (e.pointerId !== press.id) return;
    const [dx, dy] = [e.clientX - press.x, e.clientY - press.y];
    if (!press.spinning) {
        if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? DRAG_PX : TOUCH_DRAG_PX)) return;
        press.spinning = true;
        touched = null;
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
        else if (e.pointerType !== 'mouse' && cell !== shown) {
            preview(cell, '', ' Tap it again to go.');
            view.ring(cell);
            touched = cell === null ? null : { x: e.clientX, y: e.clientY };
        } else if (cell === null) preview(null);
        else tap(cell);
    }
};
space.addEventListener('pointerup', release);
space.addEventListener('pointercancel', release);

window.addEventListener('keydown', e => {
    const turn = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (turn) {
        view.quarterTurn(turn[0], turn[1]);
        return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || atHome) return;
    const key = e.key.toLowerCase();
    const press = { h: 'hint', u: 'undo', r: 'restart' }[key];
    if (press) {
        // The buttons know when they are not to be used.
        $<HTMLButtonElement>(press).click();
        return;
    }
    if (over || busy()) return;
    const way = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] }[key];
    if (way) {
        const cell = view.bubbleTowards(shown !== null && !view.isHidden(shown) ? shown : null, way[0], way[1]);
        if (cell === null) return;
        // Or Enter would press whichever button was used last.
        (document.activeElement as HTMLElement | null)?.blur();
        preview(cell, '', ' Press Enter to go.');
        view.ring(cell);
    } else if ((key === 'enter' || key === ' ') && !(document.activeElement instanceof HTMLButtonElement) && shown !== null) {
        e.preventDefault();
        sound.unlock();
        tap(shown);
    }
});

$('far').onclick = () => {
    touched = null;
    view.flip();
};
$('undo').onclick = $('result-undo').onclick = () => {
    const before = history.pop();
    if (!before || busy()) return;
    helped = true;
    sim = new PlanetSim(before.state, before.world);
    ({ tapsLeft, bloomed } = before);
    reset();
};
$('hint').onclick = showHint;
$('restart').onclick = begin;
$('result-go').onclick = () => {
    if (!sim.isClear()) begin();
    else if (day) goHome();
    else start((levelIndex + 1) % LEVELS.length);
};
$('result-share').onclick = async () => {
    try {
        // Phones have a sheet for this. Elsewhere, copy it ready to paste.
        if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
            await navigator.share({ text: sharing });
        } else {
            await navigator.clipboard.writeText(sharing);
            $('result-share').textContent = 'Copied, ready to paste';
        }
    } catch (e) {
        // Closing the sheet counts as a failure too, and needs no comment.
        if ((e as Error).name !== 'AbortError') $('result-share').textContent = 'Could not share from here';
    }
};

// --- Home -------------------------------------------------------------------------------

/** A few friendly faces for the front page, where nothing can be popped. */
const HOME_PLANET = parseLevel({ F: '..r......', R: '.....y...', B: 'g.....b..', L: '...r.....', U: 'b........', D: '......g..' });

/** The front planet starts bare and comes into flower, a patch at a time, as levels are cleared. */
function homeBloom(): Set<number> {
    const share = progress.cleared() / LEVELS.length;
    const outward = CELLS.map((_, cell) => cell).sort((a, b) => angleBetween(0, a) - angleBetween(0, b));
    return new Set(outward.slice(0, Math.ceil(share * CELLS.length)));
}

/** Whether there is a half-played level to go back to. */
const inPlay = () => history.length > 0 && tapsLeft > 0 && !sim.isClear();

function goHome() {
    if (busy()) return;
    atHome = true;
    over = false;
    $('result').hidden = true;
    $('chain').style.opacity = '0';
    document.body.classList.add('home');
    window.history.replaceState(null, '', location.pathname + location.search);
    view.load(HOME_PLANET, homeBloom(), parseWorld({ faces: {} }));
    view.setIdle(true);
    showHome();
    $('home').hidden = false;
}

function leaveHome() {
    if (!atHome) return;
    atHome = false;
    document.body.classList.remove('home');
    $('home').hidden = true;
    view.setIdle(false);
}

function showHome() {
    const cleared = progress.cleared();
    const index = inPlay() ? levelIndex : progress.nextLevel();
    const all = cleared === LEVELS.length;
    $('home-line').textContent = all ? 'Every level cleared. Your planet is in full bloom!'
        : cleared === 0 ? 'Pop bubbles, start chains and bring the planet to life.'
            : `${cleared} of ${LEVELS.length} levels cleared, ${progress.totalStars()} of ${LEVELS.length * 3} stars.`;
    $('play-word').textContent = all ? 'Play again' : cleared > 0 || inPlay() ? 'Continue' : 'Play';
    $('play-level').textContent = inPlay() && day ? `Daily planet, ${level.name}` : `Level ${index + 1}, ${LEVELS[index].name}`;
    const today = dateKey(new Date());
    const done = progress.daily(today);
    const streak = progress.streak(today);
    $('daily-line').textContent = (done ? `${'★'.repeat(done.stars)}${'☆'.repeat(3 - done.stars)} today` : formatDate(today))
        + (streak > 1 ? `, ${streak}-day streak` : '');
    $('sound').textContent = progress.soundOn ? 'Sound: on' : 'Sound: off';
    $('sound').setAttribute('aria-pressed', String(progress.soundOn));
}

const HEADINGS = new Map([[FIRST_POOL, 'Whirlpools'], [FIRST_MOON, 'Moon'], [FIRST_VOLCANO, 'Volcanoes'], [FIRST_TOUGH, 'Tough bubbles']]);

function showLevels() {
    $('levels-count').textContent = `${progress.totalStars()} of ${LEVELS.length * 3} stars. Match par, without hints or undo, for all three.`;
    const grid = $('levels-grid');
    grid.replaceChildren();
    LEVELS.forEach((level, i) => {
        const section = HEADINGS.get(i);
        if (section) {
            const heading = document.createElement('h3');
            heading.textContent = section;
            grid.append(heading);
        }
        const best = progress.best(i);
        const button = document.createElement('button');
        const row = document.createElement('span');
        row.append(...starRow(progress.stars(i)));
        button.append(String(i + 1), row);
        button.className = best === null ? '' : progress.stars(i) === 3 ? 'par' : 'cleared';
        button.setAttribute('aria-label', `Level ${i + 1}, ${level.name}${best === null ? '' : `, par ${level.par}, cleared in ${best}, ${progress.stars(i)} of 3 stars`}`);
        button.title = level.name;
        button.onclick = () => {
            sound.unlock();
            $<HTMLDialogElement>('levels').close();
            start(i);
        };
        grid.append(button);
    });
    $<HTMLDialogElement>('levels').showModal();
}

$('go-home').onclick = goHome;
/** Goes back to the half-played level. */
function resume() {
    leaveHome();
    showAddress();
    reset();
    view.goHome();
}

$('play').onclick = () => {
    sound.unlock();
    if (inPlay()) resume();
    else start(progress.nextLevel());
};
$('daily').onclick = () => {
    sound.unlock();
    if (inPlay() && day === dateKey(new Date())) resume();
    else startDaily();
};
$('open-levels').onclick = showLevels;
$('close-levels').onclick = () => $<HTMLDialogElement>('levels').close();
$('sound').onclick = () => {
    progress.setSound(!progress.soundOn);
    sound.setMuted(!progress.soundOn);
    sound.unlock();
    showHome();
};

// An address ending in #3 goes straight to level 3.
const asked = Number(location.hash.slice(1));
if (location.hash === '#daily') startDaily();
else if (Number.isInteger(asked) && asked >= 1 && asked <= LEVELS.length) start(asked - 1);
else goHome();
// Lets the game start offline after the first visit. Only built sites have one.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
// For trying things out in the console and in checks.
Object.assign(window, { planet: { view, tap, busy, state: () => sim.state, world: () => sim.world, shown: () => shown } });

import * as THREE from 'three';
import { BubbleType, coreOf, isTough, Stage } from './BubbleType';
import { CELLS, firstAhead, moonCell, next, nextTurn, ORBIT, PlanetBullet, PlanetState, PlanetTrack, SIZE, Vec, World } from './Planet';

const INK = 0x1b1145;
const RADII: Record<BubbleType, number> = {
    [BubbleType.Blue]: 0.44, [BubbleType.Yellow]: 0.53, [BubbleType.Green]: 0.64, [BubbleType.Red]: 0.8,
};
/** How far between a cube (0) and a ball (1) the planet is. */
const ROUNDNESS = 0.8;
const RADIUS = SIZE * 1.25;
/** A narrow lens from a long way off, so nearly half the planet shows at once. */
const LENS = 14;
/** Seen from above or below a corner, three faces show equally, and the opposite view shows the other three. */
const REST_PITCH = 0.6;
/** The planet never tips further than this, so its top is always at the top. */
const MAX_PITCH = 1.1;
const QUARTER = Math.PI / 2;
const DOZE_AFTER_MS = 25_000;

const v3 = (v: Vec) => new THREE.Vector3(v.x, v.y, v.z);
const BUBBLE_COLOURS: Record<BubbleType, string> = {
    [BubbleType.Blue]: '#2B7DFF',
    [BubbleType.Yellow]: '#F2C200',
    [BubbleType.Green]: '#35C41A',
    [BubbleType.Red]: '#E3122B',
};
const COLOURS = [BubbleType.Blue, BubbleType.Yellow, BubbleType.Green, BubbleType.Red].map(t => new THREE.Color(BUBBLE_COLOURS[t]));
const colourOf = (type: BubbleType) => COLOURS[type].clone();

/** Moves a point on the cube onto the plump planet, `lift` above its surface. */
function onPlanet(p: THREE.Vector3, lift = 0): THREE.Vector3 {
    // Spread evenly by angle, so cells near a corner are not squeezed.
    const even = (c: number) => Math.tan(c / SIZE * Math.PI / 4);
    const out = new THREE.Vector3(even(p.x), even(p.y), even(p.z)).normalize();
    return p.clone().lerp(out.clone().multiplyScalar(RADIUS), ROUNDNESS).addScaledVector(out, lift);
}

/** Which way the planet is turned: `yaw` round its poles, then `pitch` towards the player. */
interface Pose { yaw: number; pitch: number }
const HOME: Pose = { yaw: -QUARTER / 2, pitch: REST_PITCH };

/** The nearest of the eight corner views: four round the top, four round the bottom. */
function nearestRest({ yaw, pitch }: Pose): Pose {
    return { yaw: (Math.floor(yaw / QUARTER) + 0.5) * QUARTER, pitch: pitch < 0 ? -REST_PITCH : REST_PITCH };
}

/** The ground is tinted glass: what is round the back shows through, dimly. */
const GLASS = { transparent: true, depthWrite: false };
const ABOUT_FACE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const clampPitch = (pitch: number) => Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));

/** Each side is its own land, in the order F, R, B, L, U, D, so you can tell where you are. */
const LANDS = [0x4fae78, 0xd98b5a, 0x3f9fb8, 0xc56fa8, 0xc9d2f2, 0x7a68d0].map(c => new THREE.Color(c));
const OCEAN = 0x2f6fd6;
const ASLEEP = new THREE.Color(0x3d2f80);

/** A patch of land filling most of a cell, with a wandering coast. Always the same for the same cell. */
function coast(cell: number) {
    const land = new THREE.RingGeometry(0, 1, 40, 5);
    const at = land.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
        const [x, y] = [at.getX(i), at.getY(i)];
        const angle = Math.atan2(y, x);
        // Between a circle and a square, so it fills the cell and rows still read as rows.
        const square = (Math.abs(Math.cos(angle)) ** 4 + Math.abs(Math.sin(angle)) ** 4) ** (-1 / 4);
        const wander = Math.sin(angle * 3 + cell * 1.7) * 0.045 + Math.sin(angle * 5 + cell * 2.9) * 0.035;
        const reach = 0.86 * square + wander;
        at.setXY(i, x * reach, y * reach);
    }
    return land;
}

/** A whirlpool from above: white arms winding into a dark middle. */
function swirlTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(128, 128);
    const water = ctx.createRadialGradient(0, 0, 10, 0, 0, 126);
    water.addColorStop(0, '#081238');
    water.addColorStop(0.75, '#1746a8');
    water.addColorStop(1, 'rgba(47, 111, 214, 0)');
    ctx.fillStyle = water;
    ctx.fillRect(-128, -128, 256, 256);
    ctx.strokeStyle = '#d8f3ff';
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
        // Water turning clockwise trails its arms behind it, anticlockwise as they go out.
        for (let i = 0; i < 40; i++) {
            const at = (k: number) => {
                const angle = arm * Math.PI * 2 / 3 - k / 40 * Math.PI * 1.5;
                const r = 16 + k / 40 * 92;
                return [Math.cos(angle) * r, Math.sin(angle) * r] as const;
            };
            ctx.lineWidth = 5 + i / 40 * 11;
            ctx.beginPath();
            ctx.moveTo(...at(i));
            ctx.lineTo(...at(i + 1));
            ctx.stroke();
        }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.center.set(0.5, 0.5);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/** A broken eggshell: the bottom of a ball, up to a jagged edge. */
function eggshell() {
    const teeth = 9;
    const shell = new THREE.SphereGeometry(1, teeth * 4, 10, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4);
    const at = shell.getAttribute('position');
    for (let i = 0; i <= teeth * 4; i++) {
        // The first ring of points is the edge. Each tooth goes up and down over four of them.
        const angle = Math.PI * (0.6 - 0.14 * (1 - Math.abs(i % 4 - 2) / 2));
        const round = i / (teeth * 4) * Math.PI * 2;
        at.setXYZ(i, -Math.cos(round) * Math.sin(angle), Math.cos(angle), Math.sin(round) * Math.sin(angle));
    }
    shell.computeVertexNormals();
    return shell;
}

interface BubbleView { group: THREE.Group; shell: THREE.Group; body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>; face: THREE.Group; mouths: THREE.Mesh[]; stage: Stage; radius: number; squash: number; worried: boolean; halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; hinted: boolean; forecast: Stage | 'pop' | null }
interface Particle { mesh: THREE.Mesh; velocity: THREE.Vector3; age: number }

/** Draws the planet. Knows nothing of the rules: it is told what happened. */
export class PlanetView {
    private readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(LENS, 1, 1, 600);
    /** Looks at the planet from exactly the opposite side. */
    private readonly farCamera = new THREE.PerspectiveCamera(LENS, 1, 1, 600);
    private readonly planet = new THREE.Group();
    private readonly tiles: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>[] = [];
    private readonly spots: THREE.Mesh[] = [];
    private readonly bloom: number[] = CELLS.map(() => 0);
    private readonly bubbles = new Map<number, BubbleView>();
    private readonly bullets = new Map<number, THREE.Group>();
    private readonly flowers = new Map<number, THREE.Group>();
    private readonly pools = new Map<number, THREE.Mesh>();
    private readonly swirl = swirlTexture();
    private readonly volcanoes = new Map<number, { group: THREE.Group; lava: THREE.Mesh }>();
    private world: World = { pools: new Set(), moon: null, volcanoes: new Set() };
    private readonly hot = new THREE.MeshBasicMaterial({ color: 0xff9a1f });
    private readonly ember = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
    private readonly cold = new THREE.MeshBasicMaterial({ color: 0x3a2340 });
    private readonly moon = new THREE.Group();
    private readonly moonNext = new THREE.Group();
    /** How far round its orbit the moon is drawn, in places. It glides to where the world says. */
    private moonAt = 0;
    private readonly aimGroup = new THREE.Group();
    private particles: Particle[] = [];
    private readonly ray = new THREE.Raycaster();

    private readonly ball = new THREE.SphereGeometry(1, 28, 20);
    private readonly bead = new THREE.SphereGeometry(1, 12, 8);
    private readonly egg = eggshell();
    private readonly chip = new THREE.TetrahedronGeometry(1);
    private readonly eggWhite: THREE.MeshToonMaterial;
    private readonly shades: THREE.DataTexture;
    private readonly outline = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    private readonly glow = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
    private readonly gold = new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.BackSide });
    private readonly white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    private readonly ink = new THREE.MeshBasicMaterial({ color: INK });

    private pose: Pose = { ...HOME };
    private target: Pose | null = null;
    private celebrating = false;
    private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /** How far the planet is swollen by recent pops, from 0 to 1. */
    private kick = 0;
    private zoom = 1;
    private idle = false;
    private dragging = false;
    private readonly spin = new THREE.Vector2();
    private farBox = { x: 0, y: 0, width: 1, height: 1 };
    private stars!: THREE.Points;
    private air!: THREE.Sprite;
    private frame = 0;
    private last = 0;
    private lastInput = performance.now();
    /** Called every drawn frame with milliseconds passed. Returns true while the game is moving. */
    onFrame: (dt: number) => boolean = () => false;

    constructor(private readonly host: HTMLElement, private readonly farHost: HTMLElement) {
        // Three flat bands of light, for a cartoon look.
        this.shades = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
        this.shades.needsUpdate = true;
        this.eggWhite = new THREE.MeshToonMaterial({ color: 0xfff4dc, gradientMap: this.shades, side: THREE.DoubleSide });
        this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        host.appendChild(this.renderer.domElement);
        this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
        const sun = new THREE.DirectionalLight(0xffffff, 2.2);
        sun.position.set(-6, 9, 12);
        this.scene.add(sun, this.planet);
        this.renderer.autoClear = false;
        this.farCamera.position.set(0, 0, -45);
        this.farCamera.lookAt(0, 0, 0);
        this.applyPose();
        this.planet.add(this.aimGroup);
        this.addStars();
        this.addAir();
        this.addMoon();
        this.addGround();
        new ResizeObserver(() => this.resize()).observe(host);
        this.resize();
    }

    wake() {
        this.lastInput = performance.now();
        if (this.frame === 0) {
            this.last = 0;
            this.frame = requestAnimationFrame(this.draw);
        }
    }

    /** Shows a planet from scratch. */
    load(state: PlanetState, bloomed: ReadonlySet<number>, world: World) {
        for (const b of this.bubbles.values()) this.planet.remove(b.group);
        for (const b of this.bullets.values()) this.planet.remove(b);
        for (const f of this.flowers.values()) this.planet.remove(f);
        this.bubbles.clear();
        this.bullets.clear();
        this.flowers.clear();
        this.bloom.fill(0);
        for (const pool of this.pools.values()) this.planet.remove(pool);
        this.pools.clear();
        for (const cell of world.pools) this.addPool(cell);
        this.tiles.forEach((tile, cell) => { tile.visible = !world.pools.has(cell); });
        for (const { group } of this.volcanoes.values()) this.planet.remove(group);
        this.volcanoes.clear();
        for (const cell of world.volcanoes) this.addVolcano(cell);
        this.setMoon(world, true);
        state.forEach((stage, cell) => { if (stage !== null) this.addBubble(cell, stage); });
        for (const cell of bloomed) this.addBloom(cell);
        this.clearForecast();
        this.wake();
    }

    // --- What happened ------------------------------------------------------------------

    grow(cell: number, stage: Stage) {
        const b = this.bubbles.get(cell)!;
        b.stage = stage;
        b.squash = 1;
    }

    /** Breaks a bubble's shell off. */
    crack(cell: number) {
        const b = this.bubbles.get(cell)!;
        b.stage = coreOf(b.stage);
        b.squash = 1;
        const out = v3(CELLS[cell].centre).normalize();
        for (let i = 0; i < 10; i++) {
            const mesh = new THREE.Mesh(this.chip, this.eggWhite);
            mesh.position.copy(b.group.position);
            mesh.quaternion.random();
            mesh.scale.setScalar(0.14 + Math.random() * 0.12);
            const velocity = new THREE.Vector3().randomDirection().multiplyScalar(3).addScaledVector(out, 2.5);
            this.particles.push({ mesh, velocity, age: 0 });
            this.planet.add(mesh);
        }
        this.wake();
    }

    /** `chain` is how many pops came before this one: later pops are bigger. */
    pop(cell: number, chain = 0) {
        const power = Math.min(chain, 12) / 12;
        if (!this.calm) this.kick = Math.min(1, this.kick + 0.35 + power * 0.65);
        const b = this.bubbles.get(cell)!;
        this.planet.remove(b.group);
        this.bubbles.delete(cell);
        const material = new THREE.MeshBasicMaterial({ color: colourOf(coreOf(b.stage)) });
        const out = v3(CELLS[cell].centre).normalize();
        for (let i = 0; i < 12 + power * 14; i++) {
            const mesh = new THREE.Mesh(this.bead, material);
            mesh.position.copy(b.group.position);
            mesh.scale.setScalar((0.08 + Math.random() * 0.1) * (1 + power * 0.6));
            const velocity = new THREE.Vector3().randomDirection().multiplyScalar(3 + power * 2.5).addScaledVector(out, 3);
            this.particles.push({ mesh, velocity, age: 0 });
            this.planet.add(mesh);
        }
        this.addBloom(cell);
    }

    /** Throws up lava. The crater stays dark until `rearm`. */
    erupt(cell: number) {
        const { group, lava } = this.volcanoes.get(cell)!;
        lava.material = this.cold;
        if (!this.calm) this.kick = Math.min(1, this.kick + 0.5);
        const out = v3(CELLS[cell].centre).normalize();
        for (let i = 0; i < 18; i++) {
            const mesh = new THREE.Mesh(this.bead, i % 3 === 0 ? this.ember : this.hot);
            mesh.position.copy(group.position).addScaledVector(out, 0.5);
            mesh.scale.setScalar(0.07 + Math.random() * 0.11);
            const velocity = new THREE.Vector3().randomDirection().multiplyScalar(1.8).addScaledVector(out, 5);
            this.particles.push({ mesh, velocity, age: 0 });
            this.planet.add(mesh);
        }
        this.wake();
    }

    /** Volcanoes are ready again for the next tap. */
    rearm() {
        for (const { lava } of this.volcanoes.values()) lava.material = this.hot;
        this.wake();
    }

    /** Places bullets partway along their steps. `fraction` runs from 0 to 1. */
    moveBullets(tracks: readonly PlanetTrack[], fraction: number) {
        for (const { id, from, bounced } of tracks) {
            let bullet = this.bullets.get(id);
            if (!bullet) {
                bullet = this.makeBullet();
                this.bullets.set(id, bullet);
                this.planet.add(bullet);
            }
            // Off the moon: nearly half way there, then back.
            const way = (t: number) => (bounced ? 0.45 - Math.abs(t - 0.5) * 0.9 : t);
            const at = this.along(from.cell, from.direction, way(fraction));
            const ahead = this.along(from.cell, from.direction, way(Math.min(1, fraction + 0.05)));
            const behind = this.along(from.cell, from.direction, way(Math.max(0, fraction - 0.05)));
            bullet.position.copy(at);
            bullet.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ahead.sub(behind).normalize());
        }
    }

    /** Puts the moon where the world has it, gliding there unless told to jump. */
    setMoon(world: World, jump = false) {
        this.world = world;
        this.moon.visible = this.moonNext.visible = world.moon !== null;
        if (world.moon === null) return;
        const ahead = (world.moon - this.moonAt % ORBIT.length + ORBIT.length) % ORBIT.length;
        // Forwards for a new turn, straight back for an undo.
        if (jump || ahead > ORBIT.length / 2) this.moonAt = world.moon;
        this.moonNext.position.copy(onPlanet(v3(CELLS[moonCell(nextTurn(world))!].centre), 0.12));
        this.moonNext.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.moonNext.position.clone().normalize());
        this.wake();
    }

    /** A point on the orbit, `place` steps round, at the moon's height. */
    private onOrbit(place: number): THREE.Vector3 {
        const from = Math.floor(place) % ORBIT.length;
        const cell = ORBIT[from];
        const direction = [0, 1, 2, 3].find(d => next(cell, d).cell === ORBIT[(from + 1) % ORBIT.length])!;
        const at = this.along(cell, direction, place - Math.floor(place));
        return at.addScaledVector(at.clone().normalize(), 0.4);
    }

    private addMoon() {
        const rock = new THREE.MeshToonMaterial({ color: 0xd9d4e8, gradientMap: this.shades });
        const crater = new THREE.MeshToonMaterial({ color: 0xaaa3c4, gradientMap: this.shades });
        const rim = new THREE.Mesh(this.ball, this.outline);
        rim.scale.setScalar(1.09);
        this.moon.add(new THREE.Mesh(this.ball, rock), rim);
        for (const [x, y, z, size] of [[-0.5, 0.45, 0.72, 0.24], [0.62, 0.42, 0.62, 0.16], [0.35, -0.62, 0.68, 0.2], [-0.62, -0.35, 0.68, 0.14]]) {
            const pit = new THREE.Mesh(this.bead, crater);
            pit.position.set(x, y, z);
            pit.scale.set(size, size, size * 0.45);
            this.moon.add(pit);
        }
        // Fast asleep, so it is not mistaken for a bubble.
        for (const side of [-1, 1]) {
            const lid = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 12, Math.PI), this.ink);
            lid.position.set(side * 0.3, 0.1, 0.96);
            lid.rotation.z = Math.PI;
            this.moon.add(lid);
        }
        this.moon.scale.setScalar(0.64);

        // A dashed ring where it will be after this tap.
        const dash = new THREE.MeshBasicMaterial({ color: 0xf1ecff });
        for (let i = 0; i < 8; i++) this.moonNext.add(new THREE.Mesh(new THREE.RingGeometry(0.6, 0.72, 5, 1, i * Math.PI / 4, Math.PI / 8), dash));
        this.planet.add(this.moon, this.moonNext);
    }

    endBullet(id: number) {
        const bullet = this.bullets.get(id);
        if (bullet) this.planet.remove(bullet);
        this.bullets.delete(id);
    }

    addBloom(cell: number) {
        if (this.flowers.has(cell) || this.pools.has(cell) || this.volcanoes.has(cell)) return;
        const out = v3(CELLS[cell].centre).normalize();
        const flowers = new THREE.Group();
        const side = v3(CELLS[cell].directions[0]);
        const down = v3(CELLS[cell].directions[2]);
        for (const [x, y, colour] of [[-0.55, 0.5, 0xffd23f], [0.5, 0.58, 0xff9ac4], [0.6, -0.5, 0xffffff]] as const) {
            const flower = new THREE.Mesh(this.bead, new THREE.MeshToonMaterial({ color: colour, gradientMap: this.shades }));
            flower.position.copy(onPlanet(v3(CELLS[cell].centre).addScaledVector(side, x).addScaledVector(down, y), 0.14));
            flower.scale.setScalar(0.11);
            flowers.add(flower);
        }
        flowers.userData.out = out;
        this.flowers.set(cell, flowers);
        this.planet.add(flowers);
    }

    /** Bubbles that a bullet is heading for look worried. */
    setBullets(state: PlanetState, bullets: readonly PlanetBullet[]) {
        const threatened = new Set(bullets.map(b => firstAhead(state, b, b.stepsLeft, this.world)));
        for (const [cell, b] of this.bubbles) b.worried = threatened.has(cell);
    }

    /** Shows a tap's bullet paths, and the planet as the tap would leave it: popped bubbles shrink, grown ones glow. */
    showForecast(cell: number, paths: readonly number[], after: PlanetState) {
        this.clearForecast();
        for (const cell of new Set(paths)) {
            const dot = new THREE.Mesh(this.bead, this.white);
            dot.position.copy(onPlanet(v3(CELLS[cell].centre), 0.25));
            dot.scale.setScalar(0.12);
            this.aimGroup.add(dot);
        }
        for (const [at, b] of this.bubbles) {
            const stage = after[at];
            if (stage === b.stage) continue;
            b.worried = true;
            // The tapped bubble keeps its size when it would pop, so it stays under the pointer.
            if (stage !== null) b.forecast = stage;
            else if (at !== cell) b.forecast = 'pop';
        }
        this.wake();
    }

    /** Rings a bubble in gold: the next touch will set it off. Null takes the ring away. */
    ring(cell: number | null) {
        for (const [at, b] of this.bubbles) b.hinted = at === cell;
        this.wake();
    }

    /** Rings a bubble, coming round to it if it is out of sight. */
    showHint(cell: number | null) {
        this.ring(cell);
        if (cell !== null && this.isHidden(cell)) this.flip();
        this.wake();
    }

    clearForecast() {
        this.aimGroup.clear();
        for (const b of this.bubbles.values()) {
            b.forecast = null;
            b.worried = false;
        }
        this.wake();
    }

    // --- Turning ------------------------------------------------------------------------

    /** Leans in for the pop that clears the planet. */
    setCloseUp(on: boolean) {
        this.zoom = on && !this.calm ? 1.14 : 1;
        this.wake();
    }

    /** One slow turn, to show the whole planet coming into flower. */
    celebrate() {
        if (this.calm || this.dragging) return;
        const rest = this.target ?? nearestRest(this.pose);
        this.target = { yaw: rest.yaw + Math.PI * 2, pitch: rest.pitch };
        this.celebrating = true;
        this.wake();
    }

    /** On the front page the planet turns by itself, and there is no far side to show. */
    setIdle(on: boolean) {
        this.idle = on;
        if (on) this.target = null;
        this.resize();
    }

    /** Back to the view every level starts from, without unwinding any turns made since. */
    goHome() {
        this.celebrating = false;
        const turns = Math.round((this.pose.yaw - HOME.yaw) / (Math.PI * 2));
        this.target = { yaw: HOME.yaw + turns * Math.PI * 2, pitch: HOME.pitch };
        this.wake();
    }

    startDrag() {
        this.dragging = true;
        this.celebrating = false;
        this.target = null;
        this.spin.set(0, 0);
        this.host.classList.add('dragging');
    }

    drag(dx: number, dy: number) {
        const scale = 5 / Math.min(this.host.clientWidth, this.host.clientHeight);
        this.spin.set(dx * scale, dy * scale);
        this.pose = { yaw: this.pose.yaw + this.spin.x, pitch: clampPitch(this.pose.pitch + this.spin.y) };
        this.wake();
    }

    /** Lets go: carries on a little the way it was flung, to the nearest corner view. */
    endDrag() {
        this.dragging = false;
        this.host.classList.remove('dragging');
        this.target = nearestRest({ yaw: this.pose.yaw + this.spin.x * 2, pitch: this.pose.pitch + this.spin.y * 2 });
        this.wake();
    }

    /** For the arrow keys: round by a quarter turn, or over to the top or bottom. */
    quarterTurn(dx: number, dy: number) {
        this.celebrating = false;
        const from = this.target ?? nearestRest(this.pose);
        this.target = { yaw: from.yaw + dx * QUARTER, pitch: dy === 0 ? from.pitch : dy * REST_PITCH };
        this.wake();
    }

    /** Turns to the opposite view, which shows exactly the three sides you could not see. */
    flip() {
        this.celebrating = false;
        const from = this.target ?? nearestRest(this.pose);
        this.target = { yaw: from.yaw + Math.PI, pitch: -from.pitch };
        this.wake();
    }

    private applyPose() {
        this.planet.quaternion.setFromEuler(new THREE.Euler(this.pose.pitch, this.pose.yaw, 0, 'XYZ'));
    }

    // --- Picking ------------------------------------------------------------------------

    /**
     * The bubble meant by a touch or click, or null. A bubble right under the point wins, eyes and all. Failing that,
     * the nearest within `slack` pixels of one, then one showing through from round the back.
     */
    bubbleAt(clientX: number, clientY: number, slack: number): number | null {
        const box = this.host.getBoundingClientRect();
        const [px, py] = [clientX - box.left, clientY - box.top];
        this.ray.setFromCamera(new THREE.Vector2(px / box.width * 2 - 1, 1 - py / box.height * 2), this.camera);
        const bodies = [...this.bubbles.values()].map(b => b.body);
        const [first] = this.ray.intersectObjects([...this.spots, ...bodies], false);
        if (first && bodies.includes(first.object as BubbleView['body'])) return first.object.userData.cell as number;

        // Worked out now, because isHidden aims the same ray elsewhere.
        const [behind] = this.ray.intersectObjects(bodies, false);
        let nearest: number | null = null;
        let gap = slack;
        for (const [cell, b] of this.bubbles) {
            if (this.isHidden(cell)) continue;
            const { x, y, radius } = this.onScreen(b);
            // The eyes stick out of the top, so there the bubble counts as taller.
            const reach = py < y ? radius * 1.25 : radius;
            const away = Math.hypot(px - x, py - y) - reach;
            if (away < gap) [nearest, gap] = [cell, away];
        }
        if (nearest !== null) return nearest;
        return behind ? behind.object.userData.cell as number : null;
    }

    private onScreen(b: BubbleView) {
        const at = b.group.position.clone().applyMatrix4(this.planet.matrixWorld);
        // Its full size, even while it is still growing in.
        const side = at.clone().setX(at.x + Math.max(b.radius, RADII[coreOf(b.stage)])).project(this.camera);
        at.project(this.camera);
        const { clientWidth: w, clientHeight: h } = this.host;
        return { x: (at.x + 1) / 2 * w, y: (1 - at.y) / 2 * h, radius: (side.x - at.x) / 2 * w };
    }

    /** Whether a cell is round the far side just now. */
    isHidden(cell: number) {
        const at = onPlanet(v3(CELLS[cell].centre), 0.03).applyQuaternion(this.planet.quaternion);
        this.ray.set(this.camera.position, at.sub(this.camera.position).normalize());
        return this.ray.intersectObjects(this.spots, false)[0]?.object.userData.cell !== cell;
    }

    /** The nearest bubble in sight that way on the page (x right, y down) from a cell, or from the middle. */
    bubbleTowards(from: number | null, dx: number, dy: number): number | null {
        const { clientWidth: w, clientHeight: h } = this.host;
        const [x, y] = from === null ? [w / 2, h / 2] : this.pointOf(from);
        let nearest: number | null = null;
        let least = Infinity;
        for (const cell of this.bubbles.keys()) {
            if (cell === from || this.isHidden(cell)) continue;
            const [ax, ay] = this.pointOf(cell);
            const ahead = (ax - x) * dx + (ay - y) * dy;
            const aside = Math.abs((ax - x) * dy) + Math.abs((ay - y) * dx);
            // With nothing picked yet, any will do.
            if (from !== null && ahead <= aside * 0.4) continue;
            const cost = from === null ? Math.hypot(ax - x, ay - y) : ahead + aside * 2;
            if (cost < least) [nearest, least] = [cell, cost];
        }
        return nearest;
    }

    /** Where a cell is on the page. */
    pointOf(cell: number): [number, number] {
        const at = onPlanet(v3(CELLS[cell].centre), 0.4).applyQuaternion(this.planet.quaternion).project(this.camera);
        return [(at.x + 1) / 2 * this.host.clientWidth, (1 - at.y) / 2 * this.host.clientHeight];
    }

    // --- Making things ------------------------------------------------------------------

    private along(cell: number, direction: number, t: number): THREE.Vector3 {
        const from = v3(CELLS[cell].centre);
        const heading = v3(CELLS[cell].directions[direction]);
        const to = CELLS[next(cell, direction).cell];
        if (to.normal === CELLS[cell].normal) return onPlanet(from.addScaledVector(heading, t * 2), 0.42);
        // Up to the edge on this face, then down from it on the next.
        const edge = from.clone().add(heading);
        return onPlanet(t < 0.5 ? from.lerp(edge, t * 2) : edge.lerp(v3(to.centre), t * 2 - 1), 0.42);
    }

    private addBubble(cell: number, stage: Stage) {
        const group = new THREE.Group();
        const material = new THREE.MeshToonMaterial({ color: colourOf(coreOf(stage)), gradientMap: this.shades });
        const body = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>(this.ball, material);
        body.userData.cell = cell;
        const rim = new THREE.Mesh(this.ball, this.outline);
        rim.scale.setScalar(1.09);
        const halo = new THREE.Mesh(this.ball, this.glow);
        const shine = new THREE.Mesh(this.bead, this.white);
        shine.position.set(-0.5, 0.35, 0.74);
        shine.scale.set(0.13, 0.09, 0.06);

        const face = new THREE.Group();
        for (const side of [-1, 1]) {
            const eye = new THREE.Mesh(this.ball, this.white);
            eye.position.set(side * 0.45, 0.72, 0.5);
            eye.scale.setScalar(0.31);
            const eyeRim = new THREE.Mesh(this.ball, this.outline);
            eyeRim.position.copy(eye.position);
            eyeRim.scale.setScalar(0.38);
            const pupil = new THREE.Mesh(this.bead, this.ink);
            pupil.position.set(side * 0.42, 0.72, 0.78);
            pupil.scale.set(0.14, 0.14, 0.06);
            face.add(eye, eyeRim, pupil);
        }
        const smile = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 14, Math.PI), this.ink);
        smile.position.set(0, 0.02, 0.98);
        smile.rotation.z = Math.PI;
        const gasp = new THREE.Mesh(this.bead, this.ink);
        gasp.position.set(0, -0.08, 0.97);
        gasp.scale.set(0.13, 0.17, 0.05);
        face.add(smile, gasp);

        const shell = new THREE.Group();
        const shellRim = new THREE.Mesh(this.egg, this.outline);
        shellRim.scale.setScalar(1.23);
        const white = new THREE.Mesh(this.egg, this.eggWhite);
        white.scale.setScalar(1.14);
        shell.add(shellRim, white);

        group.add(halo, rim, body, shine, face, shell);
        this.planet.add(group);
        this.bubbles.set(cell, { group, body, face, shell, mouths: [smile, gasp], stage, radius: 0.01, squash: 0, worried: false, halo, hinted: false, forecast: null });
    }

    private makeBullet() {
        const bullet = new THREE.Group();
        const core = new THREE.Mesh(this.bead, new THREE.MeshBasicMaterial({ color: 0xfff3b8 }));
        core.scale.set(0.3, 0.21, 0.21);
        const rim = new THREE.Mesh(this.bead, this.outline);
        rim.scale.set(0.37, 0.28, 0.28);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.1, 10), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.5 }));
        tail.rotation.z = Math.PI / 2;
        tail.position.x = -0.65;
        bullet.add(core, rim, tail);
        return bullet;
    }

    private addGround() {
        const core = new THREE.BoxGeometry(SIZE * 2, SIZE * 2, SIZE * 2, 18, 18, 18);
        const position = core.getAttribute('position');
        const p = new THREE.Vector3();
        for (let i = 0; i < position.count; i++) {
            const q = onPlanet(p.fromBufferAttribute(position, i), -0.1);
            position.setXYZ(i, q.x, q.y, q.z);
        }
        core.computeVertexNormals();
        this.planet.add(new THREE.Mesh(core, new THREE.MeshToonMaterial({ color: OCEAN, gradientMap: this.shades, ...GLASS, opacity: 0.5 })));

        CELLS.forEach(({ centre, normal }, cell) => {
            const flat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v3(normal));
            /** Bends a flat shape in the cell's plane onto the planet. */
            const bend = (shape: THREE.BufferGeometry, lift: number) => {
                shape.applyQuaternion(flat);
                const vertices = shape.getAttribute('position');
                for (let i = 0; i < vertices.count; i++) {
                    const q = onPlanet(p.fromBufferAttribute(vertices, i).add(v3(centre)), lift);
                    vertices.setXYZ(i, q.x, q.y, q.z);
                }
                shape.computeVertexNormals();
                return shape;
            };
            // Unseen, but the whole square can be tapped, not just the land on it.
            const spot = new THREE.Mesh(bend(new THREE.PlaneGeometry(1.96, 1.96, 6, 6), 0.03), this.white);
            spot.userData.cell = cell;
            spot.visible = false;
            this.spots.push(spot);
            this.planet.add(spot);

            const land = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>(
                bend(coast(cell), 0.05), new THREE.MeshToonMaterial({ gradientMap: this.shades, ...GLASS, opacity: 0.72 }));
            land.renderOrder = 1;
            this.tiles.push(land);
            this.planet.add(land);
        });
    }

    private addVolcano(cell: number) {
        const group = new THREE.Group();
        const rock = new THREE.MeshToonMaterial({ color: 0x8a5a63, gradientMap: this.shades });
        const cone = new THREE.CylinderGeometry(0.32, 0.74, 0.44, 14);
        const body = new THREE.Mesh(cone, rock);
        const rim = new THREE.Mesh(cone, this.outline);
        rim.scale.setScalar(1.09);
        body.position.y = rim.position.y = 0.18;
        const lava = new THREE.Mesh(this.ball, this.hot);
        lava.position.y = 0.4;
        lava.scale.set(0.29, 0.1, 0.29);
        group.add(rim, body, lava);
        // Lava running down the sides, so it reads as a volcano from any side.
        for (let i = 0; i < 3; i++) {
            const angle = i * Math.PI * 2 / 3 + 0.5;
            const run = new THREE.Mesh(this.bead, this.ember);
            run.position.set(Math.cos(angle) * 0.47, 0.27, Math.sin(angle) * 0.47);
            run.scale.set(0.1, 0.13, 0.1);
            group.add(run);
        }
        group.position.copy(onPlanet(v3(CELLS[cell].centre)));
        group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(CELLS[cell].centre).normalize());
        this.volcanoes.set(cell, { group, lava });
        this.planet.add(group);
    }

    private addPool(cell: number) {
        const { centre, normal } = CELLS[cell];
        const shape = new THREE.RingGeometry(0, 0.95, 32, 5);
        shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v3(normal)));
        const vertices = shape.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
            const q = onPlanet(new THREE.Vector3().fromBufferAttribute(vertices, i).add(v3(centre)), 0.06);
            vertices.setXYZ(i, q.x, q.y, q.z);
        }
        const pool = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: this.swirl, ...GLASS }));
        pool.renderOrder = 1;
        this.pools.set(cell, pool);
        this.planet.add(pool);
    }

    /** A soft glow of air round the edge. */
    private addAir() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d')!;
        const glow = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        glow.addColorStop(0.68, 'rgba(120, 200, 255, 0.55)');
        glow.addColorStop(0.8, 'rgba(110, 180, 255, 0.2)');
        glow.addColorStop(1, 'rgba(110, 160, 255, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 256, 256);
        this.air = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthWrite: false }));
        this.air.scale.setScalar(RADIUS * 2 / 0.7);
        this.air.renderOrder = -1;
        this.scene.add(this.air);
    }

    private addStars() {
        // A flat field, well behind the planet.
        const spread = THREE.MathUtils.randFloatSpread;
        const points = Array.from({ length: 140 }, () => new THREE.Vector3(spread(110), spread(70), -120));
        this.stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), new THREE.PointsMaterial({ color: 0xffe9a8, size: 2.5, sizeAttenuation: false }));
        this.scene.add(this.stars);
    }

    private resize() {
        const { clientWidth: w, clientHeight: h } = this.host;
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        // Far enough back to fit the planet across the narrower side, clear of the text and buttons.
        this.camera.position.set(0, 0, Math.max(w > h && h < 500 ? 62 : 57, 46 / (w / h * 1.08)));
        this.camera.updateProjectionMatrix();
        this.zoom = 1;
        this.camera.clearViewOffset();
        if (this.idle) {
            // Leave room for the front page's words: beside the planet on a phone on its side, otherwise above and below.
            if (w > h && h < 500) this.camera.setViewOffset(w, h, -w / 4, 0, w, h);
            else if (w > h) this.zoom = 0.78;
            else if (h < w * 1.9) this.zoom = 0.86;
        } else if (h < 500) {
            // On its side, the words go beside the planet, so it only has to clear the bar.
            this.camera.setViewOffset(w, h, 0, 26, w, h);
        } else if (h > w) {
            // The shorter the phone, the closer to the hint, to leave the corner for the far side.
            const middle = Math.min(h / 2, Math.max(135 + w * 0.46, h - w * 1.02));
            this.camera.setViewOffset(w, h, 0, h / 2 - middle, w, h);
        }
        const box = this.farHost.getBoundingClientRect();
        // WebGL measures up from the bottom.
        this.farBox = { x: box.left, y: h - box.bottom, width: box.width, height: box.height };
        this.wake();
    }

    // --- Drawing ------------------------------------------------------------------------

    private readonly draw = (time: number) => {
        const dt = this.last === 0 ? 16 : Math.min(time - this.last, 60);
        this.last = time;
        const moving = this.onFrame(dt);

        if (this.idle && !this.dragging) {
            this.target = null;
            const settle = 1 - Math.exp(-dt / 600);
            this.pose = { yaw: this.pose.yaw + (this.calm ? 0 : dt * 0.00022), pitch: this.pose.pitch + (0.35 - this.pose.pitch) * settle };
        } else if (this.target && !this.dragging) {
            const part = 1 - Math.exp(-dt / (this.celebrating ? 650 : 170));
            this.pose = {
                yaw: this.pose.yaw + (this.target.yaw - this.pose.yaw) * part,
                pitch: this.pose.pitch + (this.target.pitch - this.pose.pitch) * part,
            };
        }
        this.applyPose();
        this.kick *= Math.exp(-dt / 130);
        this.planet.scale.setScalar(1 + this.kick * 0.045);
        if (Math.abs(this.camera.zoom - this.zoom) > 0.001) {
            this.camera.zoom += (this.zoom - this.camera.zoom) * (1 - Math.exp(-dt / 220));
            this.camera.updateProjectionMatrix();
        }
        this.planet.updateMatrixWorld();

        // Faces always turn to the player, so bubbles on the horizon peer over it.
        const upright = this.planet.quaternion.clone().invert();
        const ease = 1 - Math.exp(-dt / 70);
        for (const [cell, b] of this.bubbles) {
            const looks = typeof b.forecast === 'number' ? b.forecast : b.stage;
            b.shell.visible = isTough(looks);
            b.radius += (RADII[coreOf(looks)] * (b.forecast === 'pop' ? 0.45 : 1) - b.radius) * ease;
            b.body.material.color.copy(COLOURS[coreOf(looks)]);
            b.halo.visible = b.hinted || typeof b.forecast === 'number';
            b.halo.material = b.hinted ? this.gold : this.glow;
            b.halo.scale.setScalar(b.hinted ? 1.36 + (this.calm ? 0 : Math.sin(time / 160) * 0.08) : 1.24);
            b.squash = Math.max(0, b.squash - dt / 260);
            const wobble = Math.sin(b.squash * Math.PI * 3) * b.squash * 0.22 + Math.sin(time / 380 + cell) * 0.02;
            b.group.position.copy(onPlanet(v3(CELLS[cell].centre), b.radius * 0.85));
            b.group.quaternion.copy(upright);
            b.group.scale.set(b.radius * (1 + wobble), b.radius * (1 - wobble), b.radius);
            b.mouths[0].visible = !b.worried;
            b.mouths[1].visible = b.worried;
        }
        if (this.world.moon !== null) {
            const ahead = (this.world.moon - this.moonAt % ORBIT.length + ORBIT.length) % ORBIT.length;
            this.moonAt = ahead < 0.002 ? this.world.moon : this.moonAt + ahead * (1 - Math.exp(-dt / 220));
            this.moon.position.copy(this.onOrbit(this.moonAt));
            this.moon.quaternion.copy(upright);
        }
        // Clockwise, the way bullets turn.
        if (!this.calm) this.swirl.rotation = -time / 700;
        this.tiles.forEach((tile, cell) => {
            if (this.flowers.has(cell)) this.bloom[cell] = Math.min(1, this.bloom[cell] + dt / 400);
            // Asleep, a land shows only a hint of its colour. In bloom it is bright.
            const land = LANDS[Math.floor(cell / (SIZE * SIZE))];
            tile.material.color.lerpColors(ASLEEP, land, 0.62 + 0.38 * this.bloom[cell]);
            this.flowers.get(cell)?.children.forEach(f => f.scale.setScalar(0.13 * this.bloom[cell]));
        });
        this.particles = this.particles.filter(({ mesh, velocity, age }, i, all) => {
            all[i].age = age + dt;
            mesh.position.addScaledVector(velocity, dt / 1000);
            mesh.scale.multiplyScalar(1 - dt / 350);
            if (age < 700) return true;
            this.planet.remove(mesh);
            return false;
        });

        this.renderer.setScissorTest(false);
        this.renderer.setViewport(0, 0, this.host.clientWidth, this.host.clientHeight);
        this.renderer.clear();
        // Always behind the planet, whichever side it is seen from.
        this.air.position.z = -RADIUS * 1.6;
        this.renderer.render(this.scene, this.camera);
        if (!this.idle) this.drawFarSide();
        // Left alone, stop drawing altogether.
        const resting = !moving && !this.dragging && performance.now() - this.lastInput > DOZE_AFTER_MS;
        this.frame = resting ? 0 : requestAnimationFrame(this.draw);
    };

    /** The same planet from behind, in the corner. */
    private drawFarSide() {
        const { x, y, width, height } = this.farBox;
        this.renderer.setViewport(x, y, width, height);
        this.renderer.setScissor(x, y, width, height);
        this.renderer.setScissorTest(true);
        this.renderer.clear();
        // Bubbles turn to face this way for the picture.
        for (const b of this.bubbles.values()) b.group.quaternion.multiply(ABOUT_FACE);
        this.moon.quaternion.multiply(ABOUT_FACE);
        this.stars.visible = false;
        this.air.position.z = RADIUS * 1.6;
        this.renderer.render(this.scene, this.farCamera);
        this.stars.visible = true;
        for (const b of this.bubbles.values()) b.group.quaternion.multiply(ABOUT_FACE);
    }
}

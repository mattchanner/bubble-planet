import * as THREE from 'three';
import { BubbleType } from './BubbleType';
import { CELLS, firstAhead, next, PlanetBullet, PlanetState, PlanetTrack, SIZE, Vec } from './Planet';

const INK = 0x1b1145;
const RADII: Record<BubbleType, number> = {
    [BubbleType.Blue]: 0.44, [BubbleType.Yellow]: 0.53, [BubbleType.Green]: 0.64, [BubbleType.Red]: 0.8,
};
/** How far between a cube (0) and a ball (1) the planet is. */
const ROUNDNESS = 0.42;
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
    const out = p.clone().normalize();
    return p.clone().lerp(out.clone().multiplyScalar(SIZE * 1.22), ROUNDNESS).addScaledVector(out, lift);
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
const ASLEEP = new THREE.Color(0x3d2f80);

interface BubbleView { group: THREE.Group; body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>; face: THREE.Group; mouths: THREE.Mesh[]; type: BubbleType; radius: number; squash: number; worried: boolean; halo: THREE.Mesh; forecast: BubbleType | 'pop' | null }
interface Particle { mesh: THREE.Mesh; velocity: THREE.Vector3; age: number }

/** Draws the planet. Knows nothing of the rules: it is told what happened. */
export class PlanetView {
    private readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    /** Looks at the planet from exactly the opposite side. */
    private readonly farCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    private readonly planet = new THREE.Group();
    private readonly tiles: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>[] = [];
    private readonly bloom: number[] = CELLS.map(() => 0);
    private readonly bubbles = new Map<number, BubbleView>();
    private readonly bullets = new Map<number, THREE.Group>();
    private readonly flowers = new Map<number, THREE.Group>();
    private readonly aimGroup = new THREE.Group();
    private particles: Particle[] = [];
    private readonly ray = new THREE.Raycaster();

    private readonly ball = new THREE.SphereGeometry(1, 28, 20);
    private readonly bead = new THREE.SphereGeometry(1, 12, 8);
    private readonly shades: THREE.DataTexture;
    private readonly outline = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    private readonly glow = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
    private readonly white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    private readonly ink = new THREE.MeshBasicMaterial({ color: INK });

    private pose: Pose = { ...HOME };
    private target: Pose | null = null;
    /** Where to go back to after a chase. */
    private before: Pose | null = null;
    private chasing = false;
    private dragging = false;
    private readonly spin = new THREE.Vector2();
    private farBox = { x: 0, y: 0, width: 1, height: 1 };
    private stars!: THREE.Points;
    private frame = 0;
    private last = 0;
    private lastInput = performance.now();
    /** Called every drawn frame with milliseconds passed. Returns true while the game is moving. */
    onFrame: (dt: number) => boolean = () => false;

    constructor(private readonly host: HTMLElement, private readonly farHost: HTMLElement) {
        // Three flat bands of light, for a cartoon look.
        this.shades = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
        this.shades.needsUpdate = true;
        this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        host.appendChild(this.renderer.domElement);
        this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
        const sun = new THREE.DirectionalLight(0xffffff, 2.2);
        sun.position.set(-6, 9, 12);
        this.scene.add(sun, this.planet);
        this.renderer.autoClear = false;
        this.farCamera.position.set(0, 0, -20);
        this.farCamera.lookAt(0, 0, 0);
        this.applyPose();
        this.planet.add(this.aimGroup);
        this.addStars();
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
    load(state: PlanetState, bloomed: ReadonlySet<number>) {
        for (const b of this.bubbles.values()) this.planet.remove(b.group);
        for (const b of this.bullets.values()) this.planet.remove(b);
        for (const f of this.flowers.values()) this.planet.remove(f);
        this.bubbles.clear();
        this.bullets.clear();
        this.flowers.clear();
        this.bloom.fill(0);
        state.forEach((stage, cell) => { if (stage !== null) this.addBubble(cell, stage); });
        for (const cell of bloomed) this.addBloom(cell);
        this.clearForecast();
        this.wake();
    }

    // --- What happened ------------------------------------------------------------------

    grow(cell: number, stage: BubbleType) {
        const b = this.bubbles.get(cell)!;
        b.type = stage;
        b.squash = 1;
    }

    pop(cell: number) {
        const b = this.bubbles.get(cell)!;
        this.planet.remove(b.group);
        this.bubbles.delete(cell);
        const material = new THREE.MeshBasicMaterial({ color: colourOf(b.type) });
        const out = v3(CELLS[cell].centre).normalize();
        for (let i = 0; i < 14; i++) {
            const mesh = new THREE.Mesh(this.bead, material);
            mesh.position.copy(b.group.position);
            mesh.scale.setScalar(0.08 + Math.random() * 0.1);
            const velocity = new THREE.Vector3().randomDirection().multiplyScalar(3).addScaledVector(out, 3);
            this.particles.push({ mesh, velocity, age: 0 });
            this.planet.add(mesh);
        }
        this.addBloom(cell);
        if (this.chasing) this.turnTo(cell);
    }

    /** Places bullets partway along their steps. `fraction` runs from 0 to 1. */
    moveBullets(tracks: readonly PlanetTrack[], fraction: number) {
        for (const { id, from } of tracks) {
            let bullet = this.bullets.get(id);
            if (!bullet) {
                bullet = this.makeBullet();
                this.bullets.set(id, bullet);
                this.planet.add(bullet);
            }
            const at = this.along(from.cell, from.direction, fraction);
            const ahead = this.along(from.cell, from.direction, Math.min(1, fraction + 0.05));
            const behind = this.along(from.cell, from.direction, Math.max(0, fraction - 0.05));
            bullet.position.copy(at);
            bullet.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ahead.sub(behind).normalize());
        }
    }

    endBullet(id: number) {
        const bullet = this.bullets.get(id);
        if (bullet) this.planet.remove(bullet);
        this.bullets.delete(id);
    }

    addBloom(cell: number) {
        if (this.flowers.has(cell)) return;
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
        const threatened = new Set(bullets.map(b => firstAhead(state, b, b.stepsLeft)));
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
            if (stage === b.type) continue;
            b.worried = true;
            // The tapped bubble keeps its size when it would pop, so it stays under the pointer.
            if (stage !== null) b.forecast = stage;
            else if (at !== cell) b.forecast = 'pop';
        }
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

    /** While chasing, the view follows each pop, then comes back to where it was. */
    setChasing(on: boolean) {
        if (on === this.chasing) return;
        this.chasing = on;
        if (on) this.before = this.target ?? nearestRest(this.pose);
        else {
            if (this.before && !this.dragging) this.target = this.before;
            this.before = null;
        }
        this.wake();
    }

    /** Back to the view every level starts from. */
    goHome() {
        this.target = { ...HOME };
        this.wake();
    }

    startDrag() {
        this.dragging = true;
        this.target = null;
        // Having taken over, the player stays where they end up.
        this.before = null;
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
        const from = this.target ?? nearestRest(this.pose);
        this.target = { yaw: from.yaw + dx * QUARTER, pitch: dy === 0 ? from.pitch : dy * REST_PITCH };
        this.before = null;
        this.wake();
    }

    /** Turns to the opposite view, which shows exactly the three sides you could not see. */
    flip() {
        const from = this.target ?? nearestRest(this.pose);
        this.target = { yaw: from.yaw + Math.PI, pitch: -from.pitch };
        this.before = null;
        this.wake();
    }

    private applyPose() {
        this.planet.quaternion.setFromEuler(new THREE.Euler(this.pose.pitch, this.pose.yaw, 0, 'XYZ'));
    }

    /** Brings a cell round to the front, keeping the planet upright. */
    private turnTo(cell: number) {
        if (this.dragging) return;
        const { x, y, z } = CELLS[cell].centre;
        const across = Math.hypot(x, z);
        // Go the short way round. Over a pole, any way round will do, so stay as we are.
        const turn = across === 0 ? 0 : -Math.atan2(x, z) - this.pose.yaw;
        this.target = {
            yaw: this.pose.yaw + turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2,
            pitch: Math.max(-REST_PITCH, Math.min(REST_PITCH, Math.atan2(y, across))),
        };
    }

    // --- Picking ------------------------------------------------------------------------

    cellAt(clientX: number, clientY: number): number | null {
        const box = this.host.getBoundingClientRect();
        this.ray.setFromCamera(new THREE.Vector2((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2), this.camera);
        const [hit] = this.ray.intersectObjects([...this.tiles, ...[...this.bubbles.values()].map(b => b.body)], false);
        return hit ? hit.object.userData.cell as number : null;
    }

    /** Whether a cell is round the far side just now. */
    isHidden(cell: number) {
        const at = onPlanet(v3(CELLS[cell].centre), 0.03).applyQuaternion(this.planet.quaternion);
        this.ray.set(this.camera.position, at.sub(this.camera.position).normalize());
        return this.ray.intersectObjects(this.tiles, false)[0]?.object.userData.cell !== cell;
    }

    /** Where a cell is on the page, for tests. */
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

    private addBubble(cell: number, type: BubbleType) {
        const group = new THREE.Group();
        const material = new THREE.MeshToonMaterial({ color: colourOf(type), gradientMap: this.shades });
        const body = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>(this.ball, material);
        body.userData.cell = cell;
        const rim = new THREE.Mesh(this.ball, this.outline);
        rim.scale.setScalar(1.09);
        const halo = new THREE.Mesh(this.ball, this.glow);
        halo.scale.setScalar(1.24);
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

        group.add(halo, rim, body, shine, face);
        this.planet.add(group);
        this.bubbles.set(cell, { group, body, face, mouths: [smile, gasp], type, radius: 0.01, squash: 0, worried: false, halo, forecast: null });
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
        this.planet.add(new THREE.Mesh(core, new THREE.MeshToonMaterial({ color: 0x3a2a86, gradientMap: this.shades, ...GLASS, opacity: 0.3 })));

        CELLS.forEach(({ centre, normal }, cell) => {
            const tile = new THREE.PlaneGeometry(1.8, 1.8, 6, 6);
            tile.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v3(normal)));
            const vertices = tile.getAttribute('position');
            for (let i = 0; i < vertices.count; i++) {
                const q = onPlanet(p.fromBufferAttribute(vertices, i).add(v3(centre)), 0.03);
                vertices.setXYZ(i, q.x, q.y, q.z);
            }
            tile.computeVertexNormals();
            const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>(tile, new THREE.MeshToonMaterial({ gradientMap: this.shades, ...GLASS, opacity: 0.55 }));
            mesh.renderOrder = 1;
            mesh.userData.cell = cell;
            this.tiles.push(mesh);
            this.planet.add(mesh);
        });
    }

    private addStars() {
        const points = Array.from({ length: 260 }, () => new THREE.Vector3().randomDirection().multiplyScalar(70));
        this.stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), new THREE.PointsMaterial({ color: 0xffe9a8, size: 0.35 }));
        this.scene.add(this.stars);
    }

    private resize() {
        const { clientWidth: w, clientHeight: h } = this.host;
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        // Far enough back to fit the planet across the narrower side, clear of the text and buttons.
        this.camera.position.set(0, 0, 21 / Math.min(1, w / h * 1.08));
        this.camera.updateProjectionMatrix();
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

        if (this.target && !this.dragging) {
            const part = 1 - Math.exp(-dt / (this.chasing ? 420 : 170));
            this.pose = {
                yaw: this.pose.yaw + (this.target.yaw - this.pose.yaw) * part,
                pitch: this.pose.pitch + (this.target.pitch - this.pose.pitch) * part,
            };
        }
        this.applyPose();
        this.planet.updateMatrixWorld();

        // Faces always turn to the player, so bubbles on the horizon peer over it.
        const upright = this.planet.quaternion.clone().invert();
        const ease = 1 - Math.exp(-dt / 70);
        for (const [cell, b] of this.bubbles) {
            const looks = typeof b.forecast === 'number' ? b.forecast : b.type;
            b.radius += (RADII[looks] * (b.forecast === 'pop' ? 0.45 : 1) - b.radius) * ease;
            b.body.material.color.copy(COLOURS[looks]);
            b.halo.visible = typeof b.forecast === 'number';
            b.squash = Math.max(0, b.squash - dt / 260);
            const wobble = Math.sin(b.squash * Math.PI * 3) * b.squash * 0.22 + Math.sin(time / 380 + cell) * 0.02;
            b.group.position.copy(onPlanet(v3(CELLS[cell].centre), b.radius * 0.85));
            b.group.quaternion.copy(upright);
            b.group.scale.set(b.radius * (1 + wobble), b.radius * (1 - wobble), b.radius);
            b.mouths[0].visible = !b.worried;
            b.mouths[1].visible = b.worried;
        }
        this.tiles.forEach((tile, cell) => {
            if (this.flowers.has(cell)) this.bloom[cell] = Math.min(1, this.bloom[cell] + dt / 400);
            // Asleep, a land shows only a hint of its colour. In bloom it is bright.
            const land = LANDS[Math.floor(cell / (SIZE * SIZE))];
            tile.material.color.lerpColors(ASLEEP, land, 0.45 + 0.55 * this.bloom[cell]);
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
        this.renderer.render(this.scene, this.camera);
        this.drawFarSide();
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
        this.stars.visible = false;
        this.renderer.render(this.scene, this.farCamera);
        this.stars.visible = true;
        for (const b of this.bubbles.values()) b.group.quaternion.multiply(ABOUT_FACE);
    }
}

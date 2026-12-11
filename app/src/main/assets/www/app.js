// Planets for Kids: tap a planet and a little rocket flies you there.
import * as THREE from './three.module.min.js';
import * as T from './textures.js';

// ------------------------------------------------------------------ words (English, German)

const NAMES = [['Sun', 'Sonne'], ['Mercury', 'Merkur'], ['Venus', 'Venus'], ['Earth', 'Erde'], ['Mars', 'Mars'],
    ['Jupiter', 'Jupiter'], ['Saturn', 'Saturn'], ['Uranus', 'Uranus'], ['Neptune', 'Neptun']];

const FACTS = [
    [['The Sun is a star!', 'It is super hot and gives us light.', 'A million Earths would fit inside.'],
        ['Die Sonne ist ein Stern!', 'Sie ist superheiß und gibt uns Licht.', 'Eine Million Erden würden hineinpassen.']],
    [['The smallest planet.', 'It zooms around the Sun the fastest.', 'Hot in the day, freezing at night.'],
        ['Der kleinste Planet.', 'Er flitzt am schnellsten um die Sonne.', 'Am Tag heiß, in der Nacht eiskalt.']],
    [['The hottest planet of all.', 'It is wrapped in thick yellow clouds.', 'It spins backwards!'],
        ['Der heißeste Planet von allen.', 'Sie ist in dicke gelbe Wolken gehüllt.', 'Sie dreht sich rückwärts!']],
    [['Our home! We live here.', 'It is blue because of all the water.', 'It has one moon.'],
        ['Unser Zuhause! Hier wohnen wir.', 'Sie ist blau wegen dem vielen Wasser.', 'Sie hat einen Mond.']],
    [['The red planet.', 'It has the tallest volcano of all.', 'Robots drive around on it!'],
        ['Der rote Planet.', 'Er hat den höchsten Vulkan von allen.', 'Dort fahren Roboter herum!']],
    [['The biggest planet.', "It is made of gas. You can't stand on it!", 'The red spot is a giant storm.'],
        ['Der größte Planet.', 'Er besteht aus Gas. Man kann nicht darauf stehen!', 'Der rote Fleck ist ein riesiger Sturm.']],
    [['The planet with the beautiful rings.', 'The rings are made of ice and rocks.', 'It is so light it could float on water!'],
        ['Der Planet mit den schönen Ringen.', 'Die Ringe sind aus Eis und Steinen.', 'Er ist so leicht, er könnte auf Wasser schwimmen!']],
    [['An icy cold planet.', 'It rolls on its side like a ball.', 'It looks light blue.'],
        ['Ein eiskalter Planet.', 'Er rollt auf der Seite wie ein Ball.', 'Er sieht hellblau aus.']],
    [['The planet farthest from the Sun.', 'It is dark, cold and very windy.', 'One trip around the Sun takes 165 years!'],
        ['Der Planet, der am weitesten weg ist.', 'Dunkel, kalt und sehr windig.', 'Eine Runde um die Sonne dauert 165 Jahre!']]];

const HOME_TITLE = ['Our Solar System', 'Unser Sonnensystem'];
const HOME_FACTS = [['Tap a planet to fly there with the rocket!', 'Drag to look around. Pinch to zoom.'],
    ['Tipp auf einen Planeten und flieg mit der Rakete hin!', 'Ziehen zum Umschauen. Mit zwei Fingern zoomen.']];

const ACCENT = ['#ffd54a', '#d6cfc5', '#f2d28a', '#6cb8ff', '#ff8a5c', '#f0c9a0', '#f1dfa8', '#a8f0f0', '#8fb0ff'];
const ICON_SIZE = [1, 0.55, 0.7, 0.74, 0.62, 1, 0.72, 0.84, 0.82];
const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16];
const SPEED_NAMES = ['¼', '½', '1', '2', '4', '8', '16'];

const TWO_PI = Math.PI * 2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ state

const query = new URLSearchParams(location.search);
let lang = query.has('lang') ? (query.get('lang').startsWith('de') ? 1 : 0)
    : ((navigator.language || '').startsWith('de') ? 1 : 0);
let selected = -1; // -1 = looking at everything
let paused = false, tour = false, speedIdx = 2;
let tourTimer = 0, cometTimer = 12;

const bodies = [];
const comets = [];
let belt, sky, glowTex, haloTex, moonTex, cloudSpin;

// camera
let yaw = 0.6, pitch = 0.5, pitchGoal = NaN, dist = 230, distGoal = 230;
const focus = new THREE.Vector3(), offset = new THREE.Vector3();
let focusKey = -1;

// rocket
let rocket, flame;
let rocketBody = 3, traveling = false, travelT = 0, travelDur = 1, travelLift = 0, orbitAngle = 0;
let rocketScale = 0.6;
const rocketPos = new THREE.Vector3(), travelStart = new THREE.Vector3();
const rocketQuat = new THREE.Quaternion();

const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 6000);

const UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const m1 = new THREE.Matrix4(), q1 = new THREE.Quaternion();

// ------------------------------------------------------------------ building the scene

function texture(pic, wrap) {
    const t = new THREE.CanvasTexture(pic instanceof HTMLCanvasElement ? pic : T.toCanvas(pic));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (wrap) {
        t.wrapS = THREE.RepeatWrapping;
    }
    return t;
}

/** A soft light picture that always faces the camera. */
function glowCard(map, size, color, opacity) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.set(size, size, 1);
    return s;
}

function addBody(b, material, tiltDeg) {
    b.index = bodies.length;
    b.clear = b.radius * 1.6 + 0.6; // how far out the rocket circles
    b.viewDist = Math.max(b.radius * 5.5, b.clear * 3.2);
    b.pos = new THREE.Vector3();
    b.moons = [];
    b.angle = Math.random() * TWO_PI;
    b.node = new THREE.Group();
    b.tilt = new THREE.Group();
    b.tilt.rotation.z = tiltDeg * Math.PI / 180;
    b.spin = new THREE.Group();
    b.spin.add(new THREE.Mesh(new THREE.SphereGeometry(b.radius, 48, 32), material));
    b.tilt.add(b.spin);
    b.node.add(b.tilt);
    scene.add(b.node);
    bodies.push(b);
    return b;
}

function planet(pic, radius, dist, period, spinPeriod, tiltDeg, haloColor) {
    const b = addBody({ pic, radius, dist, period, spinPeriod },
        new THREE.MeshLambertMaterial({ map: texture(pic, true) }), tiltDeg);
    if (haloColor) {
        b.node.add(glowCard(haloTex, radius * 2 / 0.6 * 0.99, haloColor, 0.38));
    }
    // the path it travels on
    const pts = [];
    for (let i = 0; i < 180; i++) {
        const a = TWO_PI * i / 180;
        pts.push(new THREE.Vector3(Math.cos(a) * dist, 0, Math.sin(a) * dist));
    }
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x8cb2ff, transparent: true, opacity: 0.45, depthWrite: false })));
    return b;
}

function ring(b, inner, outer, map, color, opacity) {
    const r0 = b.radius * inner, r1 = b.radius * outer;
    const g = new THREE.RingGeometry(r0, r1, 96, 1);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) { // picture runs from the inner to the outer edge
        const r = Math.hypot(pos.getX(i), pos.getY(i));
        uv.setXY(i, 0.002 + 0.996 * (r - r0) / (r1 - r0), 0.5);
    }
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
        map, color, opacity, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    b.tilt.add(mesh);
    b.clear = Math.max(b.clear, r1 + 1.2);
    b.viewDist = Math.max(b.viewDist, b.clear * 3.2);
}

function moon(b, radius, dist, period, color) {
    const pivot = new THREE.Group();
    pivot.rotation.set(0.12 + Math.random() * 0.15, Math.random() * TWO_PI, 0);
    const turn = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14),
        new THREE.MeshLambertMaterial({ map: moonTex, color }));
    mesh.position.x = dist;
    turn.add(mesh);
    pivot.add(turn);
    b.node.add(pivot);
    b.moons.push({ turn, period });
}

function buildSky(pic) {
    sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24),
        new THREE.MeshBasicMaterial({ map: texture(pic, true), side: THREE.BackSide, depthWrite: false }));
    sky.rotation.set(0.4, 0, 0.3);
    sky.renderOrder = -2;
    scene.add(sky);

    // Stars are round dots of a fixed size on screen, so they stay sharp on every display.
    const tints = [[1, 1, 1], [1, 1, 1], [0.8, 0.88, 1], [1, 0.94, 0.78], [1, 0.84, 0.69], [0.74, 0.83, 1]];
    for (const [count, size] of [[2600, 2.2], [260, 4.5]]) {
        const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const z = 2 * Math.random() - 1, a = Math.random() * TWO_PI, r = Math.sqrt(1 - z * z);
            pos.set([r * Math.cos(a) * 1400, z * 1400, r * Math.sin(a) * 1400], i * 3);
            const f = Math.random(), bright = 0.25 + 0.75 * f * f, tint = tints[Math.floor(Math.random() * tints.length)];
            col.set([tint[0] * bright, tint[1] * bright, tint[2] * bright], i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const stars = new THREE.Points(g, new THREE.PointsMaterial({
            size, map: glowTex, vertexColors: true, sizeAttenuation: false, transparent: true, depthWrite: false,
            blending: THREE.AdditiveBlending }));
        stars.frustumCulled = false;
        stars.renderOrder = -1;
        sky.add(stars);
    }
}

function buildBodies(pics) {
    scene.add(new THREE.PointLight(0xffffff, 3.6, 0, 0)); // the Sun's light, same strength everywhere
    scene.add(new THREE.AmbientLight(0x9aa0c0, 0.5)); // a little light so night sides are not black

    const sun = addBody({ pic: pics.sun, radius: 7.8, dist: 0, period: 0, spinPeriod: 45 },
        new THREE.MeshBasicMaterial({ map: texture(pics.sun, true) }), 0);
    sun.node.add(glowCard(glowTex, sun.radius * 7, 0xff9e33, 0.9));

    //                     size  far    year  day   tilt  glow
    planet(pics.mercury, 0.8, 19.5, 12.7, 40, 0.5, 0);
    planet(pics.venus, 1.8, 28.6, 22.4, -60, 3, 0xf2d28a);
    const earth = planet(pics.earth, 2.0, 39.0, 30, 10, 23.4, 0x58a6ff);
    const mars = planet(pics.mars, 1.2, 49.4, 43.8, 10.5, 25, 0xff8a5c);
    const jupiter = planet(pics.jupiter, 5.0, 71.5, 132, 6, 3, 0xf0c9a0);
    const saturn = planet(pics.saturn, 4.0, 97.5, 228, 7, 26.7, 0xf1dfa8);
    const uranus = planet(pics.uranus, 3.0, 117, 428, 9, 97.8, 0xa8f0f0);
    planet(pics.neptune, 2.8, 136.5, 642, 9, 28, 0x6f9bff);

    // Earth gets drifting clouds.
    cloudSpin = new THREE.Mesh(new THREE.SphereGeometry(earth.radius * 1.02, 48, 32),
        new THREE.MeshLambertMaterial({ map: texture(pics.clouds, true), transparent: true, depthWrite: false }));
    earth.spin.add(cloudSpin);

    const ringTex = texture(pics.ring, false);
    ring(saturn, 1.35, 2.35, ringTex, 0xffffff, 0.95);
    ring(uranus, 1.65, 1.9, ringTex, 0xccf2ff, 0.3);

    //   around  size  far   time  colour
    moon(earth, 0.5, 3.6, 7, 0xffffff);
    moon(mars, 0.22, 2.1, 3.5, 0xb0a090);
    moon(mars, 0.16, 2.9, 6, 0xa09080);
    moon(jupiter, 0.42, 6.6, 5, 0xf2dc6a); // Io
    moon(jupiter, 0.36, 7.8, 8, 0xe8e2d0); // Europa
    moon(jupiter, 0.58, 9.3, 12, 0xb8a890); // Ganymede
    moon(jupiter, 0.52, 11, 18, 0x8a7d70); // Callisto
    moon(saturn, 0.55, 11.2, 14, 0xe8a850); // Titan
    jupiter.clear = 12.6;
    jupiter.viewDist = 42;
}

/** Hundreds of little rocks between Mars and Jupiter. */
function buildBelt() {
    const count = 420;
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshLambertMaterial({ color: 0xb0a090, flatShading: true }), count);
    const dummy = new THREE.Object3D();
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
    for (let i = 0; i < count; i++) {
        const a = Math.random() * TWO_PI, r = 59.5 + gauss() * 1.9;
        dummy.position.set(Math.cos(a) * r, gauss() * 0.7, Math.sin(a) * r);
        const s = 0.12 + Math.random() * Math.random() * 0.4;
        dummy.scale.set(s * (0.6 + Math.random()), s * (0.6 + Math.random()), s * (0.6 + Math.random()));
        dummy.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.frustumCulled = false;
    belt = new THREE.Group();
    belt.add(rocks);
    scene.add(belt);
}

/** Glowing dots that fade away: rocket flame and comet tails. */
class Puffs {
    constructor(max, size) {
        this.max = max;
        this.next = 0;
        this.owed = 0;
        this.pos = new Float32Array(max * 3);
        this.col = new Float32Array(max * 3);
        this.vel = new Float32Array(max * 3);
        this.life = new Float32Array(max);
        this.full = new Float32Array(max);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
        this.points = new THREE.Points(g, new THREE.PointsMaterial({
            size, map: glowTex, vertexColors: true, transparent: true, depthWrite: false,
            blending: THREE.AdditiveBlending }));
        this.points.frustumCulled = false;
        scene.add(this.points);
    }

    /** Lets out `perSecond` dots at `from`, flying along `velocity` (a little scattered). */
    emit(dt, perSecond, from, velocity, lifeMin, lifeMax, scatter) {
        this.owed += dt * perSecond;
        const speed = velocity.length();
        while (this.owed >= 1) {
            this.owed -= 1;
            const i = this.next;
            this.next = (this.next + 1) % this.max;
            this.pos[i * 3] = from.x;
            this.pos[i * 3 + 1] = from.y;
            this.pos[i * 3 + 2] = from.z;
            this.vel[i * 3] = velocity.x + (Math.random() - 0.5) * 2 * scatter * speed;
            this.vel[i * 3 + 1] = velocity.y + (Math.random() - 0.5) * 2 * scatter * speed;
            this.vel[i * 3 + 2] = velocity.z + (Math.random() - 0.5) * 2 * scatter * speed;
            this.life[i] = this.full[i] = lifeMin + Math.random() * (lifeMax - lifeMin);
        }
    }

    /** Moves the dots and fades them from colour `a` to colour `b` to nothing. */
    update(dt, a, b) {
        for (let i = 0; i < this.max; i++) {
            if (this.life[i] <= 0) {
                continue;
            }
            this.life[i] -= dt;
            const k = Math.max(0, this.life[i] / this.full[i]);
            this.pos[i * 3] += this.vel[i * 3] * dt;
            this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
            this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
            this.col[i * 3] = (b[0] + (a[0] - b[0]) * k) * k;
            this.col[i * 3 + 1] = (b[1] + (a[1] - b[1]) * k) * k;
            this.col[i * 3 + 2] = (b[2] + (a[2] - b[2]) * k) * k;
        }
        this.points.geometry.attributes.position.needsUpdate = true;
        this.points.geometry.attributes.color.needsUpdate = true;
    }

    remove() {
        scene.remove(this.points);
        this.points.geometry.dispose();
        this.points.material.dispose();
    }
}

/** The rocket is made of simple shapes. Its nose points along +Z. */
function buildRocket() {
    const paint = color => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.3 });
    const white = paint(0xf5f5ff), red = paint(0xf22924), blue = paint(0x40b3ff), dark = paint(0x40404d);
    const parts = new THREE.Group();
    parts.rotation.x = Math.PI / 2; // built standing up, then laid along +Z

    parts.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.9, 24), white));
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 12, 0, TWO_PI, 0, Math.PI / 2), red);
    nose.scale.y = 2.1;
    nose.position.y = 0.45;
    parts.add(nose);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.14, 16), dark);
    nozzle.position.y = -0.5;
    parts.add(nozzle);
    for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.y = i * Math.PI / 2 + Math.PI / 4;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.05), red);
        fin.position.set(0.33, -0.3, 0);
        fin.rotation.z = -0.35;
        arm.add(fin);
        parts.add(arm);
    }
    for (const side of [1, -1]) {
        const window = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), blue);
        window.position.set(0, 0.15, side * 0.19);
        parts.add(window);
    }
    rocket = new THREE.Group();
    rocket.add(parts);
    scene.add(rocket);
    flame = new Puffs(260, 0.5);

    placeBodies(0);
    const b = bodies[rocketBody];
    rocketPos.copy(b.pos).x += b.clear;
}

// ------------------------------------------------------------------ things the buttons do

function overviewDistance() {
    return 230 * Math.max(1, 1.6 / camera.aspect);
}

/** Fly to a body (0 = Sun … 8 = Neptune) or look at everything (-1). */
function select(index) {
    selected = index;
    updateHud();
    if (index < 0) {
        distGoal = overviewDistance();
        pitchGoal = 0.5;
        return;
    }
    pitchGoal = 0.32;
    const b = bodies[index];
    distGoal = b.viewDist * Math.max(1, 0.9 / camera.aspect);
    if (index !== rocketBody || traveling) {
        rocketBody = index;
        traveling = true;
        travelT = 0;
        travelStart.copy(rocketPos);
        const d = rocketPos.distanceTo(b.pos);
        travelDur = clamp(d / 45, 1.6, 4.5);
        travelLift = d * 0.3;
    }
}

function pick(index) {
    tour = false;
    select(index);
}

function home() {
    tour = false;
    select(-1);
}

function togglePause() {
    paused = !paused;
    updateHud();
    toast(paused ? 'Pause' : (lang ? 'Weiter!' : 'Go!'));
}

function changeSpeed(dir) {
    speedIdx = clamp(speedIdx + dir, 0, SPEEDS.length - 1);
    if (paused) {
        paused = false;
        updateHud();
    }
    toast((lang ? 'Tempo ×' : 'Speed ×') + SPEED_NAMES[speedIdx]);
}

function toggleTour() {
    tour = !tour;
    if (tour) {
        tourTimer = 0;
        select((selected + 1) % bodies.length);
        toast(lang ? 'Raketen-Tour!' : 'Rocket tour!');
    }
    updateHud();
}

function toggleLang() {
    lang = 1 - lang;
    updateHud();
}

function spawnComet() {
    if (comets.length >= 4) {
        return;
    }
    const a = Math.random() * TWO_PI;
    const pos = new THREE.Vector3(Math.cos(a) * 190, (Math.random() - 0.5) * 60, Math.sin(a) * 190);
    const side = v1.copy(pos).cross(UP).normalize();
    const aim = side.multiplyScalar((Math.random() < 0.5 ? 1 : -1) * (16 + Math.random() * 24));
    const vel = aim.clone().sub(pos).normalize().multiplyScalar(26);
    const node = new THREE.Group();
    node.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xd9f2ff })));
    node.add(glowCard(glowTex, 9, 0x99d9ff, 0.9));
    scene.add(node);
    comets.push({ node, pos, vel, tail: new Puffs(420, 2.6) });
}

// ------------------------------------------------------------------ every frame

function placeBodies(sim) {
    for (const b of bodies) {
        if (b.period > 0) {
            b.angle += TWO_PI / b.period * sim;
            b.pos.set(Math.cos(b.angle) * b.dist, 0, -Math.sin(b.angle) * b.dist);
            b.node.position.copy(b.pos);
        }
        b.spin.rotation.y += TWO_PI / b.spinPeriod * sim;
        for (const m of b.moons) {
            m.turn.rotation.y += TWO_PI / m.period * sim;
        }
    }
    cloudSpin.rotation.y += 0.05 * sim;
}

function updateComets(dt, sim) {
    cometTimer -= dt;
    if (cometTimer < 0) {
        cometTimer = 35 + Math.random() * 30;
        spawnComet();
    }
    for (let n = comets.length - 1; n >= 0; n--) {
        const c = comets[n];
        const steps = Math.max(1, Math.ceil(sim / 0.01)), h = sim / steps;
        for (let i = 0; i < steps; i++) { // the Sun pulls the comet around
            const r2 = Math.max(c.pos.lengthSq(), 30);
            c.vel.addScaledVector(c.pos, -7000 / (r2 * Math.sqrt(r2)) * h);
            c.pos.addScaledVector(c.vel, h);
        }
        c.node.position.copy(c.pos);
        // the tail always blows away from the Sun
        c.tail.emit(sim > 0 ? dt : 0, 110, c.pos, v1.copy(c.pos).normalize().multiplyScalar(9), 1.5, 3.5, 0.2);
        c.tail.update(dt, [0.5, 0.65, 0.75], [0.1, 0.2, 0.5]);
        const r = c.pos.length();
        if (r < bodies[0].radius || r > 300) {
            scene.remove(c.node);
            c.tail.remove();
            comets.splice(n, 1);
        }
    }
}

function updateRocket(dt) {
    const b = bodies[rocketBody];
    const before = v2.copy(rocketPos);
    if (traveling) {
        travelT = Math.min(1, travelT + dt / travelDur);
        const s = travelT * travelT * (3 - 2 * travelT);
        const dirIn = v1.copy(travelStart).sub(b.pos);
        dirIn.y = 0;
        if (dirIn.lengthSq() < 0.01) {
            dirIn.set(1, 0, 0);
        }
        dirIn.normalize();
        const end = v3.copy(b.pos).addScaledVector(dirIn, b.clear);
        rocketPos.lerpVectors(travelStart, end, s);
        rocketPos.y += Math.sin(Math.PI * s) * travelLift;
        if (travelT >= 1) {
            traveling = false;
            orbitAngle = Math.atan2(dirIn.z, dirIn.x);
        }
    } else {
        orbitAngle += dt * 0.9;
        rocketPos.set(Math.cos(orbitAngle) * b.clear, Math.sin(orbitAngle * 0.5) * b.clear * 0.18,
            Math.sin(orbitAngle) * b.clear).add(b.pos);
    }
    const move = v1.copy(rocketPos).sub(before);
    if (move.lengthSq() > 1e-8) {
        m1.lookAt(move, ZERO, UP); // turn the nose (+Z) the way it flies
        q1.setFromRotationMatrix(m1);
        rocketQuat.slerp(q1, 1 - Math.exp(-7 * dt));
    }
    rocketScale += (0.38 + 0.1 * b.radius - rocketScale) * (1 - Math.exp(-2 * dt));
    rocket.position.copy(rocketPos);
    rocket.quaternion.copy(rocketQuat);
    rocket.scale.setScalar(rocketScale);

    const back = v1.set(0, 0, -1).applyQuaternion(rocketQuat);
    const from = v3.copy(rocketPos).addScaledVector(back, 0.62 * rocketScale);
    flame.points.material.size = 0.55 * rocketScale;
    flame.emit(dt, traveling ? 200 : 100, from, back.multiplyScalar((traveling ? 5 : 2.2) * rocketScale),
        0.25, 0.7, 0.25);
    flame.update(dt, [1, 0.8, 0.25], [1, 0.15, 0.03]);
}

function updateCamera(dt) {
    // What to look at: everything, the flying rocket, or the chosen body.
    let target = ZERO, key = -1;
    if (selected >= 0) {
        if (traveling && rocketBody === selected) {
            target = rocketPos;
            key = 100;
        } else {
            target = bodies[selected].pos;
            key = selected;
        }
    }
    if (key !== focusKey) { // changed target: keep the view where it is and glide over
        offset.copy(focus).sub(target);
        focusKey = key;
    }
    offset.multiplyScalar(Math.exp(-3.5 * dt));
    focus.copy(target).add(offset);

    const ease = 1 - Math.exp(-3 * dt);
    dist += (distGoal - dist) * ease;
    if (!Number.isNaN(pitchGoal)) {
        pitch += (pitchGoal - pitch) * ease;
        if (Math.abs(pitchGoal - pitch) < 0.005) {
            pitchGoal = NaN;
        }
    }
    const cp = Math.cos(pitch);
    camera.position.set(cp * Math.sin(yaw), Math.sin(pitch), cp * Math.cos(yaw)).multiplyScalar(dist).add(focus);
    camera.lookAt(focus);
    sky.position.copy(camera.position);
}

let last = 0;
function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;
    const sim = paused ? 0 : dt * SPEEDS[speedIdx];

    placeBodies(sim);
    belt.rotation.y += TWO_PI / 90 * sim;
    updateComets(dt, sim);
    updateRocket(dt);
    updateCamera(dt);
    if (tour) {
        tourTimer += dt;
        if (tourTimer > 11) {
            tourTimer = 0;
            select((selected + 1) % bodies.length);
        }
    }
    renderer.render(scene, camera);
    updateTags();
}

// ------------------------------------------------------------------ buttons and words on top

const tags = [];
let blocked = []; // screen areas where name signs would cover a button

function buildHud(pics) {
    const bar = $('bar-inner');
    bodies.forEach((b, i) => {
        const cell = document.createElement('div');
        cell.className = 'cell';
        const icon = document.createElement('canvas');
        icon.width = icon.height = 128;
        planetIcon(icon, b.pic, i);
        cell.append(icon, document.createElement('span'));
        cell.addEventListener('click', () => pick(i));
        bar.append(cell);

        const tag = document.createElement('div');
        tag.className = 'tag';
        tag.style.color = ACCENT[i];
        $('tags').append(tag);
        tags.push(tag);
    });
    $('slow').addEventListener('click', () => changeSpeed(-1));
    $('fast').addEventListener('click', () => changeSpeed(1));
    $('pause').addEventListener('click', togglePause);
    $('tour').addEventListener('click', toggleTour);
    $('comet').addEventListener('click', spawnComet);
    $('home').addEventListener('click', home);
    $('lang').addEventListener('click', toggleLang);
    updateHud();
}

function updateHud() {
    document.documentElement.lang = lang ? 'de' : 'en';
    document.documentElement.style.setProperty('--accent', selected < 0 ? '#ffffff' : ACCENT[selected]);
    $('title').textContent = selected < 0 ? HOME_TITLE[lang] : NAMES[selected][lang];
    $('facts').replaceChildren(...(selected < 0 ? HOME_FACTS[lang] : FACTS[selected][lang]).map(text => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
    }));
    document.querySelectorAll('.cell').forEach((cell, i) => {
        cell.classList.toggle('sel', i === selected);
        cell.lastChild.textContent = NAMES[i][lang];
    });
    tags.forEach((tag, i) => {
        tag.textContent = NAMES[i][lang];
        tag.w = 0;
    });
    $('pause').textContent = paused ? '▶️' : '⏸️';
    $('pause').classList.toggle('on', paused);
    $('tour').classList.toggle('on', tour);
    $('lang').textContent = lang ? 'DE' : 'EN';
    measureHud();
}

function measureHud() {
    blocked = ['card', 'buttons', 'bar-inner'].map(id => $(id).getBoundingClientRect());
}

function updateTags() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.getWorldDirection(v2);
    for (let i = 0; i < tags.length; i++) {
        const b = bodies[i], tag = tags[i];
        v1.copy(camera.up).applyQuaternion(camera.quaternion).multiplyScalar(b.radius * 1.12).add(b.pos);
        const inFront = v3.copy(v1).sub(camera.position).dot(v2) > 0;
        v1.project(camera);
        const x = (v1.x * 0.5 + 0.5) * w, y = (-v1.y * 0.5 + 0.5) * h;
        let show = inFront && i !== selected && x > 0 && x < w && y > 0 && y < h;
        for (const r of blocked) {
            if (x > r.left - 30 && x < r.right + 30 && y > r.top - 8 && y < r.bottom + 24) {
                show = false;
            }
        }
        tag.style.display = show ? '' : 'none';
        if (show) {
            tag.w = tag.w || tag.offsetWidth;
            tag.style.transform = `translate(${Math.round(x - tag.w / 2)}px,${Math.round(y - tag.offsetHeight - 3)}px)`;
        }
    }
}

let toastTimer = 0;
function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1500);
}

/** A little shaded ball painted from the same picture the real 3D planet wears. */
function planetIcon(icon, pic, index) {
    const ctx = icon.getContext('2d');
    const c = icon.width / 2;
    let r = c * 0.9 * ICON_SIZE[index];
    const isSun = index === 0, isSaturn = index === 6;
    if (isSun) {
        for (let k = 5; k >= 1; k--) {
            ctx.fillStyle = 'rgba(255,170,40,0.07)';
            ctx.beginPath();
            ctx.arc(c, c, r * (1 + 0.035 * k), 0, TWO_PI);
            ctx.fill();
        }
        r *= 0.88;
    }
    const drawRing = (from, to) => {
        ctx.strokeStyle = 'rgba(217,198,154,0.92)';
        ctx.lineWidth = r * 0.26;
        ctx.beginPath();
        ctx.ellipse(c, c, r * 1.5, r * 0.42, -0.35, from, to);
        ctx.stroke();
    };
    if (isSaturn) {
        r *= 0.86;
        drawRing(Math.PI, TWO_PI); // the half behind the planet
    }
    const n = Math.ceil(r * 2) + 2, half = n / 2;
    const ball = document.createElement('canvas');
    ball.width = ball.height = n;
    const bctx = ball.getContext('2d');
    const img = bctx.createImageData(n, n);
    for (let py = 0; py < n; py++) {
        for (let px = 0; px < n; px++) {
            const nx = (px + 0.5 - half) / r, ny = (py + 0.5 - half) / r;
            const d2 = nx * nx + ny * ny;
            if (d2 > 1.05) {
                continue;
            }
            const d = Math.sqrt(d2), nz = Math.sqrt(Math.max(0, 1 - d2));
            const u = Math.atan2(nx, nz) / TWO_PI + 0.6;
            const v = 0.5 + Math.asin(clamp(-ny, -1, 1)) / Math.PI;
            const light = isSun ? 1.05 : 0.34 + 0.78 * Math.max(0, -0.5 * nx - 0.45 * ny + 0.74 * nz);
            const col = T.scale(T.sample(pic, u, v), light);
            const o = (py * n + px) * 4;
            img.data[o] = (col >> 16) & 255;
            img.data[o + 1] = (col >> 8) & 255;
            img.data[o + 2] = col & 255;
            img.data[o + 3] = 255 * T.clamp01((1 - d) * r + 0.5);
        }
    }
    bctx.putImageData(img, 0, 0);
    ctx.drawImage(ball, Math.round(c - half), Math.round(c - half));
    if (isSaturn) {
        drawRing(0, Math.PI); // the half in front
    }
}

// ------------------------------------------------------------------ fingers, mouse and keys

function tap(x, y) {
    v1.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1, 0.5).unproject(camera);
    const dir = v1.sub(camera.position).normalize();
    let best = -1, bestT = Infinity;
    for (const b of bodies) {
        const oc = v2.copy(b.pos).sub(camera.position);
        const t = oc.dot(dir);
        if (t <= 0) {
            continue;
        }
        const miss = oc.addScaledVector(dir, -t).length();
        // generous, so small fingers on a small planet still hit
        if (miss < Math.max(b.radius * 1.3, t * 0.04) && t < bestT) {
            best = b.index;
            bestT = t;
        }
    }
    if (best >= 0) {
        pick(best);
    }
}

function zoom(factor) {
    const min = selected < 0 ? 25 : bodies[selected].radius * 2.3;
    distGoal = clamp(distGoal * factor, min, 900);
}

function setupInput() {
    const fingers = new Map();
    let moved = 0, spread = 0;
    canvas.addEventListener('pointerdown', e => {
        canvas.setPointerCapture(e.pointerId);
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        moved = fingers.size === 1 ? 0 : 999;
        spread = 0;
    });
    canvas.addEventListener('pointermove', e => {
        const f = fingers.get(e.pointerId);
        if (!f) {
            return;
        }
        const dx = e.clientX - f.x, dy = e.clientY - f.y;
        f.x = e.clientX;
        f.y = e.clientY;
        if (fingers.size === 1) { // one finger: look around
            moved += Math.abs(dx) + Math.abs(dy);
            if (moved >= 10) {
                yaw -= dx * 0.006;
                pitch = clamp(pitch + dy * 0.006, -1.45, 1.45);
                pitchGoal = NaN;
            }
        } else if (fingers.size === 2) { // two fingers: zoom
            const [a, b] = [...fingers.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (spread > 0 && d > 0) {
                zoom(spread / d);
            }
            spread = d;
        }
    });
    const lift = e => {
        if (fingers.size === 1 && moved < 10 && e.type === 'pointerup') {
            tap(e.clientX, e.clientY);
        }
        fingers.delete(e.pointerId);
        spread = 0;
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('wheel', e => zoom(Math.exp(0.16 * Math.sign(e.deltaY))), { passive: true });
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
        if (e.key >= '1' && e.key <= '8') {
            pick(+e.key);
        } else if (e.key === '0') {
            pick(0);
        } else if (e.key === ' ') {
            togglePause();
        } else if (e.key === 'ArrowRight') {
            pick((Math.max(selected, -1) + 1) % bodies.length);
        } else if (e.key === 'ArrowLeft') {
            pick((Math.max(selected, 0) + bodies.length - 1) % bodies.length);
        } else if (e.key === 'ArrowUp') {
            changeSpeed(1);
        } else if (e.key === 'ArrowDown') {
            changeSpeed(-1);
        }
    });
}

function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) {
        return;
    }
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (selected < 0) {
        distGoal = overviewDistance();
    }
    if (tags.length) {
        tags.forEach(tag => { tag.w = 0; });
        measureHud();
    }
}

// ------------------------------------------------------------------ start

async function start() {
    resize();
    window.addEventListener('resize', resize);

    // Painting the pictures takes a moment, so do it one by one and show how far we are.
    const jobs = ['sun', 'mercury', 'venus', 'earth', 'clouds', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
        'moon', 'ring', 'sky'];
    const pics = {};
    for (let i = 0; i < jobs.length; i++) {
        pics[jobs[i]] = T[jobs[i]]();
        $('loading-fill').style.width = `${Math.round((i + 1) / jobs.length * 100)}%`;
        await new Promise(done => setTimeout(done, 0));
    }
    glowTex = texture(T.glow(2.2, false), false);
    haloTex = texture(T.glow(2.6, true), false);
    moonTex = texture(pics.moon, true);

    buildSky(pics.sky);
    buildBodies(pics);
    buildBelt();
    buildRocket();
    buildHud(pics);
    setupInput();
    resize();
    dist = distGoal;

    if (query.has('select')) {
        select(+query.get('select'));
    }
    $('loading').classList.add('done');
    requestAnimationFrame(frame);
}

start();

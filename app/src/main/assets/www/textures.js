// Paints every planet, the Sun and the starry sky from noise, so no image files are needed.
// A picture is { w, h, px } with px an Int32Array of 0xAARRGGBB values.

const PI = Math.PI;

// ---------------------------------------------------------------- noise

function hash(x, y, z, s) {
    let n = (Math.imul(x, 0x27d4eb2d) + Math.imul(y, 0x165667b1) + Math.imul(z, 0x9e3779b1)
        + Math.imul(s, 0x85ebca6b)) | 0;
    n ^= n >>> 15;
    n = Math.imul(n, 0x2c1b3c6d);
    n ^= n >>> 12;
    n = Math.imul(n, 0x297a2d39);
    n ^= n >>> 15;
    return (n >>> 8) / 16777216;
}

function n3(x, y, z, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const a = lerp(hash(xi, yi, zi, seed), hash(xi + 1, yi, zi, seed), u);
    const b = lerp(hash(xi, yi + 1, zi, seed), hash(xi + 1, yi + 1, zi, seed), u);
    const c = lerp(hash(xi, yi, zi + 1, seed), hash(xi + 1, yi, zi + 1, seed), u);
    const d = lerp(hash(xi, yi + 1, zi + 1, seed), hash(xi + 1, yi + 1, zi + 1, seed), u);
    return lerp(lerp(a, b, v), lerp(c, d, v), w);
}

function fbm(x, y, z, octaves, seed) {
    let amp = 0.5, sum = 0, norm = 0;
    for (let o = 0; o < octaves; o++) {
        sum += amp * n3(x, y, z, seed + o * 131);
        norm += amp;
        x *= 2.03;
        y *= 2.03;
        z *= 2.03;
        amp *= 0.5;
    }
    return sum / norm;
}

// --------------------------------------------------------------- colour

function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function smooth(a, b, x) {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
    t = clamp01(t);
    const r = lerp((a >> 16) & 255, (b >> 16) & 255, t) | 0;
    const g = lerp((a >> 8) & 255, (b >> 8) & 255, t) | 0;
    const bl = lerp(a & 255, b & 255, t) | 0;
    return 0xff000000 | r << 16 | g << 8 | bl;
}

export function scale(c, k) {
    const r = Math.min(255, (((c >> 16) & 255) * k) | 0);
    const g = Math.min(255, (((c >> 8) & 255) * k) | 0);
    const b = Math.min(255, ((c & 255) * k) | 0);
    return (c & 0xff000000) | r << 16 | g << 8 | b;
}

/** Picks a colour from a row of evenly spaced colours. */
function ramp(t, colors) {
    const f = clamp01(t) * (colors.length - 1);
    const i = Math.min(f | 0, colors.length - 2);
    return mix(colors[i], colors[i + 1], f - i);
}

// ------------------------------------------------------------ pictures

/** Colour of every spot on a ball. shade(x, y, z, lon, lat): z points to the north pole. */
function sphere(w, h, shade) {
    const px = new Int32Array(w * h);
    for (let j = 0; j < h; j++) {
        const lat = PI * ((j + 0.5) / h - 0.5);
        const cl = Math.cos(lat), sl = Math.sin(lat);
        for (let i = 0; i < w; i++) {
            const lon = 2 * PI * (i + 0.5) / w;
            px[j * w + i] = shade(cl * Math.cos(lon), cl * Math.sin(lon), sl, lon, lat);
        }
    }
    return { w, h, px };
}

/** Nearest pixel at u (wraps around) and v (0 = first row). */
export function sample(t, u, v) {
    const x = (((u * t.w) | 0) % t.w + t.w) % t.w;
    const y = Math.max(0, Math.min(t.h - 1, (v * t.h) | 0));
    return t.px[y * t.w + x];
}

export function toCanvas(t) {
    const canvas = document.createElement('canvas');
    canvas.width = t.w;
    canvas.height = t.h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(t.w, t.h);
    const d = img.data;
    for (let i = 0; i < t.px.length; i++) {
        const c = t.px[i];
        d[i * 4] = (c >> 16) & 255;
        d[i * 4 + 1] = (c >> 8) & 255;
        d[i * 4 + 2] = c & 255;
        d[i * 4 + 3] = c >>> 24;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
}

function rocky(x, y, z, seed, dark, mid, light) {
    const a = fbm(x * 3, y * 3, z * 3, 6, seed);
    const c = n3(x * 13, y * 13, z * 13, seed + 7);
    const c2 = n3(x * 29, y * 29, z * 29, seed + 9);
    const col = ramp((a - 0.25) * 2, [dark, mid, light]);
    const crater = Math.max(smooth(0.68, 0.78, c), smooth(0.74, 0.82, c2));
    const rim = Math.max(smooth(0.60, 0.68, c), smooth(0.68, 0.74, c2)) * (1 - crater);
    return scale(col, 1 - 0.33 * crater + 0.14 * rim);
}

function banded(x, y, z, seed, freq, turbAmt, streakAmt, colors) {
    const turb = fbm(x * 3, y * 3, z * 3, 4, seed) - 0.5;
    const zz = z + turb * turbAmt;
    const band = 0.5 + 0.5 * Math.sin(zz * freq + 3 * n3(0.5, 0.5, zz * 6, seed + 1));
    const streak = fbm(x * 4, y * 4, zz * 45, 4, seed + 2) - 0.5;
    return ramp(band + streak * streakAmt, colors);
}

export const sun = () => sphere(512, 256, (x, y, z) => {
    const a = fbm(x * 5, y * 5, z * 5, 5, 31);
    const b = fbm(x * 14, y * 14, z * 14, 4, 37);
    return ramp((a * 0.6 + b * 0.4 - 0.3) * 2.4, [0xe85d00, 0xff9a00, 0xffc933, 0xfff0a0]);
});

export const mercury = () => sphere(512, 256, (x, y, z) => rocky(x, y, z, 101, 0x57504a, 0x8d857c, 0xbdb5aa));

export const moon = () => sphere(256, 128, (x, y, z) => rocky(x, y, z, 202, 0x77777a, 0xa9a9ac, 0xdcdcdc));

export const venus = () => sphere(512, 256, (x, y, z) => {
    const w1 = fbm(x * 2, y * 2, z * 2, 4, 1), w2 = fbm(x * 2 + 5, y * 2 + 5, z * 2 + 5, 4, 2);
    const t = fbm(x * 2.5 + w1 * 1.5, y * 2.5 + w2 * 1.5, z * 7 + w1, 5, 3);
    return ramp((t - 0.5) * 2.4 + 0.5, [0xb9853f, 0xdcae62, 0xf2d999, 0xfbeecb]);
});

export const earth = () => sphere(1024, 512, (x, y, z, lon, lat) => {
    const h = fbm(x * 1.8 + 3, y * 1.8, z * 1.8, 6, 11);
    const alat = Math.abs(lat) / (PI / 2);
    const ice = alat + (fbm(x * 6, y * 6, z * 6, 3, 5) - 0.5) * 0.25;
    if (ice > 0.87) {
        return 0xfff4f8ff | 0;
    }
    let col;
    if (h < 0.53) {
        col = ramp((0.53 - h) / 0.2, [0x3a9be0, 0x1a5fb4, 0x0c2f78]);
    } else {
        col = ramp((h - 0.53) / 0.2, [0x4fa64a, 0x2e7d32, 0x6b8f4a, 0x8c7b62, 0xb5ab9c]);
        const dry = fbm(x * 3 + 9, y * 3, z * 3, 4, 23);
        col = mix(col, 0xd8bd75, smooth(0.5, 0.62, dry) * (1 - smooth(0.25, 0.5, alat)));
    }
    return mix(col, 0xe6eef2, smooth(0.76, 0.87, ice));
});

/** White clouds with see-through gaps. */
export const clouds = () => sphere(512, 256, (x, y, z) => {
    const w1 = fbm(x * 2, y * 2, z * 2, 3, 61) - 0.5;
    const c = fbm(x * 3.5 + w1 * 2, y * 3.5 + w1 * 2, z * 5, 5, 67);
    return ((235 * smooth(0.5, 0.72, c)) | 0) << 24 | 0xffffff;
});

export const mars = () => sphere(512, 256, (x, y, z, lon, lat) => {
    const a = fbm(x * 2.5, y * 2.5, z * 2.5, 6, 41);
    let col = ramp((a - 0.25) * 2, [0x6e2c14, 0xb5522a, 0xdb8b55, 0xe9a873]);
    const dark = fbm(x * 1.5 + 4, y * 1.5, z * 1.5, 4, 43);
    col = mix(col, 0x4f2415, 0.7 * smooth(0.55, 0.68, dark));
    const ice = Math.abs(lat) / (PI / 2) + (fbm(x * 7, y * 7, z * 7, 3, 47) - 0.5) * 0.12;
    return mix(col, 0xfaf3ee, smooth(0.86, 0.9, ice));
});

export const jupiter = () => sphere(1024, 512, (x, y, z, lon) => {
    let col = banded(x, y, z, 7, 24, 0.06, 0.5, [0x8f5b3a, 0xc48e63, 0xe9d3b0, 0xf6ecd9, 0xd3a273]);
    // the Great Red Spot
    const dl = lon - 4.0;
    const d = (dl / 0.30) * (dl / 0.30) + ((z + 0.38) / 0.10) * ((z + 0.38) / 0.10);
    col = mix(col, 0xf3dcc0, smooth(1.9, 1.2, d) * 0.6);
    return mix(col, 0xb8432b, smooth(1.2, 0.6, d));
});

export const saturn = () => sphere(512, 256, (x, y, z) => banded(x, y, z, 71, 18, 0.03, 0.25,
    [0xb89b63, 0xe3cf9a, 0xf1e2b8, 0xd6bb7f]));

export const uranus = () => sphere(256, 128, (x, y, z) => banded(x, y, z, 81, 10, 0.02, 0.08,
    [0x8fd8dc, 0xa9e8ea, 0xc4f2f2]));

export const neptune = () => sphere(512, 256, (x, y, z) => {
    const col = banded(x, y, z, 91, 14, 0.05, 0.3, [0x1c36a0, 0x2b55cf, 0x4a7ff0, 0x2a4cc0]);
    const wisp = fbm(x * 3, y * 3, z * 22, 5, 93);
    return mix(col, 0xdfeaff, 0.75 * smooth(0.66, 0.76, wisp));
});

/** A strip across Saturn's rings, left = inner edge, right = outer edge. */
export function ring() {
    const w = 512, h = 4, px = new Int32Array(w * h);
    for (let i = 0; i < w; i++) {
        const r = i / (w - 1);
        let dens = 0.45 + 0.55 * n3(r * 38, 0.5, 0.5, 5);
        dens *= smooth(0, 0.04, r) * smooth(1, 0.96, r);
        dens *= lerp(0.4, 1, smooth(0.12, 0.2, r));
        dens *= 1 - 0.92 * smooth(0.035, 0.01, Math.abs(r - 0.66)); // the big gap
        const col = ramp(n3(r * 11, 2.5, 0.5, 6), [0xa8946c, 0xd9c69a, 0xefe2bf]);
        const argb = ((235 * clamp01(dens)) | 0) << 24 | (col & 0xffffff);
        for (let j = 0; j < h; j++) {
            px[j * w + i] = argb;
        }
    }
    return { w, h, px };
}

/** Soft white blob. With halo = true it stays solid up to 0.6 of the radius (a planet hides that part). */
export function glow(power, halo) {
    const n = 128, px = new Int32Array(n * n);
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const dx = (i + 0.5) / n * 2 - 1, dy = (j + 0.5) / n * 2 - 1;
            const d = Math.sqrt(dx * dx + dy * dy);
            const a = halo
                ? (d < 0.6 ? 1 : Math.pow(clamp01(1 - (d - 0.6) / 0.4), power))
                : Math.pow(1 - clamp01(d), power);
            px[j * n + i] = ((255 * a) | 0) << 24 | 0xffffff;
        }
    }
    return { w: n, h: n, px };
}

/** The faint coloured clouds of deep space. The stars are separate dots, see app.js. */
export function sky() {
    const small = toCanvas(sphere(512, 256, (x, y, z) => {
        const n = fbm(x * 1.5, y * 1.5, z * 1.5, 5, 51);
        const m = fbm(x * 2.5 + 7, y * 2.5, z * 2.5, 4, 57);
        const neb = smooth(0.5, 0.8, n);
        const milky = Math.exp(-(y * y) / 0.05) * smooth(0.35, 0.7, fbm(x * 4, y * 4, z * 4, 4, 59));
        const r = neb * (0.05 + 0.22 * m) + milky * 0.10;
        const g = neb * 0.05 + milky * 0.09;
        const b = neb * (0.22 - 0.12 * m) + milky * 0.13 + 0.012;
        return 0xff000000 | ((255 * clamp01(r)) | 0) << 16 | ((255 * clamp01(g)) | 0) << 8 | ((255 * clamp01(b)) | 0);
    }));
    return small;
}

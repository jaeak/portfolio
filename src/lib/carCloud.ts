import {
    AddEquation,
    BufferAttribute,
    BufferGeometry,
    Color,
    CustomBlending,
    DoubleSide,
    Group,
    Matrix4,
    Mesh,
    OneFactor,
    PerspectiveCamera,
    Points,
    Ray,
    Scene,
    ShaderMaterial,
    Sphere,
    Vector2,
    Vector3,
    Vector4,
    WebGLRenderer,
} from "three"

/**
 * BRZ point cloud
 * The car is drawn the way the old wave-field hero drew its terrain: rows of
 * evenly spaced dots cut from the real model's surface (scripts/bake-brz.mjs),
 * in the same silver, depth sizing and fog. A simplified copy of the body writes
 * depth only, hiding the far side. No lines anywhere, only dots. Like the old
 * hero, the cursor lifts a soft hill and a click sends a ring outward, here across
 * the car's surface. Everything that moves is a function of each point's
 * resting position in the vertex shader, so points never leave the car.
 */

// 1: dots take the car's own paint and part colours (baked per dot); 0: the old silver
const TINT = 1
const CORE = "/models/brz-core.bin"
const DETAIL = "/models/brz-detail.bin"
const DOT: [number, number, number] = [0xc9 / 255, 0xd6 / 255, 0xea / 255] // the old hero's silver

// Per class, in bake order: body, trim, detail, glass, interior, tire, rim, brake.
const CLASS_BRIGHT = [1.05, 0.5, 1.25, 0.42, 0.38, 0.42, 1.0, 0.5]
const CLASS_SIZE = [1, 0.92, 0.88, 0.8, 0.8, 0.95, 0.88, 0.8]

const REST_YAW = 0.93 // front three-quarter, nose toward the text
const REST_PITCH = 0.24
const PITCH_MIN = -0.17
const PITCH_MAX = 0.61
const IDLE_SPEED = 0.11 // rad/s
const IDLE_AFTER = 0.8 // s after letting go before the idle turn resumes
const ZOOM_MAX = 2.8
const ZOOM_HOME_AFTER = 12 // s idle before zoom eases back out
const RING_LIFE = 5 // s
const GESTURE_GAP = 220 // ms of wheel silence that ends a scroll gesture

type Section = { name: string; offset: number; length: number; type: string }
type Header = { extent: number; half: number[]; groundY: number; total: number; tierA: number; sections: Section[] }

const TYPES = { Int8Array, Uint8Array, Int16Array, Uint16Array, Uint32Array } as const

function parse(buf: ArrayBuffer) {
    const dv = new DataView(buf)
    if (dv.getUint32(0, true) !== 0x435a5242) throw new Error("not a BRZC file") // "BRZC"
    const len = dv.getUint32(4, true)
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)))
    const base = 8 + len
    const get = (name: string) => {
        const s = (header.sections as Section[]).find(x => x.name === name)!
        const T = TYPES[s.type as keyof typeof TYPES]
        return new T(buf, base + s.offset, s.length)
    }
    return { header, get }
}

// Premultiplied additive: colour and alpha both add, so dots sit cleanly on the CSS glow.
const ADD = {
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneFactor,
} as const

/* ---------- shaders ---------- */

const POINT_VERT = /* glsl */ `
uniform float uExtent;
uniform float uTime;
uniform float uPixel;
uniform float uReveal;
uniform float uMotion;
uniform float uFocus;
uniform float uZoom;
uniform vec3 uRayO;
uniform vec3 uRayD;
uniform float uPull;
uniform vec3 uLight;
uniform vec4 uRings[4];
uniform float uBright[8];
uniform float uSize[8];
uniform vec3 uColor;
uniform float uTint;
attribute vec2 nrm;
attribute vec2 meta;
attribute vec3 col;
varying float vI;
varying float vSize;
varying vec3 vCol;

vec3 octDecode(vec2 e) {
    vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    float t = max(-n.z, 0.0);
    n.x += n.x >= 0.0 ? -t : t;
    n.y += n.y >= 0.0 ? -t : t;
    return normalize(n);
}

uint pcg(uint v) {
    uint s = v * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}

void main() {
    int cls = int(meta.x + 0.5);
    float ao = meta.y / 255.0;
    uint h1 = pcg(uint(gl_VertexID));
    uint h2 = pcg(h1);
    float r1 = float(h1) / 4294967295.0;
    float r2 = float(h2) / 4294967295.0;

    vec3 n = octDecode(nrm);
    vec3 rest = position * uExtent;
    vec3 p = rest;

    // intro: each dot settles onto the surface from just outside it
    float t = clamp(uReveal * 1.7 - r1 * 0.7, 0.0, 1.0);
    t = 1.0 - pow(1.0 - t, 3.0);
    p += n * (1.0 - t) * (0.18 + 0.3 * r2);

    // a slow swell rolling along the car, like the old hero's sea
    p += n * sin(rest.x * 2.4 - uTime * 0.7) * 0.004 * uMotion;

    // cursor hill: distance to the pointer ray, lift along the normal and lean toward it
    vec3 w = p - uRayO;
    vec3 c = uRayO + uRayD * dot(w, uRayD);
    vec3 toRay = c - p;
    float f = uPull * exp(-dot(toRay, toRay) / 0.09);
    vec3 tang = toRay - n * dot(toRay, n);
    p += n * f * 0.09 + tang * f * 0.14;

    // click rings travel outward over the body and die away
    float ring = 0.0;
    for (int i = 0; i < 4; i++) {
        float age = uTime - uRings[i].w;
        if (age < 0.0 || age > ${RING_LIFE.toFixed(1)}) continue;
        float d = distance(rest, uRings[i].xyz) - age * 1.5;
        ring += exp(-d * d / 0.02) * exp(-age * 0.8);
    }
    p += n * ring * 0.07 * uMotion;

    vec4 world = modelMatrix * vec4(p, 1.0);
    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;

    // shade the side we are looking at
    vec3 nw = normalize(mat3(modelMatrix) * n);
    vec3 view = normalize(cameraPosition - world.xyz);
    float facing = dot(nw, view);
    nw *= sign(facing + 1e-4);
    float diff = dot(nw, uLight) * 0.5 + 0.5;
    diff *= diff;
    float fill = max(dot(nw, normalize(vec3(0.75, 0.15, 0.65))), 0.0) * 0.3;
    vec3 hv = normalize(uLight + view);
    float spec = pow(max(dot(nw, hv), 0.0), 40.0);
    float rim = pow(1.0 - abs(facing), 4.0);
    // colour version: softer contact shadow, so the paint reads as one even surface
    float occl = mix(mix(0.2, 0.55, uTint), 1.0, ao * ao);
    float shade = (0.12 + 0.88 * diff + fill) * occl + spec * 0.6 * occl + rim * 0.2;

    // the old hero's depth cue: nearer dots bigger, and alpha 0.12 + 0.85 * fog
    float near = uFocus / -mv.z;
    float depth = clamp((-mv.z - uFocus) / 2.2, -1.0, 1.0);
    float fog = clamp(0.72 - 0.5 * depth, 0.0, 1.0);
    float alpha = 0.12 + 0.85 * fog;

    // no per-dot jitter: every dot at a given depth matches, so rows read as smooth lines
    float size = uPixel * uSize[cls] * pow(near, 1.6) * pow(uZoom, 0.55) * (1.0 + f * 0.4 + ring * 0.5);
    // silver: brightness by part; colour: the baked colour already says how bright a part is
    float base = mix(uBright[cls], 1.0, uTint);
    float bright = (base * (0.5 + 0.5 * shade) + f * 0.2 + ring * 0.5) * alpha;
    // keep energy steady when a dot falls below 1px
    float px = max(size, 1.0);
    bright *= min(1.0, size * size);

    vI = clamp(bright * t, 0.0, 1.0);
    vSize = px;
    vCol = mix(uColor, col, uTint);
    gl_PointSize = px;
}
`

// Small round dots with a soft, antialiased edge.
const POINT_FRAG = /* glsl */ `
varying float vI;
varying float vSize;
varying vec3 vCol;
void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = vI * (1.0 - smoothstep(1.0 - 1.6 / vSize, 1.0, r));
    if (a <= 0.0) discard;
    gl_FragColor = vec4(vCol * a, a);
}
`

const OCC_VERT = /* glsl */ `
uniform float uExtent;
uniform float uInset;
void main() {
    // push back along the view ray: same spot on screen, just behind the dots
    vec4 mv = modelViewMatrix * vec4(position * uExtent, 1.0);
    mv.xyz *= 1.0 + uInset / length(mv.xyz);
    gl_Position = projectionMatrix * mv;
}
`

/* ---------- mount ---------- */

/**
 * Where the car sits on wide screens (its centre and the share of the width it spans), and
 * `full` to force every dot at full resolution even where the device looks like a phone
 * (used when rendering the link-preview banner headlessly).
 */
export type Framing = { centreX?: number; centreY?: number; widthShare?: number; full?: boolean }

export function mount(host: HTMLElement, { centreX = 0.72, centreY = 0.54, widthShare = 0.5, full = false }: Framing = {}): () => void {
    // dev only: ?motion previews the full-motion path on a reduced-motion machine
    const forceMotion = import.meta.env.DEV && new URLSearchParams(location.search).has("motion")
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches && !forceMotion
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    const light = !full && (!fine || Math.min(screen.width, screen.height) < 700 || !!conn?.saveData)
    const surface = (host.closest("section") as HTMLElement | null) ?? host

    const canvas = document.createElement("canvas")
    canvas.setAttribute("aria-hidden", "true")
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 0.6s ease"
    host.prepend(canvas)

    let renderer: WebGLRenderer
    try {
        renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, stencil: false, powerPreference: "default" })
    } catch {
        canvas.remove()
        return () => {}
    }
    renderer.setClearColor(0x000000, 0)
    let dpr = Math.min(devicePixelRatio, light ? 1.5 : 2)

    const scene = new Scene()
    const camera = new PerspectiveCamera(26, 1, 0.1, 60)
    const pivot = new Group() // pitch
    const car = new Group() // yaw
    pivot.add(car)
    scene.add(pivot)

    const lightDir = new Vector3(-0.45, 0.8, 0.55).normalize()
    const ray = new Ray()
    const inv = new Matrix4()
    const ndc = new Vector2(0.4, 0)
    const ndcTarget = new Vector2(0.4, 0)
    const rings = [0, 1, 2, 3].map(() => new Vector4(0, 0, 0, -1e4))
    let nextRing = 0

    const pointUniforms = {
        uExtent: { value: 1 },
        uTime: { value: 0 },
        uPixel: { value: 1.8 },
        uReveal: { value: reduced ? 1 : 0 },
        uMotion: { value: reduced ? 0 : 1 },
        uFocus: { value: 8 },
        uZoom: { value: 1 },
        uRayO: { value: new Vector3(0, 0, 50) },
        uRayD: { value: new Vector3(0, 0, -1) },
        uPull: { value: 0 },
        uLight: { value: lightDir },
        uRings: { value: rings },
        uBright: { value: CLASS_BRIGHT },
        uSize: { value: CLASS_SIZE },
        uColor: { value: new Color(...DOT) },
        uTint: { value: TINT },
    }
    const occUniforms = {
        uExtent: { value: 1 },
        uInset: { value: 0.014 },
    }

    let points: Points | null = null
    let occluder: Mesh | null = null
    let header: Header | null = null
    let pointGeo: BufferGeometry | null = null
    let hitPos: Float32Array | null = null // occluder triangles in model units, for click hits
    let hitIdx: ArrayLike<number> | null = null
    const abort = new AbortController()

    /* ---------- state ---------- */

    let yaw = REST_YAW
    let pitch = REST_PITCH
    let vYaw = 0
    let vPitch = 0
    let zoom = 1
    let zoomTarget = 1
    let dragging = false
    let dragId = -1
    let downX = 0
    let downY = 0
    let downT = 0
    let lastX = 0
    let lastY = 0
    let lastMoveT = 0
    let lastInput = -1e9
    let idle = 0
    let pull = 0
    let pullTarget = 0
    let reveal = reduced ? 1 : 0
    const touches = new Map<number, { x: number; y: number }>()
    let pinch: { dist: number; zoom: number } | null = null
    let lastWheel = 0
    let wheelOwner: "page" | "car" | null = null

    let W = 0
    let H = 0
    let FH = 0
    let lowLimit = 0 // lowest screen y (canvas px) the car may reach when zoomed
    let baseDist = 10
    let offX = 0
    let offY = 0
    let visible = true
    let raf = 0
    let last = 0
    let dirty = true
    let ready = false
    // frame-time watchdog
    let ftSum = 0
    let ftN = 0
    let slow = 0
    let tier = 0

    /* ---------- camera ---------- */

    function layout() {
        const r = host.getBoundingClientRect()
        W = Math.max(1, Math.round(r.width))
        H = Math.max(1, Math.round(r.height))
        // The canvas hangs below the hero (room for a zoomed-in car); the car is framed in
        // the hero itself, FH tall, and the rest of the canvas is just headroom below it.
        FH = Math.max(1, Math.min(H, Math.round(surface.getBoundingClientRect().bottom - r.top)))
        renderer.setPixelRatio(dpr)
        renderer.setSize(W, H, false)
        const aspect = W / FH
        camera.aspect = aspect
        const tan = Math.tan((camera.fov * Math.PI) / 360)
        const wide = aspect > 1.15
        // how much of the frame the car's footprint takes
        const span = 4.5
        const byWidth = span / (2 * tan * aspect * (wide ? widthShare : 0.92))
        if (wide) {
            // the car stands ~2.6 units tall on screen at most (turned, tilted); keep that inside 90%
            baseDist = Math.max(byWidth, 2.6 / (2 * tan * 0.9))
            // to the right of the text; zoomed in, the canvas bottom is the limit
            offX = -W * (centreX - 0.5)
            offY = -FH * (centreY - 0.5)
            lowLimit = H - 6
        } else {
            // phones: the car sits in the open band between the nav bar and the name, and
            // zoomed in it may not come down over the name
            const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 58
            const title = surface.querySelector("h1")?.getBoundingClientRect()
            const bandTop = navH + 6
            const bandBottom = title ? title.top - r.top - 14 : FH * 0.45
            const band = Math.max(80, bandBottom - bandTop)
            baseDist = Math.max(byWidth, (2.4 * FH) / (2 * tan * 0.9 * band))
            offX = 0
            offY = FH / 2 - (bandTop + bandBottom) / 2
            lowLimit = bandBottom
        }
        // CSS pixels → device pixels, a touch larger on small screens
        pointUniforms.uPixel.value = (wide ? 1.4 : 1.35) * dpr * Math.min(1.2, Math.max(0.9, W / 1500))
        placeCamera()
    }

    // Zooming moves the camera in and slides the car toward the middle of the frame
    // (sideways only on phones, where it stays in its band above the name).
    function placeCamera() {
        const k = (zoom - 1) / (ZOOM_MAX - 1)
        const centre = 1 - Math.min(1, k * 1.4)
        const centreY = offX === 0 ? 1 : centre
        const dist = baseDist / zoom
        camera.position.set(0, 0, dist)
        camera.lookAt(0, 0, 0)
        camera.setViewOffset(W, FH, offX * centre, offY * centreY, W, H)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        pointUniforms.uFocus.value = dist
        pointUniforms.uZoom.value = zoom
        dirty = true
    }

    // Zoomed in, the car may hang below the hero, but only as far as the canvas goes (which
    // stops just above the next section's heading), and on phones only down to the name.
    // If the car (turned however it is) would reach past that, zoom out just enough.
    // Measured on ~1.5k points of the car's own surface (every 20th occluder vertex): a
    // bounding box would stop the zoom early, its corners stick out past the bumpers.
    const corner = new Vector3()
    function lowestPoint() {
        if (!hitPos) return 0
        let low = -Infinity
        for (let i = 0; i < hitPos.length; i += 60) {
            corner.set(hitPos[i], hitPos[i + 1], hitPos[i + 2]).applyMatrix4(car.matrixWorld).project(camera)
            low = Math.max(low, ((1 - corner.y) / 2) * H)
        }
        return low
    }
    function keepAboveNextSection() {
        const limit = lowLimit
        if (lowestPoint() <= limit) return
        let lo = 1, hi = zoom
        for (let i = 0; i < 12; i++) {
            zoom = (lo + hi) / 2
            placeCamera()
            if (lowestPoint() <= limit) lo = zoom
            else hi = zoom
        }
        zoom = lo
        zoomTarget = Math.min(zoomTarget, zoom)
        placeCamera()
    }

    /* ---------- loading ---------- */

    async function load() {
        // same request as the <link rel="preload"> in index.html, so it reuses that download
        const res = await fetch(CORE, { signal: abort.signal, credentials: "same-origin" })
        if (!res.ok) throw new Error(`core ${res.status}`)
        const { header: h, get } = parse(await res.arrayBuffer())
        header = h
        const ext = h.extent

        // occluder: depth only
        const og = new BufferGeometry()
        const occPos = get("occPos") as Int16Array
        const occIndex = get("occIndex")
        og.setAttribute("position", new BufferAttribute(occPos, 3, true))
        og.setAttribute("normal", new BufferAttribute(get("occNrm"), 3, true))
        og.setIndex(new BufferAttribute(occIndex, 1))
        og.boundingSphere = new Sphere(new Vector3(), 2.6)
        occUniforms.uExtent.value = ext
        occluder = new Mesh(
            og,
            new ShaderMaterial({
                vertexShader: OCC_VERT,
                fragmentShader: "void main(){}",
                uniforms: occUniforms,
                colorWrite: false,
                side: DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: 1,
                polygonOffsetUnits: 2,
            }),
        )
        occluder.renderOrder = 0
        occluder.frustumCulled = false
        hitPos = Float32Array.from(occPos, v => (v / 32767) * ext)
        hitIdx = occIndex

        // points: allocate the full set, fill tier A now, the rest when it arrives
        const total = light ? h.tierA : h.total
        const pos = new Int16Array(total * 3)
        const nrm = new Int8Array(total * 2)
        const meta = new Uint8Array(total * 2)
        const col = new Uint8Array(total * 3)
        pos.set(get("pos") as Int16Array)
        nrm.set(get("nrm") as Int8Array)
        meta.set(get("meta") as Uint8Array)
        col.set(get("col") as Uint8Array)
        const pg = new BufferGeometry()
        pg.setAttribute("position", new BufferAttribute(pos, 3, true))
        pg.setAttribute("nrm", new BufferAttribute(nrm, 2, true))
        pg.setAttribute("meta", new BufferAttribute(meta, 2, false))
        pg.setAttribute("col", new BufferAttribute(col, 3, true))
        pg.boundingSphere = new Sphere(new Vector3(), 2.6)
        pg.setDrawRange(0, h.tierA)
        pointGeo = pg
        pointUniforms.uExtent.value = ext
        points = new Points(pg, new ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: pointUniforms, ...ADD }))
        points.renderOrder = 1
        points.frustumCulled = false

        car.add(occluder, points)
        ready = true
        dirty = true
        surface.classList.add("has-car")
        requestAnimationFrame(() => (canvas.style.opacity = "1"))
        kick()

        if (!light) {
            const more = await fetch(DETAIL, { signal: abort.signal, priority: "low" } as RequestInit)
            if (!more.ok) return
            const d = parse(await more.arrayBuffer())
            const a = h.tierA
            pos.set(d.get("pos") as Int16Array, a * 3)
            nrm.set(d.get("nrm") as Int8Array, a * 2)
            meta.set(d.get("meta") as Uint8Array, a * 2)
            col.set(d.get("col") as Uint8Array, a * 3)
            for (const name of ["position", "nrm", "meta", "col"]) pg.getAttribute(name).needsUpdate = true
            if (tier < 2) pg.setDrawRange(0, total)
            dirty = true
            kick()
        }
    }

    /* ---------- picking ---------- */

    // Pointer → ray in the car's own space.
    function localRay(x: number, y: number) {
        car.updateMatrixWorld(true)
        ray.origin.setFromMatrixPosition(camera.matrixWorld)
        ray.direction.set(x, y, 0.5).unproject(camera).sub(ray.origin).normalize()
        inv.copy(car.matrixWorld).invert()
        ray.applyMatrix4(inv)
        ray.direction.normalize()
        return ray
    }

    // Nearest hit on the occluder surface (Möller–Trumbore over ~59k triangles, once per click).
    function pick(x: number, y: number): Vector3 | null {
        if (!hitPos || !hitIdx) return null
        const { origin: o, direction: d } = localRay(x, y)
        const P = hitPos, I = hitIdx
        let best = Infinity
        for (let t = 0; t < I.length; t += 3) {
            const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3
            const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2]
            const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2]
            const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x
            const det = e1x * px + e1y * py + e1z * pz
            if (Math.abs(det) < 1e-9) continue
            const id = 1 / det
            const sx = o.x - P[a], sy = o.y - P[a + 1], sz = o.z - P[a + 2]
            const u = (sx * px + sy * py + sz * pz) * id
            if (u < 0 || u > 1) continue
            const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
            const v = (d.x * qx + d.y * qy + d.z * qz) * id
            if (v < 0 || u + v > 1) continue
            const dist = (e2x * qx + e2y * qy + e2z * qz) * id
            if (dist > 0 && dist < best) best = dist
        }
        return best < Infinity ? o.clone().addScaledVector(d, best) : null
    }

    /* ---------- input ---------- */

    const skip = (t: EventTarget | null) => t instanceof Element && !!t.closest("a,button,input,textarea,select,label,h1,h2,p,li")
    const toNdc = (cx: number, cy: number, r: DOMRect) => [((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1] as const
    const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(1, z))
    const pinchDist = () => {
        const [a, b] = [...touches.values()]
        return Math.hypot(a.x - b.x, a.y - b.y) || 1
    }

    // A touch that starts on the car belongs to the car: cancelling the touchstart keeps the
    // page from scrolling, so the same drag can turn and tilt. Anywhere else, the page scrolls.
    let touchOnCar = false
    function onTouchStart(e: TouchEvent) {
        if (!ready || skip(e.target)) return
        if (e.touches.length === 1) {
            const t = e.touches[0]
            const [x, y] = toNdc(t.clientX, t.clientY, host.getBoundingClientRect())
            touchOnCar = !!pick(x, y)
        }
        if (touchOnCar && e.cancelable) e.preventDefault()
    }
    function onTouchEnd(e: TouchEvent) {
        if (e.touches.length === 0) touchOnCar = false
    }

    function onDown(e: PointerEvent) {
        if (!ready || skip(e.target)) return
        if (e.pointerType === "touch") {
            touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
            if (touches.size === 2) {
                // second finger: switch from turning to pinching
                pinch = { dist: pinchDist(), zoom: zoomTarget }
                dragging = false
                surface.classList.remove("is-dragging")
                return
            }
        }
        if (dragging || e.button !== 0) return
        dragging = true
        dragId = e.pointerId
        downX = lastX = e.clientX
        downY = lastY = e.clientY
        downT = lastMoveT = performance.now()
        vYaw = 0
        vPitch = 0
        lastInput = performance.now()
        surface.classList.add("is-dragging")
        try {
            surface.setPointerCapture(e.pointerId)
        } catch {
            /* not capturable */
        }
        kick()
    }

    function onMove(e: PointerEvent) {
        const r = host.getBoundingClientRect()
        if (e.pointerType === "mouse") {
            const [x, y] = toNdc(e.clientX, e.clientY, r)
            ndcTarget.set(x, y)
            const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
            pullTarget = inside && !reduced ? 1 : 0
            if (inside) kick()
        }
        if (touches.has(e.pointerId)) {
            touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
            if (pinch && touches.size === 2) {
                zoomTarget = clampZoom(pinch.zoom * (pinchDist() / pinch.dist))
                lastInput = performance.now()
                kick()
                return
            }
        }
        if (!dragging || e.pointerId !== dragId) return
        const now = performance.now()
        const dt = Math.max(1, now - lastMoveT) / 1000
        const dx = e.clientX - lastX
        const dy = e.clientY - lastY
        lastX = e.clientX
        lastY = e.clientY
        lastMoveT = now
        lastInput = now
        // closer in, the same drag turns the car less
        const k = 2.5 / Math.max(600, W) / Math.sqrt(zoom)
        const dYaw = dx * k * Math.PI
        // touch tilts too when the finger started on the car; elsewhere vertical swipes scroll
        const dPitch = e.pointerType === "touch" && !touchOnCar ? 0 : dy * k * Math.PI * 0.7
        yaw += dYaw
        pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, pitch + dPitch))
        vYaw = vYaw * 0.6 + (dYaw / dt) * 0.4
        vPitch = vPitch * 0.6 + (dPitch / dt) * 0.4
        dirty = true
        kick()
    }

    function onUp(e: PointerEvent) {
        touches.delete(e.pointerId)
        if (touches.size < 2) pinch = null
        if (!dragging || e.pointerId !== dragId) return
        dragging = false
        surface.classList.remove("is-dragging")
        const now = performance.now()
        // a click rather than a drag: send a ring out from where it landed
        if (e.type === "pointerup" && !reduced && Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && now - downT < 450) {
            const [x, y] = toNdc(e.clientX, e.clientY, host.getBoundingClientRect())
            const hit = pick(x, y)
            if (hit) {
                rings[nextRing].set(hit.x, hit.y, hit.z, now / 1000)
                nextRing = (nextRing + 1) % rings.length
            }
        }
        if (now - lastMoveT > 80 || reduced) {
            vYaw = 0
            vPitch = 0
        }
        lastInput = now
        kick()
    }

    // Is the pointer over the car itself (not just the hero)? A ray against the occluder,
    // ~59k triangles, so it is only run on wheel events and at most every 100ms.
    let overCar = false
    let overCheckedAt = -1e9
    function pointerOverCar(cx: number, cy: number) {
        const now = performance.now()
        if (now - overCheckedAt < 100) return overCar
        overCheckedAt = now
        const r = host.getBoundingClientRect()
        const inside = cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom
        const [x, y] = toNdc(cx, cy, r)
        overCar = inside && !!pick(x, y)
        return overCar
    }

    // Over the car, the wheel zooms (in and out) and the page stays put; anywhere else it
    // scrolls the page as usual. Like the sideways rows, it never traps the page: a scroll
    // that started off the car keeps scrolling the page until the wheel pauses.
    function onWheel(e: WheelEvent) {
        if (!ready || skip(e.target)) return
        const now = performance.now()
        if (now - lastWheel > GESTURE_GAP) wheelOwner = null
        lastWheel = now
        const trackpadPinch = e.ctrlKey
        if (wheelOwner === null) wheelOwner = trackpadPinch || pointerOverCar(e.clientX, e.clientY) ? "car" : "page"
        if (wheelOwner === "page") return
        e.preventDefault()
        const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
        zoomTarget = clampZoom(zoomTarget * Math.exp(-dy * (trackpadPinch ? 0.01 : 0.0016)))
        lastInput = now
        kick()
    }

    function onDouble(e: MouseEvent) {
        if (!ready || skip(e.target)) return
        zoomTarget = 1
        lastInput = performance.now()
        kick()
    }

    function onLeave() {
        pullTarget = 0
    }

    /* ---------- frame ---------- */

    function frame(now: number) {
        raf = 0
        if (!visible) return
        // phones: ~30fps is plenty and saves battery (as the old hero did)
        if (!fine && last && now - last < 30) {
            raf = requestAnimationFrame(frame)
            return
        }
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
        last = now
        let active = dragging || !!pinch

        if (ready) {
            // intro
            if (reveal < 1) {
                reveal = Math.min(1, reveal + dt / 1.4)
                active = true
            }

            const since = (now - lastInput) / 1000
            // inertia, then idle turn
            if (!dragging) {
                if (Math.abs(vYaw) > 0.002 || Math.abs(vPitch) > 0.002) {
                    yaw += vYaw * dt
                    pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, pitch + vPitch * dt))
                    const decay = Math.exp(-dt * 2.6)
                    vYaw *= decay
                    vPitch *= decay
                    active = true
                }
                if (!reduced) {
                    const want = since > IDLE_AFTER ? 1 : 0
                    idle += (want - idle) * (1 - Math.exp(-dt * 2.2))
                    yaw += IDLE_SPEED * idle * dt
                    pitch += (REST_PITCH - pitch) * (1 - Math.exp(-dt * 0.4)) * idle
                    active = true
                }
            }

            // zoom: ease toward the target, and drift home after a long idle
            if (!reduced && since > ZOOM_HOME_AFTER && zoomTarget > 1) zoomTarget = Math.max(1, zoomTarget + (1 - zoomTarget) * (1 - Math.exp(-dt * 0.35)))
            if (Math.abs(zoom - zoomTarget) > 0.0005) {
                zoom = reduced ? zoomTarget : zoom + (zoomTarget - zoom) * (1 - Math.exp(-dt * 8))
                placeCamera()
                active = true
            }

            // cursor hill
            ndc.lerp(ndcTarget, 1 - Math.exp(-dt * 7))
            const pt = dragging ? pullTarget * 0.35 : pullTarget
            pull += (pt - pull) * (1 - Math.exp(-dt * (pt > pull ? 3 : 1.8)))
            if (pull > 0.002 || pt > 0) active = true

            car.rotation.y = yaw
            pivot.rotation.x = pitch
            pivot.updateMatrixWorld(true)
            if (zoom > 1.0001) keepAboveNextSection()

            if (pull > 0.002) {
                const r = localRay(ndc.x, ndc.y)
                pointUniforms.uRayO.value.copy(r.origin)
                pointUniforms.uRayD.value.copy(r.direction)
            }
            const t = now / 1000
            if (rings.some(g => t - g.w < RING_LIFE)) active = true
            pointUniforms.uPull.value = pull
            pointUniforms.uReveal.value = reveal
            pointUniforms.uTime.value = t
        }

        if (active || dirty) {
            renderer.render(scene, camera)
            dirty = false
            watchdog(dt)
        }
        if (active && !reduced) raf = requestAnimationFrame(frame)
        else last = 0
    }

    // If frames run long, step down once: lower resolution, then fewer points.
    function watchdog(dt: number) {
        if (!ready || reveal < 1) return
        ftSum += dt
        ftN++
        if (ftN < 90) return
        const avg = ftSum / ftN
        ftSum = 0
        ftN = 0
        if (avg > 1 / (fine ? 42 : 24)) slow++
        else slow = 0
        if (slow < 2) return
        slow = 0
        if (tier === 0 && dpr > 1.25) {
            dpr = Math.max(1, dpr * 0.75)
            tier = 1
            layout()
        } else if (tier <= 1 && header && pointGeo) {
            pointGeo.setDrawRange(0, header.tierA)
            tier = 2
        }
    }

    function kick() {
        if (!raf && visible) raf = requestAnimationFrame(frame)
    }

    /* ---------- lifecycle ---------- */

    const ro = new ResizeObserver(() => {
        layout()
        kick()
    })
    ro.observe(host)
    const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting && !document.hidden
        if (visible) kick()
    })
    io.observe(host)
    const onVis = () => {
        visible = !document.hidden
        if (visible) kick()
    }
    const onLost = (e: Event) => {
        e.preventDefault()
        visible = false
    }

    surface.addEventListener("pointerdown", onDown)
    surface.addEventListener("touchstart", onTouchStart, { passive: false })
    surface.addEventListener("touchend", onTouchEnd)
    surface.addEventListener("touchcancel", onTouchEnd)
    surface.addEventListener("wheel", onWheel, { passive: false })
    surface.addEventListener("dblclick", onDouble)
    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    document.documentElement.addEventListener("pointerleave", onLeave)
    document.addEventListener("visibilitychange", onVis)
    canvas.addEventListener("webglcontextlost", onLost)

    if (import.meta.env.DEV) {
        ;(window as unknown as Record<string, unknown>).__car = {
            snap: () => {
                renderer.render(scene, camera)
                return canvas.toDataURL("image/png")
            },
            pointUniforms,
            occUniforms,
            // ms per frame, GPU-synced with a 1px readback
            bench: (n = 60) => {
                const gl = renderer.getContext()
                const px = new Uint8Array(4)
                renderer.render(scene, camera)
                gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
                const t = performance.now()
                for (let i = 0; i < n; i++) {
                    pointUniforms.uTime.value += 0.016
                    renderer.render(scene, camera)
                    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
                }
                return +((performance.now() - t) / n).toFixed(2)
            },
            info: () => ({ dpr, drawn: pointGeo?.drawRange.count, total: header?.total, tier, zoom, yaw, pitch }),
            set: (y: number, p: number, z = zoom) => {
                yaw = y
                pitch = p
                zoom = zoomTarget = clampZoom(z)
                lastInput = performance.now() + 1e6
                vYaw = vPitch = 0
                car.rotation.y = yaw
                pivot.rotation.x = pitch
                pivot.updateMatrixWorld(true)
                placeCamera()
                kick()
            },
            // apply the zoom limit now (frames are throttled in a hidden tab)
            cap: () => {
                if (zoom > 1.0001) keepAboveNextSection()
                return { zoom: +zoom.toFixed(2), lowest: Math.round(lowestPoint()), canvasH: H }
            },
            occ: (on: boolean) => {
                if (occluder) occluder.visible = on
                dirty = true
                kick()
            },
            ring: (x: number, y: number) => {
                const hit = pick(x, y)
                if (hit) rings[0].set(hit.x, hit.y, hit.z, performance.now() / 1000)
                return hit?.toArray()
            },
        }
    }

    layout()
    document.fonts?.ready.then(() => {
        layout()
        kick()
    })
    load().catch(err => {
        if (abort.signal.aborted) return
        console.warn("[car-cloud]", err)
    })

    return () => {
        abort.abort()
        cancelAnimationFrame(raf)
        ro.disconnect()
        io.disconnect()
        surface.removeEventListener("pointerdown", onDown)
        surface.removeEventListener("touchstart", onTouchStart)
        surface.removeEventListener("touchend", onTouchEnd)
        surface.removeEventListener("touchcancel", onTouchEnd)
        surface.removeEventListener("wheel", onWheel)
        surface.removeEventListener("dblclick", onDouble)
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onUp)
        document.documentElement.removeEventListener("pointerleave", onLeave)
        document.removeEventListener("visibilitychange", onVis)
        canvas.removeEventListener("webglcontextlost", onLost)
        surface.classList.remove("has-car", "is-dragging")
        points?.geometry.dispose()
        ;(points?.material as ShaderMaterial | undefined)?.dispose()
        occluder?.geometry.dispose()
        ;(occluder?.material as ShaderMaterial | undefined)?.dispose()
        renderer.dispose()
        canvas.remove()
    }
}

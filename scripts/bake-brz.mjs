/**
 * Bake the BRZ point cloud.
 *
 *   node scripts/bake-brz.mjs [path/to/subaru_brz_zd8.glb]
 *
 * Reads the real model and writes two small binaries the hero loads at runtime:
 *   public/models/brz-core.bin    header + occluder mesh + first tier of points
 *   public/models/brz-detail.bin  second tier of points (desktop only)
 *
 * Steps
 *   1. Parse the GLB, drop SketchUp edge lines and the decal plane, rotate to Y-up,
 *      centre and scale so the car is 4 units long.
 *   2. Like the old wave hero's grid, lay the surface out in rows of evenly spaced
 *      dots. Rows run side to side and follow the car's side profile: across the
 *      splitter and grille, over the hood, roof and boot, down the rear bumper.
 *      Even rows are tier 1, odd and half rows tier 2, so phones get every other row.
 *   4. Ray-trace a hemisphere above each point against the full-detail mesh:
 *      points that can't be seen from anywhere are dropped, and the open fraction
 *      is kept as baked ambient occlusion for shading.
 *   5. Simplify the opaque parts into a light occluder mesh (hides the far side
 *      of the car).
 */
import fs from "node:fs"
import path from "node:path"
import * as THREE from "three"
import { MeshBVH } from "three-mesh-bvh"
import { MeshoptSimplifier } from "meshoptimizer"

const SRC = process.argv[2] ?? "assets/models/subaru_brz_zd8.glb"
const OUT = "public/models"

/* ---------- tuning ---------- */

const LENGTH = 4 // car length in scene units
const ROW_GAP = 0.034 // distance between rows, measured along the profile (~5px on screen)
const DOT_GAP = 0.0145 // distance between dots along a row (~2px): tight dots, clear gaps between rows
const CELL = 0.01 // side-profile grid for the row field
const RAYS = 24 // visibility rays per hemisphere
const OCCLUDER_TRIS = 30_000 // hidden mesh that blocks the far side; never seen, only needs the shape
const SEED = 20221

// Shader classes. Keep in sync with CarCloud.tsx.
const C = { BODY: 0, TRIM: 1, DETAIL: 2, GLASS: 3, INTERIOR: 4, TIRE: 5, RIM: 6, BRAKE: 7 }

// material -> [class, sampling density, in occluder, blocks rays, dot colour, outer shell]
// Density >= 1.8 adds half rows (finer detail); below 0.45 keeps every other row.
// Colours are what the dot shows in the colour version (the silver version ignores them).
// Shell parts are spaced as one surface, so seams between panels and trim don't show.
const TIRE = "#2a2c30"
const BODY = "#5f93ff"
const MATERIALS = {
    WR_Blue_Pearl: [C.BODY, 1.0, true, true, BODY, true],
    BlackTrims: [C.TRIM, 1.1, true, true, "#45484c", true],
    Black1: [C.TRIM, 0.9, true, true, "#45484c", true],
    BlackChrome: [C.TRIM, 1.2, true, true, "#4d5056", true],
    WindowsTrims: [C.TRIM, 1.3, true, true, "#45484c", true],
    Default_Material: [C.TRIM, 1.3, true, true, "#4d5056", true],
    Mirrors: [C.TRIM, 1.2, true, true, TIRE, true],
    BlackGrille1: [C.TRIM, 1.6, true, true, "#3c3f44", true],
    BlackGrille2: [C.TRIM, 1.4, true, true, "#3c3f44", true],
    ChromeTrims: [C.DETAIL, 2.0, false, true, "#e6ebf2", false],
    DRLs: [C.DETAIL, 3.0, false, true, "#f2f6ff", false],
    SubaruLogo: [C.DETAIL, 2.6, false, true, "#e6ebf2", false],
    OrangeSide: [C.DETAIL, 1.8, false, true, "#f2f6ff", false],
    Reflectors: [C.DETAIL, 1.8, false, true, "#e02a2a", false],
    Red1: [C.DETAIL, 1.6, false, true, "#ff2a2a", false],
    RedMain: [C.DETAIL, 1.8, false, true, "#d81e1e", false],
    DarkRed: [C.DETAIL, 1.8, false, true, "#9a1414", false],
    RedGlass: [C.DETAIL, 1.6, false, false, "#ff3b3b", false],
    HeadLightsGlass: [C.GLASS, 1.3, false, false, "#545a62", false],
    BrakeLightsGlass: [C.GLASS, 0.9, false, false, "#4a1010", false],
    Exhausts: [C.DETAIL, 1.5, true, true, "#c0c6d0", false],
    Windows: [C.GLASS, 0.2, false, false, "#43505a", false],
    Interior: [C.INTERIOR, 0.3, true, true, "#2a2c2f", false],
    Tires: [C.TIRE, 0.95, true, true, TIRE, false],
    Rims1: [C.RIM, 2.0, false, true, "#383b41", false],
    Rims2: [C.RIM, 2.4, false, true, "#3f4248", false],
    BrakeRotors1: [C.BRAKE, 0.7, true, true, "#45484c", false],
    BrakeRotors2: [C.BRAKE, 0.5, true, true, "#45484c", false],
    Calipers: [C.DETAIL, 2.0, true, true, "#f2b46a", false],
    // Not sampled, but it closes the car from below.
    UnderCarrier: [C.TRIM, 0, true, true, "#45484c", true],
}

// Per-piece overrides, matched on each connected piece of a material by where it sits
// (centre c and size sz, car units: X along the car with the nose at -X, Y up, Z across).
const big = sz => Math.max(...sz)
const PIECES = [
    // Badges and the SUBARU / BRZ lettering: removed, so the paint underneath shows.
    {
        why: "badge",
        drop: true,
        test: (n, c, sz) =>
            n !== "WR_Blue_Pearl" && !n.startsWith("Red") && big(sz) < 0.13 && Math.abs(c[2]) < 0.35 &&
            ((c[0] > 1.85 && c[1] > -0.03 && c[1] < 0.26) || (c[0] < -1.9 && c[1] > -0.12 && c[1] < 0)),
    },
    // Subaru badge in the wheel centres: part of the wheel.
    { why: "wheel cap", test: n => n === "SubaruLogo", set: { cls: C.RIM, hex: "#3f4248" } },
    // Shark-fin antenna and its base.
    { why: "antenna", test: (n, c, sz) => big(sz) < 0.3 && Math.abs(c[0] - 0.71) < 0.08 && c[1] > 0.5 && Math.abs(c[2]) < 0.05, set: { cls: C.TIRE, hex: TIRE } },
    // Mirror caps and stalks.
    { why: "mirror", test: (n, c, sz) => big(sz) < 0.3 && Math.abs(c[2]) > 0.78 && c[1] > 0.15 && c[0] > -0.4 && c[0] < -0.05, set: { cls: C.TRIM, hex: TIRE } },
    // Chrome edge on one door handle only: paint, like the other side.
    { why: "door handle", test: (n, c, sz) => n === "ChromeTrims" && big(sz) < 0.08 && Math.abs(c[2]) > 0.75 && c[0] > 0.3 && c[0] < 0.7 && c[1] > 0 && c[1] < 0.15, set: { cls: C.BODY, hex: BODY, density: 1.0 } },
    // The thin black strip across the front of the hood: treat as paint.
    { why: "hood strip", test: (n, c, sz) => n === "Black1" && sz[2] > 0.9 && sz[1] < 0.03 && c[0] < -1.6 && c[1] > -0.02, set: { cls: C.BODY, hex: BODY, density: 1.0 } },
    // Inside the tail lamps: dark, like the tyres.
    {
        why: "tail lamp inside",
        test: (n, c) => (n === "ChromeTrims" || n === "DRLs" || n === "BlackTrims") && c[0] > 1.6 && Math.abs(c[2]) > 0.35 && Math.abs(c[2]) < 0.72 && c[1] > 0.05 && c[1] < 0.25,
        set: { cls: C.TIRE, hex: TIRE },
    },
]

/* ---------- utils ---------- */

let seed = SEED
const rand = () => {
    // mulberry32
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const hexRGB = hex => [1, 3, 5].map(o => parseInt(hex.slice(o, o + 2), 16))
const log = (...a) => console.log(`[${((performance.now() - T0) / 1000).toFixed(1)}s]`, ...a)
const T0 = performance.now()

/* ---------- 1. parse ---------- */

const file = fs.readFileSync(SRC)
const jsonLen = file.readUInt32LE(12)
const gltf = JSON.parse(file.subarray(20, 20 + jsonLen).toString())
const bin = file.subarray(20 + jsonLen + 8)

function accessor(i) {
    const a = gltf.accessors[i]
    const bv = gltf.bufferViews[a.bufferView]
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]
    const off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const bytes = bin.subarray(off, off + a.count * n * 4)
    const copy = new Uint8Array(bytes) // aligned copy
    return a.componentType === 5126 ? new Float32Array(copy.buffer) : new Uint32Array(copy.buffer)
}

// Source is Z-up, front of the car at y = 0. Map (x, y, z) -> (y, z, x):
// X runs along the car (front at -X), Y is up, Z across. det = +1, so no mirroring.
const parts = []
for (const mesh of gltf.meshes) {
    for (const p of mesh.primitives) {
        if ((p.mode ?? 4) !== 4) continue // SketchUp edge lines
        const name = (gltf.materials[p.material].name ?? "").replace("2022_Subaru_BRZ_", "")
        const spec = MATERIALS[name]
        if (!spec) {
            log("skip material", name)
            continue
        }
        const src = accessor(p.attributes.POSITION)
        const srcN = accessor(p.attributes.NORMAL)
        const P = new Float32Array(src.length)
        const N = new Float32Array(src.length)
        for (let i = 0; i < src.length; i += 3) {
            P[i] = src[i + 1]
            P[i + 1] = src[i + 2]
            P[i + 2] = src[i]
            N[i] = srcN[i + 1]
            N[i + 1] = srcN[i + 2]
            N[i + 2] = srcN[i]
        }
        const [cls, density, occlude, blocks, hex, shell] = spec
        let rgb = hexRGB(hex)
        // BRZ_DEBUG=1: every part its own colour, to find which part a dot came from
        if (process.env.BRZ_DEBUG === "1") {
            const h = (parts.length * 0.61803) % 1
            const f = (n, k = (n + h * 6) % 6) => 255 * (1 - Math.max(0, Math.min(1, Math.min(k, 4 - k))))
            rgb = [f(5), f(3), f(1)].map(Math.round)
            log(`debug colour part ${parts.length} ${name}: rgb(${rgb.join(",")})`)
        }
        parts.push({ name, cls, density, occlude, blocks, shell, rgb, P, N, I: accessor(p.indices) })
    }
}

// Normalise: centre the bounding box, car length = LENGTH.
const lo = [Infinity, Infinity, Infinity]
const hi = [-Infinity, -Infinity, -Infinity]
for (const { P } of parts)
    for (let i = 0; i < P.length; i += 3)
        for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], P[i + k])
            hi[k] = Math.max(hi[k], P[i + k])
        }
const mid = lo.map((v, k) => (v + hi[k]) / 2)
const scale = LENGTH / (hi[0] - lo[0])
for (const { P } of parts) for (let i = 0; i < P.length; i++) P[i] = (P[i] - mid[i % 3]) * scale
const half = hi.map((v, k) => ((v - lo[k]) / 2) * scale)
const groundY = -half[1]
const extent = Math.max(...half) * 1.0005 // quantisation range
log("bounds (units)", half.map(v => (v * 2).toFixed(3)).join(" x "), "parts", parts.length)

/* ---------- 1b. per-piece overrides ---------- */

// Split every material into its connected pieces and apply PIECES: drop badges, recolour
// mirrors, antenna and so on. Each override becomes its own part sharing the vertices.
{
    const out = []
    const counts = {}
    for (const part of parts) {
        const { P, I } = part
        const key = v => `${Math.round(P[v * 3] * 1e4)},${Math.round(P[v * 3 + 1] * 1e4)},${Math.round(P[v * 3 + 2] * 1e4)}`
        const ids = new Map()
        const vid = new Int32Array(P.length / 3)
        for (let v = 0; v < vid.length; v++) {
            const k = key(v)
            let x = ids.get(k)
            if (x === undefined) ids.set(k, (x = ids.size))
            vid[v] = x
        }
        const parent = Int32Array.from({ length: ids.size }, (_, i) => i)
        const find = a => {
            while (parent[a] !== a) a = parent[a] = parent[parent[a]]
            return a
        }
        for (let t = 0; t < I.length; t += 3) {
            const a = find(vid[I[t]])
            parent[find(vid[I[t + 1]])] = a
            parent[find(vid[I[t + 2]])] = a
        }
        const box = new Map()
        for (let t = 0; t < I.length; t += 3) {
            const r = find(vid[I[t]])
            let b = box.get(r)
            if (!b) box.set(r, (b = { lo: [9, 9, 9], hi: [-9, -9, -9] }))
            for (let q = 0; q < 3; q++)
                for (let k = 0; k < 3; k++) {
                    const v = P[I[t + q] * 3 + k]
                    if (v < b.lo[k]) b.lo[k] = v
                    if (v > b.hi[k]) b.hi[k] = v
                }
        }
        const ruleOf = new Map()
        for (const [r, b] of box) {
            const c = b.lo.map((v, k) => (v + b.hi[k]) / 2), sz = b.lo.map((v, k) => b.hi[k] - v)
            const rule = PIECES.findIndex(x => x.test(part.name, c, sz))
            ruleOf.set(r, rule)
        }
        const split = new Map() // rule index -> triangle indices
        for (let t = 0; t < I.length; t += 3) {
            const rule = ruleOf.get(find(vid[I[t]]))
            let l = split.get(rule)
            if (!l) split.set(rule, (l = []))
            l.push(I[t], I[t + 1], I[t + 2])
        }
        for (const [rule, tri] of split) {
            const R = PIECES[rule]
            if (R) counts[R.why] = (counts[R.why] ?? 0) + tri.length / 3
            if (R?.drop) continue
            const piece = { ...part, I: Uint32Array.from(tri) }
            if (R?.set) {
                piece.name = `${part.name}/${R.why}`
                if (R.set.cls !== undefined) piece.cls = R.set.cls
                if (R.set.density !== undefined) piece.density = R.set.density
                if (R.set.hex) piece.rgb = hexRGB(R.set.hex)
                if (R.set.cls === C.BODY) piece.shell = true
            }
            out.push(piece)
        }
    }
    parts.length = 0
    parts.push(...out)
    log("piece overrides (triangles):", Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", "))
}

// The beltline: trim along the bottom of the side windows reads as a black line down each
// side, and the cabin's door tops sit right behind it. The trim becomes paint (spaced with
// the body), the door tops go.
{
    const TRIMS = new Set(["BlackChrome", "Black1", "BlackTrims", "WindowsTrims", "Default_Material"])
    const out = []
    let belt = 0, dropped = 0
    for (const part of parts) {
        const isTrim = TRIMS.has(part.name), isCabin = part.name === "Interior"
        if (!isTrim && !isCabin) {
            out.push(part)
            continue
        }
        const { P, I } = part
        const keep = [], move = []
        for (let t = 0; t < I.length; t += 3) {
            let x = 0, y = 0, z = 0
            for (let q = 0; q < 3; q++) {
                x += P[I[t + q] * 3] / 3
                y += P[I[t + q] * 3 + 1] / 3
                z += Math.abs(P[I[t + q] * 3 + 2]) / 3
            }
            const inBelt = y > 0.12 && y < 0.26 && z > 0.55 && x > -0.9 && x < 1.45
            // a trim seam along one edge of the hood, on one side only
            const hoodEdge = y > 0.08 && y < 0.2 && z > 0.6 && z < 0.75 && x > -1.5 && x < -0.8
            // stray trim on the body sides between the wheels (the left side has seams the
            // right doesn't), the top of the sills, and across the rear bumper centre
            const sideBody = z > 0.74 && y > -0.27 && y < 0.12 && x > -0.45 && x < 1.0
            const sill = z > 0.74 && y > -0.4 && y <= -0.27 && x > -0.7 && x < 0.6
            const rearCentre = x > 1.85 && z < 0.3 && y > -0.04 && y < 0.04
            const rearQuarter = x > 1.35 && x < 1.65 && z > 0.72 && y > -0.08 && y < 0.15
            const roofEdge = y > 0.52 && z > 0.44 && z < 0.56 && x > -0.2 && x < 0.2
            // the headliner, only ever seen as dark dots under the roof
            const headliner = y > 0.45
            if ((inBelt || hoodEdge || sideBody || sill || rearCentre || rearQuarter || roofEdge) && isTrim) move.push(I[t], I[t + 1], I[t + 2])
            else if ((inBelt || headliner) && isCabin) dropped++
            else keep.push(I[t], I[t + 1], I[t + 2])
        }
        if (keep.length) out.push({ ...part, I: Uint32Array.from(keep) })
        if (move.length) {
            belt += move.length / 3
            out.push({ ...part, name: `${part.name}/belt`, I: Uint32Array.from(move), cls: C.BODY, rgb: hexRGB(BODY), density: 1, shell: true })
        }
    }
    parts.length = 0
    parts.push(...out)
    log(`stray trim: ${belt} triangles to paint, ${dropped} cabin triangles dropped`)
}

/* ---------- 2a. row field over the side profile ---------- */

// Flat slices ring the nose and tail. Instead, rows are level lines of a smooth field
// over the side profile (x, y), extruded across the width. Along the top outline the
// field is the distance travelled from the front splitter, up the grille, over the
// hood, roof and boot, down to the rear bumper; inside, it is filled in by relaxing
// Laplace's equation with the underside left free. So rows cross the hood and roof
// side to side, stay horizontal down the grille and bumpers, and stand upright on the
// doors.
const GX0 = -half[0] - 4 * CELL
const GY0 = -half[1] - 4 * CELL
const GW = Math.ceil((2 * half[0]) / CELL) + 9
const GH = Math.ceil((2 * half[1]) / CELL) + 9
const gi = (i, j) => j * GW + i
const mask = new Uint8Array(GW * GH)
{
    const mark = (x, y) => {
        const i = Math.floor((x - GX0) / CELL), j = Math.floor((y - GY0) / CELL)
        if (i >= 0 && j >= 0 && i < GW && j < GH) mask[gi(i, j)] = 1
    }
    for (const { P, I } of parts) {
        for (let t = 0; t < I.length; t += 3) {
            const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3
            const ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1]
            // edges (catches triangles seen edge-on from the side)
            for (const [x0, y0, x1, y1] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) {
                const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL * 0.5)) + 1
                for (let k = 0; k <= n; k++) mark(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)
            }
            // interior
            const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if (Math.abs(det) < 1e-12) continue
            const i0 = Math.floor((Math.min(ax, bx, cx) - GX0) / CELL), i1 = Math.floor((Math.max(ax, bx, cx) - GX0) / CELL)
            const j0 = Math.floor((Math.min(ay, by, cy) - GY0) / CELL), j1 = Math.floor((Math.max(ay, by, cy) - GY0) / CELL)
            for (let j = j0; j <= j1; j++)
                for (let i = i0; i <= i1; i++) {
                    const x = GX0 + (i + 0.5) * CELL, y = GY0 + (j + 0.5) * CELL
                    const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det
                    const l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det
                    if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) mask[gi(i, j)] = 1
                }
        }
    }
    // fill holes: anything the outside can't reach is inside
    const out = new Uint8Array(GW * GH)
    const stack = [0]
    out[0] = 1
    while (stack.length) {
        const c = stack.pop()
        const i = c % GW, j = (c - i) / GW
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ni = i + di, nj = j + dj
            if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue
            const n = gi(ni, nj)
            if (out[n] || mask[n]) continue
            out[n] = 1
            stack.push(n)
        }
    }
    for (let c = 0; c < mask.length; c++) if (!out[c]) mask[c] = 1
}

// Trace the outline (Moore neighbourhood), y up, counter-clockwise neighbour order.
const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
const inMask = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && mask[gi(i, j)] === 1
const outline = []
{
    let si = -1, sj = -1
    for (let j = GH - 1; j >= 0 && si < 0; j--)
        for (let i = 0; i < GW; i++)
            if (mask[gi(i, j)]) {
                si = i
                sj = j
                break
            }
    let ci = si, cj = sj, bi = si, bj = sj + 1
    do {
        outline.push([ci, cj])
        const d0 = D8.findIndex(([di, dj]) => di === bi - ci && dj === bj - cj)
        let moved = false
        for (let k = 1; k <= 8; k++) {
            const d = (d0 + k) % 8
            const ni = ci + D8[d][0], nj = cj + D8[d][1]
            if (inMask(ni, nj)) {
                const p = D8[(d + 7) % 8]
                bi = ci + p[0]
                bj = cj + p[1]
                ci = ni
                cj = nj
                moved = true
                break
            }
        }
        if (!moved) break
    } while ((ci !== si || cj !== sj) && outline.length < GW * GH)
}
// Smooth the traced outline, then walk it from the front-bottom corner over the top
// to the rear-bottom corner.
const ON = outline.length
const ox = new Float64Array(ON), oy = new Float64Array(ON)
for (let k = 0; k < ON; k++) {
    let sx = 0, sy = 0
    for (let w = -4; w <= 4; w++) {
        const [i, j] = outline[(k + w + ON) % ON]
        sx += GX0 + (i + 0.5) * CELL
        sy += GY0 + (j + 0.5) * CELL
    }
    ox[k] = sx / 9
    oy[k] = sy / 9
}
const lowestNear = pred => {
    let best = -1
    for (let k = 0; k < ON; k++) if (pred(ox[k]) && (best < 0 || oy[k] < oy[best])) best = k
    return best
}
const kFront = lowestNear(x => x < -half[0] + 0.12)
const kRear = lowestNear(x => x > half[0] - 0.12)
let kTop = 0
for (let k = 0; k < ON; k++) if (oy[k] > oy[kTop]) kTop = k
// go the way round that passes over the roof
const passes = (a, b, c, step) => {
    for (let k = a; k !== b; k = (k + step + ON) % ON) if (k === c) return true
    return false
}
const walkDir = passes(kFront, kRear, kTop, 1) ? 1 : -1
const field = new Float64Array(GW * GH)
const fixed = new Uint8Array(GW * GH)
let profileLength = 0
{
    const sum = new Float64Array(GW * GH), cnt = new Float64Array(GW * GH)
    let s = 0
    for (let k = kFront; ; k = (k + walkDir + ON) % ON) {
        const prev = (k - walkDir + ON) % ON
        if (k !== kFront) s += Math.hypot(ox[k] - ox[prev], oy[k] - oy[prev])
        const c = gi(outline[k][0], outline[k][1])
        sum[c] += s
        cnt[c]++
        if (k === kRear) break
    }
    profileLength = s
    for (let c = 0; c < field.length; c++)
        if (cnt[c]) {
            field[c] = sum[c] / cnt[c]
            fixed[c] = 1
        }
}
// Relax (SOR). Outside cells are left out of the average, which leaves the underside free.
{
    for (let j = 0; j < GH; j++)
        for (let i = 0; i < GW; i++) {
            const c = gi(i, j)
            if (mask[c] && !fixed[c]) field[c] = ((GX0 + (i + 0.5) * CELL + half[0]) / (2 * half[0])) * profileLength
        }
    let it = 0
    for (; it < 6000; it++) {
        let change = 0
        for (let j = 1; j < GH - 1; j++)
            for (let i = 1; i < GW - 1; i++) {
                const c = gi(i, j)
                if (!mask[c] || fixed[c]) continue
                let sum = 0, n = 0
                if (mask[c - 1]) (sum += field[c - 1]), n++
                if (mask[c + 1]) (sum += field[c + 1]), n++
                if (mask[c - GW]) (sum += field[c - GW]), n++
                if (mask[c + GW]) (sum += field[c + GW]), n++
                if (!n) continue
                const next = field[c] + 1.9 * (sum / n - field[c])
                change = Math.max(change, Math.abs(next - field[c]))
                field[c] = next
            }
        if (change < 1e-7) break
    }
    log(`row field relaxed in ${it} sweeps`)
    // spill a few cells past the outline so vertices on the edge always find a value
    for (let pass = 0; pass < 4; pass++) {
        const add = []
        for (let j = 1; j < GH - 1; j++)
            for (let i = 1; i < GW - 1; i++) {
                const c = gi(i, j)
                if (mask[c]) continue
                let sum = 0, n = 0
                for (const nb of [c - 1, c + 1, c - GW, c + GW])
                    if (mask[nb]) {
                        sum += field[nb]
                        n++
                    }
                if (n) add.push([c, sum / n])
            }
        for (const [c, v] of add) {
            field[c] = v
            mask[c] = 2
        }
    }
}
const rowField = (x, y) => {
    const fx = (x - GX0) / CELL - 0.5, fy = (y - GY0) / CELL - 0.5
    const i = Math.max(0, Math.min(GW - 2, Math.floor(fx))), j = Math.max(0, Math.min(GH - 2, Math.floor(fy)))
    const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fy - j))
    let acc = 0, w = 0
    for (const [di, dj, wt] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
        const c = gi(i + di, j + dj)
        if (mask[c] && wt > 0) {
            acc += field[c] * wt
            w += wt
        }
    }
    return w > 0 ? acc / w : field[gi(i, j)]
}
log(`row field: ${GW}x${GH} grid, profile ${profileLength.toFixed(2)} units (~${Math.round(profileLength / ROW_GAP)} rows)`)

/* ---------- visibility ---------- */

// Ray-trace a hemisphere above a surface point against the full-detail mesh. Used while
// placing dots, so a point no one can see never takes the slot of one that can be seen.

const blockParts = parts.filter(p => p.blocks)
let vTotal = 0, iTotal = 0
for (const p of blockParts) {
    vTotal += p.P.length / 3
    iTotal += p.I.length
}
const bPos = new Float32Array(vTotal * 3)
const bIdx = new Uint32Array(iTotal)
{
    let vo = 0, io = 0
    for (const p of blockParts) {
        bPos.set(p.P, vo * 3)
        for (let i = 0; i < p.I.length; i++) bIdx[io + i] = p.I[i] + vo
        vo += p.P.length / 3
        io += p.I.length
    }
}
const bGeo = new THREE.BufferGeometry()
bGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3))
bGeo.setIndex(new THREE.BufferAttribute(bIdx, 1))
const bvh = new MeshBVH(bGeo)
log("bvh built over", iTotal / 3, "triangles")

// Cosine-weighted hemisphere directions around +Z (Fibonacci spiral).
const dirs = []
for (let i = 0; i < RAYS; i++) {
    const r = Math.sqrt((i + 0.5) / RAYS)
    const phi = i * 2.399963229728653
    dirs.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - r * r)])
}
const ray = new THREE.Ray()
const EPS = 0.004
const GROUND_REACH = 2.5

function openness(px, py, pz, nx, ny, nz, spin) {
    // tangent frame
    const tx0 = Math.abs(nx) < 0.9 ? 1 : 0, ty0 = tx0 ? 0 : 1
    let tx = ny * 0 - nz * ty0, ty = nz * tx0 - nx * 0, tz = nx * ty0 - ny * tx0
    let l = Math.hypot(tx, ty, tz)
    tx /= l; ty /= l; tz /= l
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx
    const cs = Math.cos(spin), sn = Math.sin(spin)
    let open = 0
    ray.origin.set(px + nx * EPS, py + ny * EPS, pz + nz * EPS)
    for (const [a0, b0, c] of dirs) {
        const a = a0 * cs - b0 * sn, b = a0 * sn + b0 * cs
        const dx = tx * a + bx * b + nx * c
        const dy = ty * a + by * b + ny * c
        const dz = tz * a + bz * b + nz * c
        if (dy < 0 && (groundY - ray.origin.y) / dy < GROUND_REACH) continue
        ray.direction.set(dx, dy, dz)
        if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, 20)) open++
    }
    return open / RAYS
}


/* ---------- 2b. dotted rows ---------- */

// Dots along a row are placed in order of angle around a long axis. The axis sits below the
// car so that angle never wraps (+180 to -180) on a visible surface: a wrap leaves a gap in
// every row at the same height, which reads as a line along the body.
const AXIS_Y = groundY - 0.3
const outP = []
const outN = []
const outC = []
const outRGB = []
const outT = []
const outAO = []
let flipped = 0, hiddenTried = 0

// Cut every part into row segments, all rows in one table so neighbouring parts share rows.
const rows = new Map() // row index -> [{ a, b, part }]
for (const part of parts) {
    if (part.density <= 0) continue
    const { P, N, I } = part
    part.along = DOT_GAP / Math.min(1.3, Math.sqrt(part.density))
    // fine parts get half rows, glass and cabin every other row
    const step = part.density >= 1.8 ? 0.5 : part.density < 0.45 ? 2 : 1
    const S = new Float32Array(P.length / 3)
    for (let v = 0; v < S.length; v++) S[v] = rowField(P[v * 3], P[v * 3 + 1])
    for (let t = 0; t < I.length; t += 3) {
        const v = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3]
        const h = [S[I[t]], S[I[t + 1]], S[I[t + 2]]]
        const m0 = Math.ceil((Math.min(...h) / ROW_GAP - 0.5) / step)
        const m1 = Math.floor((Math.max(...h) / ROW_GAP - 0.5) / step)
        for (let m = m0; m <= m1; m++) {
            const k = m * step // row index; fractional for half rows
            const c = (k + 0.5) * ROW_GAP + 1e-7
            const ends = []
            for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
                if ((h[i] - c) * (h[j] - c) >= 0) continue
                const f = (c - h[i]) / (h[j] - h[i])
                const a = v[i], b = v[j]
                ends.push({
                    p: [0, 1, 2].map(x => P[a + x] + (P[b + x] - P[a + x]) * f),
                    n: [0, 1, 2].map(x => N[a + x] + (N[b + x] - N[a + x]) * f),
                })
            }
            if (ends.length !== 2) continue
            let row = rows.get(k)
            if (!row) rows.set(k, (row = []))
            row.push({ a: ends[0], b: ends[1], part })
        }
    }
}

// The mesh is full of T-junctions and overlapping panels, so a row arrives as loose pieces.
// Sample every piece finely, order the samples around the car's long axis, and keep one
// wherever it is a full dot-gap from the dots already kept. Shell parts (paint and trim)
// are checked against each other, so panel seams and doubled-up panels come out as one
// even surface; other parts only against themselves, so lamps and wheels keep their detail.
let keptBase = 0
const rowTier = k => (Number.isInteger(k) && k % 2 === 0 ? 0 : 1)
for (const [k, segs] of rows) {
    const sp = [], sn = [], spart = [], key = []
    for (const { a, b, part } of segs) {
        const len = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2])
        const n = Math.max(1, Math.ceil(len / (part.along / 6)))
        for (let q = 0; q < n; q++) {
            const f = (q + 0.5) / n
            const x = a.p[0] + (b.p[0] - a.p[0]) * f, y = a.p[1] + (b.p[1] - a.p[1]) * f, z = a.p[2] + (b.p[2] - a.p[2]) * f
            sp.push(x, y, z)
            sn.push(a.n[0] + (b.n[0] - a.n[0]) * f, a.n[1] + (b.n[1] - a.n[1]) * f, a.n[2] + (b.n[2] - a.n[2]) * f)
            spart.push(part)
            key.push(Math.atan2(z, y - AXIS_Y))
        }
    }
    const order = key.map((_, i) => i).sort((i, j) => key[i] - key[j])
    const grids = new Map() // group -> cell -> [dot ids]
    const keptAlong = []
    const CELLSZ = DOT_GAP
    for (const i of order) {
        const part = spart[i]
        const group = part.shell ? "shell" : part
        let grid = grids.get(group)
        if (!grid) grids.set(group, (grid = new Map()))
        const x = sp[i * 3], y = sp[i * 3 + 1], z = sp[i * 3 + 2]
        const cx = Math.floor(x / CELLSZ), cy = Math.floor(y / CELLSZ), cz = Math.floor(z / CELLSZ)
        let ok = true
        for (let dx = -1; dx <= 1 && ok; dx++)
            for (let dy = -1; dy <= 1 && ok; dy++)
                for (let dz = -1; dz <= 1 && ok; dz++) {
                    const list = grid.get(`${cx + dx},${cy + dy},${cz + dz}`)
                    if (!list) continue
                    for (const j of list) {
                        const ex = outP[j * 3] - x, ey = outP[j * 3 + 1] - y, ez = outP[j * 3 + 2] - z
                        const min = ((part.along + keptAlong[j - keptBase]) / 2) * 0.98
                        if (ex * ex + ey * ey + ez * ez < min * min) {
                            ok = false
                            break
                        }
                    }
                }
        if (!ok) continue
        // visible at all? if not, leave the slot for a dot on the visible surface
        let nx = sn[i * 3], ny = sn[i * 3 + 1], nz = sn[i * 3 + 2]
        const nl = Math.hypot(nx, ny, nz) || 1
        nx /= nl
        ny /= nl
        nz /= nl
        const spin = rand() * Math.PI * 2
        let ao = openness(x, y, z, nx, ny, nz, spin)
        if (ao < 0.5) {
            // the normal may face into the car; try the other side
            const back = openness(x, y, z, -nx, -ny, -nz, spin)
            if (back > ao + 0.15) {
                ao = back
                nx = -nx
                ny = -ny
                nz = -nz
                flipped++
            }
        }
        if (ao <= 0) {
            hiddenTried++
            continue
        }
        const id = outC.length
        const cell = `${cx},${cy},${cz}`
        const list = grid.get(cell)
        if (list) list.push(id)
        else grid.set(cell, [id])
        keptAlong[id - keptBase] = part.along
        outP.push(x, y, z)
        outN.push(nx, ny, nz)
        outAO.push(ao)
        outC.push(part.cls)
        outRGB.push(...part.rgb)
        outT.push(rowTier(k))
    }
    keptBase = outC.length
}

const cand = { p: Float32Array.from(outP), n: Float32Array.from(outN), cls: Uint8Array.from(outC), rgb: Uint8Array.from(outRGB) }
const accepted = outC.map((_, i) => i)
const tierOf = outT
log(`${rows.size} rows, ${accepted.length} visible dots (${hiddenTried} hidden candidates skipped, ${flipped} normals flipped)`)

const kept = accepted.map(i => [i, tierOf[i], outAO[i]])
const tierA = kept.filter(k => k[1] === 0)
const tierB = kept.filter(k => k[1] === 1)
log(`tier A ${tierA.length}, tier B ${tierB.length}`)
{
    const byClass = {}
    for (const [i] of kept) byClass[cand.cls[i]] = (byClass[cand.cls[i]] ?? 0) + 1
    log("per class", Object.entries(C).map(([n, c]) => `${n}:${byClass[c] ?? 0}`).join(" "))
}

/* ---------- 5. occluder ---------- */

await MeshoptSimplifier.ready
const occParts = parts.filter(p => p.occlude)
const occPos = []
const occIdx = []
// weld by position across all occluder parts, using only vertices that triangles use
const weld = new Map()
for (const part of occParts) {
    for (const i of part.I) {
        const x = part.P[i * 3], y = part.P[i * 3 + 1], z = part.P[i * 3 + 2]
        const h = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`
        let id = weld.get(h)
        if (id === undefined) {
            id = occPos.length / 3
            weld.set(h, id)
            occPos.push(x, y, z)
        }
        occIdx.push(id)
    }
}
const oPos = new Float32Array(occPos)
const [simpIdx, simpErr] = MeshoptSimplifier.simplify(new Uint32Array(occIdx), oPos, 3, OCCLUDER_TRIS * 3, 0.02, [])
log(`occluder ${occIdx.length / 3} -> ${simpIdx.length / 3} tris, error ${(simpErr * LENGTH * 1000).toFixed(1)} mm-equivalent`)

// compact
const used = new Int32Array(oPos.length / 3).fill(-1)
const cPos = []
const cIdx = new Uint32Array(simpIdx.length)
for (let i = 0; i < simpIdx.length; i++) {
    let v = used[simpIdx[i]]
    if (v < 0) {
        v = used[simpIdx[i]] = cPos.length / 3
        const s = simpIdx[i] * 3
        cPos.push(oPos[s], oPos[s + 1], oPos[s + 2])
    }
    cIdx[i] = v
}
const occV = cPos.length / 3
// SketchUp winding is inconsistent, so orient every face toward the side that can
// actually be seen (same hemisphere test as the points), then average normals.
const cNrm = new Float32Array(occV * 3)
let faceFlips = 0
for (let t = 0; t < cIdx.length; t += 3) {
    const a = cIdx[t] * 3, b = cIdx[t + 1] * 3, c = cIdx[t + 2] * 3
    const ux = cPos[b] - cPos[a], uy = cPos[b + 1] - cPos[a + 1], uz = cPos[b + 2] - cPos[a + 2]
    const vx = cPos[c] - cPos[a], vy = cPos[c + 1] - cPos[a + 1], vz = cPos[c + 2] - cPos[a + 2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz)
    if (l > 0) {
        const mx = (cPos[a] + cPos[b] + cPos[c]) / 3, my = (cPos[a + 1] + cPos[b + 1] + cPos[c + 1]) / 3, mz = (cPos[a + 2] + cPos[b + 2] + cPos[c + 2]) / 3
        const spin = rand() * Math.PI * 2
        const front = openness(mx, my, mz, nx / l, ny / l, nz / l, spin)
        const back = openness(mx, my, mz, -nx / l, -ny / l, -nz / l, spin)
        if (back > front) {
            nx = -nx
            ny = -ny
            nz = -nz
            const s = cIdx[t + 1]
            cIdx[t + 1] = cIdx[t + 2]
            cIdx[t + 2] = s
            faceFlips++
        }
    }
    for (const o of [a, b, c]) {
        cNrm[o] += nx
        cNrm[o + 1] += ny
        cNrm[o + 2] += nz
    }
}

log(`occluder faces re-oriented: ${faceFlips} of ${cIdx.length / 3}`)

/* ---------- write ---------- */

const q16 = v => Math.max(-32767, Math.min(32767, Math.round((v / extent) * 32767)))
const q8 = v => Math.max(-127, Math.min(127, Math.round(v * 127)))
function oct(x, y, z) {
    const l1 = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1
    let u = x / l1, v = y / l1
    if (z < 0) {
        const ou = u
        u = (1 - Math.abs(v)) * (ou >= 0 ? 1 : -1)
        v = (1 - Math.abs(ou)) * (v >= 0 ? 1 : -1)
    }
    return [q8(u), q8(v)]
}

function pointArrays(list) {
    const pos = new Int16Array(list.length * 3)
    const nrm = new Int8Array(list.length * 2)
    const meta = new Uint8Array(list.length * 2)
    const col = new Uint8Array(list.length * 3)
    list.forEach(([i, , ao], k) => {
        for (let c = 0; c < 3; c++) pos[k * 3 + c] = q16(cand.p[i * 3 + c])
        const [u, v] = oct(cand.n[i * 3], cand.n[i * 3 + 1], cand.n[i * 3 + 2])
        nrm[k * 2] = u
        nrm[k * 2 + 1] = v
        meta[k * 2] = cand.cls[i]
        meta[k * 2 + 1] = Math.round(ao * 255)
        for (let c = 0; c < 3; c++) col[k * 3 + c] = cand.rgb[i * 3 + c]
    })
    return [pos, nrm, meta, col]
}

function pack(header, arrays) {
    const chunks = []
    const sections = []
    let off = 0
    for (const [name, arr] of arrays) {
        const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
        sections.push({ name, offset: off, length: arr.length, type: arr.constructor.name })
        chunks.push(bytes)
        off += bytes.byteLength
        const pad = (4 - (off % 4)) % 4
        if (pad) {
            chunks.push(new Uint8Array(pad))
            off += pad
        }
    }
    let json = Buffer.from(JSON.stringify({ ...header, sections }))
    const jpad = (4 - ((json.length + 8) % 4)) % 4
    json = Buffer.concat([json, Buffer.alloc(jpad, 0x20)])
    const head = Buffer.alloc(8)
    head.write("BRZC", 0)
    head.writeUInt32LE(json.length, 4)
    return Buffer.concat([head, json, ...chunks])
}

const [aPos, aNrm, aMeta, aCol] = pointArrays(tierA)
const [bPosQ, bNrmQ, bMeta, bCol] = pointArrays(tierB)
const occIndex = occV < 65536 ? Uint16Array.from(cIdx) : cIdx
const occPosQ = Int16Array.from(cPos, q16)
const occNrmQ = new Int8Array(occV * 3)
for (let v = 0; v < occV; v++) {
    const x = cNrm[v * 3], y = cNrm[v * 3 + 1], z = cNrm[v * 3 + 2]
    const l = Math.hypot(x, y, z) || 1
    occNrmQ[v * 3] = q8(x / l)
    occNrmQ[v * 3 + 1] = q8(y / l)
    occNrmQ[v * 3 + 2] = q8(z / l)
}

fs.mkdirSync(OUT, { recursive: true })
const header = {
    version: 1,
    extent,
    half,
    groundY,
    total: tierA.length + tierB.length,
    tierA: tierA.length,
    classes: C,
    credit: gltf.asset.extras ?? null,
}
const core = pack(header, [
    ["occPos", occPosQ],
    ["occNrm", occNrmQ],
    ["occIndex", occIndex],
    ["pos", aPos],
    ["nrm", aNrm],
    ["meta", aMeta],
    ["col", aCol],
])
const detail = pack({ version: 1, count: tierB.length }, [
    ["pos", bPosQ],
    ["nrm", bNrmQ],
    ["meta", bMeta],
    ["col", bCol],
])
fs.writeFileSync(path.join(OUT, "brz-core.bin"), core)
fs.writeFileSync(path.join(OUT, "brz-detail.bin"), detail)
log(`wrote brz-core.bin ${(core.length / 1e6).toFixed(2)} MB, brz-detail.bin ${(detail.length / 1e6).toFixed(2)} MB`)

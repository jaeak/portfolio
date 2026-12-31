import { useEffect, useRef, useState } from "react"
import { Moon, Sun } from "lucide-react"
import { nightness, sunElevation } from "../lib/sun"

const CW = 6,
    CH = 9 // reveal grid cell (px); the reveal radius is half the banner height
// hidden figure that only exists in the revealed world: right side of the banner, behind the walker
const GHOST = { src: "/sprites/menos.png", cx: 0.78, top: 0.02, height: 0.84 } // fractions of the banner
// a second one standing in the street, placed on the art's own 160 x 63 grid (squares of 12.52 image px, first column starts at -4.17)
const HOLLOW = { src: "/sprites/hollow.png", col: 53, foot: 55, rows: 38 } // left column, row his feet stand on, height (all in squares)
// the Garganta: a rift torn in the sky over the left; the image spans the whole 160 x 63 grid (at 2 px per square), transparent except the rift
const RIFT = "/sprites/garganta.png"
const SQ = 12.52,
    SQ0 = -4.17
// blue "other world" grade: brightness 0..1 -> navy, blue, pale cyan
const SHADES = [
    [6, 14, 40],
    [30, 90, 200],
    [190, 235, 255],
]
const SPEED = 42 // walking speed, px per second
// walkers, left to right. w/h = one frame at source resolution, 12 frames per strip
const CREW = [{ sprite: "kou-winter", w: 163, h: 221 }]
const GAP = 14 // px between walkers
const clock = new Intl.DateTimeFormat("en-US", { timeZone: "America/Vancouver", hour: "numeric", minute: "2-digit" })
// Vancouver right now: local time + how far into night it is (0 day .. 1 night)
const vancouver = (d = new Date()) => ({ time: clock.format(d), night: nightness(sunElevation(d, 49.28, -123.12)) })

type Eye = { w: number; h: number; cols: number; rows: number; world: HTMLCanvasElement; mask: HTMLCanvasElement; heat: Float32Array }

// Street banner: broken-90s-TV look (smear, rolling band, static), a walker crossing in the snow, a blue hidden world follows the cursor, tint follows Vancouver's sky
export default function PhotoBanner({ children }: { children?: React.ReactNode }) {
    const fig = useRef<HTMLElement>(null)
    const walkers = useRef<(HTMLSpanElement | null)[]>([])
    const snow = useRef<HTMLCanvasElement>(null)
    const img = useRef<HTMLImageElement>(null)
    const canvas = useRef<HTMLCanvasElement>(null)
    const eye = useRef<Eye | null>(null)
    const araf = useRef(0)
    const ghost = useRef<HTMLImageElement | null>(null)
    const hollow = useRef<HTMLImageElement | null>(null)
    const rift = useRef<HTMLImageElement | null>(null)
    const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const [now, setNow] = useState(vancouver)

    useEffect(() => {
        ghost.current = new Image()
        ghost.current.src = GHOST.src
        hollow.current = new Image()
        hollow.current.src = HOLLOW.src
        rift.current = new Image()
        rift.current.src = RIFT
    }, [])

    // the photo follows Vancouver's sky: darker and bluer after sunset
    useEffect(() => {
        const id = setInterval(() => setNow(vancouver()), 60000)
        return () => clearInterval(id)
    }, [])

    // one loop drives the walker (+ a twin one banner-width behind, so whatever slides off the right is already sliding in on the left) and the snow
    useEffect(() => {
        const f = fig.current!
        const c = snow.current!
        const ctx = c.getContext("2d")!
        let raf = 0
        const t0 = performance.now()
        let last = t0
        // soft round flake, drawn once and stamped at different sizes
        const dot = document.createElement("canvas")
        dot.width = dot.height = 32
        const dctx = dot.getContext("2d")!
        const grad = dctx.createRadialGradient(16, 16, 0, 16, 16, 16)
        grad.addColorStop(0, "rgba(255,255,255,1)")
        grad.addColorStop(0.4, "rgba(255,255,255,0.6)")
        grad.addColorStop(1, "rgba(255,255,255,0)")
        dctx.fillStyle = grad
        dctx.fillRect(0, 0, 32, 32)
        type Flake = { x: number; y: number; r: number; phase: number; a: number }
        let flakes: Flake[] = []
        const flake = (W: number, H: number, y = Math.random() * H): Flake => {
            const r = 0.6 + Math.random() ** 2 * 2.2 // mostly small, a few big near ones
            return { x: Math.random() * W, y, r, phase: Math.random() * Math.PI * 2, a: 0.35 + (r / 2.8) * 0.5 }
        }
        function step(now: number) {
            const W = f.clientWidth,
                H = f.clientHeight
            const dt = Math.min(0.05, (now - last) / 1000)
            last = now
            const lead = still ? W * 0.3 : ((now - t0) / 1000) * SPEED
            // each walker wraps on its own; its twin sits one banner-width behind
            let off = 0
            for (let i = 0; i < CREW.length; i++) {
                const a = walkers.current[i * 2],
                    b = walkers.current[i * 2 + 1]
                if (!a || !b) continue
                const x = (lead + off) % W
                a.style.transform = `translateX(${Math.round(x)}px)` // whole pixels, so the pixel art doesn't shimmer
                b.style.transform = `translateX(${Math.round(x - W)}px)`
                off += a.offsetWidth + GAP
            }
            const dpr = devicePixelRatio || 1
            if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
                c.width = Math.round(W * dpr)
                c.height = Math.round(H * dpr)
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
                flakes = Array.from({ length: Math.max(24, Math.round((W * H) / 7000)) }, () => flake(W, H))
            }
            ctx.clearRect(0, 0, W, H)
            const t = now / 1000
            for (const p of flakes) {
                // bigger (nearer) flakes fall faster; all sway a little and drift with a light breeze
                p.y += (12 + p.r * 14) * dt
                p.x += (Math.sin(t * 0.7 + p.phase) * 6 + 5) * dt
                if (p.y > H + 4) Object.assign(p, flake(W, H, -4))
                if (p.x > W + 4) p.x = -4
                ctx.globalAlpha = p.a
                ctx.drawImage(dot, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4)
            }
            if (!still) raf = requestAnimationFrame(step)
        }
        raf = requestAnimationFrame(step)
        return () => cancelAnimationFrame(raf)
    }, [still])

    function local(e: React.PointerEvent) {
        const b = fig.current!.getBoundingClientRect()
        return { x: e.clientX - b.left, y: e.clientY - b.top }
    }

    // build the hidden world once per banner size: the photo framed like the css (cover, 50% 86%, scale 1.04) plus the figure, graded blue
    function grid() {
        const f = fig.current!,
            im = img.current!,
            c = canvas.current!
        const w = f.clientWidth,
            h = f.clientHeight
        if (eye.current?.w === w && eye.current.h === h) return eye.current
        const gh = ghost.current,
            ho = hollow.current,
            rf = rift.current
        if (!im.naturalWidth || !gh?.complete || !gh.naturalWidth || !ho?.complete || !ho.naturalWidth || !rf?.complete || !rf.naturalWidth) return null
        const dpr = devicePixelRatio || 1
        const W = Math.round(w * dpr),
            H = Math.round(h * dpr)
        c.width = W
        c.height = H
        const world = document.createElement("canvas")
        world.width = W
        world.height = H
        const wctx = world.getContext("2d", { willReadFrequently: true })!
        wctx.imageSmoothingEnabled = false // pixel art stays square
        wctx.scale(dpr, dpr)
        const s = Math.max(w / im.naturalWidth, h / im.naturalHeight)
        const dw = im.naturalWidth * s,
            dh = im.naturalHeight * s
        wctx.translate(w / 2, h / 2)
        wctx.scale(1.04, 1.04)
        const ix = (w - dw) * 0.5 - w / 2,
            iy = (h - dh) * 0.86 - h / 2
        wctx.drawImage(im, ix, iy, dw, dh)
        wctx.drawImage(rf, ix + SQ0 * s, iy, 160 * SQ * s, 63 * SQ * s)
        // the hollow, square for square on the street's grid; a soft shadow under his feet so he stands on it
        const q = SQ * s,
            hh = HOLLOW.rows * q,
            hw = (hh * ho.naturalWidth) / ho.naturalHeight,
            hx = ix + (SQ0 + HOLLOW.col * SQ) * s,
            hy = iy + HOLLOW.foot * q - hh
        const sh = wctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        sh.addColorStop(0, "rgba(0,0,0,0.55)")
        sh.addColorStop(1, "rgba(0,0,0,0)")
        wctx.save()
        wctx.translate(hx + hw / 2, hy + hh)
        wctx.scale(hw / 1.6, q * 2)
        wctx.fillStyle = sh
        wctx.fillRect(-1, -1, 2, 2)
        wctx.restore()
        wctx.drawImage(ho, hx, hy, hw, hh)
        wctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        const gs = (h * GHOST.height) / gh.naturalHeight
        wctx.drawImage(gh, w * GHOST.cx - (gh.naturalWidth * gs) / 2, h * GHOST.top, gh.naturalWidth * gs, gh.naturalHeight * gs)
        const d = wctx.getImageData(0, 0, W, H)
        const px = d.data
        // stretch the 5th-95th percentile of brightness to full range, then map it onto the blue shades; red stays red (the eyes)
        const lum = new Float32Array(W * H)
        for (let i = 0; i < lum.length; i++) lum[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3
        const sorted = lum.slice().sort()
        const lo = sorted[Math.floor(sorted.length * 0.05)],
            hi = Math.max(lo + 1, sorted[Math.floor(sorted.length * 0.95)])
        for (let i = 0; i < lum.length; i++) {
            const j = i * 4
            if (px[j] > 120 && px[j] > px[j + 2] + 60) continue
            const v = Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo)))
            const t = v * v * (3 - 2 * v) * 2,
                k = Math.min(1, Math.floor(t)),
                u = t - k
            for (let ch = 0; ch < 3; ch++) px[j + ch] = SHADES[k][ch] + (SHADES[k + 1][ch] - SHADES[k][ch]) * u
        }
        wctx.putImageData(d, 0, 0)
        const cols = Math.ceil(w / CW),
            rows = Math.ceil(h / CH)
        const mask = document.createElement("canvas")
        mask.width = cols
        mask.height = rows
        eye.current = { w, h, cols, rows, world, mask, heat: new Float32Array(cols * rows) }
        return eye.current
    }

    // soft mask from the heat grid, scaled up smooth, then the world drawn only where the mask is; loop stops once everything has cooled
    function draw() {
        const g = eye.current!,
            c = canvas.current!,
            ctx = c.getContext("2d")!
        const mctx = g.mask.getContext("2d")!
        const m = mctx.createImageData(g.cols, g.rows)
        let live = false
        for (let i = 0; i < g.heat.length; i++) {
            const t = g.heat[i]
            if (t < 0.02) continue
            live = true
            g.heat[i] = t * 0.95
            m.data[i * 4 + 3] = Math.min(1, t * 1.5) * 255
        }
        mctx.putImageData(m, 0, 0)
        ctx.globalCompositeOperation = "copy"
        ctx.imageSmoothingEnabled = true
        ctx.drawImage(g.mask, 0, 0, c.width, c.height)
        ctx.globalCompositeOperation = "source-in"
        ctx.drawImage(g.world, 0, 0)
        ctx.globalCompositeOperation = "source-over"
        araf.current = live ? requestAnimationFrame(draw) : 0
    }

    function reveal(x: number, y: number) {
        const g = grid()
        if (!g) return
        const R = g.h / 2
        const c0 = Math.max(0, Math.floor((x - R) / CW)),
            c1 = Math.min(g.cols - 1, Math.floor((x + R) / CW))
        const r0 = Math.max(0, Math.floor((y - R) / CH)),
            r1 = Math.min(g.rows - 1, Math.floor((y + R) / CH))
        for (let r = r0; r <= r1; r++)
            for (let c = c0; c <= c1; c++) {
                const d = Math.hypot(c * CW + CW / 2 - x, r * CH + CH / 2 - y) / R
                if (d < 1) g.heat[r * g.cols + c] = Math.max(g.heat[r * g.cols + c], 1 - d * d)
            }
        if (!araf.current) araf.current = requestAnimationFrame(draw)
    }

    function move(e: React.PointerEvent) {
        const { x, y } = local(e)
        reveal(x, y)
    }

    // touch: press shows the world, keep the finger down and glide it around like the cursor
    function press(e: React.PointerEvent) {
        if (e.pointerType === "mouse" || (e.target as Element).closest("a, button")) return // capturing would steal the tap from the contact links
        move(e)
        e.currentTarget.setPointerCapture(e.pointerId)
    }

    return (
        <figure
            className="sp-banner"
            ref={fig}
            aria-hidden="true"
            onPointerDown={press}
            onPointerMove={move}
            style={{ "--night": now.night } as React.CSSProperties}
        >
            <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
                {/* horizontal-only smear (G pinned to 0.5) + red/blue channels pulled apart */}
                <filter id="sp-glitch" x="-3%" y="0" width="106%" height="100%" colorInterpolationFilters="sRGB">
                    <feTurbulence type="fractalNoise" baseFrequency="0.003 0.08" numOctaves={2} seed={5} result="n">
                        {!still && <animate attributeName="baseFrequency" dur="7s" repeatCount="indefinite" values="0.003 0.08;0.005 0.12;0.003 0.08" />}
                    </feTurbulence>
                    <feColorMatrix in="n" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="nx" />
                    <feDisplacementMap in="SourceGraphic" in2="nx" scale={8} xChannelSelector="R" yChannelSelector="G" result="d" />
                    <feColorMatrix in="d" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
                    <feOffset in="r" dx={-1.5} result="r2" />
                    <feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
                    <feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
                    <feOffset in="b" dx={1.5} result="b2" />
                    <feBlend in="r2" in2="g" mode="screen" result="rg" />
                    <feBlend in="rg" in2="b2" mode="screen" />
                </filter>
            </svg>
            <img ref={img} src="/photos/gastown-pixel.png" alt="" />
            <div className="sp-dusk" aria-hidden="true" />
            <canvas className="sp-ascii" ref={canvas} aria-hidden="true" />
            <div className="sp-band" aria-hidden="true">
                {CREW.flatMap((c, i) =>
                    [0, 1].map((t) => (
                        <span
                            key={`${c.sprite}-${t}`}
                            className="sp-walker"
                            ref={(el) => (walkers.current[i * 2 + t] = el)}
                            style={{ "--img": `url(/sprites/${c.sprite}.webp)`, "--fw": c.w, "--fh": c.h } as React.CSSProperties}
                        >
                            <i />
                        </span>
                    )),
                )}
            </div>
            <canvas className="sp-snow" ref={snow} aria-hidden="true" />
            <div className="sp-static" aria-hidden="true" />
            {/* magazine-cover furniture: cover lines */}
            <h1 className="sp-plain-name">Jack Luk</h1>
            <div className="sp-cover">
                <span className="sp-cover-vol">Systems Engineering</span>
                <span className="sp-cover-lines">
                    Embedded
                    <br />
                    Systems
                    <br />
                    <em>&amp; Edge AI</em>
                </span>
                <span className="sp-cover-time">
                    {now.night > 0.5 ? <Moon size={10} aria-hidden="true" /> : <Sun size={10} aria-hidden="true" />}
                    Vancouver · {now.time}
                </span>
            </div>
            {children}
        </figure>
    )
}

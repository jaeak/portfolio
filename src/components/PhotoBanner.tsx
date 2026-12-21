import { useRef, useState } from "react"

type Box = {
    id: number
    x: number
    y: number
    w: number
    h: number
    tag: string
}

const TW = 96,
    TH = 72 // tracker box size (px)
const tag = () => `#${100 + Math.floor(Math.random() * 200)} ${(0.5 + Math.random() * 0.45).toFixed(2)}`

// Mountain banner styled as a magazine cover: broken-90s-TV look (smear, rolling band, static), detection boxes chase the cursor
export default function PhotoBanner({ children }: { children?: React.ReactNode }) {
    const fig = useRef<HTMLElement>(null)
    const tracker = useRef<HTMLDivElement>(null)
    const label = useRef<HTMLSpanElement>(null)
    const target = useRef({ x: 0, y: 0 })
    const pos = useRef({ x: 0, y: 0 })
    const raf = useRef(0)
    const lastSpawn = useRef(0)
    const [boxes, setBoxes] = useState<Box[]>([])
    const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

    function local(e: React.PointerEvent) {
        const b = fig.current!.getBoundingClientRect()
        return { x: e.clientX - b.left, y: e.clientY - b.top }
    }

    // tracker eases toward the cursor; loop only runs while hovered
    function tick() {
        const p = pos.current,
            t = target.current
        p.x += (t.x - p.x) * 0.14
        p.y += (t.y - p.y) * 0.14
        if (tracker.current) tracker.current.style.transform = `translate(${p.x - TW / 2}px, ${p.y - TH / 2}px)`
        raf.current = requestAnimationFrame(tick)
    }

    function enter(e: React.PointerEvent) {
        target.current = pos.current = local(e)
        cancelAnimationFrame(raf.current)
        raf.current = requestAnimationFrame(tick)
    }

    function leave() {
        cancelAnimationFrame(raf.current)
        setBoxes([])
    }

    function move(e: React.PointerEvent) {
        const { x, y } = local(e)
        target.current = { x, y }
        const now = performance.now()
        if (now - lastSpawn.current < 170) return
        lastSpawn.current = now
        if (label.current) label.current.textContent = tag()
        const w = 14 + Math.random() * 56,
            h = 14 + Math.random() * 44
        const box = {
            id: now,
            x: x + (Math.random() - 0.5) * 260 - w / 2,
            y: y + (Math.random() - 0.5) * 140 - h / 2,
            w,
            h,
            tag: tag(),
        }
        setBoxes((bs) => [...bs.slice(-3), box])
        setTimeout(() => setBoxes((bs) => bs.filter((b) => b.id !== box.id)), 900)
    }

    return (
        <figure className="sp-banner" ref={fig} aria-hidden="true" onPointerEnter={enter} onPointerMove={move} onPointerLeave={leave}>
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
            <img src="/photos/garibaldi-lake.jpg" alt="" />
            <div className="sp-static" aria-hidden="true" />
            <div className="sp-track" aria-hidden="true" ref={tracker} style={{ width: TW, height: TH }}>
                <span ref={label}>#101 0.62</span>
            </div>
            {boxes.map((b) => (
                <div key={b.id} className="sp-det" aria-hidden="true" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
                    <span>{b.tag}</span>
                </div>
            ))}
            {/* magazine-cover furniture: cover lines, spine text, barcode */}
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
                <span className="sp-cover-spine">Simon Fraser University</span>
                <span className="sp-cover-code" aria-hidden="true" />
            </div>
            {children}
            <figcaption>Garibaldi Lake, B.C.</figcaption>
        </figure>
    )
}

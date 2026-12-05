import { useEffect, useRef } from "react"

/**
 * Car Cloud
 * A Subaru BRZ, drawn as a point cloud baked from the real model (see
 * src/lib/carCloud.ts and scripts/bake-brz.mjs). It was the home hero; no page uses
 * it right now. Three.js loads as its own chunk right after the first paint, so the
 * text is never held up (preload /models/brz-core.bin in index.html to start it
 * sooner). Without WebGL 2 the box just stays dark.
 */
export default function CarCloud({ className = "" }: { className?: string }) {
    const host = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const el = host.current
        if (!el) return
        if (!document.createElement("canvas").getContext("webgl2")) return
        let dispose: (() => void) | null = null
        let cancelled = false
        const start = () => {
            import("../lib/carCloud").then(m => {
                if (!cancelled) dispose = m.mount(el)
            })
        }
        // right after the first paint, so the text shows first; the timer covers tabs opened
        // in the background, which get no animation frames until they are shown
        let started = false
        const go = () => {
            if (started) return
            started = true
            start()
        }
        const frame = requestAnimationFrame(() => setTimeout(go, 0))
        const timer = window.setTimeout(go, 150)
        return () => {
            cancelled = true
            cancelAnimationFrame(frame)
            clearTimeout(timer)
            dispose?.()
        }
    }, [])

    return <div ref={host} className={`car-cloud ${className}`} aria-hidden="true" />
}

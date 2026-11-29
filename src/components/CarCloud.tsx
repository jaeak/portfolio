import { useEffect, useRef } from "react"

/**
 * Car Cloud
 * The hero's Subaru BRZ, drawn as a point cloud baked from the real model
 * (see src/lib/carCloud.ts and scripts/bake-brz.mjs). Three.js and the point
 * data load after the page is idle, so they never hold up the text. Without
 * WebGL 2 the hero just stays dark.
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
        const idle = "requestIdleCallback" in window
        const id = idle ? requestIdleCallback(start, { timeout: 1200 }) : window.setTimeout(start, 300)
        return () => {
            cancelled = true
            if (idle) cancelIdleCallback(id)
            else clearTimeout(id)
            dispose?.()
        }
    }, [])

    return <div ref={host} className={`car-cloud ${className}`} aria-hidden="true" />
}

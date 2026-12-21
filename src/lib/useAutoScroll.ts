import { useEffect, type RefObject } from "react"

// Phone carousel: `track` drifts sideways on a loop inside `clip` while `query` matches, and can be dragged.
// The drift is a CSS animation (.sp-cards-drift) so it runs on the compositor and stays smooth even when the page's
// main thread is busy; JS only takes over while a finger is down and during the fling after it.
// The list must be rendered twice (second copy marked with `dupSelector`) so the loop seam is invisible.
export function useAutoScroll(
    clip: RefObject<HTMLElement>,
    track: RefObject<HTMLElement>,
    { query = "(max-width: 600px)", speed = 22, resumeMs = 3000, dupSelector = "[data-dup]" } = {},
) {
    useEffect(() => {
        const box = clip.current
        if (!box || !track.current) return
        const row: HTMLElement = track.current
        const mq = matchMedia(query)
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches
        let lap = 0,
            x = 0, // how far the row has moved left, px (only meaningful while JS drives it)
            vel = 0,
            raf = 0,
            timer = 0,
            last = 0,
            visible = false,
            suppressClick = false,
            drag: { id: number; sx: number; sy: number; x0: number; lx: number; lt: number; locked: boolean } | null = null

        const measure = () => {
            const first = row.firstElementChild as HTMLElement | null
            const dup = row.querySelector<HTMLElement>(dupSelector)
            lap = first && dup ? dup.offsetLeft - first.offsetLeft : 0
            row.style.setProperty("--lap", `${lap}px`)
            row.style.setProperty("--lap-dur", `${lap / speed}s`)
        }
        const wrap = (v: number) => (lap > 0 ? ((v % lap) + lap) % lap : 0)
        const current = () => -new DOMMatrix(getComputedStyle(row).transform).m41

        // hand the row back to CSS, starting the loop where the finger left it
        function drift() {
            cancelAnimationFrame(raf)
            row.style.transform = ""
            row.style.animationDelay = `${-wrap(x) / speed}s`
            row.classList.toggle("sp-cards-drift", !still)
            row.style.animationPlayState = visible ? "running" : "paused"
        }
        function hold() {
            x = wrap(current())
            row.classList.remove("sp-cards-drift")
            row.style.transform = `translate3d(${-x}px,0,0)`
        }
        function fling(now: number) {
            const dt = last ? Math.min(now - last, 100) / 1000 : 0
            last = now
            x = wrap(x + vel * dt)
            vel *= Math.pow(0.04, dt)
            row.style.transform = `translate3d(${-x}px,0,0)`
            if (Math.abs(vel) > 5) raf = requestAnimationFrame(fling)
        }

        function down(e: PointerEvent) {
            if (!mq.matches || (e.pointerType === "mouse" && e.button !== 0)) return
            cancelAnimationFrame(raf)
            clearTimeout(timer)
            hold()
            drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x, lx: e.clientX, lt: e.timeStamp, locked: false }
            vel = 0
        }
        function move(e: PointerEvent) {
            if (!drag || e.pointerId !== drag.id) return
            const dx = e.clientX - drag.sx,
                dy = e.clientY - drag.sy
            if (!drag.locked) {
                if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 6) return end(e) // vertical: the page scrolls
                if (Math.abs(dx) < 6) return
                drag.locked = true
                try {
                    box!.setPointerCapture(e.pointerId)
                } catch {} // pointer already gone (e.g. a cancelled touch): dragging still works without capture
            }
            vel = (-(e.clientX - drag.lx) / Math.max(e.timeStamp - drag.lt, 1)) * 1000
            drag.lx = e.clientX
            drag.lt = e.timeStamp
            x = wrap(drag.x0 - dx)
            row.style.transform = `translate3d(${-x}px,0,0)`
        }
        function end(e: PointerEvent) {
            if (!drag || e.pointerId !== drag.id) return
            suppressClick = drag.locked // a drag shouldn't also open the card under the finger
            if (drag.locked && Math.abs(vel) > 5) {
                last = 0
                raf = requestAnimationFrame(fling)
            }
            drag = null
            timer = window.setTimeout(drift, resumeMs)
        }
        function click(e: MouseEvent) {
            if (!suppressClick) return
            e.preventDefault()
            e.stopPropagation()
            suppressClick = false
        }

        function setup() {
            cancelAnimationFrame(raf)
            clearTimeout(timer)
            if (mq.matches) {
                measure()
                drift()
            } else {
                row.classList.remove("sp-cards-drift")
                row.style.transform = ""
            }
        }
        const io = new IntersectionObserver(([en]) => {
            visible = en.isIntersecting
            row.style.animationPlayState = visible ? "running" : "paused"
        })
        const ro = new ResizeObserver(() => mq.matches && !drag && (hold(), measure(), drift()))
        io.observe(box)
        ro.observe(box)
        mq.addEventListener("change", setup)
        box.addEventListener("pointerdown", down)
        box.addEventListener("pointermove", move)
        box.addEventListener("pointerup", end)
        box.addEventListener("pointercancel", end)
        box.addEventListener("click", click, true)
        setup()
        return () => {
            cancelAnimationFrame(raf)
            clearTimeout(timer)
            io.disconnect()
            ro.disconnect()
            mq.removeEventListener("change", setup)
            box.removeEventListener("pointerdown", down)
            box.removeEventListener("pointermove", move)
            box.removeEventListener("pointerup", end)
            box.removeEventListener("pointercancel", end)
            box.removeEventListener("click", click, true)
            row.classList.remove("sp-cards-drift")
            row.style.transform = ""
        }
    }, [clip, track, query, speed, resumeMs, dupSelector])
}

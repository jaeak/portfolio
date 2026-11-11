import { useEffect, useState } from "react"

// A small terminal window listing recent interests: each line types out once, then stays.

const ITEMS: { text: string; href?: string }[] = [
    { text: "The Alignment Problem - Brian Christian", href: "https://en.wikipedia.org/wiki/The_Alignment_Problem" },
    { text: "ZD8 (BRZ) Platform" },
    { text: "Agent Orchestration - Hanako", href: "https://x.com/hanakoxbt/status/2077387678241141070" },
]

const TOTAL = ITEMS.reduce((n, item) => n + item.text.length, 0)

export default function MiniTerminal() {
    // how many characters have been typed so far, counted across all the lines
    const [typed, setTyped] = useState(0)

    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setTyped(TOTAL)
        let timer = 0
        let count = 0
        let lineEnd = ITEMS[0].text.length
        let line = 0
        const tick = () => {
            count++
            setTyped(count)
            if (count >= TOTAL) return
            // a short pause at the end of each line before the next one starts
            const pause = count === lineEnd
            if (pause) lineEnd += ITEMS[++line].text.length
            timer = window.setTimeout(tick, pause ? 450 : 38 + Math.random() * 30)
        }
        timer = window.setTimeout(tick, 600)
        return () => clearTimeout(timer)
    }, [])

    let left = typed
    return (
        <div className="term">
            <div className="term-bar" aria-hidden="true">
                <i />
                <i />
                <i />
                <span>jack@sfu: ~/interests</span>
            </div>
            <div className="term-body">
                <p className="term-line term-out">Recent Interests...</p>
                {/* the full list is always there for screen readers; the typing is only visual */}
                <ul className="term-list" aria-label="Recent interests">
                    {ITEMS.map((item, i) => {
                        const shown = item.text.slice(0, Math.max(0, left))
                        const active = typed < TOTAL && (typed === 0 ? i === 0 : left > 0 && left <= item.text.length)
                        left -= item.text.length
                        return (
                            <li key={item.text} className="term-line term-cmd" aria-label={item.text}>
                                {(shown || active) && <b aria-hidden="true">$</b>}
                                {item.href ? (
                                    <a href={item.href} target="_blank" rel="noopener noreferrer" aria-label={item.text} tabIndex={shown ? 0 : -1}>
                                        {shown}
                                    </a>
                                ) : (
                                    shown
                                )}
                                {(active || (typed >= TOTAL && i === ITEMS.length - 1)) && <span className="term-caret" aria-hidden="true" />}
                            </li>
                        )
                    })}
                </ul>
            </div>
        </div>
    )
}

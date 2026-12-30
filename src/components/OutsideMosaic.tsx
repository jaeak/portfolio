// "Outside": five photo strips side by side; hovering one widens it (after Evan Yan's "Top 4" films box, turned sideways).
// Each photo keeps a fixed size inside its strip and only the visible slice changes, so resizing stays cheap.
// The TV smear and colour split are baked into the *-tv.webp files: a live SVG filter made resizing stall.
// shift: slides the photo right while its strip is narrow (in cqw, at most ~8.5 or its edge shows), to keep an off-centre subject in view
type Item = { src: string; label: string; desc?: string; position?: string; shift?: number }
const ITEMS: Item[] = [
    { src: "/photos/outside/look-back-tv.webp", label: "Look Back", desc: "Inspired by Fujimoto's artistic blend of realism and anime.", position: "50% 28%" },
    { src: "/photos/outside/oryx-robot-tv.webp", label: "Oryx and Crake", desc: "An unsettling novel I'll never forget.", position: "50% 20%", shift: 8.5 },
    { src: "/photos/outside/flowers-tv.webp", label: "First Collection, Third Coast", desc: "An album on constant repeat.", position: "50% 40%" },
    // shift: Ichigo sits on the right edge of the art, so the narrow strip slides over to keep his face in view
    { src: "/photos/outside/bleach-tv.webp", label: "Bleach", desc: "The best piece of media ever created.", position: "50% 20%", shift: -9 },
    { src: "/photos/outside/tech-tv.webp", label: "Tech", desc: "Modding and taking apart old tech & consoles.", position: "40% 50%" },
]

export default function OutsideMosaic() {
    return (
        <ul className="op-strips">
            {ITEMS.map((it) => (
                <li key={it.src} className="op-strip" tabIndex={0}>
                    <div className="op-strip-media" style={it.shift ? ({ "--shift": `${it.shift}cqw` } as React.CSSProperties) : undefined}>
                        <img src={it.src} style={{ objectPosition: it.position }} alt={it.label} loading="lazy" />
                    </div>
                    <div className="sp-static" aria-hidden="true" />
                    <span className="op-strip-label" aria-hidden="true">
                        {it.label}
                        {it.desc && <span className="op-strip-desc">{it.desc}</span>}
                    </span>
                </li>
            ))}
        </ul>
    )
}

import { useEffect, useRef, useState } from "react"
import { ChevronDown, FileText, Mail } from "lucide-react"
import { GitHubIcon, LinkedInIcon } from "../components/Icons"
import RichContent from "../components/RichContent"
import { specRows } from "./Project"
import { EXPERIENCE, GITHUB, LINKEDIN, MORE_EXPERIENCE, RESUME, SKILLS, type Experience } from "../data/site"
import projects from "../data/projects.json"
import { copyEmail, EMAIL } from "../lib/email"
import "../styles-split.css"

const SECTIONS = [
    ["projects", "Projects"],
    ["experience", "Experience"],
    ["about", "About & Stack"],
] as const

// one project card: collapsed by default, expands in place to the full write-up
function ProjectRow({ p, open, onToggle }: { p: (typeof projects)[number]; open: boolean; onToggle: () => void }) {
    return (
        <article className={"sp-card" + (open ? " open" : "")} style={open ? { gridColumn: "1 / -1" } : undefined}>
            <button type="button" className="sp-card-head" aria-expanded={open} onClick={onToggle}>
                {p.cover && <img className="sp-card-banner" src={p.cover} style={{ objectPosition: p.coverPosition }} alt="" loading="lazy" />}
                <div className="sp-card-text">
                    <div className="sp-card-row">
                        <h3 className="sp-card-title">{p.title}</h3>
                        <span className="sp-card-aside">
                            {p.github && (
                                <a
                                    className="sp-gh-circle"
                                    href={p.github}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`${p.title} on GitHub`}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <GitHubIcon size={15} color="#fff" />
                                </a>
                            )}
                            <ChevronDown size={16} strokeWidth={2} className="sp-chevron" aria-hidden="true" />
                        </span>
                    </div>
                    <p className="sp-card-summary">{p.blurb ?? p.summary}</p>
                    <p className="sp-specs">{p.specs}</p>
                </div>
            </button>
            <div className="sp-detail-wrap">
                <div className="sp-detail-inner">
                    <dl className="sp-spec-table">
                        {specRows(p.stats ?? p.specs).map(([k, v]) => (
                            <div key={k + v}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                    </dl>
                    <RichContent html={p.content} />
                </div>
            </div>
        </article>
    )
}

// a role's bullet points stay hidden until hover (or keyboard focus), then expand
// inline and push the rows below it down, instead of floating over them
function ExpRow({ e }: { e: Experience }) {
    const bullets = [e.description, ...(e.points ?? [])]
    return (
        <article className="sp-exp">
            <div className="sp-exp-top" tabIndex={0}>
                {e.logo && <img className="sp-exp-logo" src={e.logo} alt="" width={36} height={36} loading="lazy" />}
                <h3 className="sp-exp-role">{e.role}</h3>
                <span className="sp-exp-org">{e.org}</span>
            </div>
            <div className="sp-exp-flyout" role="group" aria-label={`${e.role} details`}>
                <div className="sp-exp-flyout-inner">
                    <ul className="sp-exp-points">
                        {bullets.map((pt) => (
                            <li key={pt}>{pt}</li>
                        ))}
                    </ul>
                    {e.awards && <p className="sp-specs">{e.awards}</p>}
                </div>
            </div>
        </article>
    )
}

export default function Home() {
    const [open, setOpen] = useState<Set<string>>(new Set())
    const [active, setActive] = useState<string>("projects")
    const [pastHeader, setPastHeader] = useState(false)
    const refs = useRef<Record<string, HTMLElement | null>>({})
    const headerEndRef = useRef<HTMLDivElement | null>(null)

    const toggle = (slug: string) =>
        setOpen((prev) => {
            const next = new Set(prev)
            next.has(slug) ? next.delete(slug) : next.add(slug)
            return next
        })

    useEffect(() => {
        const io = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id)
            },
            { rootMargin: "-15% 0px -70% 0px" }
        )
        for (const [id] of SECTIONS) {
            const el = refs.current[id]
            if (el) io.observe(el)
        }
        return () => io.disconnect()
    }, [])

    // the sticky nav fades in once the header has scrolled past the top of the viewport
    useEffect(() => {
        const el = headerEndRef.current
        if (!el) return
        const io = new IntersectionObserver((entries) => setPastHeader(!entries[0].isIntersecting))
        io.observe(el)
        return () => io.disconnect()
    }, [])

    const scrollTo = (id: string) => (e: React.MouseEvent) => {
        e.preventDefault()
        refs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" })
    }

    const racerbot = EXPERIENCE("sfu-racerbot")
    const scouts = EXPERIENCE("youth-leader-richmond-scouts")

    return (
        <div className="sp-shell">
            <a className="sp-skip" href="#sp-main">
                Skip to content
            </a>
            <header className="sp-header">
                <div className="sp-banner" aria-hidden="true" />
                <div className="sp-header-row">
                    <div className="sp-header-id">
                        <h1 className="sp-name">Jack Luk</h1>
                        <p className="sp-role">
                            Systems Engineering @ SFU
                            <br />
                            Embedded Systems &amp; Edge AI
                        </p>
                        <div className="sp-header-links">
                            <a className="sp-link" href={GITHUB} target="_blank" rel="noopener noreferrer">
                                <GitHubIcon size={16} color="currentColor" /> GitHub
                            </a>
                            <a className="sp-link" href={LINKEDIN} target="_blank" rel="noopener noreferrer">
                                <LinkedInIcon size={16} color="currentColor" /> LinkedIn
                            </a>
                            <button type="button" className="sp-link" onClick={copyEmail} title="Copy email address">
                                <Mail size={16} strokeWidth={2} aria-hidden="true" /> {EMAIL}
                            </button>
                            <a className="sp-link" href={RESUME} target="_blank" rel="noopener noreferrer">
                                <FileText size={16} strokeWidth={2} aria-hidden="true" /> Resume
                            </a>
                        </div>
                    </div>
                </div>
            </header>
            <div ref={headerEndRef} aria-hidden="true" />

            <nav className={"sp-sticky-nav" + (pastHeader ? " visible" : "")} aria-label="Sections">
                {SECTIONS.map(([id, label]) => (
                    <a key={id} href={`#${id}`} className={"sp-nav-link" + (active === id ? " active" : "")} onClick={scrollTo(id)}>
                        {label}
                    </a>
                ))}
            </nav>

            <main className="sp-main" id="sp-main" tabIndex={-1}>
                <section id="projects" ref={(el) => (refs.current.projects = el)} className="sp-section">
                    <h2 className="sp-section-title">Projects</h2>
                    <div className="sp-cards">
                        {projects.map((p) => (
                            <ProjectRow key={p.slug} p={p} open={open.has(p.slug)} onToggle={() => toggle(p.slug)} />
                        ))}
                    </div>
                </section>

                <section id="experience" ref={(el) => (refs.current.experience = el)} className="sp-section">
                    <h2 className="sp-section-title">Experience</h2>
                    <div className="sp-exp-list">
                        <ExpRow e={racerbot} />
                        <ExpRow e={scouts} />
                        {MORE_EXPERIENCE.map((e) => (
                            <ExpRow key={e.slug} e={e} />
                        ))}
                    </div>
                </section>

                <section id="about" ref={(el) => (refs.current.about = el)} className="sp-section">
                    <h2 className="sp-section-title">About &amp; Stack</h2>
                    <ul className="sp-skill-grid">
                        {SKILLS.map((s) => (
                            <li key={s.name} className="sp-skill">
                                <span className="sp-skill-icon">{s.icon}</span>
                                <span>
                                    <span className="sp-skill-name">{s.name}</span>
                                    <span className="sp-specs">{s.note}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <p className="sp-about-body sp-contact-line">
                        Looking for co-op/internship opportunities — reach me at{" "}
                        <button type="button" className="sp-inline-link" onClick={copyEmail}>
                            {EMAIL}
                        </button>
                        .
                    </p>
                </section>

                <footer className="sp-footer">
                    <a href={GITHUB} target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                        <GitHubIcon size={17} color="currentColor" />
                    </a>
                    <a href={LINKEDIN} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">
                        <LinkedInIcon size={17} color="currentColor" />
                    </a>
                    <button type="button" onClick={copyEmail} aria-label="Copy email address" title="Copy email address">
                        <Mail size={17} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <span className="sp-footer-sep" aria-hidden="true" />
                    <span className="sp-specs">© {new Date().getFullYear()} Jack Luk</span>
                </footer>
            </main>
        </div>
    )
}

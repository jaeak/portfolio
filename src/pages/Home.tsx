import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, ExternalLink, FileText, Mail, X } from "lucide-react"
import { GitHubIcon, LinkedInIcon } from "../components/Icons"
import RichContent from "../components/RichContent"
import PhotoBanner from "../components/PhotoBanner"
import OutsideMosaic from "../components/OutsideMosaic"
import { specRows } from "./Project"
import { EXPERIENCE_PHOTOS } from "../data/photos"
import { EXPERIENCE, GITHUB, LINKEDIN, MORE_EXPERIENCE, RESUME, type Experience } from "../data/site"
import projects from "../data/projects.json"
import { copyEmail, EMAIL } from "../lib/email"
import { useAutoScroll } from "../lib/useAutoScroll"
import "../styles-split.css"

const SECTIONS = [
    ["projects", "Projects"],
    ["experience", "Experience"],
    ["outside", "Outside"],
] as const

type Project = (typeof projects)[number]

// one project card: a teaser that opens the full write-up in a popup
// dup: the second copy that makes the phone carousel loop; shown only on phones, never focusable or read out
function ProjectRow({ p, onOpen, dup }: { p: Project; onOpen: () => void; dup?: boolean }) {
    return (
        <article className={"sp-card" + (dup ? " sp-card-dup" : "")} {...(dup ? { "data-dup": "", "aria-hidden": true, inert: "" } : {})}>
            <button type="button" className="sp-card-head" aria-haspopup="dialog" onClick={onOpen}>
                {p.cover && (
                    <span className="sp-card-media">
                        <img className="sp-card-banner" src={p.cover} style={{ objectPosition: p.coverPosition }} alt="" loading="lazy" />
                    </span>
                )}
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
                                    <GitHubIcon size={24} color="currentColor" />
                                </a>
                            )}
                        </span>
                    </div>
                    <p className="sp-card-summary">
                        {p.wip && <strong className="sp-wip">In progress · </strong>}
                        {p.team && <strong className="sp-team">{p.team} · </strong>}
                        {p.blurb ?? p.summary}
                    </p>
                    <p className="sp-specs">{p.specs}</p>
                    {"live" in p && (
                        <a className="sp-live-btn" href={p.live} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                            Try it live <ArrowUpRight size={14} strokeWidth={2} aria-hidden />
                        </a>
                    )}
                </div>
            </button>
        </article>
    )
}

// near-full-screen popup with the whole write-up; native <dialog> gives Esc, focus trap and backdrop
function ProjectModal({ p, onClose }: { p: Project | null; onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null)
    useEffect(() => {
        const d = ref.current
        if (p && d && !d.open) d.showModal()
        if (!p && d?.open) d.close()
    }, [p])
    return (
        <dialog ref={ref} className="sp-modal" aria-label={p?.title} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
            {p && (
                <div className="sp-modal-body">
                    <button type="button" className="sp-modal-close" onClick={onClose} aria-label="Close">
                        <X size={20} strokeWidth={1.75} />
                    </button>
                    {p.cover && <img className="sp-modal-banner" src={p.cover} style={{ objectPosition: p.coverPosition }} alt="" />}
                    <div className="sp-modal-text">
                        <h2 className="sp-modal-title">{p.title}</h2>
                        <p className="sp-modal-summary">
                            {p.wip && <strong className="sp-wip">In progress · </strong>}
                            {p.team && <strong className="sp-team">{p.team} · </strong>}
                            {p.summary}
                        </p>
                        <div className="sp-modal-links">
                            {p.github && (
                                <a className="sp-link" href={p.github} target="_blank" rel="noopener noreferrer">
                                    <GitHubIcon size={16} color="currentColor" /> View on GitHub
                                </a>
                            )}
                            {"live" in p && (
                                <a className="sp-link" href={p.live} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink size={16} strokeWidth={1.75} /> Try it live
                                </a>
                            )}
                        </div>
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
            )}
        </dialog>
    )
}

// magazine-style section opener: thin rule, numbered kicker, a count on the right, then the heading
// hover shows a role's details; click/tap (or Enter/Space) pins them open, for touch screens and keyboards
function ExpRow({ e }: { e: Experience }) {
    const bullets = [e.description, ...(e.points ?? [])]
    const photos = EXPERIENCE_PHOTOS[e.slug]
    const [open, setOpen] = useState(false)
    const toggle = () => setOpen((o) => !o)
    return (
        <article className={"sp-exp" + (open ? " open" : "")}>
            <div
                className="sp-exp-top"
                role="button"
                tabIndex={0}
                aria-expanded={open}
                onClick={toggle}
                onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && (k.preventDefault(), toggle())}
            >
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
                    {photos && (
                        <div className="sp-exp-thumbs">
                            {photos.map((ph) => (
                                <img key={ph.src} src={ph.src} alt={ph.alt} loading="lazy" />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </article>
    )
}

export default function Home() {
    const [shown, setShown] = useState<Project | null>(null)
    const [active, setActive] = useState<string>("projects")
    const refs = useRef<Record<string, HTMLElement | null>>({})
    const clipRef = useRef<HTMLDivElement>(null)
    const cardsRef = useRef<HTMLDivElement>(null)
    useAutoScroll(clipRef, cardsRef)

    useEffect(() => {
        const io = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id)
            },
            { rootMargin: "-15% 0px -70% 0px" },
        )
        for (const [id] of SECTIONS) {
            const el = refs.current[id]
            if (el) io.observe(el)
        }
        // the last section is too short to reach the observer band on tall screens: at the bottom, it wins
        const atBottom = () => {
            if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) setActive(SECTIONS[SECTIONS.length - 1][0])
        }
        window.addEventListener("scroll", atBottom, { passive: true })
        return () => {
            io.disconnect()
            window.removeEventListener("scroll", atBottom)
        }
    }, [])

    const scrollTo = (id: string) => (e: React.MouseEvent) => {
        e.preventDefault()
        setActive(id)
        refs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" })
    }

    const links = (
        <nav className="sp-banner-links" aria-label="Contact">
            <a className="sp-link" href={GITHUB} target="_blank" rel="noopener noreferrer">
                <GitHubIcon size={16} color="currentColor" /> <span className="sp-link-text">GitHub</span>
            </a>
            <a className="sp-link" href={LINKEDIN} target="_blank" rel="noopener noreferrer">
                <LinkedInIcon size={16} color="currentColor" /> <span className="sp-link-text">LinkedIn</span>
            </a>
            <button type="button" className="sp-link" onClick={copyEmail} title="Copy email address">
                <Mail size={16} strokeWidth={2} aria-hidden="true" /> <span className="sp-link-text">{EMAIL}</span>
            </button>
            <a className="sp-link" href={RESUME} target="_blank" rel="noopener noreferrer">
                <FileText size={16} strokeWidth={2} aria-hidden="true" /> <span className="sp-link-text">Resume</span>
            </a>
        </nav>
    )

    const racerbot = EXPERIENCE("sfu-racerbot")
    const scouts = EXPERIENCE("youth-leader-richmond-scouts")

    return (
        <div className="sp-shell">
            <a className="sp-skip" href="#sp-main">
                Skip to content
            </a>

            <main className="sp-main" id="sp-main" tabIndex={-1}>
                <nav className="sp-top-nav" aria-label="Sections">
                    {SECTIONS.map(([id, label]) => (
                        <a key={id} href={`#${id}`} className={"sp-nav-link" + (active === id ? " active" : "")} onClick={scrollTo(id)}>
                            {label}
                        </a>
                    ))}
                </nav>
                <PhotoBanner>{links}</PhotoBanner>
                <div className="sp-main-body">
                    <section id="projects" ref={(el) => (refs.current.projects = el)} className="sp-section">
                        <h2 className="sp-section-title">Projects</h2>
                        <div className="sp-cards-clip" ref={clipRef}>
                            <div className="sp-cards" ref={cardsRef}>
                                {projects.map((p) => (
                                    <ProjectRow key={p.slug} p={p} onOpen={() => setShown(p)} />
                                ))}
                                {projects.map((p) => (
                                    <ProjectRow key={p.slug + "-dup"} p={p} onOpen={() => setShown(p)} dup />
                                ))}
                            </div>
                        </div>
                    </section>

                    <section id="experience" ref={(el) => (refs.current.experience = el)} className="sp-section">
                        <h2 className="sp-section-title">Experience</h2>
                        <div className="sp-exp-grid">
                            <div className="sp-exp-list">
                                <ExpRow e={racerbot} />
                                <ExpRow e={scouts} />
                                {MORE_EXPERIENCE.map((e) => (
                                    <ExpRow key={e.slug} e={e} />
                                ))}
                            </div>
                            <figure className="sp-exp-video">
                                <video
                                    src="/video/salvation-global-news.mp4"
                                    poster="/video/salvation-global-news.webp"
                                    muted
                                    loop
                                    playsInline
                                    controls
                                    autoPlay={!matchMedia("(prefers-reduced-motion: reduce)").matches}
                                    aria-label="Global News interview at The Salvation Army"
                                />
                                <figcaption>
                                    Spending Christmas morning serving meals to people in need with The Salvation Army.
                                    <a href="https://globalnews.ca/video/12207050/global-news-hour-at-6-bc-december-25-2/" target="_blank" rel="noreferrer">
                                        Global News · 3:04–3:14 <ArrowUpRight size={12} aria-hidden="true" />
                                    </a>
                                </figcaption>
                            </figure>
                        </div>
                    </section>

                    <section id="outside" ref={(el) => (refs.current.outside = el)} className="sp-section">
                        <h2 className="sp-section-title">Outside</h2>

                        <OutsideMosaic />

                        <p className="sp-about-body sp-contact-line">
                            Looking for co-op/internship opportunities — reach me at{" "}
                            <button type="button" className="sp-inline-link" onClick={copyEmail}>
                                {EMAIL}
                            </button>
                            .
                        </p>
                    </section>
                </div>
                <footer className="sp-footer">
                    <span className="sp-footer-name">Jack Luk</span>
                    <div className="sp-footer-links">
                        <a href={GITHUB} target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                            <GitHubIcon size={17} color="currentColor" />
                        </a>
                        <a href={LINKEDIN} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">
                            <LinkedInIcon size={17} color="currentColor" />
                        </a>
                        <button type="button" onClick={copyEmail} aria-label="Copy email address" title="Copy email address">
                            <Mail size={17} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <a href={RESUME} target="_blank" rel="noopener noreferrer">
                            <FileText size={17} strokeWidth={2} aria-hidden="true" /> Resume
                        </a>
                    </div>
                    <span className="sp-footer-copy">© {new Date().getFullYear()}</span>
                </footer>
            </main>
            <ProjectModal p={shown} onClose={() => setShown(null)} />
        </div>
    )
}

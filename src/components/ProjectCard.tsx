import { ArrowRight } from "lucide-react"
import { GlideLink } from "./GlideLink"
import { GitHubIcon } from "./Icons"
import Tags from "./Tags"
import { thumb } from "./Gallery"

export type Project = {
    slug: string
    title: string
    summary: string
    /** short description for the card; the full summary stays on the project page */
    blurb?: string
    github?: string
    specs: string
    cover: string | null
    coverPosition?: string
}

// The whole card opens the project: "Read more" is the real link, stretched over the card,
// so the GitHub button can sit on top as a separate link.
export default function ProjectCard({ p }: { p: Project }) {
    return (
        <article className="card project-card">
            <span className="pc-media">{p.cover && <img src={thumb(p.cover, 1200)} style={{ objectPosition: p.coverPosition }} alt="" loading="lazy" decoding="async" />}</span>
            <div className="pc-body">
                <h3 className="card-heading">{p.title}</h3>
                <p className="body pc-summary">{p.blurb ?? p.summary}</p>
                <Tags text={p.specs} />
                <div className={"pc-actions" + (p.github ? " with-github" : "")}>
                    <GlideLink to={`/projects/${p.slug}`} className="pc-more" aria-label={`Read more about ${p.title}`}>
                        Read more <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                    </GlideLink>
                    {p.github && (
                        <a className="pc-github" href={p.github} target="_blank" rel="noopener noreferrer" aria-label={`${p.title} on GitHub`}>
                            <GitHubIcon size={18} color="currentColor" />
                        </a>
                    )}
                </div>
            </div>
        </article>
    )
}

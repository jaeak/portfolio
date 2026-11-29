import { ArrowLeft } from "lucide-react"
import { GlideLink } from "../components/GlideLink"
import ProjectCard from "../components/ProjectCard"
import projects from "../data/projects.json"

export default function Projects() {
    return (
        <div className="section page">
            <GlideLink to="/#projects" className="back-link">
                <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" /> Back to home
            </GlideLink>
            <header className="page-head">
                <p className="eyebrow">Projects</p>
                <h1 className="page-title">All projects</h1>
                <p className="body">Everything I’ve built so far. Select a project to learn more.</p>
            </header>
            <div className="project-grid">
                {projects.map((p) => (
                    <ProjectCard key={p.slug} p={p} />
                ))}
            </div>
        </div>
    )
}

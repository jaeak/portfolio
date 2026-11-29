import { lazy, Suspense } from "react"
import { Outlet, ScrollRestoration } from "react-router-dom"
import Nav from "./Nav"
import { GITHUB, LINKEDIN, RESUME } from "../data/site"
import { copyEmail } from "../lib/email"

// Agentation (click anything on the page to leave a note for Claude) - local preview only, never
// loaded on the live site
const Agentation = import.meta.env.DEV ? lazy(() => import("agentation").then((m) => ({ default: m.Agentation }))) : null

export default function Layout() {
    return (
        <>
            <a
                className="skip-link"
                href="#content"
                onClick={(e) => {
                    // focus the content directly; a hash change would go through the router
                    e.preventDefault()
                    document.getElementById("content")?.focus()
                }}
            >
                Skip to content
            </a>
            <div id="main">
                <Nav />
                <div className="shell" id="content" tabIndex={-1}>
                    <Outlet />
                    <footer className="section footer">
                        <p className="label">
                            © {new Date().getFullYear()} Jack Luk ·{" "}
                            <a className="footer-credit" href="https://sketchfab.com/3d-models/subaru-brz-zd8-2e8aca0407ae44d2802bc34761054a69" target="_blank" rel="noopener noreferrer">
                                Base BRZ 3D model by GT Cars: Hyperspeed, CC BY 4.0
                            </a>
                        </p>
                        <nav className="footer-links" aria-label="Contact">
                            <button type="button" className="text-link label" onClick={copyEmail} title="Copy email address">
                                Email
                            </button>
                            <a className="text-link label" href={LINKEDIN} target="_blank" rel="noopener noreferrer">
                                LinkedIn
                            </a>
                            <a className="text-link label" href={GITHUB} target="_blank" rel="noopener noreferrer">
                                GitHub
                            </a>
                            <a className="text-link label" href={RESUME} target="_blank" rel="noopener noreferrer">
                                Resume (PDF)
                            </a>
                        </nav>
                    </footer>
                </div>
            </div>
            <ScrollRestoration />
            {Agentation && (
                <Suspense fallback={null}>
                    <Agentation appName="Jack Luk portfolio" />
                </Suspense>
            )}
        </>
    )
}

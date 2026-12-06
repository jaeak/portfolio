// Shared by all five prototypes: hash router, the live skyline, copy-email toast, icons, lightbox.
import { mount, stillPicture } from "./skyline.js"
import { EMAIL } from "./data.js"

export const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

// the site's hero sky: the still frame right away, the live shader over it once loaded
export const skyHTML = (cls = "hero-sky") => `<div class="${cls}" data-sky aria-hidden="true"><img src="${stillPicture()}" alt="" decoding="sync"></div>`

// #/ , #/projects , #/projects/<slug> , #/experience , #/about
export function start(views, app = document.getElementById("app")) {
    let unmount = []
    const go = () => {
        const [page = "", slug] = location.hash.replace(/^#\/?/, "").split("/")
        unmount.forEach((f) => f())
        const view = views[page] ?? views[""]
        app.innerHTML = view(slug)
        document.body.dataset.page = page || "home"
        unmount = [...app.querySelectorAll("[data-sky]")].map(mount)
        views.after?.(page, slug)
        if (!history.state?.keep) window.scrollTo(0, 0)
    }
    addEventListener("hashchange", go)
    go()
}

export function toast(message) {
    document.getElementById("toast")?.remove()
    const el = Object.assign(document.createElement("div"), { id: "toast", textContent: message })
    el.setAttribute("role", "status")
    document.body.appendChild(el)
    setTimeout(() => el.classList.add("out"), 1800)
    setTimeout(() => el.remove(), 2300)
}

document.addEventListener("click", (e) => {
    if (e.target.closest("[data-email]")) {
        navigator.clipboard?.writeText(EMAIL)
        toast("Email copied: " + EMAIL)
    }
    const shot = e.target.closest("[data-zoom]")
    if (shot) lightbox(shot.dataset.zoom, shot.dataset.alt)
})

export function lightbox(src, alt = "") {
    const box = document.createElement("div")
    box.className = "lightbox"
    box.innerHTML = `<img src="${esc(src)}" alt="${esc(alt)}"><button type="button" aria-label="Close">×</button>`
    const close = () => { box.remove(); removeEventListener("keydown", key) }
    const key = (e) => e.key === "Escape" && close()
    box.addEventListener("click", close)
    addEventListener("keydown", key)
    document.body.appendChild(box)
}

const svg = (d, size = 18, fill = false) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${d}</svg>`
export const icon = {
    github: (s) => svg('<path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z"/>', s, true),
    linkedin: (s) => svg('<path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/>', s, true),
    mail: (s) => svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>', s),
    file: (s) => svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>', s),
    arrow: (s) => svg('<path d="M5 12h14M13 6l6 6-6 6"/>', s),
    back: (s) => svg('<path d="M19 12H5M11 18l-6-6 6-6"/>', s),
}

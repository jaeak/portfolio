// The site: a 3D silver PSP-2000 (psp3d.js) whose LCD (lcd-ui.js) holds every page. The CSS console stays
// underneath as the screen-reader menu and as the fallback: without WebGL the pages open as full pages.
import { projects as siteProjects, experience, CURRENT, EXP_PHOTOS, ABOUT, SKILLS, ALBUMS, RESUME, GITHUB, LINKEDIN, EMAIL, pairs } from "./shared/data.js"
import { skyHTML, icon } from "./shared/common.js"
import { mount as mountSky } from "./shared/skyline.js"
import { mountPSP } from "./psp3d.js"


// this prototype's own cover for the blueberry sorter, and each project's key stack for the preview pills, taken from
// its write-up's "Built with" / "Key terms" (the site data stays as it is)
const STACK = {
    now: ["PyTorch", "ONNX", "OpenCV", "Raspberry Pi 5"],
    "digital-alarm-clock": ["VHDL", "Quartus Prime", "ModelSim", "Cyclone V"],
    "ai-posture-detection-system": ["Python", "OpenCV", "MediaPipe", "scikit-learn"],
    "automatic-blueberry-sorter": ["TCS3200", "SG90 servo", "L298 driver", "12V DC motor"],
    animu: ["Node.js", "Spotify Web API", "AnimeThemes API"],
}
const projects = siteProjects.map((p) => ({ ...p, stack: STACK[p.slug],
    ...(p.slug === "automatic-blueberry-sorter" && { cover: "/psp/blueberry-sorter-banner.webp", disc: "/psp/blueberry-sorter.webp" }) }))
const MENU = [["projects", "Projects"], ["experience", "Experience"], ["about", "About me"], ["contact", "Contact"]]
let sel = 0
const open = () => nav("#/" + MENU[sel][0])

// Skill logos, simplified and drawn on a 16x16 grid, then shown 3x with hard pixels (see drawPixelIcons).
// Embedded Hardware and VHDL have no logo of their own, so they get a chip and a logic gate.
const SKILL_ICON = { "C++": "cpp", Python: "python", "Embedded Hardware": "chip", VHDL: "gate", Linux: "tux", Quartus: "quartus", SolidWorks: "sw", "Git & GitHub": "git" }
const PX = {
    cpp: `<polygon points="8,.5 14.5,4.25 14.5,11.75 8,15.5 1.5,11.75 1.5,4.25" fill="#659AD2"/><polygon points="8,8 14.5,4.25 14.5,11.75 8,15.5" fill="#00599C"/><polygon points="8,8 14.5,11.75 8,15.5 1.5,11.75" fill="#004482"/>
        <path d="M7.4 5.6A2.7 2.7 0 1 0 7.4 10.4" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M8.6 8h3M10.1 6.5v3M11.9 8h3M13.4 6.5v3" stroke="#fff" stroke-width="1"/>`,
    python: `<rect x="1" y="4.5" width="7.5" height="6.5" rx="2" fill="#3776AB"/><rect x="4.5" y="1" width="7" height="6" rx="2" fill="#3776AB"/>
        <rect x="7.5" y="5" width="7.5" height="6.5" rx="2" fill="#FFD43B"/><rect x="4.5" y="9" width="7" height="6" rx="2" fill="#FFD43B"/>
        <circle cx="6.5" cy="3" r="1" fill="#fff"/><circle cx="9.5" cy="13" r="1" fill="#fff"/>`,
    chip: `<path d="M5 1v2M8 1v2M11 1v2M5 13v2M8 13v2M11 13v2M1 5h2M1 8h2M1 11h2M13 5h2M13 8h2M13 11h2" stroke="#c9ccd6" stroke-width="1.2"/><rect x="3" y="3" width="10" height="10" fill="#2b2f3a"/><circle cx="5.2" cy="5.2" r="1" fill="#8ea2ec"/>`,
    gate: `<rect x=".5" y=".5" width="15" height="15" rx="2" fill="#2b45b8"/><path d="M5 4h3a4 4 0 0 1 0 8H5z" fill="#fff"/><path d="M2 6h3M2 10h3M12 8h2.5" stroke="#fff" stroke-width="1.2"/>`,
    tux: `<ellipse cx="8" cy="8.5" rx="5" ry="6.5" fill="#1a1a1a"/><ellipse cx="8" cy="10.2" rx="3.3" ry="4.2" fill="#fff"/>
        <circle cx="6.6" cy="4.6" r="1.2" fill="#fff"/><circle cx="9.4" cy="4.6" r="1.2" fill="#fff"/><circle cx="6.8" cy="4.8" r=".55" fill="#000"/><circle cx="9.2" cy="4.8" r=".55" fill="#000"/>
        <ellipse cx="8" cy="6.8" rx="1.7" ry=".9" fill="#F5B800"/><ellipse cx="4.6" cy="14.8" rx="2.6" ry="1.1" fill="#F5B800"/><ellipse cx="11.4" cy="14.8" rx="2.6" ry="1.1" fill="#F5B800"/>`,
    quartus: `<rect x=".5" y=".5" width="15" height="15" rx="2" fill="#0071C5"/><circle cx="7.6" cy="7.4" r="3.6" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M9.4 9.4l3 3" stroke="#fff" stroke-width="1.8"/>`,
    sw: `<rect x=".5" y=".5" width="15" height="15" rx="2" fill="#DA291C"/><path d="M6.2 4.6H3.4v3.1h2.6v3.6H2.8M7.6 4.6l1.1 6.8 1.5-4.6 1.5 4.6 1.1-6.8" stroke="#fff" stroke-width="1.2" fill="none"/>`,
    git: `<rect x="3" y="3" width="10" height="10" rx="1.6" transform="rotate(45 8 8)" fill="#F05032"/><path d="M5.6 3.9L7.8 6.1V11M7.8 6.1l2.6 2.6" stroke="#fff" stroke-width="1.1" fill="none"/>
        <circle cx="7.8" cy="6.1" r="1.1" fill="#fff"/><circle cx="7.8" cy="11" r="1.1" fill="#fff"/><circle cx="10.4" cy="8.7" r="1.1" fill="#fff"/>`,
}
const pxImg = {}
function paintPixelIcon(c) {
    const img = (pxImg[c.dataset.px] ??= Object.assign(new Image(), {
        src: "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16">${PX[c.dataset.px]}</svg>`),
    }))
    img.decode().then(() => {
        const g = c.getContext("2d", { willReadFrequently: true })
        g.clearRect(0, 0, 16, 16); g.drawImage(img, 0, 0, 16, 16)
        const d = g.getImageData(0, 0, 16, 16)
        for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0   // no soft edges: every pixel on or off
        g.putImageData(d, 0, 0)
    }).catch(() => {})
}
const drawPixelIcons = (root) => root.querySelectorAll("canvas[data-px]").forEach(paintPixelIcon)
// the same icons as 16x16 canvases for the LCD's skills grid.
// shortcut: painted at startup and not redrawn when ready; the data-URI decode beats the model load, revisit if icons get slow
const lcdIcons = Object.fromEntries(SKILLS.map((s) => {
    const c = Object.assign(document.createElement("canvas"), { width: 16, height: 16 })
    c.dataset.px = SKILL_ICON[s.name] ?? "chip"; paintPixelIcon(c)
    return [s.name, c]
}))

const contact = `
<div class="contact">
    <p>contact me</p>
    <div>
        <a href="${GITHUB}" target="_blank" rel="noopener" aria-label="GitHub">${icon.github(17)}</a>
        <a href="${LINKEDIN}" target="_blank" rel="noopener" aria-label="LinkedIn">${icon.linkedin(17)}</a>
        <button type="button" data-email aria-label="Copy email address">${icon.mail(17)}</button>
        <a href="${RESUME}" target="_blank" rel="noopener" aria-label="Resume">${icon.file(17)}</a>
    </div>
    <small>scroll to zoom in</small>
</div>`

// sub-pages are dark unless the visitor picked light before (the label comes from CSS)
const theme = document.documentElement.dataset
try { theme.theme = localStorage.getItem("psp-theme") || "dark" } catch { theme.theme = "dark" }
const SUN = `<svg viewBox="0 0 13 13" width="26" height="26" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="M5 4h3v1h-3zM4 5h1v3h-1zM8 5h1v3h-1zM5 8h3v1h-3zM6 0h1v2h-1zM6 11h1v2h-1zM0 6h2v1h-2zM11 6h2v1h-2zM1 1h1v1h-1zM2 2h1v1h-1zM11 1h1v1h-1zM10 2h1v1h-1zM1 11h1v1h-1zM2 10h1v1h-1zM11 11h1v1h-1zM10 10h1v1h-1z"/></svg>`
const header = (key) => `
<header class="lcd-top">
    <a class="power" href="#/"><i></i> Jack Luk</a>
    <nav aria-label="Sections">${MENU.map(([k, l]) => `<a href="#/${k}" ${k === key ? 'aria-current="page"' : ""}>${k === key ? "▶\uFE0E " : ""}${l}</a>`).join("")}<button type="button" class="theme" data-theme-toggle aria-label="Light mode" aria-pressed="${theme.theme === "light"}">${SUN}</button><a class="esc" href="#/" aria-label="Back to the PSP"><b>○</b> Back <kbd>Esc</kbd></a></nav>
</header>`
const screenTitle = (t, sub) => `<div class="screen-title"><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ""}</div>`
const lcdImg = (p, cls = "") => `<figure class="lcd-img ${cls}"><img src="${p.src}" alt="${p.alt}" style="object-position:${p.position ?? "50% 50%"}" data-zoom="${p.src}" data-alt="${p.alt}" loading="lazy">${p.caption ? `<figcaption>${p.caption}</figcaption>` : ""}</figure>`
const table = (s) => `<dl class="ctrl">${pairs(s).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`
const foot = `<footer class="lcd-foot">${contact}</footer>`

const views = {
    "": () => `
<section class="room">
    <div class="console">
        <div class="bezel">
            <p class="bezel-label"><i></i>NIGHT SKY · DOT MATRIX</p>
            <div class="screen">
                ${skyHTML("screen-sky")}
                <div class="screen-ui">
                    <h1>JACK LUK</h1>
                    <p class="screen-sub">Systems Engineering @ SFU<br>Embedded Systems &amp; Edge AI</p>
                    <ul class="screen-menu" role="menu">${MENU.map(([k, l], i) => `<li role="none"><a role="menuitem" href="#/${k}" data-sel="${i}" class="${i === sel ? "on" : ""}">${l}</a></li>`).join("")}</ul>
                </div>
            </div>
        </div>
        <p class="brand">Jack <b>Luk</b></p>
        <div class="controls">
            <div class="dpad" aria-label="D-pad">
                <button type="button" class="up" data-pad="-1" aria-label="Up"></button>
                <button type="button" class="down" data-pad="1" aria-label="Down"></button>
                <button type="button" class="left" data-pad="-1" aria-label="Left"></button>
                <button type="button" class="right" data-pad="1" aria-label="Right"></button>
                <i></i>
            </div>
            <div class="ab">
                <button type="button" class="b" data-pad="-1" aria-label="B: previous">B</button>
                <button type="button" class="a" data-go aria-label="A: open">A</button>
            </div>
        </div>
        <div class="pills">
            <button type="button" data-pad="1"><i></i>SELECT</button>
            <button type="button" data-go><i></i>START</button>
        </div>
        <div class="grille" aria-hidden="true">${"<i></i>".repeat(6)}</div>
    </div>
    ${contact}
</section>`,

    projects: (slug) => {
        if (slug) return booklet(projects.find((p) => p.slug === slug) ?? projects[0])
        return `${header("projects")}
<main class="lcd">
    ${screenTitle("Select a cartridge", "Hardware, firmware and machine learning, each with a short instruction booklet.")}
    <article class="now-box">
        <p class="blink-tag">● WORKING ON</p>
        <h2>${CURRENT.title}</h2>
        <p>${CURRENT.text}</p>
        ${table(CURRENT.specs)}
    </article>
    <div class="carts">
    ${projects.map((p, i) => `
        <a class="cart" href="#/projects/${p.slug}">
            <span class="ridges" aria-hidden="true"></span>
            <span class="label">
                ${lcdImg({ src: p.cover, alt: "", position: p.coverPosition }, "label-img")}
                <span class="label-text"><small>No. 0${i + 1} · ${p.type}</small><b>${p.title}</b></span>
            </span>
            <span class="cart-blurb">${p.blurb}</span>
        </a>`).join("")}
    </div>
</main>${foot}`
    },

    experience: () => `${header("experience")}
<main class="lcd">
    ${screenTitle("Save files", "Where I’ve worked, built and led. Open a file to see more.")}
    <div class="saves">
    ${experience.map((e, i) => `
        <details class="save" ${i === 0 ? "open" : ""}>
            <summary>
                <span class="slot">FILE ${i + 1}</span>
                <img class="save-logo" src="${e.logo}" alt="${e.org.split(" · ")[0]} logo">
                <span class="save-name"><b>${e.role}</b><small>${e.org}</small></span>
                <span class="chev" aria-hidden="true">▼</span>
            </summary>
            <div class="save-body">
                <p>${e.description}</p>
                ${e.points ? `<ul>${e.points.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
                ${e.awards ? `<p class="badge">★ ${e.awards}</p>` : ""}
                ${EXP_PHOTOS[e.slug]?.length ? `<div class="save-photos">${EXP_PHOTOS[e.slug].map((p) => lcdImg(p)).join("")}</div>` : ""}
            </div>
        </details>`).join("")}
    </div>
</main>${foot}`,

    about: () => `${header("about")}
<main class="lcd">
    ${screenTitle("About Me")}
    <section class="profile">
        ${lcdImg(ABOUT.photo, "portrait")}
        <div class="profile-text">
            <dl class="ctrl">
                <div><dt>NAME</dt><dd>Jack Luk</dd></div>
                <div><dt>MAJOR</dt><dd>Systems Engineering @ SFU</dd></div>
                <div><dt>YEAR</dt><dd>Second</dd></div>
                <div><dt>FOCUS</dt><dd>Embedded Systems &amp; Edge AI</dd></div>
            </dl>
            <p class="lead">${ABOUT.lead}</p>
            <p>${ABOUT.text}</p>
            <p class="life">${ABOUT.life}</p>
        </div>
    </section>
    <h2 class="sub-title">Skills</h2>
    <div class="inventory">${SKILLS.map((s) => `<div class="slot-item"><canvas class="glyph" width="16" height="16" data-px="${SKILL_ICON[s.name] ?? "chip"}" aria-hidden="true"></canvas><b>${s.name}</b><small>${s.note}</small></div>`).join("")}</div>
    ${ALBUMS.map((a) => `
    <section class="album">
        <h2 class="sub-title">${a.title}</h2>
        <div class="album-grid">${a.photos.map((p) => lcdImg(p)).join("")}</div>
    </section>`).join("")}
</main>${foot}`,

    contact: () => `${header("contact")}
<main class="lcd">
    ${screenTitle("Contact")}
    <ul class="contact-list">
        <li><button type="button" data-email>${icon.mail(17)} Email: ${EMAIL}</button></li>
        <li><a href="${LINKEDIN}" target="_blank" rel="noopener">${icon.linkedin(17)} LinkedIn</a></li>
        <li><a href="${GITHUB}" target="_blank" rel="noopener">${icon.github(17)} GitHub</a></li>
        <li><a href="${RESUME}" target="_blank" rel="noopener">${icon.file(17)} Resume</a></li>
    </ul>
</main>`,
}

// Router. The home view stays mounted and every page is drawn on the PSP's own screen (psp.show). Without
// WebGL each route is a plain full page, like the other prototypes.
const app = document.getElementById("app")
let psp = null, no3d = false, skies = [], current = ""
const lcdData = { projects, experience, current: [{ ...CURRENT, slug: "now", stack: STACK.now, disc: "/psp/face-lock-disc.webp" },   // disc art only, shown nowhere else
        { slug: "realsense", title: "Racerbot Vision", text: "YOLO on a Jetson tracks rival cars and track barriers for the SFU Racerbot, with the RealSense depth camera giving each car's position, speed and predicted path.",
            stack: ["YOLO", "TensorRT", "ROS 2", "RealSense D435i"], disc: "/psp/realsense-disc.webp" }],
    about: ABOUT, skills: SKILLS, expPhotos: EXP_PHOTOS, contact: { email: EMAIL, github: GITHUB, linkedin: LINKEDIN, resume: RESUME }, icon: (n) => lcdIcons[n], pairs }
// Touch screens never change the address: iPhone Safari reloaded the whole page after every hash change, so there the
// pages switch in place and the URL stays as opened. Elsewhere the hash keeps back / forward and shared links working.
const inPlace = matchMedia("(pointer: coarse)").matches
let here = location.hash
const nav = (h) => { if (!inPlace) return void (location.hash = h); here = h; route() }
function render(html, page) {
    psp?.unmount(); psp = null
    skies.forEach((f) => f())
    app.innerHTML = html
    document.body.dataset.page = page || "home"
    skies = [...app.querySelectorAll("[data-sky]")].map(mountSky)
    drawPixelIcons(app)
    if (!history.state?.keep) scrollTo(0, 0)
}
function route() {
    const [hashPage = "", slug] = here.replace(/^#\/?/, "").split("/")
    const page = Object.hasOwn(views, hashPage) ? hashPage : ""
    const inside = page && !no3d
    current = inside ? page : ""
    if (page && !inside) return render(views[page](slug), page)
    if (!psp) {
        render(views[""](), "")
        psp = mountPSP(document.querySelector(".room"), { menu: MENU, getSel: () => sel, choose, open, onFail, data: lcdData, nav })
        if (!psp) return onFail()
        document.querySelectorAll("[data-sel]").forEach((a) => a.addEventListener("pointerenter", () => choose(+a.dataset.sel)))
        document.querySelector(".room").append(Object.assign(document.createElement("div"), { className: "sr-copy" }))
    }
    const i = MENU.findIndex(([k]) => k === page)
    if (i >= 0) choose(i)
    psp.show(page, slug)
    // the LCD is a canvas: screen readers get the same page as text
    document.querySelector(".sr-copy").innerHTML = page ? views[page](slug).replace(/ (src|srcset)=/g, " data-$1=") : ""   // alt text only: no second copy of every photo
}
function onFail() { no3d = true; if (current) route() }   // no WebGL / model failed: sub-pages go back to full pages
addEventListener("hashchange", () => { here = location.hash; route() })

function choose(i) {
    sel = (i + MENU.length) % MENU.length
    document.querySelectorAll("[data-sel]").forEach((a) => a.classList.toggle("on", +a.dataset.sel === sel))
}
document.addEventListener("click", (e) => {
    const pad = e.target.closest("[data-pad]")
    if (pad) choose(sel + +pad.dataset.pad)
    if (e.target.closest("[data-go]")) open()
    if (e.target.closest("[data-theme-toggle]")) {
        theme.theme = theme.theme === "dark" ? "light" : "dark"
        try { localStorage.setItem("psp-theme", theme.theme) } catch {}
        document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.setAttribute("aria-pressed", theme.theme === "light"))
    }
})
addEventListener("keydown", (e) => {
    if (psp || !document.querySelector(".console")) return   // the 3D PSP takes its own keys (psp3d.js)
    if (["ArrowUp", "ArrowLeft", "w", "a", "W", "A"].includes(e.key)) { e.preventDefault(); choose(sel - 1) }
    if (["ArrowDown", "ArrowRight", "s", "d", "S", "D"].includes(e.key)) { e.preventDefault(); choose(sel + 1) }
    if (e.key === "Enter" && !e.target.closest("a,button")) open()
})

function booklet(p) {
    const i = projects.indexOf(p)
    return `${header("projects")}
<main class="lcd booklet">
    <a class="back" href="#/projects">◀\uFE0E Back to cartridges</a>
    <header class="book-cover">
        ${lcdImg({ src: p.cover, alt: p.title, position: p.coverPosition }, "book-img")}
        <div>
            <p class="mini">Instruction booklet · No. 0${i + 1}</p>
            <h1>${p.title}</h1>
            <p>${p.summary}</p>
            ${table(p.stats)}
            ${p.github ? `<a class="btn-a" href="${p.github}" target="_blank" rel="noopener">${icon.github(16)} View on GitHub</a>` : ""}
        </div>
    </header>
    <article class="manual">${p.content.replace(/<p><a [^>]*github[^>]*>.*?<\/a><\/p>/, "")}</article>
</main>${foot}`
}

route()

// The sub-pages, drawn on the PSP's own LCD (960 x 540 units; psp3d.js draws this layer at 2x so text stays sharp).
// A tab bar on top, the PSP button legend at the bottom, and the page in between: Projects is a cartridge list with a
// preview (✕ opens the booklet), Experience and About scroll, Contact is four links. psp3d.js calls draw() only when
// key() changes.
const W = 960, H = 540, TOP = 50, BOT = 44, BODY = H - TOP - BOT
const C = ["#0f1a4d", "#2b45b8", "#8ea2ec", "#d6def9"]
const PIX = "Silkscreen, monospace", MONO = '"Cascadia Mono", Consolas, ui-monospace, monospace'
const CROSS = "#6b8cff", CIRCLE = "#ff4d63", TRIANGLE = "#3fd6a0"
const TABS = [["projects", "PROJECTS"], ["experience", "EXPERIENCE"], ["about", "ABOUT ME"], ["contact", "CONTACT"]]
// the GitHub mark (24-unit box), same path as shared/common.js
const GH = new Path2D("M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z")

export function lcdPages({ data, nav, onChange, say }) {
    const { projects, experience, current, about, skills, expPhotos, icon, pairs, contact } = data
    const carts = [...current.map((c) => ({ slug: c.slug, title: c.title, type: "Working on", wip: true, blurb: c.text, stack: c.stack, disc: c.disc })), ...projects]
    const links = [
        ["EMAIL", contact.email, "COPY", () => { navigator.clipboard?.writeText(contact.email); say("EMAIL COPIED: " + contact.email.toUpperCase()) }],
        ["LINKEDIN", contact.linkedin.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), "OPEN", () => open(contact.linkedin, "_blank", "noopener")],
        ["GITHUB", contact.github.replace(/^https?:\/\//, ""), "OPEN", () => open(contact.github, "_blank", "noopener")],
        ["RESUME", contact.resume.split("/").pop(), "OPEN", () => open(contact.resume, "_blank", "noopener")],
    ]
    const st = { page: "", slug: "", sel: current.length, csel: 0, scroll: 0, max: 0, ver: 0, zoom: null }   // zoom: src of an enlarged picture
    let hits = []                                   // [x, y, w, h, fn] in LCD units, rebuilt by every draw
    const imgs = {}
    const img = (src) => {
        if (!src) return null
        let i = imgs[src]
        if (!i) { i = imgs[src] = new Image(); i.onload = () => { imgs[src] = fit(i, src); st.ver++; onChange() }; i.src = src }
        return i.complete && i.naturalWidth ? i : null
    }
    // Photos are kept at most 1400px (about what an enlarged one covers on the 2x text layer), not full size: every
    // page's photos decoded at full size were enough for a phone browser to kill and reload the tab. A scanned
    // black-on-white diagram is inverted here, once, with the paper made see-through, so its lines read light on the LCD.
    function fit(im, src) {
        if (/\.svg(\?|$)/i.test(src)) return im          // vector: drawn sharp at any size
        const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight))
        const c = Object.assign(document.createElement("canvas"), { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) })
        const x = c.getContext("2d", { willReadFrequently: true })
        x.drawImage(im, 0, 0, c.width, c.height)
        let paper = false
        try {
            const [r, gg, bl, a] = x.getImageData(0, 0, 1, 1).data
            if ((paper = a > 250 && r + gg + bl > 720)) {
                const d = x.getImageData(0, 0, c.width, c.height)
                for (let j = 0; j < d.data.length; j += 4) {
                    const v = 255 - Math.min(d.data[j], d.data[j + 1], d.data[j + 2])   // ink strength
                    d.data[j] = 255 - d.data[j]; d.data[j + 1] = 255 - d.data[j + 1]; d.data[j + 2] = 255 - d.data[j + 2]; d.data[j + 3] = v
                }
                x.putImageData(d, 0, 0)
            }
        } catch {}                                         // unreadable (cross-origin): show it as it is
        if (k === 1 && !paper) return im
        return Object.assign(c, { naturalWidth: c.width, naturalHeight: c.height, complete: true, src })
    }
    // project write-ups are HTML: keep headings, paragraphs and list items as plain text, and every picture/diagram
    const blocks = (html) => [...new DOMParser().parseFromString(html, "text/html").body.querySelectorAll("h1,h2,h3,h4,p,li,img")]
        .filter((n) => n.tagName === "IMG" || (!n.querySelector("p") && n.textContent.trim() && !/github\.com/.test(n.innerHTML)))
        .map((n) => n.tagName === "IMG" ? { kind: "img", src: n.getAttribute("src"), alt: n.alt, w: +n.getAttribute("width") || 4, h: +n.getAttribute("height") || 3 }
            : { kind: /^H/.test(n.tagName) ? "h" : n.tagName === "LI" ? "li" : "p", text: n.textContent.trim().replace(/\s+/g, " ") })
    const booklet = {}
    const cart = () => carts.find((c) => c.slug === st.slug)
    const tab = () => TABS.findIndex(([k]) => k === st.page)

    // ---------- drawing helpers ----------
    let g
    const font = (px, fam = MONO, w = 400) => (g.font = `${w} ${px}px ${fam}`)
    function lines(text, w) {
        const out = []; let line = ""
        for (const word of String(text).split(" ")) {
            const t = line ? line + " " + word : word
            if (g.measureText(t).width > w && line) { out.push(line); line = word } else line = t
        }
        if (line) out.push(line)
        return out
    }
    function para(text, x, y, w, px = 17, lh = 1.45, color = C[3], fam = MONO) {
        font(px, fam); g.fillStyle = color; g.textAlign = "left"; g.textBaseline = "top"
        for (const l of lines(text, w)) { g.fillText(l, x, y); y += px * lh }
        return y
    }
    function cover(im, x, y, w, h, pos = "50% 50%") {
        g.fillStyle = "rgba(2,4,14,.8)"; g.fillRect(x, y, w, h)
        if (im) {
            const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s
            const [px, py] = pos.split(" ").map((v) => parseFloat(v) / 100)
            g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip()
            g.drawImage(im, x + (w - iw) * (isNaN(px) ? 0.5 : px), y + (h - ih) * (isNaN(py) ? 0.5 : py), iw, ih); g.restore()
        }
        g.strokeStyle = C[1]; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2)
    }
    function table(spec, x, y, w) {
        for (const [k, v] of pairs(spec)) {
            font(11, PIX); const kl = lines(k.toUpperCase(), 130)
            font(15); const vl = lines(v, w - 150)
            const h = Math.max(kl.length * 15, vl.length * 21) + 12
            g.fillStyle = "rgba(29,51,86,.7)"; g.fillRect(x, y, 140, h - 2)
            g.fillStyle = "rgba(15,29,56,.75)"; g.fillRect(x + 142, y, w - 142, h - 2)
            font(11, PIX); g.fillStyle = C[2]; kl.forEach((l, i) => g.fillText(l, x + 8, y + 8 + i * 15))
            font(15); g.fillStyle = "#fff"; vl.forEach((l, i) => g.fillText(l, x + 150, y + 6 + i * 21))
            y += h
        }
        return y
    }
    function heading(text, x, y, w) {
        font(18, PIX); g.fillStyle = "#fff"; g.textBaseline = "top"; g.fillText(text.toUpperCase(), x, y)
        g.fillStyle = C[1]; g.fillRect(x, y + 26, w, 3)
        return y + 40
    }
    let off = 0                                     // content -> LCD y while the page is drawn (it scrolls)
    const hit = (x, y, w, h, fn) => hits.push([x, y + off, w, h, fn])
    // a button: filled pill, optional leading glyph (a key like ✕, or the GitHub mark), returns its right edge
    function pill(x, y, text, fn, { fill = C[1], ink = "#fff", key = "", keyColor = CROSS, gh = false } = {}) {
        font(14, PIX); const kk = key ? g.measureText(key).width + 10 : 0, kw = kk + (gh ? 26 : 0), w = kw + g.measureText(text).width + 32, h = 34
        g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill()
        g.strokeStyle = keyColor; g.lineWidth = 2; g.stroke()
        g.textBaseline = "middle"; g.textAlign = "left"
        if (key) { g.fillStyle = keyColor; g.fillText(key, x + 16, y + h / 2 + 1) }
        if (gh) { g.save(); g.translate(x + 14 + kk, y + 7); g.scale(20 / 24, 20 / 24); g.fillStyle = ink; g.fill(GH); g.restore() }
        g.fillStyle = ink; g.fillText(text, x + 16 + kw, y + h / 2 + 1); g.textBaseline = "top"
        hit(x, y, w, h, fn)
        return x + w
    }
    const github = (c) => c.github && (() => open(c.github, "_blank", "noopener"))
    const fun = (c) => /fun/i.test(c.type ?? "")
    // the project still in progress: one green line instead of a spec sheet
    const wip = (x, y) => { font(16, PIX); g.fillStyle = TRIANGLE; g.textBaseline = "top"; g.textAlign = "left"; g.fillText("CURRENTLY WORKING ON...", x, y); return y + 22 }
    // the key stack as small outlined pills, wrapping onto a new line when the row is full; returns the bottom
    function stackPills(items, x, y, w) {
        font(12, PIX); let px = x
        for (const t of items) {
            const pw = g.measureText(t.toUpperCase()).width + 22
            if (px + pw > x + w) { px = x; y += 32 }
            g.fillStyle = "rgba(43,69,184,.28)"; g.beginPath(); g.roundRect(px, y, pw, 26, 13); g.fill()
            g.strokeStyle = C[1]; g.lineWidth = 1.5; g.stroke()
            g.fillStyle = C[3]; g.textBaseline = "middle"; g.fillText(t.toUpperCase(), px + 11, y + 14); g.textBaseline = "top"
            px += pw + 8
        }
        return y + 26
    }
    // the GitHub button: the △ key in a dark green disc on a slightly lighter green pill, then the GitHub mark
    function ghPill(x, y, c) {
        const w = 82, h = 34
        g.fillStyle = "#17694a"; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill()
        g.strokeStyle = TRIANGLE; g.lineWidth = 2; g.stroke()
        g.fillStyle = "#0b3f2b"; g.beginPath(); g.arc(x + 19, y + h / 2, 13, 0, Math.PI * 2); g.fill()
        g.strokeStyle = TRIANGLE; g.lineWidth = 2.5; g.lineJoin = "round"
        g.beginPath(); g.moveTo(x + 19, y + 10); g.lineTo(x + 25.5, y + 21.5); g.lineTo(x + 12.5, y + 21.5); g.closePath(); g.stroke()
        g.save(); g.translate(x + 41, y + 6); g.scale(22 / 24, 22 / 24); g.fillStyle = "#fff"; g.fill(GH); g.restore()
        hit(x, y, w, h, github(c))
        return x + w
    }

    // ---------- screens: each draws in content coordinates (y from 0) and returns its height ----------
    function projectList() {
        const rowH = 62, lx = 24, lw = 372
        carts.forEach((c, i) => {
            const y = 8 + i * rowH, on = i === st.sel
            g.fillStyle = on ? C[1] : "rgba(10,18,60,.55)"; g.fillRect(lx, y, lw, rowH - 8)
            if (on) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(lx + 1, y + 1, lw - 2, rowH - 10) }
            const ty = c.wip ? y + 26 : y + 19
            font(11, PIX); g.fillStyle = TRIANGLE; g.textBaseline = "top"; g.textAlign = "left"
            if (c.wip) g.fillText("● WORKING ON", lx + 40, y + 8)
            font(16, PIX); g.fillStyle = "#fff"
            const t = lines(c.title.toUpperCase(), lw - 70)[0]
            g.fillText(t, lx + 40, ty)
            if (fun(c)) { const tx = lx + 40 + g.measureText(t).width + 20; font(11, PIX); g.fillStyle = on ? "#fff" : C[2]; g.fillText("● FOR FUN", tx, ty + 3) }
            if (on) { font(18, PIX); g.fillText("▶\uFE0E", lx + 12, y + 18); font(11, PIX); g.textAlign = "right"; g.fillText("OPEN ›", lx + lw - 12, y + 7); g.textAlign = "left" }
            hit(lx, y, lw, rowH - 8, () => (i === st.sel ? select() : (st.sel = i, st.ver++)))
        })
        // the preview: cover, title, then the two buttons right under it so they're the first thing you see
        const c = carts[st.sel], x = 424, w = W - x - 24
        let y = 8
        if (c.cover) { cover(img(c.cover), x, y, w, 170, c.coverPosition); hit(x, y, w, 170, select); y += 184 }
        font(22, PIX); g.fillStyle = "#fff"; g.textBaseline = "top"
        for (const l of lines(c.title.toUpperCase(), w)) { g.fillText(l, x, y); y += 28 }
        let bx = pill(x, y + 4, "VIEW MORE", select, { key: "✕" })
        if (c.github) bx = ghPill(bx + 12, y + 4, c)
        if (fun(c)) { font(13, PIX); g.fillStyle = "#9aa3b8"; g.textBaseline = "middle"; g.fillText("FOR FUN", bx + 16, y + 22); g.textBaseline = "top" }
        y = para(c.summary || c.blurb, x, y + 52, w, 16)     // the fuller description: the preview has the room
        if (c.stack) y = stackPills(c.stack, x, y + 10, w)
        if (!c.cover) y = wip(x, y + 16)
        return BODY
    }
    function projectBooklet() {
        const c = cart(), i = carts.indexOf(c), x = 24, w = W - 48
        let y = 6
        font(12, PIX); g.fillStyle = C[2]; g.textBaseline = "top"; g.textAlign = "left"
        g.fillText(c.wip ? "‹ ALL CARTRIDGES   ·   WORKING ON" : `‹ ALL CARTRIDGES   ·   INSTRUCTION BOOKLET NO.0${i - current.length + 1}`, x, y)
        hit(x, y, 260, 18, () => nav("#/projects"))
        y += 26
        if (c.github) ghPill(W - 24 - 82, y - 2, c)
        font(30, PIX); g.fillStyle = "#fff"; g.textBaseline = "top"; g.textAlign = "left"
        for (const l of lines(c.title.toUpperCase(), c.github ? w - 104 : w)) { g.fillText(l, x, y); y += 36 }
        y += 8
        if (!c.cover) return wip(x, para(c.blurb, x, y, w) + 16) + 16
        const iw = 380, ih = 236
        cover(img(c.cover), x, y, iw, ih, c.coverPosition); hit(x, y, iw, ih, () => enlarge(c.cover))
        let ry = para(c.summary, x + iw + 24, y, w - iw - 24, 16)
        ry = table(c.stats, x + iw + 24, ry + 10, w - iw - 24)
        y = Math.max(y + ih, ry) + 24
        let n = 0
        for (const b of (booklet[c.slug] ??= blocks(c.content))) {
            if (b.kind === "h") y = heading(`${++n}  ${b.text}`, x, y + 10, w)
            else if (b.kind === "li") { font(17); g.fillStyle = C[2]; g.fillText("■", x + 4, y + 2); y = para(b.text, x + 26, y, w - 26) + 4 }
            else if (b.kind === "img") y = figure(b, x, y + 6, w) + 14
            else y = para(b.text, x, y, w) + 10
        }
        return y + 16
    }
    // a picture or diagram from the write-up, at most full width and 320 tall, straight on the page with its alt text
    // as the caption. The SVG diagrams are already drawn for a dark page; a scanned black-on-white one is inverted and
    // screened in, so its paper drops out and the lines read light.
    const pic = (im, x, y, w, h) => im && g.drawImage(im, x, y, w, h)
    const enlarge = (src) => { st.zoom = src; st.ver++ }
    function figure(b, x, y, w) {
        const k = Math.min(1, w / b.w, 320 / b.h), iw = b.w * k, ih = b.h * k, ix = x + (w - iw) / 2
        pic(img(b.src), ix, y, iw, ih)
        hit(ix, y, iw, ih, () => enlarge(b.src))
        y += ih + 10
        if (b.alt) y = para(b.alt, x, y, w, 13, 1.4, C[2])
        return y
    }
    function contactPage() {
        const x = 24, w = W - 48, rh = 74
        let y = 8
        font(13, PIX); g.fillStyle = C[2]; g.textBaseline = "top"; g.textAlign = "left"
        g.fillText("GET IN TOUCH  ·  ▲▼ CHOOSE, ✕ TO OPEN (EMAIL COPIES)", x, y)
        y += 30
        links.forEach(([k, v, act, fn], i) => {
            const on = i === st.csel
            g.fillStyle = on ? C[1] : "rgba(10,18,60,.55)"; g.fillRect(x, y, w, rh - 10)
            if (on) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, rh - 12) }
            if (k === "GITHUB") { g.save(); g.translate(x + 18, y + 20); g.scale(24 / 24, 24 / 24); g.fillStyle = "#fff"; g.fill(GH); g.restore() }
            else { font(18, PIX); g.fillStyle = "#fff"; g.fillText(k === "EMAIL" ? "@" : k === "LINKEDIN" ? "in" : "▤", x + 20, y + 22) }
            font(12, PIX); g.fillStyle = on ? "#fff" : C[2]; g.fillText(k, x + 66, y + 12)
            font(20, MONO); g.fillStyle = "#fff"; g.fillText(v, x + 66, y + 30)
            font(13, PIX); g.textAlign = "right"; g.fillStyle = on ? "#fff" : C[2]; g.fillText(`${on ? "✕ " : ""}${act} ›`, x + w - 18, y + 26); g.textAlign = "left"
            hit(x, y, w, rh - 10, () => { st.csel = i; st.ver++; fn() })
            y += rh
        })
        return y
    }
    function experiencePage() {
        const x = 24, w = W - 48
        let y = 8
        experience.forEach((e, i) => {
            g.fillStyle = "rgba(15,29,56,.8)"; g.fillRect(x, y, w, 64)
            g.fillStyle = C[1]; g.fillRect(x, y, 84, 64)
            font(12, PIX); g.fillStyle = "#fff"; g.textBaseline = "top"; g.textAlign = "center"; g.fillText(`FILE ${i + 1}`, x + 42, y + 26)
            g.textAlign = "left"
            const logo = img(e.logo)
            g.fillStyle = "#fff"; g.fillRect(x + 98, y + 10, 44, 44)
            if (logo) { const s = Math.min(40 / logo.naturalWidth, 40 / logo.naturalHeight); g.drawImage(logo, x + 120 - logo.naturalWidth * s / 2, y + 32 - logo.naturalHeight * s / 2, logo.naturalWidth * s, logo.naturalHeight * s) }
            font(18, PIX); g.fillStyle = "#fff"; g.fillText(e.role.toUpperCase(), x + 158, y + 12)
            font(15); g.fillStyle = C[2]; g.fillText(e.org, x + 158, y + 38)
            y += 78
            y = para(e.description, x, y, w) + 6
            for (const p of e.points ?? []) { font(17); g.fillStyle = C[2]; g.fillText("■", x + 4, y + 2); y = para(p, x + 26, y, w - 26) + 4 }
            if (e.awards) y = para("★ " + e.awards, x, y + 4, w, 16, 1.45, "#ffd36b") + 4
            const ph = expPhotos[e.slug] ?? []
            if (ph.length) {
                const pw = (w - 12 * (ph.length - 1)) / ph.length, phH = Math.min(170, pw * 0.62)
                ph.forEach((p, k) => cover(img(p.src), x + k * (pw + 12), y + 8, pw, phH, p.position))
                y += phH + 16
            }
            y += 26
        })
        return y
    }
    function aboutPage() {
        const x = 24, w = W - 48, pw = 250, ph = 300
        let y = 8
        cover(img(about.photo.src), x, y, pw, ph, about.photo.position)
        const rx = x + pw + 24, rw = w - pw - 24
        let ry = table("NAME: Jack Luk · MAJOR: Systems Engineering @ SFU · YEAR: Second · FOCUS: Embedded Systems & Edge AI", rx, y, rw)
        font(20, PIX); g.fillStyle = "#fff"
        for (const l of lines(about.lead.toUpperCase(), rw)) { g.fillText(l, rx, ry + 14); ry += 26 }
        ry = para(about.text, rx, ry + 22, rw)
        ry = para(about.life, rx, ry + 8, rw)
        y = Math.max(y + ph, ry) + 24
        y = heading("Skills", x, y, w)
        const cols = 4, cw = (w - 12 * (cols - 1)) / cols, ch = 132
        skills.forEach((s, i) => {
            const cx = x + (i % cols) * (cw + 12), cy = y + Math.floor(i / cols) * (ch + 12)
            g.fillStyle = "rgba(15,29,56,.8)"; g.fillRect(cx, cy, cw, ch)
            g.strokeStyle = "rgba(74,95,128,.9)"; g.lineWidth = 2; g.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2)
            const ic = icon(s.name)
            if (ic) { g.imageSmoothingEnabled = false; g.drawImage(ic, cx + 12, cy + 12, 40, 40); g.imageSmoothingEnabled = true }
            font(13, PIX); g.fillStyle = "#fff"; g.textBaseline = "top"; g.fillText(s.name.toUpperCase(), cx + 12, cy + 60)
            para(s.note, cx + 12, cy + 80, cw - 24, 13, 1.35, C[2])
        })
        return y + Math.ceil(skills.length / cols) * (ch + 12) + 8
    }

    // ---------- frame: tab bar, legend, scrolled page ----------
    function draw(ctx, msg) {
        g = ctx; hits = []
        g.clearRect(0, 0, W, H); g.textBaseline = "top"; g.textAlign = "left"
        // page
        const body = !st.page ? null : st.page === "projects" ? (st.slug ? projectBooklet : projectList) : st.page === "experience" ? experiencePage : st.page === "contact" ? contactPage : aboutPage
        off = TOP + 8 - st.scroll
        g.save(); g.beginPath(); g.rect(0, TOP, W, BODY); g.clip(); g.translate(0, off)
        const h = body ? body() : 0
        g.restore(); off = 0
        st.max = Math.max(0, h - BODY + 16)
        if (st.scroll > st.max) { st.scroll = st.max; return draw(ctx, msg) }
        if (st.max) {   // scroll bar
            const th = Math.max(30, BODY * BODY / (h + 16)), ty = TOP + 4 + (BODY - 8 - th) * (st.scroll / st.max)
            g.fillStyle = "rgba(142,162,236,.25)"; g.fillRect(W - 8, TOP + 4, 4, BODY - 8); g.fillStyle = C[2]; g.fillRect(W - 8, ty, 4, th)
        }
        if (st.zoom) {   // an enlarged picture over the page: click it or press ○ to close
            hits = []
            g.fillStyle = "#02040b"; g.fillRect(0, TOP, W, BODY)
            const im = img(st.zoom)
            if (im) {
                const k = Math.min((W - 32) / im.naturalWidth, (BODY - 24) / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k
                pic(im, (W - iw) / 2, TOP + (BODY - ih) / 2, iw, ih)
            }
            hit(0, TOP, W, BODY, () => enlarge(null))
        }
        // top bar
        g.fillStyle = "rgba(4,8,24,.92)"; g.fillRect(0, 0, W, TOP); g.fillStyle = C[1]; g.fillRect(0, TOP - 3, W, 3)
        // home icon: roof, house body, door cut-out
        const hy = TOP / 2 - 1
        g.fillStyle = "#fff"; g.beginPath(); g.moveTo(17, hy - 2); g.lineTo(28, hy - 11); g.lineTo(39, hy - 2); g.closePath(); g.fill()
        g.fillRect(20, hy - 3, 16, 12); g.fillStyle = "rgba(4,8,24,.92)"; g.fillRect(26, hy + 2, 5, 7)
        font(15, PIX); g.fillStyle = "#fff"; g.fillText("JACK LUK", 48, 16)
        hit(0, 0, 150, TOP, () => nav("#/"))
        let tx = 230
        TABS.forEach(([k, label], i) => {
            font(15, PIX); const tw = g.measureText(label).width + 28, on = i === tab()
            if (on) { g.fillStyle = C[1]; g.fillRect(tx, 9, tw, TOP - 18) }
            g.fillStyle = on ? "#fff" : C[2]; g.fillText(label, tx + 14, 16)
            hit(tx, 0, tw, TOP, () => nav("#/" + k))
            tx += tw + 8
        })
        const d = new Date()
        font(15, PIX); g.fillStyle = "#fff"; g.textAlign = "right"
        g.fillText(`${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`, W - 66, 16)
        g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(W - 54, 16, 30, 15); g.fillStyle = "#fff"; g.fillRect(W - 23, 20, 3, 7)
        for (let i = 0; i < 3; i++) g.fillRect(W - 51 + i * 9, 19, 7, 9)
        // legend
        g.textAlign = "left"; g.fillStyle = "rgba(4,8,24,.92)"; g.fillRect(0, H - BOT, W, BOT); g.fillStyle = C[1]; g.fillRect(0, H - BOT, W, 3)
        font(14, PIX)
        if (msg) { g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(msg, W / 2, H - 28) }
        else {
            const list = st.page === "projects" && !st.slug, pick = list || st.page === "contact"
            const gh = st.page === "projects" && (st.slug ? cart() : carts[st.sel])?.github
            const items = [["L R", C[3], "TABS"]]
            if (st.slug) items.push(["◀\uFE0E▶\uFE0E", C[3], "PROJECT"])
            items.push(["▲▼", C[3], pick ? "CHOOSE" : "SCROLL"])
            if (pick) items.push(["✕", CROSS, st.page === "contact" ? (st.csel ? "OPEN" : "COPY") : "VIEW MORE"])
            if (gh) items.push(["△", TRIANGLE, "GITHUB"])
            items.push(["○", CIRCLE, "BACK"])
            let lx = 24
            for (const [k, col, t] of items) {
                g.fillStyle = col; g.fillText(k, lx, H - 28); lx += g.measureText(k).width + 8
                g.fillStyle = C[3]; g.fillText(t, lx, H - 28); lx += g.measureText(t).width + 30
            }
        }
        g.textAlign = "left"
    }

    // ---------- input ----------
    function select() {
        if (st.page === "contact") return links[st.csel][3]()
        if (st.page === "projects" && !st.slug) return nav("#/projects/" + carts[st.sel].slug)
    }
    const scrollBy = (d) => { st.scroll = Math.round(Math.min(st.max, Math.max(0, st.scroll + d))) }   // key() includes scroll: redraws only on a real change
    let wheelAcc = 0
    return {
        show(page, slug) {
            const same = page === st.page && (slug ?? "") === st.slug
            if (!same) { st.scroll = 0; st.zoom = null }
            st.page = page; st.slug = slug ?? ""
            if (page === "projects") { const i = carts.findIndex((c) => c.slug === slug); if (i >= 0) st.sel = i }
            st.ver++
        },
        get page() { return st.page },
        get selected() { return st.page === "projects" ? (st.slug || carts[st.sel].slug) : null },
        carts,
        key: (msg) => `${st.page}|${st.slug}|${st.sel}|${st.scroll}|${st.ver}|${msg}|${new Date().getMinutes()}`,
        draw,
        // the PSP's buttons: up/down, left/right (tabs), select (✕), back (○)
        press(a) {
            if (st.zoom && a !== "tabl" && a !== "tabr") return a === "back" || a === "select" ? enlarge(null) : undefined   // L/R still leave
            const list = st.page === "projects" && !st.slug
            if (st.page === "contact" && (a === "up" || a === "down")) { st.csel = Math.max(0, Math.min(links.length - 1, st.csel + (a === "up" ? -1 : 1))); st.ver++; return }
            if (a === "up") list ? (st.sel = Math.max(0, st.sel - 1), st.ver++) : scrollBy(-90)
            if (a === "down") list ? (st.sel = Math.min(carts.length - 1, st.sel + 1), st.ver++) : scrollBy(90)
            const step = a === "left" || a === "tabl" ? -1 : 1
            // in a booklet the D-pad flips between projects; the shoulder buttons always change tabs
            if (st.slug && (a === "left" || a === "right")) return nav("#/projects/" + carts[(carts.indexOf(cart()) + step + carts.length) % carts.length].slug)
            if (["left", "right", "tabl", "tabr"].includes(a)) nav("#/" + TABS[(tab() + step + TABS.length) % TABS.length][0])
            if (a === "triangle" && st.page === "projects") github(st.slug ? cart() : carts[st.sel])?.()
            if (a === "select") select()
            if (a === "back") nav(st.slug ? "#/" + st.page : "#/")
        },
        wheel(dy) {
            if (st.page === "contact" || st.zoom) return
            if (st.page !== "projects" || st.slug) return scrollBy(dy)
            wheelAcc += dy                          // the list steps one cartridge per 60 units, so trackpads don't race
            if (Math.abs(wheelAcc) < 60) return
            this.press(wheelAcc > 0 ? "down" : "up"); wheelAcc = 0
        },
        click(x, y) {
            const h = hits.findLast(([hx, hy, hw, hh]) => x >= hx && x <= hx + hw && y >= hy && y <= hy + hh)
            if (h) { h[4](); return true }
            return false
        },
    }
}

// The silver PSP-2000 from Blender (psp.glb). Everything happens on its own LCD: the home menu and the sub-pages
// (lcd-ui.js) are drawn into 2D canvases over the live skyline. The camera never moves; the console only tilts a
// little when dragged. Opening Projects plays the model's UMD_Toggle clip (cartridge pops out of the top).
// Every Btn_* / Switch_* can be clicked, and the keyboard presses them too.
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js"
import { mount as mountSky, stillPicture } from "./skyline-psp.js"
import { lcdPages } from "./lcd-ui.js"
import { discCanvas } from "./disc-art.js"

const TW = 960, TH = 540                      // LCD texture size (16:9)
const C = ["#0f1a4d", "#2b45b8", "#8ea2ec", "#d6def9"]
const PIX = "Silkscreen, monospace"
// decoded once per page (index.html preloads the files); each mount uses a clone
let gltfPromise = null
const loadPSP = () => (gltfPromise ??= new Promise((res, rej) =>
    new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("/draco/")).load("/psp/psp.glb", res, undefined, rej)
).catch((err) => { gltfPromise = null; throw err }))

// what each part does on the home menu; "hint" ones just flash the controls on the screen
const ACT = {
    Btn_Up: "prev", Btn_Left: "prev", Btn_L: "prev",
    Btn_Down: "next", Btn_Right: "next", Btn_R: "next", Btn_Select: "next",
    Btn_Cross: "open", Btn_Start: "open",
    Btn_Circle: "hint", Btn_Triangle: "hint", Btn_Square: "hint", Btn_Home: "hint", Btn_Stick: "hint",
    Btn_VolUp: "vol+", Btn_VolDown: "vol-", Btn_Sound: "mute", Btn_Display: "bright",
    Switch_Power: "power", Switch_WLAN: "wlan",
}
// ...and on a sub-page (lcd-ui press() actions)
const SUB = { Btn_Up: "up", Btn_Down: "down", Btn_Left: "left", Btn_L: "tabl", Btn_Right: "right", Btn_R: "tabr", Btn_Select: "tabr", Btn_Cross: "select", Btn_Start: "select", Btn_Circle: "back", Btn_Triangle: "triangle" }
// Reflection environment copied from the Blender studio (same directions; the console faces +Z, top is +Y):
// a long overhead strip for the glossy streak, two side cards for the silver sheen, a cool rim, a dim warm fill,
// all inside a dark gradient dome. Metal mostly shows what it reflects, so this is what makes the silver read.
function studio() {
    const env = new THREE.Scene()
    const dome = new THREE.SphereGeometry(20, 32, 16), col = [], bot = new THREE.Color("#050608"), top = new THREE.Color("#1c2230")
    for (let i = 0; i < dome.attributes.position.count; i++) {
        const k = (dome.attributes.position.getY(i) / 20 + 1) / 2
        const c = bot.clone().lerp(top, k * k); col.push(c.r, c.g, c.b)
    }
    dome.setAttribute("color", new THREE.Float32BufferAttribute(col, 3))
    env.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
    const panel = (w, h, pos, color, power) => {
        const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }); m.color.multiplyScalar(power)
        const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(...pos); o.lookAt(0, 0, 0); env.add(o)
    }
    // the rough silver blurs every source across the whole face, so the side sources stay weak next to the softbox
    panel(6, 0.2, [0, 3.2, 1.0], "#ffffff", 25)          // overhead strip: high, so only the top bevel catches it
    // big softbox off to the left, fading to near-black toward the front. Facing straight on, the face mirrors the
    // dark front part, so it reads gunmetal; turning it left catches the bright side and it flashes silver.
    const soft = new THREE.Mesh(new THREE.PlaneGeometry(9, 5, 48, 1), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    soft.position.set(0, 1.8, 3.6); soft.lookAt(0, 0, 0); soft.updateMatrixWorld(); env.add(soft)
    const p = soft.geometry.attributes.position, v = new THREE.Vector3(), boxCol = []
    for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(soft.matrixWorld)
        const k = THREE.MathUtils.smoothstep(-THREE.MathUtils.radToDeg(Math.atan2(v.x, v.z)), 26, 46)
        const c = new THREE.Color("#cfd8e6").multiplyScalar(0.6 + 12 * k); boxCol.push(c.r, c.g, c.b)
    }
    soft.geometry.setAttribute("color", new THREE.Float32BufferAttribute(boxCol, 3))
    panel(3.2, 1.0, [-3.0, 0.5, 1.6], "#ffffff", 1.5)     // reflector card (left only: the right side stays dark)
    panel(3, 3, [-3.0, 2.5, 0.6], "#bcd4ff", 1.5)         // cool rim
    panel(6, 6, [2.5, -3.0, 1.8], "#ffe8d0", 0.5)         // warm fill
    return env
}

const KEYS = {
    ArrowUp: "Btn_Up", ArrowDown: "Btn_Down", ArrowLeft: "Btn_Left", ArrowRight: "Btn_Right",
    Enter: "Btn_Cross", x: "Btn_Cross", Escape: "Btn_Circle", Backspace: "Btn_Circle", o: "Btn_Circle", c: "Btn_Circle", w: "Btn_Up", a: "Btn_Left", s: "Btn_Down", d: "Btn_Right", q: "Btn_L", e: "Btn_R", t: "Btn_Triangle", Tab: "Btn_Home", " ": "Btn_Cross",
}
// held I/J/K/L turn the console like dragging it (x: up/down, y: left/right); let go and it eases back
const LOOK = { i: [-1, 0], k: [1, 0], j: [0, -1], l: [0, 1] }

// Returns { show, unmount }, or null without WebGL. show(page, slug) puts a sub-page (or the menu, page "") on the
// LCD. onFail runs if the model can't load (the 2D console and full pages take over).
// phones: same breakpoints as style.css. MOBILE fills the screen with the console face and keeps the UMD shut;
// PORTRAIT (touch only, so a narrow desktop window isn't blocked) shows the rotate overlay and pauses the render.
const MOBILE = matchMedia("(max-width: 767.98px), (max-width: 919.98px) and (max-height: 499.98px)")
const PORTRAIT = matchMedia("(pointer: coarse) and (orientation: portrait)")

export function mountPSP(room, { menu, getSel, choose, open, onFail, data, nav }) {
    const gl = document.createElement("canvas")
    gl.className = "psp3d"
    gl.setAttribute("aria-hidden", "true")
    let renderer
    const touch = matchMedia("(pointer: coarse)").matches
    try { renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: !touch || devicePixelRatio < 2, alpha: true }) } catch { return null }
    // The canvas covers the whole home view; the empty slot keeps the PSP's place in the layout, and the camera
    // frames the PSP (with room for the popped cartridge) inside the slot (setViewOffset in place()).
    const slot = Object.assign(document.createElement("div"), { className: "psp-slot" })
    room.prepend(gl, slot)
    const corners = []
    let slotX = 0, slotY = 0, slotW = 0, slotH = 0, frameBox = null, closedBox = null, screenBox = null
    room.classList.add("is3d", "psp-loading")   // 2D console never flashes; everything appears with the first 3D frame
    const reveal = () => room.classList.remove("psp-loading")
    const revealAnyway = setTimeout(reveal, 3000)  // slow connection: don't hold the contact buttons hostage
    // phones render at their own density (up to 3x) so the LCD text stays sharp; render-on-demand in frame() and no
    // glass pass (below) pay for it
    const maxRatio = touch ? 3 : 2   // applied in resize()
    let dpr = 0
    renderer.toneMapping = THREE.AgXToneMapping
    renderer.toneMappingExposure = 0.9

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(studio(), 0.02).texture
    const key = new THREE.DirectionalLight(0xffffff, 0.2); key.position.set(0.5, 1.2, 3); scene.add(key)
    const rim = new THREE.DirectionalLight(0xbcd4ff, 1.4); rim.position.set(-3, 2.5, -1); scene.add(rim)
    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50)
    // the skyline renders into a hidden 960x540 host (it must stay "on screen" for its observer)
    const skyHost = Object.assign(document.createElement("div"), { className: "psp-sky", innerHTML: `<img src="${stillPicture()}" alt="">` })
    document.body.append(skyHost)
    const unmountSky = touch ? () => {} : mountSky(skyHost)   // phones: the still picture, to save memory
    const still = skyHost.querySelector("img")
    const ui = lcdPages({ data, nav, onChange() {}, say: (t) => say(t) })   // image loads bump its key, so drawText picks them up

    // The LCD is two layers. Uploading a texture is the expensive part (measured: ~3 ms at 960x540, ~20 ms at 2x),
    // so the animated sky (plus boxes and the blinking arrow) is 1x and uploads every frame, while the text sits on a
    // 2x transparent layer that only uploads when it changes. Both draw in TW x TH units.
    const canvasTex = (w, h, opts) => {
        const c = Object.assign(document.createElement("canvas"), { width: w, height: h })
        const t = new THREE.CanvasTexture(c)
        t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy()
        return [c.getContext("2d", opts), t]
    }
    const [g, tex] = canvasTex(TW, TH, { alpha: false })
    const [gt, txtTex] = canvasTex(TW * 2, TH * 2)
    gt.scale(2, 2)
    const lcdMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    const txtMat = new THREE.MeshBasicMaterial({ map: txtTex, toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    let txtKey = ""
    // JACK / PSP badges: dark gunmetal so they read against the silver (they shared the chrome material)
    const badgeMat = new THREE.MeshStandardMaterial({ color: "#3a3e44", metalness: 0.9, roughness: 0.32 })
    document.fonts?.load(`20px ${PIX}`).then(() => (txtKey = ""))   // redraw the text once the pixel font is in
    let hintAt = -1e9, msg = "", power = true, bright = 1, rows = [], skyKey = ""
    const bx = TW / 2 - 170, by = 226, bw = 340, rh = 48       // menu box

    function drawLCD(now) {
        // brightness and power are just the material tint; 1.1 lifts the mid-tones like a backlit LCD
        lcdMat.color.setScalar(power ? 1.1 * bright : 0.01); txtMat.color.copy(lcdMat.color); txtMat.visible = power
        if (!power) return
        drawSky(now)       // 1x layer, every frame: sky, scrims, menu box, blinking arrow
        drawText(now)
    }
    function drawSky(now) {
        if (ui.page) {     // sub-page: plain backdrop, the skyline is the home screen's only
            if (tex.userData.plain) return
            skyKey = ""
            g.fillStyle = "#02040b"; g.fillRect(0, 0, TW, TH)
            return (tex.needsUpdate = tex.userData.plain = true)
        }
        tex.userData.plain = false
        const sky = skyHost.querySelector("canvas"), live = sky && sky.style.opacity === "1"
        const src = live ? sky : still
        const k = live ? now : `${getSel()}|${Math.floor(now / 300) % 2}|${still.naturalWidth}`   // the still only changes with the arrow
        if (k === skyKey) return
        skyKey = k
        if (src.width) g.drawImage(src, 0, 0, TW, TH)
        const scrim = g.createLinearGradient(0, 0, 0, 360)       // keeps the busy sky from fighting the text
        scrim.addColorStop(0, "rgba(2,4,14,.7)"); scrim.addColorStop(0.75, "rgba(2,4,14,.45)"); scrim.addColorStop(1, "rgba(2,4,14,0)")
        g.fillStyle = scrim; g.fillRect(0, 0, TW, 360)
        g.fillStyle = "rgba(10,18,60,.92)"; g.fillRect(bx, by, bw, rh * menu.length + 20)
        g.strokeStyle = C[3]; g.lineWidth = 4; g.strokeRect(bx, by, bw, rh * menu.length + 20)
        g.fillStyle = "rgba(2,4,14,.6)"; g.fillRect(0, TH - 58, TW, 58)
        g.textAlign = "left"; g.textBaseline = "alphabetic"; g.font = `400 28px ${PIX}`; g.fillStyle = "#fff"
        g.fillText("▶\uFE0E", bx + 22 + (Math.floor(now / 300) % 2) * 4, by + 10 + getSel() * rh + 35)
        tex.needsUpdate = true
    }
    function drawText(now) {
        // 2x text layer, only when something on it changes
        const showHint = now - hintAt < 1800
        if (ui.page) {
            const k = ui.key(showHint ? msg : "")
            if (k === txtKey) return
            txtKey = k; ui.draw(gt, showHint ? msg : ""); txtTex.needsUpdate = true
            return
        }
        const sel = getSel(), footer = showHint && msg ? msg : "✕ / START  OPEN      ◀\uFE0E ▶\uFE0E  CHOOSE"
        const k = `home|${sel}|${showHint}|${footer}`
        if (k === txtKey) return
        txtKey = k
        gt.clearRect(0, 0, TW, TH)
        gt.textAlign = "center"; gt.textBaseline = "alphabetic"
        gt.font = `700 66px ${PIX}`
        gt.fillStyle = C[0]; gt.fillText("JACK LUK", TW / 2 + 5, 118)
        gt.fillStyle = "#fff"; gt.fillText("JACK LUK", TW / 2, 113)
        gt.font = `400 24px ${PIX}`; gt.fillStyle = "#e8edfc"
        gt.fillText("SYSTEMS ENGINEERING @ SFU", TW / 2, 162)
        gt.fillText("EMBEDDED SYSTEMS & EDGE AI", TW / 2, 194)
        gt.textAlign = "left"; gt.font = `400 28px ${PIX}`
        rows = menu.map(([, label], i) => {
            const y = by + 10 + i * rh
            gt.fillStyle = i === sel ? "#fff" : C[2]
            gt.fillText(label.toUpperCase(), bx + 58, y + 35)
            return [bx, y, bw, rh]
        })
        gt.textAlign = "center"; gt.font = `400 20px ${PIX}`
        gt.fillStyle = showHint ? "#fff" : "rgba(226,232,252,.9)"
        gt.fillText(footer, TW / 2, TH - 22)
        txtTex.needsUpdate = true
    }

    // tiny click sound, volume on the Vol buttons
    let ac, vol = 0.5, muted = false
    function beep(f = 880) {
        if (muted || !vol) return
        ac ??= new AudioContext()
        const o = ac.createOscillator(), a = ac.createGain()
        o.type = "square"; o.frequency.value = f
        a.gain.setValueAtTime(0.04 * vol, ac.currentTime); a.gain.exponentialRampToValueAtTime(1e-4, ac.currentTime + 0.07)
        o.connect(a).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.08)
    }
    // cartridge out / in, made like the beep (no sound files). Mechanical: a latch click-clack with a body thump, a
    // ratchet of small detent ticks while the tray slides, and a hard stop at the end. Same sound both ways.
    function umdSound(len) {
        if (muted || !vol) return
        ac ??= new AudioContext()
        const t = ac.currentTime, rate = ac.sampleRate
        const noise = ac.createBuffer(1, rate / 4, rate), d = noise.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
        const env = (g, at, peak, dur) => {
            g.gain.setValueAtTime(1e-4, t); g.gain.setValueAtTime(1e-4, t + at)
            g.gain.exponentialRampToValueAtTime(peak * vol, t + at + 0.002); g.gain.exponentialRampToValueAtTime(1e-4, t + at + dur)
        }
        const click = (at, freq, q, peak, dur) => {   // band-passed noise burst
            const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
            n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q
            env(g, at, peak, dur); n.connect(f).connect(g).connect(ac.destination); n.start(t + at); n.stop(t + at + dur + 0.02)
        }
        const thump = (at, freq, peak, dur) => {      // low knock of the plastic shell
            const o = ac.createOscillator(), g = ac.createGain()
            o.frequency.setValueAtTime(freq, t + at); o.frequency.exponentialRampToValueAtTime(freq / 2, t + at + dur)
            env(g, at, peak, dur); o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + dur + 0.02)
        }
        click(0, 4200, 5, 0.5, 0.012); thump(0, 180, 0.25, 0.05)              // latch click
        click(0.028, 2600, 4, 0.35, 0.018)                                     // ...clack
        click(0.06, 450, 0.8, 0.04, len * 0.75)                                // slide friction
        for (let i = 0, n = 9; i < n; i++) click(0.08 + (len * 0.7 * i) / n + Math.random() * 0.012, 3000 + Math.random() * 800, 9, 0.12, 0.006)   // detent ticks
        click(len - 0.04, 1800, 3, 0.4, 0.025); thump(len - 0.04, 120, 0.45, 0.08)   // hard stop
    }
    const say = (t) => { msg = t; hintAt = performance.now() }

    const pivot = new THREE.Group(); scene.add(pivot)
    const parts = {}        // name -> { obj, rest, dir }
    let model = null, screenMesh = null, wlanLed = null, dead = false
    // the cartridge: UMD_Toggle plays forward on Projects, backward everywhere else
    let mixer = null, umd = null, umdOut = false, disc = null
    const discTex = {}      // slug -> CanvasTexture, drawn once per project
    function discFor(slug) {
        if (discTex[slug]) return discTex[slug]
        const i = ui.carts.findIndex((c) => c.slug === slug)
        const t = new THREE.CanvasTexture(discCanvas(ui.carts[i], () => { t.needsUpdate = true; dirty = true }))
        t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy()
        t.center.set(0.5, 0.5)      // UVs span the disc square, so rotation turns the label about the spindle
        return (discTex[slug] = t)
    }
    function swapDisc(slug) {
        dirty = true
        disc.shown = slug
        disc.art.material.map = discFor(slug)     // it always has a map (Blender's placeholder first), so no shader rebuild
    }
    // A new pick spins the disc half a turn (eased, 450 ms), swapping the label at the half-turn where it moves
    // fastest, then on round to rest. It never leaves the window. A pick mid-spin before the swap is picked up by the
    // swap (it reads the live selection); one after it adds another turn, so the disc can't end on a stale project.
    const SPIN_MS = 450, TURN = Math.PI * 2
    function stepDisc(now) {
        const want = ui.selected
        if (want && want !== disc.shown && !(disc.spin && !disc.swapped)) {
            const settled = umd && umdOut && umd.paused
            if (!disc.shown || !settled || reduce) swapDisc(want)
            else { disc.spin = { a0: disc.a, a1: Math.ceil((disc.a + Math.PI) / TURN) * TURN, t0: now }; disc.swapped = false }
        }
        if (disc.spin) {
            const { a0, a1, t0 } = disc.spin, p = Math.min(1, (now - t0) / SPIN_MS)
            disc.a = a0 + (a1 - a0) * (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
            if (!disc.swapped && disc.a >= a1 - Math.PI) { swapDisc(ui.selected ?? disc.shown); disc.swapped = true }
            if (p === 1) { disc.spin = null; disc.a = 0 }
        }
        const near = disc.spin ? Math.exp(-(((disc.a - (disc.spin.a1 - Math.PI)) / 1.2) ** 2)) : 0
        disc.art.material.opacity = 1 - 0.45 * near           // a soft blink as the label changes
        if (disc.art.material.map) disc.art.material.map.rotation = -disc.a
    }
    let page = ""
    const syncUMD = () => { const out = page === "projects" && !MOBILE.matches; if (out !== umdOut) setUMD(out) }
    function setUMD(out) {
        umdOut = out
        if (!umd) return
        umd.timeScale = out ? 1 : -1
        if (reduce) umd.time = out ? umd.getClip().duration : 0
        else umdSound(umd.getClip().duration)
        umd.paused = false
    }

    loadPSP().then((gltf) => {
        if (dead) return
        const m = gltf.scene.clone()
        m.rotation.x = Math.PI / 2               // lies flat in Blender; stand it up facing the camera
        m.scale.setScalar(10)                    // metres -> decimetres, easier camera numbers
        pivot.add(m)
        m.traverse((o) => {
            if (o.name === "Screen_LCD") {
                o.material = lcdMat; screenMesh = o
                const text = new THREE.Mesh(o.geometry, txtMat)    // same surface, drawn just on top
                text.renderOrder = 1; text.raycast = () => {}; o.add(text)
            }
            if (o.name === "Badge_Top" || o.name === "Badge_Bottom") o.material = badgeMat
            // glass caps front faces only: double-sided glass makes three.js redo its full-screen glass pass for the
            // back faces (~10 ms a frame measured), and the thin caps look the same either way
            if (o.material?.transmission > 0) o.material.side = THREE.FrontSide
            // phones: plain see-through plastic instead of glass, which re-renders the whole scene every frame
            if (touch && o.material?.transmission > 0) Object.assign(o.material, { transmission: 0, transparent: true, opacity: 0.35, depthWrite: false })
            if (o.name === "LED_WLAN") wlanLed = o
            if (!ACT[o.name]) return
            // press direction in the model's own space: into the face, or down into the top edge for L/R
            let dir = new THREE.Vector3(0, -0.0008, 0)
            if (o.name === "Btn_L" || o.name === "Btn_R") dir = new THREE.Vector3(0, 0, 0.0009)
            // switches slide along their long side (Blender local Y = glTF local -Z)
            if (o.name.startsWith("Switch_")) dir = new THREE.Vector3(0, 0, -0.0016).applyQuaternion(o.quaternion)
            parts[o.name] = { obj: o, rest: o.position.clone(), restQ: o.quaternion.clone(), dir, t: 0, held: false, latched: false }
        })
        // soft blue spill from the backlight onto the bezel, chrome ring and button tops. The scene is in decimetres,
        // so 18 mm in front of the glass is 0.18 units; it rides on the pivot so it tilts with the console.
        if (screenMesh) {
            m.updateMatrixWorld(true)
            const box = screenBox = new THREE.Box3().setFromObject(screenMesh), c = box.getCenter(new THREE.Vector3())
            // intensity tuned by eye: the shiny metal mostly shows it as reflection, so it needs more than a matte body would
            const screenLight = new THREE.PointLight(0x3b82f6, 3, 0.8, 2)   // range 0.8: fades out before the grips
            screenLight.position.set(c.x, c.y, box.max.z + 0.12); pivot.add(screenLight)
        }
        // the frame and the drawn area cover both poses: closed, and with the cage and cartridge fully out
        m.updateMatrixWorld(true)
        frameBox = new THREE.Box3().setFromObject(m)
        closedBox = frameBox.clone()
        const clip = THREE.AnimationClip.findByName(gltf.animations, "UMD_Toggle")
        if (clip) {
            mixer = new THREE.AnimationMixer(m)
            umd = mixer.clipAction(clip)
            umd.setLoop(THREE.LoopOnce); umd.clampWhenFinished = true
            umd.play(); umd.paused = true
            umd.time = clip.duration; mixer.update(0); m.updateMatrixWorld(true)
            frameBox.union(new THREE.Box3().setFromObject(m))
            umd.time = umdOut ? clip.duration : 0; mixer.update(0)   // landed on Projects: start popped
        }
        // the disc label follows the highlighted project (stepDisc)
        const art = m.getObjectByName("UMD_Disc_Art")
        if (art) {
            art.material.map?.dispose()     // Blender's blank placeholder
            // gloss coat over the label; the baked roughness map carries its own values (0.2 data, 0.55 frosted hub), so
            // its factor stays 1. The packed map's blue channel isn't a metal mask, so metalness is just the number.
            Object.assign(art.material, { metalness: 0.45, metalnessMap: null, roughness: art.material.roughnessMap ? 1 : 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })
            disc = { art, shown: null, a: 0, spin: null, swapped: true }
            swapDisc(ui.selected ?? ui.carts.find((c) => !c.wip).slug)
        }
        const bb = frameBox
        for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) corners.push(new THREE.Vector3(x, y, z))
        resize()
        // compile the shaders in the background so the first frame doesn't freeze; frame() starts once model is set
        return renderer.compileAsync(scene, camera).catch(() => {}).then(() => { if (!dead) model = m })
    }).catch((err) => {   // fall back to the 2D console
        console.warn("[psp]", err)
        if (!dead) { gl.remove(); slot.remove(); room.classList.remove("is3d"); reveal(); onFail?.() }
    })

    function act(name) {
        const p = parts[name]
        if (ui.page && (SUB[name] || name === "Btn_Home")) {
            if (!power) return
            beep(SUB[name] === "select" ? 990 : 660)
            return name === "Btn_Home" ? nav("#/") : ui.press(SUB[name])
        }
        switch (ACT[name]) {
            case "prev": choose(getSel() - 1); beep(660); break
            case "next": choose(getSel() + 1); beep(660); break
            case "open":
                if (!power) return say("")
                beep(990); open()
                break
            case "vol+": vol = Math.min(1, vol + 0.25); muted = false; beep(); say(`VOLUME ${"■".repeat(vol * 4)}${"□".repeat(4 - vol * 4)}`); break
            case "vol-": vol = Math.max(0, vol - 0.25); beep(); say(`VOLUME ${"■".repeat(vol * 4)}${"□".repeat(4 - vol * 4)}`); break
            case "mute": muted = !muted; beep(); say(muted ? "SOUND OFF" : "SOUND ON"); break
            case "bright": bright = bright > 0.5 ? bright - 0.3 : 1; beep(); say(`BRIGHTNESS ${Math.round(bright * 100)}%`); break
            case "power": power = !power; p.latched = !power; beep(power ? 990 : 440); break
            case "wlan": p.latched = !p.latched; if (wlanLed) wlanLed.visible = !p.latched; beep(); say(p.latched ? "WLAN OFF" : "WLAN ON"); break
            default: beep(); say(name === "Btn_Home" ? "YOU ARE HOME" : "✕ OR START TO OPEN")
        }
    }

    // pointer: press parts, click or drag-scroll the LCD, drag the analog nub
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    let pressed = null, lcdDrag = null, fling = 0
    const spin = { drag: null, x: 0, y: 0 }, SPIN = { x: 0.35, y: 0.6 }   // drag the body to turn it, radians from rest
    // the analog nub: drag it (x right, y up, unit circle); it springs back to centre when let go
    const stick = { drag: null, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, moved: false, next: 0 }
    const TRAVEL = 0.0016, NUB_TILT = 0.2, tiltQ = new THREE.Quaternion(), axis = new THREE.Vector3()
    const partAt = (e) => {
        if (!model) return {}
        const r = gl.getBoundingClientRect()
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        const hit = ray.intersectObject(model, true)[0]
        if (!hit) return {}
        for (let o = hit.object; o; o = o.parent) if (ACT[o.name]) return { name: o.name }
        const lcdHit = screenMesh && ray.intersectObject(screenMesh)[0]
        return lcdHit ? { uv: lcdHit.uv } : { body: true }
    }
    const screenAt = (e) => {
        const r = gl.getBoundingClientRect()
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        return ray.intersectObject(screenMesh)[0]?.uv
    }
    const onMove = (e) => {
        if (stick.drag) {
            const R = gl.clientWidth * 0.045             // pixels of drag for full travel
            let dx = (e.clientX - stick.drag.x) / R, dy = -(e.clientY - stick.drag.y) / R
            const len = Math.hypot(dx, dy)
            if (len > 1) { dx /= len; dy /= len }
            stick.tx = dx; stick.ty = dy
            if (len > 0.15) stick.moved = true
            return
        }
        if (spin.drag) {
            const s = 2.4 / gl.clientWidth, d = spin.drag
            spin.y = THREE.MathUtils.clamp(d.y + (e.clientX - d.px) * s, -SPIN.y, SPIN.y)
            spin.x = THREE.MathUtils.clamp(d.x + (e.clientY - d.py) * s, -SPIN.x, SPIN.x)
            return
        }
        if (lcdDrag) {   // drag on the LCD scrolls the page (touch and mouse alike)
            const uv = screenAt(e)
            if (!uv) return
            const y = uv.y * TH, d = lcdDrag.y - y, now = performance.now()
            lcdDrag.v = 0.7 * lcdDrag.v + 0.3 * (d / Math.max(1, now - lcdDrag.t)); lcdDrag.t = now   // units per ms, smoothed
            lcdDrag.y = y; lcdDrag.moved += Math.abs(d)
            if (lcdDrag.moved > 6) ui.wheel(d)
            return
        }
        if (e.pointerType === "mouse") { const h = partAt(e); gl.style.cursor = h.name === "Btn_Stick" || h.body ? "grab" : h.name || h.uv ? "pointer" : "" }
    }
    const onDown = (e) => {
        const h = partAt(e)
        if (h.body) {
            spin.drag = { px: e.clientX, py: e.clientY, x: tx, y: ty }
            gl.setPointerCapture(e.pointerId); gl.style.cursor = "grabbing"
            return
        }
        if (h.name === "Btn_Stick") {
            stick.drag = { x: e.clientX, y: e.clientY }; stick.moved = false; stick.next = 0
            gl.setPointerCapture(e.pointerId); gl.style.cursor = "grabbing"
            return
        }
        if (h.name) { pressed = h.name; parts[h.name].held = true; return }
        if (!h.uv || !power) return
        const x = h.uv.x * TW, y = h.uv.y * TH
        if (ui.page) { lcdDrag = { x, y, moved: 0, cx: e.clientX, cy: e.clientY, v: 0, t: performance.now() }; fling = 0; gl.setPointerCapture(e.pointerId); return }   // click or scroll: decided on release
        const row = rows.findIndex(([rx, ry, rw, rh]) => x > rx && x < rx + rw && y > ry && y < ry + rh)
        if (row < 0) {   // ripple the sky where the screen was touched
            for (const type of ["pointerdown", "pointerup"]) skyHost.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y }))
            return
        }
        if (row === getSel()) act("Btn_Cross"); else { choose(row); beep(660) }
    }
    // a mostly-sideways flick of 40px+ on the LCD works like the D-pad's left / right
    const flick = (from, e) => {
        const dx = e.clientX - from.x, dy = e.clientY - from.y
        if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return false
        act(dx < 0 ? "Btn_Right" : "Btn_Left"); return true
    }
    const onUp = (e) => {
        if (spin.drag) { spin.drag = null; spin.x = spin.y = 0; gl.style.cursor = ""; return }   // eases back to rest
        if (lcdDrag) {
            if (!flick({ x: lcdDrag.cx, y: lcdDrag.cy }, e) && lcdDrag.moved <= 6 && ui.click(lcdDrag.x, lcdDrag.y)) beep(660)
            else if (lcdDrag.moved > 6 && performance.now() - lcdDrag.t < 80) fling = lcdDrag.v * 16   // still moving at release
            lcdDrag = null; return
        }
        if (stick.drag) {
            stick.drag = null; stick.tx = stick.ty = 0; gl.style.cursor = ""
            if (!stick.moved) {   // a tap without moving is a press
                parts.Btn_Stick.held = true; setTimeout(() => (parts.Btn_Stick.held = false), 130); act("Btn_Stick")
            }
            return
        }
        if (!pressed) return
        parts[pressed].held = false; act(pressed); pressed = null
    }
    const onWheel = (e) => {
        const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
        if (ui.page && power && partAt(e).uv) { e.preventDefault(); return ui.wheel(dy) }
        // anywhere else (around the console or on its body, so you can always zoom back out) zooms in toward the
        // screen for reading. At either limit the wheel is left alone, so the page still scrolls.
        const t = THREE.MathUtils.clamp(zoom.t - dy * 0.0015, 0, 1)
        if (t === zoom.t) return
        e.preventDefault(); zoom.t = t
    }
    const turn = new Set()
    const onKey = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (LOOK[e.key.toLowerCase()]) { e.preventDefault(); turn.add(e.key.toLowerCase()); return }
        const n = KEYS[e.key] ?? KEYS[e.key.toLowerCase?.()]
        // Tab only when nothing is focused, so Shift+Tab and Tab between links still move focus for keyboard users
        if (!n || (["Enter", " ", "Tab"].includes(e.key) && e.target.closest?.("a,button")) || (e.key === "Tab" && e.shiftKey)) return
        e.preventDefault(); act(n)
        const p = parts[n]
        if (p) { p.held = true; setTimeout(() => (p.held = false), 130) }
    }
    gl.addEventListener("pointermove", onMove)
    gl.addEventListener("pointerdown", onDown)
    gl.addEventListener("wheel", onWheel, { passive: false })
    addEventListener("pointerup", onUp)
    addEventListener("pointercancel", onUp)
    addEventListener("keydown", onKey)
    const onKeyUp = (e) => { if (turn.delete(e.key.toLowerCase()) && !turn.size && !spin.drag) spin.x = spin.y = 0 }
    const onBlur = () => { if (turn.size) { turn.clear(); if (!spin.drag) spin.x = spin.y = 0 } }
    addEventListener("keyup", onKeyUp)
    addEventListener("blur", onBlur)

    function resize() {
        const w = gl.clientWidth, h = gl.clientHeight
        if (!w || !h) return
        // read the screen density every time: it changes when the window moves to another monitor
        dpr = devicePixelRatio
        renderer.setPixelRatio(Math.min(dpr, maxRatio))
        renderer.setSize(w, h, false)
        // three.js sizes its glass (transmission) buffer to the current viewport and rebuilds it whenever that
        // changes. draw() moves the viewport every frame, so pin the buffer to the full canvas: one size, no rebuilds.
        // (On a plain camera, .viewport is only read for that buffer.)
        camera.viewport = (camera.viewport ?? new THREE.Vector4()).set(0, 0, gl.width, gl.height)
        slotX = slot.offsetLeft; slotY = slot.offsetTop; slotW = slot.offsetWidth; slotH = slot.offsetHeight
        if (MOBILE.matches) zoom.t = zoom.k = 0
        syncUMD(); place(); dirty = true
    }
    // One fixed shot: the whole console plus the popped cartridge, centred in the slot with a little margin
    function place() {
        if (!slotW || !slotH || !frameBox) return
        camera.aspect = slotW / slotH
        camera.setViewOffset(slotW, slotH, -slotX, -slotY, gl.clientWidth, gl.clientHeight)
        camera.updateProjectionMatrix()
        // phones: just the closed console, its face ~98% of the screen width (unless the screen is too short for that)
        const mob = MOBILE.matches, fb = mob ? closedBox : frameBox, mx = mob ? 1.02 : 1.09
        const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), s = fb.getSize(v3a), c = fb.getCenter(v3b)
        cam0.set(c.x, c.y, fb.max.z + Math.max((s.x / 2) * mx / (t * camera.aspect), (s.y / 2) * 1.03 / t))
        const sb = screenBox ?? frameBox, ss = sb.getSize(v3a), sc = sb.getCenter(v3b)
        cam1.set(sc.x, sc.y, sb.max.z + Math.max((ss.x / 2) * 1.12 / (t * camera.aspect), (ss.y / 2) * 1.2 / t))
        camera.position.lerpVectors(cam0, cam1, zoom.k)
    }
    const cam0 = new THREE.Vector3(), cam1 = new THREE.Vector3(), zoom = { t: 0, k: 0 }
    const v3a = new THREE.Vector3(), v3b = new THREE.Vector3()
    // Draw only the rectangle the console covers on screen (its bounding box, projected): the canvas spans the whole
    // home view, but most of it is empty. Everything outside stays clear, so nothing visible changes.
    function draw() {
        const W = gl.clientWidth, H = gl.clientHeight
        pivot.updateMatrixWorld()
        let x0 = W, y0 = H, x1 = 0, y1 = 0
        for (const c of corners) {
            v3a.copy(c).applyMatrix4(pivot.matrixWorld).project(camera)
            const x = ((v3a.x + 1) / 2) * W, y = ((1 - v3a.y) / 2) * H
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
        }
        x0 = Math.max(0, Math.floor(x0) - 4); y0 = Math.max(0, Math.floor(y0) - 4)
        x1 = Math.min(W, Math.ceil(x1) + 4); y1 = Math.min(H, Math.ceil(y1) + 4)
        if (x1 <= x0 || y1 <= y0) return
        const w = x1 - x0, h = y1 - y0
        camera.setViewOffset(slotW, slotH, -slotX + x0, -slotY + y0, w, h); camera.updateProjectionMatrix()
        renderer.setViewport(x0, H - y1, w, h); renderer.setScissor(x0, H - y1, w, h); renderer.setScissorTest(true)
        renderer.render(scene, camera)
        camera.setViewOffset(slotW, slotH, -slotX, -slotY, W, H); camera.updateProjectionMatrix()   // back for clicks
    }
    const ro = new ResizeObserver(resize); ro.observe(gl); ro.observe(slot)
    const onTurn = () => ac?.[PORTRAIT.matches ? "suspend" : "resume"]()
    PORTRAIT.addEventListener("change", onTurn)

    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    let raf = 0, tx = 0, ty = 0, last = 0, dirty = true
    function frame(now) {
        raf = requestAnimationFrame(frame)
        if (!model || PORTRAIT.matches) { last = 0; return }
        if (devicePixelRatio !== dpr) resize()
        const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now
        mixer?.update(dt)
        if (disc) stepDisc(now)
        if (Math.abs(fling) > 0.3) { ui.wheel(fling); fling *= 0.92 } else fling = 0   // scroll keeps gliding after a flick
        const v0 = tex.version + txtTex.version
        drawLCD(now)
        for (const p of Object.values(parts)) {
            p.t += ((p.held || p.latched ? 1 : 0) - p.t) * 0.45
            p.obj.position.copy(p.rest).addScaledVector(p.dir, p.t)
        }
        // nub: follow the drag, or spring back with a little overshoot like the real one
        if (stick.drag) { stick.x += (stick.tx - stick.x) * 0.5; stick.y += (stick.ty - stick.y) * 0.5; stick.vx = stick.vy = 0 }
        else {
            stick.vx = (stick.vx + -stick.x * 0.22) * 0.7; stick.vy = (stick.vy + -stick.y * 0.22) * 0.7
            stick.x += stick.vx; stick.y += stick.vy
        }
        const nub = parts.Btn_Stick
        if (nub) {
            nub.obj.position.x += stick.x * TRAVEL
            nub.obj.position.z -= stick.y * TRAVEL          // model space: screen-up is -Z
            const len = Math.hypot(stick.x, stick.y)
            axis.set(-stick.y, 0, -stick.x)                  // face normal x push direction: tips the top toward the push
            if (len > 1e-4) tiltQ.setFromAxisAngle(axis.normalize(), len * NUB_TILT); else tiltQ.identity()
            nub.obj.quaternion.copy(nub.restQ).premultiply(tiltQ)
        }
        // pushing the nub past 60% works like the D-pad, repeating while held
        const push = Math.hypot(stick.tx, stick.ty)
        if (stick.drag && push > 0.6 && now >= stick.next && power) {
            const vert = Math.abs(stick.ty) >= Math.abs(stick.tx)
            act(vert ? (stick.ty > 0 ? "Btn_Up" : "Btn_Down") : (stick.tx > 0 ? "Btn_Right" : "Btn_Left"))
            stick.next = now + (stick.next ? 220 : 380)
        } else if (push < 0.4) stick.next = 0
        // drag turns it within SPIN; let go and it eases back to the flat rest pose, with a slow idle bob
        if (Math.abs(zoom.t - zoom.k) > 1e-4) { zoom.k += (zoom.t - zoom.k) * (reduce ? 1 : 0.18); camera.position.lerpVectors(cam0, cam1, zoom.k) }
        if (turn.size && !spin.drag) for (const k of turn) {
            spin.x = THREE.MathUtils.clamp(spin.x + LOOK[k][0] * dt * 1.25, -SPIN.x, SPIN.x)
            spin.y = THREE.MathUtils.clamp(spin.y + LOOK[k][1] * dt * 1.25, -SPIN.y, SPIN.y)
        }
        const ease = spin.drag || turn.size ? 0.3 : 0.08
        tx += (spin.x - tx) * ease; ty += (spin.y - ty) * ease
        const bob = reduce || MOBILE.matches ? 0 : Math.sin(now / 1400) * 0.02
        pivot.rotation.set(tx + bob * 0.5, ty, 0)
        pivot.position.y = bob
        // only render when something moved or changed: idle sub-pages on a phone then cost nothing
        let busy = dirty || bob !== 0 || tex.version + txtTex.version !== v0 || (umd && !umd.paused) || !!disc?.spin ||
            !!(spin.drag || stick.drag || turn.size) || Math.abs(stick.x) + Math.abs(stick.y) + Math.abs(spin.x - tx) + Math.abs(spin.y - ty) + Math.abs(zoom.t - zoom.k) > 1e-4
        for (const p of Object.values(parts)) if (Math.abs((p.held || p.latched ? 1 : 0) - p.t) > 1e-3) busy = true
        if (busy) { draw(); dirty = false }
        if (room.classList.contains("psp-loading")) { clearTimeout(revealAnyway); reveal() }
    }
    raf = requestAnimationFrame(frame)

    return {
        show(to, slug) {
            ui.show(to || "", slug)
            skyHost.style.display = to ? "none" : ""   // its observer stops it while hidden
            page = to || ""; syncUMD()
        },
        unmount() {
            dead = true
            room.classList.remove("is3d", "psp-loading"); clearTimeout(revealAnyway)
            cancelAnimationFrame(raf); ro.disconnect(); PORTRAIT.removeEventListener("change", onTurn); unmountSky(); skyHost.remove(); slot.remove()
            removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp); removeEventListener("keydown", onKey); removeEventListener("keyup", onKeyUp); removeEventListener("blur", onBlur)
            renderer.dispose(); pmrem.dispose(); tex.dispose(); txtTex.dispose()
            for (const t of Object.values(discTex)) t.dispose()
            ac?.close()
        },
    }
}

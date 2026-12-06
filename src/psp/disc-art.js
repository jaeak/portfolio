// A project's disc label, drawn on a 512x512 canvas that maps onto UMD_Disc_Art: the whole disc face, 15 mm hole to
// 63 mm rim (UVs u = 0.5 + x / 63 mm, canvas top = disc top), so 1 px = 63/512 mm and the hole is r 61 px. The art
// runs right out to the rim; no outer ring is painted (r 242 is a hairline groove).
// Full-bleed cover over a navy backdrop, a faint holographic sweep, the hub rings, and the title bent round the top
// arc. Top, because the lower half of the disc stays inside the console even when the cartridge is out.
const S = 512, C = S / 2, HOLE = 62, RT = 190
const PIX = "Silkscreen, monospace"

export function discCanvas(cart, onReady) {
    const c = Object.assign(document.createElement("canvas"), { width: S, height: S })
    const g = c.getContext("2d")
    const label = cart.title.toUpperCase()
    const circle = (r) => { g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2) }
    function draw(im) {
        g.clearRect(0, 0, S, S)
        g.save()
        g.beginPath(); g.arc(C, C, C, 0, Math.PI * 2); g.arc(C, C, HOLE, 0, Math.PI * 2, true); g.clip()
        const bg = g.createRadialGradient(C, C, HOLE, C, C, C)
        bg.addColorStop(0, "#0a1846"); bg.addColorStop(1, "#163f9c")
        g.fillStyle = bg; g.fillRect(0, 0, S, S)
        if (im) {
            const k = Math.max(S / im.naturalWidth, S / im.naturalHeight)
            g.globalAlpha = 0.85
            g.drawImage(im, C - (im.naturalWidth * k) / 2, C - (im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k)
            g.globalAlpha = 1
        }
        const vig = g.createRadialGradient(C, C, 110, C, C, C)      // darker toward the rim so the white title stays crisp
        vig.addColorStop(0, "rgba(2,6,20,0)"); vig.addColorStop(1, "rgba(2,6,20,.7)")
        g.fillStyle = vig; g.fillRect(0, 0, S, S)
        // holographic light cone: thin white / cyan / violet streaks, very faint
        const cone = g.createConicGradient(-0.6, C, C)
        for (const [t, col] of [[0, "rgba(255,255,255,0)"], [0.06, "#fff"], [0.1, "#5ff2ff"], [0.15, "#a06bff"], [0.2, "rgba(255,255,255,0)"],
            [0.5, "rgba(255,255,255,0)"], [0.56, "#fff"], [0.6, "#5ff2ff"], [0.65, "#a06bff"], [0.7, "rgba(255,255,255,0)"], [1, "rgba(255,255,255,0)"]]) cone.addColorStop(t, col)
        g.globalAlpha = 0.14; g.fillStyle = cone; g.fillRect(0, 0, S, S); g.globalAlpha = 1
        // hub: thin the label out so the clamping ring and frosted band of the disc below read through
        g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,.55)"; circle(95); g.fill()
        g.globalCompositeOperation = "source-over"
        g.strokeStyle = "rgba(230,238,255,.45)"; g.lineWidth = 1.5
        for (const r of [76, 95, 242]) { circle(r); g.stroke() }
        // title band, then the title bent round the top arc
        g.strokeStyle = "rgba(2,6,20,.6)"; g.lineWidth = 34; g.beginPath(); g.arc(C, C, RT, Math.PI, Math.PI * 2); g.stroke()
        let px = 22
        g.font = `700 ${px}px ${PIX}`
        while (g.measureText(label).width / RT > Math.PI * 0.92 && px > 12) g.font = `700 ${--px}px ${PIX}`
        let a = -Math.PI / 2 - g.measureText(label).width / RT / 2
        g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"
        for (const ch of label) {
            const w = g.measureText(ch).width / RT
            g.save(); g.translate(C + RT * Math.cos(a + w / 2), C + RT * Math.sin(a + w / 2)); g.rotate(a + w / 2 + Math.PI / 2)
            g.fillText(ch, 0, 1); g.restore()
            a += w
        }
        g.restore()
    }
    draw(null)
    const art = cart.disc || cart.cover     // a project can give the disc its own (uncropped) picture
    if (art) { const im = new Image(); im.onload = () => { draw(im); onReady() }; im.src = art }
    return c
}

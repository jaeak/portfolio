/**
 * Render the link-preview banner to public/og.jpg (2400x1260, LinkedIn/Twitter/etc.), and the home
 * banner's still pictures to public/skyline (run it again after changing the skyline's art or shader).
 *
 *   npm run og
 *
 * Starts its own Vite dev server, opens scripts/og/og.html in headless Chrome (using the
 * real GPU so the skyline looks as it does in a browser) at 2x, and saves a high-quality JPEG.
 * Chrome is found at the usual install path; set CHROME_PATH to use another.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createServer } from "vite"
import puppeteer from "puppeteer-core"

const CHROME =
    process.env.CHROME_PATH ??
    [
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/usr/bin/google-chrome",
    ].find(p => fs.existsSync(p))
if (!CHROME) throw new Error("Chrome not found: set CHROME_PATH")

const server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: "error" })
await server.listen()
const url = `http://localhost:${server.config.server.port}/scripts/og/og.html`

const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "og-chrome-")),
    args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars"],
    defaultViewport: { width: 1200, height: 630, deviceScaleFactor: 2 },
})
try {
    // the banner is the home page itself: the 3D PSP, its LCD showing the name and the night skyline
    const psp = await browser.newPage()
    await psp.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]) // still sky, no bob
    // the phone shot (closed console filling the frame, no cartridge space above it), without phone touch input
    await psp.evaluateOnNewDocument(() => {
        const mm = window.matchMedia.bind(window)
        window.matchMedia = (q) => mm(q.includes("max-height: 499.98px") ? "all" : q)
    })
    await psp.goto(`http://localhost:${server.config.server.port}/`, { waitUntil: "networkidle0" })
    await psp.addStyleTag({ content: ".room.is3d{padding:0;gap:0}.room.is3d .contact{display:none}.room.is3d .psp-slot{width:86%;height:100vh}" })
    await psp.waitForFunction(() => !document.querySelector(".room")?.classList.contains("psp-loading") && document.querySelector(".psp-sky canvas")?.style.opacity === "1", { timeout: 30000 })
    await psp.evaluate(() => document.fonts.ready)
    await new Promise(r => setTimeout(r, 2500)) // fade-ins, and the LCD picking up the sky and the pixel font
    const out = path.resolve("public/og.jpg")
    await psp.screenshot({ path: out, type: "jpeg", quality: 92 })
    console.log(`wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB, 2400x1260)`)
    await psp.close()

    const page = await browser.newPage()
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }])

    // the home banner before its layers arrive: the same still frame at one pixel per artwork pixel
    // (2000x1428 is the shape lib/skyline shows uncropped), with the wide and the phone sky
    for (const [name, viewport] of [["still-wide", 1200], ["still", 800]]) {
        await page.setViewport({ width: viewport, height: 630, deviceScaleFactor: 1.25 })
        await page.goto(url, { waitUntil: "networkidle0" })
        await page.evaluate(async () => {
            document.body.innerHTML = '<div id="still" style="position:absolute;left:0;top:0;width:2000px;height:1428px"></div>'
            const { mount } = await import("/src/lib/skyline.ts")
            mount(document.getElementById("still"))
        })
        await page.waitForFunction(() => document.querySelector("#still canvas")?.style.opacity === "1", { timeout: 30000 })
        await new Promise(r => setTimeout(r, 800)) // canvas fade-in
        const file = path.resolve(`public/skyline/${name}.webp`)
        await page.screenshot({ path: file, type: "webp", quality: 82, clip: { x: 0, y: 0, width: 2000, height: 1428 } })
        console.log(`wrote ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`)
    }
} finally {
    await browser.close()
    await server.close()
}

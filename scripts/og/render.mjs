/**
 * Render the link-preview banner to public/og.jpg (2400x1260, LinkedIn/Twitter/etc.).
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
    const page = await browser.newPage()
    // the still frame: same stars and no shooting star every time
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }])
    await page.goto(url, { waitUntil: "networkidle0" })
    await page.waitForFunction(() => document.querySelector("#sky canvas")?.style.opacity === "1", { timeout: 30000 })
    await page.evaluate(() => document.fonts.ready)
    await new Promise(r => setTimeout(r, 2000)) // canvas fade-in
    const out = path.resolve("public/og.jpg")
    await page.screenshot({ path: out, type: "jpeg", quality: 92 })
    console.log(`wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB, 2400x1260)`)
} finally {
    await browser.close()
    await server.close()
}

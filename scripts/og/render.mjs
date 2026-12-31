/**
 * Render the link-preview banner to public/og.jpg (2400x1260, LinkedIn/Twitter/etc.) from the home page's
 * street banner (run it again after changing the banner).
 *
 *   npm run og
 *
 * Starts its own Vite dev server, opens the home page in headless Chrome at 2.4x, and saves a high-quality JPEG.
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
    ].find((p) => fs.existsSync(p))
if (!CHROME) throw new Error("Chrome not found: set CHROME_PATH")

const server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: "error" })
await server.listen()

const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "og-chrome-")),
    args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars"],
    defaultViewport: { width: 1000, height: 525, deviceScaleFactor: 2.4 },
})
try {
    // the banner is the home page's Gastown street banner itself, stretched to fill the frame (1000x525 at 2.4x: wide enough for the desktop layout, near its real height so the art is not zoomed in)
    const page = await browser.newPage()
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]) // walker and snow hold still
    await page.goto(`http://localhost:${server.config.server.port}/`, { waitUntil: "networkidle0" })
    await page.addStyleTag({
        content:
            "body{overflow:hidden}.sp-banner{position:fixed!important;inset:0;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important;z-index:999}.sp-plain-name{font-size:2.6rem}.sp-cover-lines{font-size:0.95rem}", // bigger name and cover lines in the preview only
    })
    await page.waitForFunction(() => document.querySelector(".sp-banner > img")?.complete, { timeout: 30000 })
    await page.evaluate(() => document.fonts.ready)
    await new Promise((r) => setTimeout(r, 1500)) // walker sprite, snow frame
    const out = path.resolve("public/og.jpg")
    await page.screenshot({ path: out, type: "jpeg", quality: 92 })
    console.log(`wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB, 2400x1260)`)
} finally {
    await browser.close()
    await server.close()
}

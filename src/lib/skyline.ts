/**
 * Night skyline
 * The pixel art behind the home intro, with the sky continued upward (layers in public/skyline): clouds
 * sway and travel, stars and city windows twinkle, a shooting star passes, the water mirrors the
 * moving sky and a click sends a ripple. Shader coordinates are pixels of the original 2000x688
 * artwork; the sky above it has negative y.
 */

// sky, painted clouds, clouds above the painting, travelling streaks, what clouds pass behind, star map
const LAYERS = ["base.webp", "clouds.webp", "high.webp", "wisps.webp", "occ.png", "stars.png"].map(f => "/skyline/" + f)
const STAR_MAP = 5
const BOTTOM = 668 // artwork row that sits on the bottom edge of the hero
const MAX_PIXELS = 5.5e6
// the moment shown with reduced motion, in the still picture and when the animation takes over from it
// (no shooting star mid-flight)
const STILL_TIME = 9

/** A ready-made frame of the banner, shown while the layers load (made by `npm run og`). */
export const stillPicture = () => `/skyline/still${matchMedia("(min-width: 810px)").matches ? "-wide" : ""}.webp`

const VERT = "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }"

const FRAG = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uBase, uCloud, uHigh, uWisp, uOcc, uStars;
uniform vec2 uRes, uOff;
uniform vec3 uRip[4];
uniform float uScale, uT;
const vec2 IMG = vec2(2000., 688.);
const float PAD = 900.; // sky added above the painting
const float WATER = 546.;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y); }
float inside(vec2 p){ return step(0., p.x) * step(p.x, IMG.x) * step(-PAD, p.y) * step(p.y, IMG.y); }
vec3 tex(sampler2D s, vec2 p){ return texture2D(s, (p + vec2(0., PAD)) / (IMG + vec2(0., PAD))).rgb * inside(p); }
// clouds that touch an edge continue as their own reflection, so swaying never slices them off
float mirror(float x){ return IMG.x - abs(IMG.x - abs(x)); }

vec3 sky(vec2 p){
  float occ = tex(uOcc, p).r;
  vec3 col = tex(uBase, p);
  // every star, painted or added, twinkles and glows the same way
  vec3 star = tex(uStars, p);
  if (star.g > 0. || star.b > 0.) {
    float i = floor(star.r * 255. / 4. + .5);
    float tw = .5 + .5 * sin(uT * (1.1 + mod(i * .37, 1.4)) + i * 2.4);
    if (star.g > .5) col *= .35 + .95 * tw;
    col += vec3(.2, .45, 1.) * tw * tw * star.b * .6 * (1. - occ);
  }
  if (occ < .5) {
    // the clouds sway, each row a little out of step
    float drift = 42. * sin(uT * .22 + floor(p.y / 8.) * .07) + 18. * sin(uT * .37 + floor(p.y / 120.) * 2.1);
    vec2 c = vec2(mirror(p.x - drift), p.y);
    col = max(col, tex(uCloud, c) * (.9 + .12 * sin(uT * 1.6 + hash(floor(c / 8.)) * 6.28)));
    col = max(col, tex(uHigh, vec2(mirror(p.x - 34. * sin(uT * .17 + floor(p.y / 90.) * 1.9)), p.y)));
    col = max(col, tex(uWisp, vec2(mod(p.x - uT * 11., IMG.x), p.y)) * .9);
    // a shooting star every few seconds
    float k = floor(uT / 6.5), s = fract(uT / 6.5) / .16;
    if (s < 1.) {
      vec2 dir = normalize(vec2(-1., .38)), head = vec2(900. + hash(vec2(k, 1.)) * 1000., -260. + hash(vec2(k, 2.)) * 330.) + dir * s * 420.;
      vec2 d = floor(p / 4.) * 4. + 2. - head; float back = -dot(d, dir), side = abs(d.x * dir.y - d.y * dir.x);
      if (back > 0. && back < 130. && side < 2.5) col += vec3(.7, .85, 1.) * (1. - back / 130.) * (1. - s);
    }
  } else {
    float lum = dot(col, vec3(.3, .4, .3));
    // city windows switching on and off, snow glinting, the tower's beacon
    if (p.x < 810. && p.y > 320. && p.y < 522. && lum > .1) {
      vec2 cell = floor(p / 6.); float h = hash(cell);
      if (h > .84) col *= mix(.2, 1.7, step(.45, hash(cell + floor(uT * (.25 + h * .35) + h * 20.))));
    }
    if (lum > .75 && p.x > 650. && p.y < 450. && hash(floor(p / 8.) + floor(uT * 3.)) > .985) col += .3;
    vec2 b = p - vec2(233., 186.);
    col += vec3(.9, .95, 1.) * pow(max(0., sin(uT * 2.2)), 14.) * exp(-dot(b, b) / 60.);
  }
  return col;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale + uOff;
  float boost = 0.;
  for (int i = 0; i < 4; i++) {
    float age = uT - uRip[i].z;
    if (age > 0. && age < 2.6) {
      vec2 r = (p - uRip[i].xy) * vec2(1., uRip[i].y > WATER ? 3. : 1.); float l = length(r) + .001;
      float w = exp(-pow((l - age * 300.) / 24., 2.)) * (1. - age / 2.6);
      p += r / l * w * 11.; boost += w * 1.2;
    }
  }
  vec3 col;
  if (p.y < WATER) col = sky(p);
  else {
    float depth = p.y - WATER, row = floor(p.y / 4.);
    float wob = (sin(row * .9 + uT * 2.1) * 3. + sin(row * .23 - uT * 1.1) * 6.) * min(1., depth / 26.);
    vec3 own = tex(uBase, p + vec2(wob, 0.)) * (.62 + .75 * noise(vec2(p.x / 38. - uT * 1.4, row * .7 + uT * .5)));
    // everything above, mirrored and rippling
    vec3 refl = sky(vec2(p.x + wob * 2.6, WATER - depth * 3.1));
    float dots = step(2., mod(p.y, 7.)) * step(1.5, mod(p.x + wob, 7.));
    col = max(own, refl * .62 * dots * clamp(1. - depth / 150., 0., 1.));
  }
  col *= 1. + boost;
  col += vec3(0., .02, .07) * boost;
  vec3 bg = vec3(.0314, .0353, .0471); // the page colour, #08090c
  gl_FragColor = vec4(bg + col * (1. - bg), 1.);
}
`

const load = (src: string) =>
    new Promise<HTMLImageElement>((ok, fail) => {
        const img = new Image()
        img.onload = () => ok(img)
        img.onerror = () => fail(new Error(`could not load ${src}`))
        img.src = src
    })

// small screens and small GPUs get the layers at half size: less memory, no shimmering dots
function half(img: HTMLImageElement) {
    const c = document.createElement("canvas")
    c.width = img.width / 2
    c.height = img.height / 2
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
    return c
}

export function mount(host: HTMLElement): () => void {
    const canvas = document.createElement("canvas")
    canvas.style.cssText = "display:block;position:relative;width:100%;height:100%;opacity:0;transition:opacity 0.4s ease"
    host.appendChild(canvas)
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false })
    if (!gl) {
        canvas.remove()
        return () => {}
    }

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const surface = (host.closest("section") as HTMLElement | null) ?? host
    const ripples = new Float32Array(12).fill(-99) // x, y, start time
    let nextRipple = 0
    let dead = false
    let visible = true
    let raf = 0
    let last = 0
    let frames = 0
    let elapsed = 0
    let quality = 1
    let scale = 1
    let offX = 0
    let offY = 0
    let draw: ((time: number) => void) | null = null
    let born = 0
    const clock = (now = performance.now()) => STILL_TIME + Math.max(0, now - born) / 1000

    function frame(now: number) {
        raf = 0
        if (!draw || !visible) return
        // about 60 frames a second is plenty, even on faster screens
        if (now - last >= 15) {
            // if frames run long, step the resolution down
            if (last && now - last < 200) {
                elapsed += now - last
                if (++frames === 90) {
                    if (elapsed / frames > 28 && quality > 0.5) quality *= 0.75
                    frames = elapsed = 0
                }
            }
            last = now
            draw(clock(now))
        }
        raf = requestAnimationFrame(frame)
    }
    const kick = () => {
        if (!draw || !visible) return
        if (still) draw(STILL_TIME)
        else if (!raf) raf = requestAnimationFrame(frame)
    }

    function start(images: HTMLImageElement[]) {
        if (dead || !gl) return
        const program = gl.createProgram()!
        for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
            const shader = gl.createShader(type)!
            gl.shaderSource(shader, source)
            gl.compileShader(shader)
            gl.attachShader(program, shader)
        }
        gl.linkProgram(program)
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "shader failed")
        gl.useProgram(program)
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
        const a = gl.getAttribLocation(program, "a")
        gl.enableVertexAttribArray(a)
        gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
        const u = (name: string) => gl.getUniformLocation(program, name)

        const small = host.clientWidth < 810 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < images[0].width
        images.forEach((img, i) => {
            gl.activeTexture(gl.TEXTURE0 + i)
            gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            // the star map holds numbers, so it is never blended or resized
            const exact = i === STAR_MAP
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, exact ? gl.NEAREST : gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, exact ? gl.NEAREST : gl.LINEAR)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, small && !exact ? half(img) : img)
            gl.uniform1i(u(["uBase", "uCloud", "uHigh", "uWisp", "uOcc", "uStars"][i]), i)
        })
        const uRes = u("uRes")
        const uOff = u("uOff")
        const uScale = u("uScale")
        const uT = u("uT")
        const uRip = u("uRip")

        draw = time => {
            const cw = canvas.clientWidth
            const ch = canvas.clientHeight
            if (!cw || !ch) return
            // two pixels per CSS pixel keeps the dots sharp; very large screens are capped
            const density = Math.min(2, Math.sqrt(MAX_PIXELS / (cw * ch))) * quality
            const w = Math.round(cw * density)
            const h = Math.round(ch * density)
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w
                canvas.height = h
                gl.viewport(0, 0, w, h)
            }
            // wide screens show the whole artwork; tall ones crop in on the tower and the mountain
            const span = Math.max(1050, Math.min(2000, (2000 * cw) / ch / 1.4))
            scale = w / span
            offX = (2000 - span) * 0.14
            offY = BOTTOM - h / scale
            gl.uniform2f(uRes, w, h)
            gl.uniform2f(uOff, offX, offY)
            gl.uniform1f(uScale, scale)
            gl.uniform1f(uT, time)
            gl.uniform3fv(uRip, ripples)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        }
        born = performance.now()
        draw(STILL_TIME) // the same frame as the still picture underneath
        canvas.style.opacity = "1"
        kick()
    }

    // a click or tap on the sky or water sends a ripple; drags, scrolls and buttons don't
    let down: [number, number] | null = null
    const onDown = (e: PointerEvent) => {
        down = [e.clientX, e.clientY]
    }
    const onUp = (e: PointerEvent) => {
        if (still || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
        if ((e.target as Element).closest("a,button")) return
        const r = canvas.getBoundingClientRect()
        const d = canvas.width / r.width
        ripples.set([((e.clientX - r.left) * d) / scale + offX, ((e.clientY - r.top) * d) / scale + offY, clock()], nextRipple * 3)
        nextRipple = (nextRipple + 1) % 4
    }
    surface.addEventListener("pointerdown", onDown)
    surface.addEventListener("pointerup", onUp)

    const resize = new ResizeObserver(kick)
    resize.observe(host)
    const seen = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        last = 0
        kick()
    })
    seen.observe(host)

    // wide screens use the calmer top: no clouds behind the nav and name, only a few stars
    const wide = matchMedia("(min-width: 810px)").matches
    Promise.all(LAYERS.map(f => load(wide ? f.replace(/(base|high|stars)\./, "$1-wide.") : f)))
        .then(start)
        .catch(err => console.warn("[skyline]", err))

    return () => {
        dead = true
        draw = null
        cancelAnimationFrame(raf)
        resize.disconnect()
        seen.disconnect()
        surface.removeEventListener("pointerdown", onDown)
        surface.removeEventListener("pointerup", onUp)
        gl.getExtension("WEBGL_lose_context")?.loseContext()
        canvas.remove()
    }
}

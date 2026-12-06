// The site's real content. projects/experience load live from the site's src/data (see serve.py);
// the rest is copied from src/data/site.tsx, src/data/photos.ts and MiniTerminal.tsx.
import projects from "../../data/projects.json"
import experience from "../../data/experience.json"

export { projects, experience }
export const EMAIL = "jgl16@sfu.ca"
export const RESUME = "/Jack_Luk_Resume.pdf"
export const GITHUB = "https://github.com/jaeak"
export const LINKEDIN = "https://www.linkedin.com/in/jack-luk/"

export const CURRENT = {
    title: "Anti-Spoof Face Lock",
    text: "A face unlock lockbox that runs offline on a Raspberry Pi 5, with a liveness model that rejects photos, screens and replays.",
    specs: "MODEL: CNN Transfer Learning · FRAMEWORK: PyTorch / ONNX · MCU: STM32 · VISION: OpenCV · ML: Liveness Detection · ON-DEVICE: Edge AI · LANGUAGE: Python · HARDWARE: Raspberry Pi 5",
}

const IMG = "/photos/f/"
export const EXP_PHOTOS = {
    "sfu-racerbot": [
        { src: IMG + "ytAAVsVqBwJX3tAaKAJDackevBI.webp", alt: "The SFU Racerbot autonomous race car" },
        { src: "/photos/experience/racerbot-electronics.webp", alt: "Top view of the Racerbot car's onboard computer and electronics" },
        { src: "/photos/experience/racerbot-workstation.webp", alt: "Racerbot workstation with three monitors showing code and a driving visualization" },
    ],
    "youth-leader-richmond-scouts": [
        { src: IMG + "9mEOli5XXpy66ZbS0H13DfdiFgY.jpg", alt: "Scouts event on a forest trail" },
        { src: "/photos/experience/scouts-catapults.webp", alt: "Running a pioneering activity with young Scouts and lashed-pole catapults at camp" },
        { src: "/photos/experience/scouts-campfire.webp", alt: "Leading a campfire circle with a group of young Scouts at dusk" },
    ],
    "private-stem-tutor": [],
    "salvation-army-outreach": [{ src: "/photos/experience/salvation-global-news.webp", alt: "Serving a Christmas meal at The Salvation Army, as featured on Global News" }],
}

export const ABOUT = {
    lead: "Turning ideas into working systems",
    text: "I’m a second-year Systems Engineering student at Simon Fraser University. I build embedded systems and the machine learning that runs on them.",
    life: "Outside of work I enjoy art, the outdoors, making videos, and fun side projects with AI.",
    photo: { src: "/photos/about/working-on-split.webp", alt: "Working on a laptop, with the test suite passing in the terminal" },
}

export const INTERESTS = [
    { text: "The Alignment Problem - Brian Christian", href: "https://en.wikipedia.org/wiki/The_Alignment_Problem" },
    { text: "ZD8 (BRZ) Platform" },
    { text: "Agent Orchestration - Hanako", href: "https://x.com/hanakoxbt/status/2077387678241141070" },
]

export const SKILLS = [
    { name: "C++", group: "Software", note: "Systems programming and Arduino microcontrollers" },
    { name: "Python", group: "Software", note: "OpenCV, MediaPipe and scikit-learn for computer vision" },
    { name: "Embedded Hardware", group: "Hardware", note: "STM32, I2C sensors and servo control" },
    { name: "VHDL", group: "Hardware", note: "Digital logic for FPGAs: state machines and counters" },
    { name: "Linux", group: "Tools", note: "Command line, SSH and setup on Raspberry Pi and Jetson" },
    { name: "Quartus", group: "Tools", note: "FPGA synthesis and pin planning on the DE10-Standard" },
    { name: "SolidWorks", group: "Tools", note: "Mechanical CAD: parts and assemblies" },
    { name: "Git & GitHub", group: "Tools", note: "Version control and team repos for group and hackathon projects" },
]

const p = (file, alt, caption, position) => ({ src: IMG + file, alt, caption, position })
export const ALBUMS = [
    {
        title: "Hikes",
        text: "Hiking is my therapy.",
        photos: [
            p("EtKCcjD13Zh3CBpPaDxIENYnnho.webp", "Reading a sketchbook on a rocky ridge above alpine lakes and a jagged peak", "Black Tusk viewpoint"),
            p("5yxh2QNA8Lmu2IYLYugVOUeSfo.webp", "Misty glacier above a turquoise lake with two hikers on the shore", "Tupper Lake"),
            p("LTaCVE8El1oMSmSn8Td3K4RgZbs.webp", "Bright blue lake surrounded by snowy mountains under a clear sky", "Panorama Ridge"),
            p("WReH4m5oYeOrHhda9D1jAlYpfIg.webp", "Frozen, snow-covered lake under a dusky sky with the moon out", "Garibaldi Lake in winter"),
            p("U3pjqetjKufnuPTs3KqlHCL3pw.webp", "Pointing at glacier-topped mountains across a calm lake on a sunny day", "Garibaldi Lake"),
            p("Tiy7nGgVMcUBmZ7ENC0YuhcbGs.webp", "Arched mountain hut beside a turquoise lake below grey cliffs", "Wedgemount Lake"),
            p("WsdZq58gGcB05amYbZh7VcZuBpI.webp", "Water buffalo grazing on a green hillside under big clouds", "Taiwan", "50% 76%"),
        ],
    },
    {
        title: "Cars",
        text: "Getting my hands dirty under the hood with friends.",
        photos: [
            { src: "/photos/life/cars-engine-bay.webp", alt: "Engine bay of a blue sports car with the hood open", caption: "BRZ filter" },
            { src: "/photos/life/cars-garage.webp", alt: "Working under a car in the garage with friends", caption: "Installing a catback exhaust" },
            { src: "/photos/life/cars-sti-light.webp", alt: "STI logo projected onto the ground by a door light", caption: "STI puddle light for the BRZ", position: "50% 72%" },
        ],
    },
    {
        title: "Events",
        text: "Hosting, conferences, workshops and community events.",
        photos: [
            { src: "/photos/life/event-group-photo.webp", alt: "Group photo at a formal event", caption: "iBeyond conference, hosted by me and 11 others" },
            { src: "/photos/life/event-presentation.webp", alt: "Audience at a presentation on cashflow basics", caption: "Prosper case competition" },
        ],
    },
    {
        title: "Sports",
        text: "Will always beat you.",
        photos: [
            p("Ar9r1VVRwzbcZtqXMaFxLOSrXsY.webp", "Leaping to catch a frisbee during an ultimate game", "Ultimate frisbee tournament", "50% 12%"),
            p("8Ep5CzCV6itZN8CQ2knubHG4a8.webp", "Driving with a basketball during a game", "Basketball tournament", "50% 10%"),
            p("MrXJ7F8jEATeMSyZDyDy637I.webp", "Holding a trophy on a basketball court", "Captain of the winning team at a basketball tournament", "50% 30%"),
            p("WUCDs8N0x7T7xGJdI3SDQ3ddpM.webp", "Standing with a teammate in matching ultimate jerseys", "Ultimate frisbee bracket game", "50% 25%"),
            { src: "/photos/life/ultimate-bcss-2024.webp", alt: "Ultimate frisbee game at the 2024 BCSS Ultimate Championships in Kamloops", caption: "Ultimate frisbee provincials" },
            { src: "/photos/life/sports-badminton.webp", alt: "Standing on a badminton court holding a racket", caption: "Badminton", position: "50% 42%" },
        ],
    },
]

// "KEY: value · KEY: value" -> [[key, value], ...]
export const pairs = (s) => s.split(" · ").map((x) => { const i = x.indexOf(": "); return [x.slice(0, i), x.slice(i + 2)] })

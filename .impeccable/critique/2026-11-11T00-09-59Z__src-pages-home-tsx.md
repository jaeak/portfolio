---
target: Home page
total_score: 19
max_score: 28
na_heuristics: 7,9,10
p0_count: 0
p1_count: 3
target_identity: "file:C:\\Users\\jackl\\Desktop\\Projects\\website\\src\\pages\\Home.tsx"
target_fingerprint: "sha256:cb476ddcebee5353d174614cd4339d96c285e4da9caf62b042ef3989b3b9c9b7"
target_path: "C:\\Users\\jackl\\Desktop\\Projects\\website\\src\\pages\\Home.tsx"
timestamp: 2026-11-11T00-09-59Z
slug: src-pages-home-tsx
---
Method: dual-agent (A: design-review sub-agent · B: detector sub-agent)

# Critique: Home page (src/pages/Home.tsx)

## Design Health Score (19/28, Acceptable, 68%; heuristics 7, 9, 10 n/a)

| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | Copy toast lasts 1.8 s; sections invisible until revealed |
| 2 | Match System / Real World | 3 | Bare "2" pill, unexplained "DEA", no dates on roles |
| 3 | User Control and Freedom | 3 | Terminal and ticker loop with no pause |
| 4 | Consistency and Standards | 3 | Mixed heading case; email is icon in hero, labelled button in Contact |
| 5 | Error Prevention | 3 | Clipboard falls back to mailto |
| 6 | Recognition Rather Than Recall | 2 | Icon-only hero links, unlabelled ticker logos, tags lose labels |
| 7 | Flexibility and Efficiency | n/a | Single-visit portfolio |
| 8 | Aesthetic and Minimalist Design | 2 | 8 tools shown twice, decorative terminal, full-screen wave hero |
| 9 | Error Recovery | n/a | No error states |
| 10 | Help and Documentation | n/a | Not needed |

## Design Specificity Verdict
Content is specific (project cards, Racerbot card); shell is generic (near-black/silver palette, dotted wave hero, "Hi, I'm Jack", looping fake terminal, logo ticker, slogans). Nothing in the visual language says FPGA/STM32/sensors. First screen shows who and contact but nothing built, against PRODUCT.md.

Deterministic scan: 0 findings in src/pages/Home.tsx and src/components (exit 0), static markup only. Browser overlay failed: live server truncated detect.js (3068160 of 3110308 bytes), so rendered-page checks did not run.

## Priority Issues
- [P1] First screen proves nothing; best evidence buried. Hero is 100svh of wave; first proof ~980px down on desktop; Racerbot ~4.7 screens down on mobile behind About. Fix: hero to 60-70svh, factual headline, one real photo in hero, reorder to Projects, Experience, About, Contact. Command: /impeccable layout
- [P1] "Edge AI" claim rests on the weakest card. Fall-detection card has no photo, link, status or result. Fix: add build photo and status when started; meanwhile put Racerbot perception work beside the claim. Command: /impeccable clarify
- [P1] Missing decision facts: no dates on roles, no year of study, no co-op term, no location. Fix: add dates field to experience.json and render it; add one true availability line in hero and Contact. Command: /impeccable clarify
- [P2] Redundant/decorative content: 8 tools shown twice (ticker + list), fake terminal, About is two slogans; ~1300px of scroll with no evidence. Fix: delete ticker, replace terminal with factual sentences or real output, group skills into Hardware/Software/Tools. Command: /impeccable distill
- [P2] Contact and Resume only at top and bottom of a 4900px page (7500px mobile); no Resume in top bar; nav links ~14px tall; hero email is unlabelled icon; toast 1.8 s. Fix: persistent Resume button in top bar, nav links >= 32px tall, toast >= 4 s, label "Resume (PDF)". Command: /impeccable layout
- [P3] Tags lose labels: FPGA card shows a pill saying only "2". Fix: "Team of 2" in the data value. Command: /impeccable clarify

## Persona Red Flags
- Jordan: "2" pill and "DEA" unreadable; email click opens nothing; "Let's keep in touch." reads as sign-off; terminal "system online" looks real.
- Casey: Contact 8.5 screens down; only shortcut is 42px hamburger top-right; hero top half empty; contact buttons wrap into three ragged rows.
- Sam: project card is one link named by the whole card; h3 inside span inside a in ProjectCard; mobile menu aria-modal without visible focus trap (untested); ticker/terminal no pause; email action announced two ways.
- Co-op recruiter (2 min, from resume): first screen adds nothing over the PDF; must pass photo-less current card, three cards and About before Racerbot; no dates; Split and Sakura absent from Home.

## Minor Observations
- Nav brand link is 657px wide (empty top bar clickable).
- Sections fade in as one block; nav jump can land on blank screen briefly (may be pane artefact).
- Footer is only the copyright line.
- Salvation Army "Global News" proof only a watermark in the photo.
- PRODUCT.md stale on look (yellow R34 hero) and hosting (Vercel).
- Pixelify Sans hurts legibility on buttons.

## Questions to Consider
1. If the wave, terminal, ticker and pixel font vanished, would a recruiter's decision change?
2. Should Racerbot lead the page instead of "Hi, I'm Jack"?
3. What does this page show that the PDF cannot, and why isn't it first on screen?

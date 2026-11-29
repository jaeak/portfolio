# Portfolio
Learn more about me and my projects: **[jackluk.com](https://jackluk.com)**

Systems Engineering @ Simon Fraser University, focused on **embedded
systems** & **Edge AI**. 

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Where things live

- `src/pages/` — Home, Projects, Project (one page per project), Beyond (life outside of work)
- `src/data/projects.json` — project write-ups (HTML in `content`), card tags in `specs`, page number tiles in `stats`
- `src/data/experience.json` — experience and community entries
- `src/data/site.tsx` — skills, toolkit logos, "Currently working on", photo albums, links
- `src/data/photos.ts` — which photos go with each experience and project
- `src/components/CarCloud.tsx` + `src/lib/carCloud.ts` — the hero: a Subaru BRZ drawn in rows of dots like the old wave field (drag to turn, scroll or pinch to zoom, the cursor lifts nearby dots, a click sends a ripple)
- `scripts/bake-brz.mjs` — bakes `public/models/brz-*.bin` from the source model. The source model, `assets/models/subaru_brz_zd8.glb` (40 MB, not deployed), is in the repo; run `npm run bake:brz` after changing the bake
- `src/lib/glide.ts` — the sideways slide between pages
- `public/` — photos (`public/photos/`), the resume PDF and the link preview image (`og.jpg`)
- `scripts/og/` — the link-preview banner page; `npm run og` renders it to `public/og.jpg` (2400x1260) with the real car. Bump `?v=` on `og:image` in `index.html` after changing it, so LinkedIn and others refetch
- `index.html` — page title and link preview tags
- `reference/` — old experiments and save points (not part of the site)

To add or edit a project, change `src/data/projects.json`.

## Deploy

Hosted on Cloudflare Workers (static assets, see `wrangler.jsonc`). Every push to `main` on
GitHub rebuilds and deploys automatically. `npm run build` outputs the site to `dist/`, and
`not_found_handling: single-page-application` lets links like `/projects/animu` open directly.

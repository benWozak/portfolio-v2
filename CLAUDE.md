# portfolio-v2

Personal portfolio for Ben Wozak at https://benwozak.dev. Statically generated Next.js site plus one route handler that verifies Turnstile; no CMS, no database.

## Stack

Next.js 16 App Router (Turbopack) + React 19, TypeScript strict, Tailwind 3.4 (HSL tokens in `src/app/globals.css`), motion (`motion/react`), next-themes, Vitest 5 + Testing Library. Deployed on Vercel. Node 22 (`engines.node`), npm, `package-lock.json` is committed.

## Commands

- `npm run dev` / `npm run build` / `npm run start`
- `npm run lint` (`eslint .`, flat config in `eslint.config.mjs`), `npx tsc --noEmit` (run `rm -rf .next` first; stale route type stubs cause false errors)
- `npm run test:run` (all; must be green), `npm run content:check` (content integrity; also runs as `prebuild`, locally and on Vercel)
- `npm run content:new -- --slug <slug> --image <path>` scaffolds a project

## Content model

- Projects: `content/projects/<slug>.json` + `public/projects/<slug>/`, loaded by `src/lib/projects/` and validated by `src/lib/projects/schema.ts`. See `docs/adding-a-project.md`.
- Everything else (hero, about, experience, socials, nav) is hard-coded in `src/components/`.
- Markdown in project text is rendered by `src/components/content/markdown/Markdown.tsx` (react-markdown + remark-gfm, server component, no raw HTML).
- Site-wide metadata strings live in `src/lib/site.ts`. A page that sets `openGraph` or `twitter` replaces the root block wholesale, so restate `type`, `siteName`, `locale`, `url`, `title`, `description` and `images` in `openGraph`, and `card`, `title`, `description` and `images` in `twitter`. A `"use client"` page cannot export metadata; give it a `layout.tsx` (see `src/app/(app)/contact/layout.tsx`).

## Conventions

- Interactive elements use the `.focus-ring` utility.
- Type: two families, both loaded with `next/font/google` in `src/app/layout.tsx`. Red Hat Mono (`font-mono`, and `font-sans` points at it too) sets everything except titles: body text, buttons, nav and the small tracked labels. Audiowide (`font-display`) sets titles only: the hero headline, section headings, project names and the closing line. It has one weight, so always pair `font-display` with `font-normal`; a bold class makes the browser draw a fake bold. Monospace runs about a fifth wider than a proportional sans, so running text on the home page is a step smaller than Tailwind's defaults (15px on phones, 16px at `lg`). The cursor background reads `--font-red-hat-mono` from `body` (`src/components/background/fonts.ts`).
- Motion: `MotionConfig reducedMotion="user"` is global. Entrance pattern is `AnimatedSection` (fades in at 30% in view) + `itemVariants`.
- Globe pins (`src/components/magicui/globe.tsx`): cobe 2 markers with an `id` get a CSS anchor `--cobe-<id>` and a `:root` variable `--cobe-visible-<id>` (a non-numeric token while visible, deleted otherwise); the `.globe-pin*` rules at the end of `globals.css` (unlayered on purpose) register `--pin-visible` with `@property` and position the DOM pins with CSS anchor positioning. The pin list must stay an unpositioned sibling after the canvas. The globe does not rotate by itself: it waits turned away, rolls once to the pose that centres the pins (`focusPhi`) when its `reveal` prop turns true (About passes `useSectionInView()` from `AnimatedSection`, so the roll starts with the section's fade-in), and eases back there after a drag; with reduced motion it is at rest from the start and stays where it is dragged.
- Cursor background (`src/components/background/`): `BACKGROUND_EFFECT` in `src/lib/site.ts` picks `circuit`, `source`, `ascii` or `off`. `CursorBackground` must stay the first child of `Providers` in the root layout: its canvas is `fixed` with a negative z-index, which paints above the body background and below all content only while the canvas is a direct child of `body` with no stacking context around it. The engine and the one selected effect are lazy-loaded; the frame loop sleeps when there is no input; `prefers-reduced-motion` disables it. Quiet zones (`quiet/`) blur and dim any effect where it passes behind a line of text; the text is found automatically, so new copy needs no markup, but an element that stays put while the page scrolls needs `data-quiet-fixed` (the header has it) or its zones lag behind it. jsdom has no WebGL, so unit tests cover the loop, pointer, gating and splat maths; check pixels with `planning/cursor-background/shoot.mjs` (see the plans beside it).
- Tests live in `src/__tests__/`, mirrored by path. `src/__tests__/setup.ts` mocks next/navigation, next/image, next/link and motion/react; the motion/react mock renders any `motion.<tag>` as the plain tag via a Proxy, so new elements need no mock changes. The content tests in `src/__tests__/lib/` declare `@vitest-environment node` (one reads the filesystem, none needs a DOM); under jsdom with `NODE_ENV=production` (Vercel) a `node:` import resolves to nothing.
- `src/lib/projects/schema.ts` and `scripts/content/*` must stay free of Next imports; the scripts run under `tsx`.
- Env vars: only EmailJS (`NEXT_PUBLIC_KEY`, `NEXT_PUBLIC_SERVICE_ID`, `NEXT_PUBLIC_TEMPLATE_ID`) and Turnstile (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`). See `.env.example`.

## Working with the owner

- **Ask how commits should be handled before starting a piece of work.** The default is that the owner commits: leave the tree uncommitted and hand off the list of changed files with a suggested message. Subagents never run `git add`, `git commit` or `git stash` in any mode; `git rm` / `git mv` are fine.
- **Ask before pushing or opening a PR.** Never merge; the owner merges and verifies production.
- **The owner runs anything that touches production services** (Vercel settings and env vars, Vercel Blob, Turso). Prepare the command, mark it **OWNER RUNS**, and stop.
- `scripts/backups/` contains personal data from the old CMS. Never stage, commit or print it.
- `.env*` files hold secrets. Never print their values and never commit them (`.env.example` is the only tracked one).
- The Vercel CLI is not logged in here. Ask the owner for the build log before reproducing a deploy failure locally.
- `AGENTS.md` is generated by `next dev` (Next 16 `agentRules`); it points at the bundled Next docs in `node_modules/next/dist/docs/`. Keep it committed so the tree stays clean, or set `agentRules: false` in `next.config.ts`.
- Larger pieces of work are planned in `planning/` (one doc per chunk; `planning/README.md` is the index). Record decisions and hand-off notes in the chunk doc.

## History

Until 2026 the site ran on Payload CMS (Turso + Vercel Blob). The removal is documented in `planning/`.

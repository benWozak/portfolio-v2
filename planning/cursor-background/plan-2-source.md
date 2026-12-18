# Cursor Background, Stage 2: Source Reveal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the second cursor background effect, Source reveal: the cursor uncovers syntax-coloured source code "under" the page, one character cell at a time.

**Architecture:** A new effect module behind the existing `Effect` interface. It reuses the heat field from Stage 1 and adds a viewport-sized texture of code, drawn with a 2D canvas in the site's Geist Mono font and coloured by a small tokenizer. The engine, loop, pointer and component are unchanged apart from registering the effect.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, WebGL2, Canvas 2D, Vitest 5 (jsdom).

**Prerequisite:** Stage 1 (`planning/cursor-background/plan-1-circuit.md`) is complete and the owner has approved its checkpoint.

**Read first:** `planning/cursor-background/design.md`, the mode `source` in `planning/cursor-background/prototype.html`, and these Stage 1 files: `src/components/background/types.ts`, `gl.ts`, `heat.ts`, `effects/circuit.ts`.

## Rules for this plan

- **No git commands that record work.** The owner commits at the checkpoint. Never run `git add`, `git commit` or `git stash`.
- **Stop at the checkpoint** (Task 7). Do not start Stage 3.
- If `npm run dev` or `npm run build` stops with a Next.js security-upgrade notice, run the same command again; it continues on the second try. Do not run the upgrade it suggests. Mention the notice in the hand-off.
- Source files use double quotes and semicolons. Test files use single quotes and no semicolons.
- Shader source and tuning numbers are ported from the prototype. Do not "improve" them.

## File map

| File | Responsibility |
| --- | --- |
| `src/components/background/fonts.ts` (create) | Geist Mono font stack for canvas text, and loading it |
| `src/components/background/effects/sourceText.ts` (create) | the code lines shown, and the tokenizer that colours them |
| `src/components/background/palette.ts` (modify) | add `SOURCE_COLORS` |
| `src/components/background/effects/source.ts` (create) | Source reveal effect |
| `src/lib/site.ts` (modify) | add `"source"` to the type; select it |
| `src/components/background/CursorBackground.tsx` (modify) | register the effect's loader |

---

### Task 1: Geist Mono for canvas text

**Files:**
- Create: `src/components/background/fonts.ts`
- Test: `src/__tests__/components/background/fonts.test.ts`

Background: the root layout puts the class from `next/font` on `<body>`, which defines the CSS variable `--font-geist-mono` (a quoted, hashed family name plus its fallback face). A canvas can only draw with a web font that has finished loading, and nothing else on the page may have used the mono font yet, so it has to be loaded explicitly.

- [x] **Step 1: Write the failing test**

Create `src/__tests__/components/background/fonts.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import { loadMonoFont, monoFontStack } from '@/components/background/fonts'

const SYSTEM = 'ui-monospace, Menlo, Consolas, monospace'

function setFontVariable(value: string) {
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    getPropertyValue: (name: string) => (name === '--font-geist-mono' ? value : ''),
  } as unknown as CSSStyleDeclaration)
}

function setFontApi(api: unknown) {
  Object.defineProperty(document, 'fonts', { configurable: true, value: api })
}

describe('monoFontStack', () => {
  afterEach(() => vi.restoreAllMocks())

  it('puts Geist Mono first when the layout defines it', () => {
    setFontVariable(" '__geistMono_abc123', '__geistMono_Fallback_abc123' ")
    expect(monoFontStack()).toBe(`'__geistMono_abc123', '__geistMono_Fallback_abc123', ${SYSTEM}`)
  })

  it('falls back to the system monospace fonts when the variable is missing', () => {
    setFontVariable('')
    expect(monoFontStack()).toBe(SYSTEM)
  })
})

describe('loadMonoFont', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setFontApi(undefined)
  })

  it('asks the browser to load the stack at the given weight', async () => {
    setFontVariable("'__geistMono_abc123'")
    const load = vi.fn().mockResolvedValue([])
    setFontApi({ load })
    await loadMonoFont(600)
    expect(load).toHaveBeenCalledWith(`600 16px '__geistMono_abc123', ${SYSTEM}`)
  })

  it('resolves even when loading fails', async () => {
    setFontVariable("'__geistMono_abc123'")
    setFontApi({ load: vi.fn().mockRejectedValue(new Error('network')) })
    await expect(loadMonoFont(400)).resolves.toBeUndefined()
  })

  it('resolves when the browser has no font loading API', async () => {
    setFontApi(undefined)
    await expect(loadMonoFont(400)).resolves.toBeUndefined()
  })
})
```

- [x] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/fonts.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/fonts`.

- [x] **Step 3: Create `src/components/background/fonts.ts`**

```ts
// The site's monospace font (Geist Mono) for text drawn into canvas textures.
// The root layout defines --font-geist-mono on <body>.

const SYSTEM_MONO = "ui-monospace, Menlo, Consolas, monospace";

/** A CSS font-family list: Geist Mono first when the layout defines it, then system fonts. */
export function monoFontStack(): string {
  const geist = window.getComputedStyle(document.body).getPropertyValue("--font-geist-mono").trim();
  return geist ? `${geist}, ${SYSTEM_MONO}` : SYSTEM_MONO;
}

/**
 * Resolves once Geist Mono can be drawn on a canvas at `weight`. A canvas only
 * uses a web font that has finished loading, and nothing else on the page may
 * have used the mono font yet. Never rejects: if the font cannot load, text is
 * drawn with the system fonts in the stack.
 */
export function loadMonoFont(weight: number): Promise<void> {
  if (!document.fonts) return Promise.resolve();
  return document.fonts.load(`${weight} 16px ${monoFontStack()}`).then(
    () => undefined,
    () => undefined
  );
}
```

- [x] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/fonts.test.ts`
Expected: PASS, 5 tests.

---

### Task 2: The code that is revealed, and its tokenizer

**Files:**
- Create: `src/components/background/effects/sourceText.ts`
- Test: `src/__tests__/components/background/effects/sourceText.test.ts`

The lines are a curated snippet (the site's own Hero and Home components, trimmed), the same as the prototype. They are not read from the real files.

- [x] **Step 1: Write the failing test**

Create `src/__tests__/components/background/effects/sourceText.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { SOURCE_LINES, tokenize } from '@/components/background/effects/sourceText'

const kindOf = (line: string, text: string) => tokenize(line).find((token) => token.text === text)?.kind

describe('tokenize', () => {
  it('marks language keywords', () => {
    const line = 'import { motion } from "motion/react";'
    expect(kindOf(line, 'import')).toBe('keyword')
    expect(kindOf(line, 'from')).toBe('keyword')
  })

  it('marks double-quoted strings, quotes included', () => {
    expect(kindOf('import { motion } from "motion/react";', '"motion/react"')).toBe('string')
  })

  it('leaves identifiers and punctuation plain', () => {
    const line = 'import { motion } from "motion/react";'
    expect(kindOf(line, 'motion')).toBe('plain')
    expect(kindOf(line, '{')).toBe('plain')
    expect(kindOf(line, ';')).toBe('plain')
  })

  it('only matches whole words as keywords', () => {
    expect(kindOf('const important = 1', 'const')).toBe('keyword')
    expect(kindOf('const important = 1', 'important')).toBe('plain')
  })

  it('returns no tokens for an empty line', () => {
    expect(tokenize('')).toEqual([])
  })

  it('keeps every character of every line, in order', () => {
    for (const line of SOURCE_LINES) {
      expect(tokenize(line).map((token) => token.text).join('')).toBe(line)
    }
  })
})

describe('SOURCE_LINES', () => {
  it('fits the 54-character column the effect lays text out in', () => {
    for (const line of SOURCE_LINES) {
      expect(line.length).toBeLessThanOrEqual(51)
    }
  })
})
```

- [x] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/effects/sourceText.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/effects/sourceText`.

- [x] **Step 3: Create `src/components/background/effects/sourceText.ts`**

```ts
// The code that Source reveal uncovers: a curated snippet of this site's own
// Hero and Home components. It is decoration, not read from the real files,
// so it does not change when they do.

export const SOURCE_LINES: readonly string[] = [
  '"use client";',
  "",
  'import { motion } from "motion/react";',
  'import { CTAButton } from "../../ui";',
  'import { TechOrbit } from "./TechOrbit";',
  "",
  "const containerVariants = {",
  "  hidden: { opacity: 0 },",
  "  visible: {",
  "    opacity: 1,",
  "    transition: { staggerChildren: 0.1 },",
  "  },",
  "};",
  "",
  "export function Hero() {",
  "  return (",
  "    <motion.section",
  "      variants={containerVariants}",
  '      initial="hidden"',
  '      animate="visible"',
  "    >",
  "      <motion.h1 variants={itemVariants}>",
  "        <span>Your Vision</span>",
  "        Expertly Developed",
  "      </motion.h1>",
  '      <CTAButton href="/contact">',
  "        Get in Touch",
  "      </CTAButton>",
  "      <TechOrbit />",
  "    </motion.section>",
  "  );",
  "}",
  "",
  "export default async function Home() {",
  '  const pro = getFeaturedProject("professional");',
  '  const personal = getFeaturedProject("personal");',
  "  return (",
  "    <article>",
  "      <Hero />",
  "      <About />",
  "      <Experience />",
  "      <ContactCTA />",
  "    </article>",
  "  );",
  "}",
  "",
];

export type TokenKind = "keyword" | "string" | "plain";

export interface Token {
  text: string;
  kind: TokenKind;
}

const KEYWORD = /^(import|from|export|function|const|return|default|async|await)$/;
// Splits on runs of whitespace, double-quoted strings and runs of punctuation,
// keeping each of them as its own token.
const BOUNDARY = /(\s+|"[^"]*"|[{}()<>=;,./]+)/;

/** Splits a line into coloured pieces. Joining the pieces gives the line back. */
export function tokenize(line: string): Token[] {
  return line
    .split(BOUNDARY)
    .filter((text) => text !== "")
    .map(
      (text): Token => ({
        text,
        kind: KEYWORD.test(text) ? "keyword" : text.startsWith('"') ? "string" : "plain",
      })
    );
}
```

- [x] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/effects/sourceText.test.ts`
Expected: PASS, 7 tests.

---

### Task 3: Colours

**Files:**
- Modify: `src/components/background/palette.ts` (append)

- [x] **Step 1: Append to `src/components/background/palette.ts`**

```ts

/**
 * Source reveal: CSS colours for the code text, by token kind. Plain text is
 * from --foreground, keywords from --primary (orange), strings from
 * --secondary-500 (teal).
 */
export const SOURCE_COLORS: Record<Theme, { plain: string; keyword: string; string: string }> = {
  dark: { plain: "#dfe7f0", keyword: "#ec6313", string: "#3bcebf" },
  light: { plain: "#2a3a4a", keyword: "#d95400", string: "#167a70" },
};
```

---

### Task 4: Source reveal effect

**Files:**
- Create: `src/components/background/effects/source.ts`

No unit test: the file is a shader plus Canvas 2D drawing, which jsdom cannot run. It is verified in a real browser in Task 6. The shader is the prototype's `showSource`, unchanged.

- [x] **Step 1: Create `src/components/background/effects/source.ts`**

```ts
// Source reveal: a viewport-sized texture of syntax-coloured code sits under
// the page, and the cursor's heat uncovers it one character cell at a time.
// Each cell has its own threshold (hashed from its position), so characters
// decode in and out instead of fading as a block.
import { loadMonoFont, monoFontStack } from "../fonts";
import type { Texture } from "../gl";
import { createHeatField } from "../heat";
import { SOURCE_COLORS } from "../palette";
import type { EffectContext, EffectFactory } from "../types";
import { SOURCE_LINES, tokenize } from "./sourceText";

const SHOW = `uniform sampler2D uT, uC; uniform vec2 cell, res; uniform float gain;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 top = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), c = floor(top / cell);
  vec2 cuv = (c + .5) * cell / res; cuv.y = 1. - cuv.y;
  float heat = texture(uT, cuv).r, th = .05 + .3 * h1(c), m = smoothstep(th, th + .3, heat);
  if (m <= 0.) { o = vec4(0.); return; }
  o = texture(uC, vec2(vUv.x, 1. - vUv.y)) * clamp(m * gain * .5, 0., 1.);
}`;

const HEAT = { cool: 1.3, spread: 0.2, radius: 0.0075, amount: 0.45 };
const GAIN = 1;
/** Text metrics in CSS pixels. */
const FONT_SIZE = 12;
const LINE_HEIGHT = 20;
/** Width of one column of code, in characters. The snippet repeats in columns across the viewport. */
const COLUMN_CHARS = 54;
/** Each column starts this many lines further into the snippet, so neighbours differ. */
const COLUMN_OFFSET = 17;

interface CodeImage {
  canvas: HTMLCanvasElement;
  /** Size of one character cell in device pixels: [advance width, line height]. */
  cell: readonly [number, number];
}

/** Draws the code for the whole viewport in the theme's colours. */
function drawCode(context: EffectContext, font: string): CodeImage {
  const canvas = document.createElement("canvas");
  canvas.width = context.width;
  canvas.height = context.height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("2D canvas is unavailable");

  const colors = SOURCE_COLORS[context.theme];
  const lineHeight = Math.round(LINE_HEIGHT * context.dpr);
  pen.font = `${Math.round(FONT_SIZE * context.dpr)}px ${font}`;
  pen.textBaseline = "middle";
  const charWidth = pen.measureText("M").width;
  const rows = Math.ceil(canvas.height / lineHeight);

  for (let column = 0; column * COLUMN_CHARS * charWidth < canvas.width; column++) {
    for (let row = 0; row < rows; row++) {
      const line = SOURCE_LINES[(row + column * COLUMN_OFFSET) % SOURCE_LINES.length];
      let offset = 0;
      for (const token of tokenize(line)) {
        // Leave a gutter between columns: drop anything that would run into it.
        if (offset + token.text.length <= COLUMN_CHARS - 3) {
          pen.fillStyle = colors[token.kind];
          pen.fillText(token.text, (column * COLUMN_CHARS + 2 + offset) * charWidth, (row + 0.5) * lineHeight);
        }
        offset += token.text.length;
      }
    }
  }
  return { canvas, cell: [charWidth, lineHeight] };
}

export const createSource: EffectFactory = (initial) => {
  let context = initial;
  const { gfx } = context;
  const show = gfx.program(SHOW);
  const heat = createHeatField(gfx, HEAT, context.width, context.height);

  let code: Texture | null = null;
  let cell: readonly [number, number] = [8, 20];
  let disposed = false;

  const paint = () => {
    const image = drawCode(context, monoFontStack());
    gfx.deleteTexture(code);
    code = gfx.upload(image.canvas, true);
    cell = image.cell;
  };

  // Draw now with whatever font is ready, then once more when Geist Mono is.
  paint();
  void loadMonoFont(400).then(() => {
    if (!disposed && !gfx.gl.isContextLost()) paint();
  });

  return {
    settleSeconds: 4,
    stroke: (from, to) => heat.stroke(from, to),
    step: (dt) => heat.step(dt),
    draw() {
      if (!code) return;
      gfx.clear();
      gfx.select(show);
      gfx.tex("uT", heat.texture(), 0);
      gfx.tex("uC", code, 1);
      gfx.f1("gain", GAIN);
      gfx.f2("cell", cell[0], cell[1]);
      gfx.f2("res", context.width, context.height);
      gfx.draw(null);
    },
    configure(next) {
      const resized = next.width !== context.width || next.height !== context.height;
      context = next;
      if (resized) heat.resize(context.width, context.height);
      // The text depends on both the size and the theme's colours.
      paint();
    },
    reset: () => heat.reset(),
    dispose() {
      disposed = true;
      heat.dispose();
      gfx.deleteTexture(code);
      gfx.deleteProgram(show);
    },
  };
};
```

- [x] **Step 2: Type-check**

Run: `rm -rf .next && npx tsc --noEmit`
Expected: no errors.

---

### Task 5: Register and select the effect

**Files:**
- Modify: `src/lib/site.ts`
- Modify: `src/components/background/CursorBackground.tsx`

- [x] **Step 1: Extend the setting in `src/lib/site.ts`**

Replace:

```ts
export type BackgroundEffect = "circuit" | "off";
export const BACKGROUND_EFFECT: BackgroundEffect = "circuit";
```

with:

```ts
export type BackgroundEffect = "circuit" | "source" | "off";
export const BACKGROUND_EFFECT: BackgroundEffect = "source";
```

- [x] **Step 2: Confirm the type system now demands a loader**

Run: `rm -rf .next && npx tsc --noEmit`
Expected: FAIL with an error in `src/components/background/CursorBackground.tsx` saying property `source` is missing in the `EFFECTS` record. This is the check that an effect cannot be selectable without being loadable.

- [x] **Step 3: Register the loader in `src/components/background/CursorBackground.tsx`**

Replace:

```tsx
const EFFECTS: Record<ActiveEffect, () => Promise<EffectFactory>> = {
  circuit: () => import("./effects/circuit").then((module) => module.createCircuit),
};
```

with:

```tsx
const EFFECTS: Record<ActiveEffect, () => Promise<EffectFactory>> = {
  circuit: () => import("./effects/circuit").then((module) => module.createCircuit),
  source: () => import("./effects/source").then((module) => module.createSource),
};
```

- [x] **Step 4: Type-check and run the whole suite**

```bash
rm -rf .next && npx tsc --noEmit
npm run test:run
```

Expected: no type errors; all tests pass, including the 12 new ones from Tasks 1 and 2.

---

### Task 6: Check it in a real browser

**Files:** none changed, unless the check finds a defect.

- [x] **Step 1: Start the dev server**

Run in the background: `npm run dev`
Wait until it prints the local URL (`http://localhost:3000`).

- [x] **Step 2: Take screenshots of the site and of the prototype, in both themes**

```bash
mkdir -p "$TMPDIR/fx-shots"
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/source-dark" dark
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/source-light" light
node planning/cursor-background/shoot.mjs "file://$PWD/planning/cursor-background/prototype.html#mode=source" "$TMPDIR/fx-shots/proto-source-dark" dark
node planning/cursor-background/shoot.mjs "file://$PWD/planning/cursor-background/prototype.html#mode=source&theme=light" "$TMPDIR/fx-shots/proto-source-light" light
```

Expected output for the two site runs: `dark: engine started (canvas 1440px wide)` and `light: engine started (canvas 1440px wide)`.

- [x] **Step 3: Compare, using the Read tool on the PNG files**

For each theme, open `source-<theme>-moving.png` and `proto-source-<theme>-moving.png` and confirm all of the following in the site screenshot:

1. Code is visible along the cursor's recent path: plain text in the foreground colour, keywords orange, strings teal.
2. It is upright and reads left to right. Upside-down or mirrored text means a flipped texture coordinate.
3. Characters appear and disappear individually at the edges of the revealed area, not as a soft blob.
4. The code is behind the hero heading, buttons and header.
5. The text is in Geist Mono (compare letterforms with any `font-mono` text on the site), not a serif or proportional fallback.
6. `source-<theme>-after4000.png` shows no code at all.

- [x] **Step 4: Check that a theme change recolours the code**

Open `http://localhost:3000` in a normal browser, move the cursor to reveal code, switch the theme with the header toggle, and move the cursor again. Expected: the code is drawn in the new theme's colours. If no interactive browser is available, say so in the hand-off so the owner checks it.

- [x] **Step 5: Stop the dev server**

---

### Task 7: Gate and checkpoint

- [x] **Step 1: Run the full gate**

```bash
npm run lint
rm -rf .next && npx tsc --noEmit
npm run test:run
npm run build
```

Expected: each command exits 0.

- [x] **Step 2: Hand off to the owner and STOP**

Report to the owner, in this shape:

- What was built: the Source reveal effect, now live with `BACKGROUND_EFFECT = "source"`. Circuit traces is still available by changing that constant back to `"circuit"`.
- Gate results, as run in Step 1.
- Where the screenshots are (absolute path of `$TMPDIR/fx-shots/`) and that they verify stills with a simulated cursor, not motion or touch.
- What the owner should check by hand: the effect in motion in both themes; switching theme while it is active; whether body copy stays comfortable to read with code behind it (this is the effect most likely to compete with text); a phone.
- Changed files:
  - `src/lib/site.ts`
  - `src/components/background/CursorBackground.tsx`
  - `src/components/background/palette.ts`
  - `src/components/background/fonts.ts` (new)
  - `src/components/background/effects/source.ts` (new)
  - `src/components/background/effects/sourceText.ts` (new)
  - `src/__tests__/components/background/fonts.test.ts` (new)
  - `src/__tests__/components/background/effects/sourceText.test.ts` (new)
- Suggested commit message: `feat(background): source reveal effect`

Do not commit. Do not start Stage 3 until the owner says so.

---

## If the owner reports a problem at the checkpoint

- **Code competes with the copy.** Lower `GAIN` in `src/components/background/effects/source.ts` from `1` to `0.7`. The shader multiplies it by 0.5, so the code's peak opacity goes from 50% to 35%.
- **Reveal area too large or too small.** Change `radius` in `HEAT` in the same file (0.0075 is the prototype's value; it is in squared uv units, so 0.005 is roughly 20% narrower).
- **Lingers too long.** Raise `cool` in `HEAT` (higher fades faster).

---

## Follow-up 2026-12-03: more code to uncover

Asked for by the owner after Stage 3, built outside the task list above. Committed together with this note and merged to `main` at the owner's request.

- **More code.** `SOURCE_LINES` in `effects/sourceText.ts` grew from 46 lines (Hero and Home) to 346: nine excerpts of the site's own source, each under a `// src/...` comment naming its file. A test checks that every named file exists. The excerpts are still curated, not read from the files; every line must fit in 51 characters.
- **Columns flow.** The columns used to repeat the one snippet, each starting 17 lines further in. Now `sourceLine(row, column, rows)` runs the code down the first column and on into the next, so nothing repeats until all 346 lines are used (about 7 columns at 900px tall). `COLUMN_OFFSET` is gone.
- **Comments.** A whole-line `//` comment is one token of the new kind `comment`, drawn in a dimmer colour (`SOURCE_COLORS` in `palette.ts`). The keyword list also gained `let`, `if`, `else`, `for`, `of`, `new`, `try`, `catch`, `null`, `true` and `false`.
- **Not changed:** how much the cursor uncovers. That is `HEAT` in `effects/source.ts` (`radius` for the width of the trail, `cool` for how fast it closes) and `GAIN` for strength.
- **Alias.** The five relative imports of `src/components/ui` (`../ui`, `../../ui`) now use the existing `@/components/ui` alias, and so does the Hero excerpt. No new alias was added to `tsconfig.json`.


## Follow-up 2026-12-17: anonymous excerpts

Asked for by the owner, who chose "only hide the origin" over mangling the code. `BACKGROUND_EFFECT` is back to `"source"` (it was `"ascii"` from 2026-12-09).

- **No file paths.** The `// src/...` comment above each excerpt is gone. The test that checked every named file exists is replaced by one that fails if a line names a `src/` path or a source file.
- **Generic names, no site copy.** The excerpts keep their shape and stay readable, but the names are generic (`Banner`, `TopBar`, `Backdrop`, `getItems`, `createTicker`, `trailStamps`), and the hero's headline, tagline and button labels are now props. The description comments that remain say what the code does without naming this site's parts.
- **Contact route removed.** The excerpt of the Turnstile verification route is gone; nothing replaces it. `SOURCE_LINES` is now 290 lines (the test's floor is 180).
- **Not changed:** the tokenizer, the column layout and the effect itself.

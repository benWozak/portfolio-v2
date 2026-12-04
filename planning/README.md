# Planning

One folder or document per piece of work. Record decisions and hand-off notes in the document for that piece.

## Cursor background effects

A cursor-driven animated background behind every page, with three effects the owner switches between in code (`BACKGROUND_EFFECT` in `src/lib/site.ts`). Built in three stages; each ends at a checkpoint where the owner reviews and commits before the next begins.

| Document | What it is | Status |
| --- | --- | --- |
| [cursor-background/design.md](cursor-background/design.md) | The design: decisions, architecture, behaviour, testing, risks | Approved 2026-12-03 |
| [cursor-background/plan-1-circuit.md](cursor-background/plan-1-circuit.md) | Stage 1: foundation (canvas, engine, input) and Circuit traces | Done 2026-12-03, committed as `4b2288b` on `feat/cursor-background` |
| [cursor-background/plan-2-source.md](cursor-background/plan-2-source.md) | Stage 2: Source reveal | Done 2026-12-03, committed as `53098b0` |
| [cursor-background/plan-3-ascii.md](cursor-background/plan-3-ascii.md) | Stage 3: ASCII ink, and the CLAUDE.md entry | Built 2026-12-03, uncommitted; awaiting owner check |
| [cursor-background/prototype.html](cursor-background/prototype.html) | The approved look. Open in a browser; the bar at the bottom switches effects and themes. Only `circuit`, `source` and `ascii` are in scope | Reference |
| [cursor-background/shoot.mjs](cursor-background/shoot.mjs) | Screenshot harness: drives headless Chrome with a simulated cursor | Tool |

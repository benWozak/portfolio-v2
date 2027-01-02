# Old World Marshal thumbnail

The project image, composed from the app's own screens, crest and lettering and shot with headless Chrome at 2400x1240 (the size of the Nduro image). Two designs were built on 2027-01-01; the owner picks one on the site.

| Script | Design |
| --- | --- |
| `war-table.mjs` | The deployment planner as a real table in CSS 3D, three phones standing over it |
| `standard.mjs` | The hammer banner over a woodcut battle line, four phones fanned behind it |

Re-render with `node planning/old-world-marshal-thumbnail/war-table.mjs` (needs Google Chrome in /Applications). It writes an `.html`, `.png` and `.webp` beside the script, all ignored by git. Copy the `.webp` over the one in `public/projects/old-world-marshal/`; the size does not change, so `blurDataURL` can stay.

- `lib.mjs`: the phone, the battle line, the crest and the renderer.
- `assets/`: screens from the app repo's `about/`, and the IM Fell fonts (SIL OFL). To refresh a screen, copy the new file over the old one.
- `art.json`: the crest from the app repo's `scripts/icon-art.mjs`, and the unit symbols from game-icons.net (CC BY 3.0, by Lorc, Delapouite, Skoll and Caro Asercion). Keep the credit in the project text while the war table is in use.
- Project cards crop the image to 4:3, which removes 373px from each side. Keep the name and the main phone inside the middle 1653px.

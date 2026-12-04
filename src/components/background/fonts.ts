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

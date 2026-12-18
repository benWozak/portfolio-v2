// The site's monospace font (Red Hat Mono) for text drawn into canvas textures.
// The root layout defines --font-red-hat-mono on <body>.

const SYSTEM_MONO = "ui-monospace, Menlo, Consolas, monospace";

/** A CSS font-family list: the site's mono first when the layout defines it, then system fonts. */
export function monoFontStack(): string {
  const site = window.getComputedStyle(document.body).getPropertyValue("--font-red-hat-mono").trim();
  return site ? `${site}, ${SYSTEM_MONO}` : SYSTEM_MONO;
}

/**
 * Resolves once the site's mono can be drawn on a canvas at `weight`. A canvas only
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

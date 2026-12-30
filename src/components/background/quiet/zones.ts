// Finds the text on the page: one rectangle per rendered line of every text
// node, wherever it is. Reads layout, never writes it. The background goes
// quiet behind these rectangles.

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Zone extends Rect {
  /**
   * False: the rectangle is in page coordinates and moves with the scroll.
   * True: it is in viewport coordinates and stays put.
   */
  fixed: boolean;
}

export interface Scroll {
  x: number;
  y: number;
}

/** What measuring needs from the browser. Faked in tests, because jsdom has no layout. */
export interface ZoneHost {
  /** The node's rendered line fragments, in viewport coordinates. */
  lines(node: Text): Iterable<Rect>;
  /** The element's border box, in viewport coordinates. */
  box(element: Element): Rect;
  visible(element: Element): boolean;
  scroll(): Scroll;
}

/** Marks an element that does not move with the page, such as the header. */
const FIXED_SELECTOR = "[data-quiet-fixed]";
/** Lines narrower or lower than this, in CSS pixels, are not readable text. */
const MIN_SIZE = 2;

/** The real DOM. Make one per measurement: a live Range slows down later DOM changes. */
export function browserZoneHost(): ZoneHost {
  const range = document.createRange();
  return {
    lines(node) {
      range.selectNodeContents(node);
      return Array.from(range.getClientRects());
    },
    box: (element) => element.getBoundingClientRect(),
    // Safari before 17.4 has no checkVisibility; all text counts as visible there.
    visible: (element) =>
      typeof element.checkVisibility !== "function" ||
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    scroll: () => ({ x: window.scrollX, y: window.scrollY }),
  };
}

/**
 * True when the middle of `line` lies inside `box`. A Range reports lines that
 * are laid out but clipped away: screen-reader-only text at its full width, and
 * the lines past a line clamp. Both fall outside their element's box.
 */
function isInside(line: Rect, box: Rect): boolean {
  const x = (line.left + line.right) / 2;
  const y = (line.top + line.bottom) / 2;
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

export function measureZones(root: Node, host: ZoneHost): Zone[] {
  const zones: Zone[] = [];
  const scroll = host.scroll();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement;
    if (!parent || !/\S/.test(node.data) || !host.visible(parent)) continue;

    const box = host.box(parent);
    const fixed = parent.closest(FIXED_SELECTOR) !== null;
    const { x, y } = fixed ? { x: 0, y: 0 } : scroll;
    for (const line of host.lines(node)) {
      if (line.right - line.left < MIN_SIZE || line.bottom - line.top < MIN_SIZE) continue;
      if (!isInside(line, box)) continue;
      zones.push({ left: line.left + x, top: line.top + y, right: line.right + x, bottom: line.bottom + y, fixed });
    }
  }
  return zones;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { BACKGROUND_EFFECT, type BackgroundEffect } from "@/lib/site";
import { usePrefersReducedMotion } from "@/utils/hooks";
import type { Engine } from "./engine";
import type { EffectFactory, Theme } from "./types";

type ActiveEffect = Exclude<BackgroundEffect, "off">;

// Each effect is its own chunk, so only the selected one is ever downloaded.
const EFFECTS: Record<ActiveEffect, () => Promise<EffectFactory>> = {
  circuit: () => import("./effects/circuit").then((module) => module.createCircuit),
  source: () => import("./effects/source").then((module) => module.createSource),
  ascii: () => import("./effects/ascii").then((module) => module.createAscii),
};

/** How long to wait for an idle moment in browsers without requestIdleCallback. */
const IDLE_FALLBACK_MS = 200;

/**
 * The cursor-driven background behind every page. It must stay a direct child
 * of <body> (the first child of <Providers> in the root layout): its canvas is
 * fixed with a negative z-index, which paints above the body background and
 * below all content only while no ancestor creates a stacking context.
 *
 * Renders nothing when the effect is "off", when the visitor asks for reduced
 * motion, or when the browser cannot run it.
 */
export function CursorBackground({ effect = BACKGROUND_EFFECT }: { effect?: BackgroundEffect }) {
  const reducedMotion = usePrefersReducedMotion();
  const { resolvedTheme } = useTheme();
  const theme: Theme = resolvedTheme === "dark" ? "dark" : "light";

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const themeRef = useRef(theme);
  const [failed, setFailed] = useState(false);

  const enabled = effect !== "off" && !reducedMotion && !failed;

  useEffect(() => {
    // `enabled` already rules out "off"; TypeScript narrows `effect` through it.
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const loadEffect = EFFECTS[effect];
    let cancelled = false;

    const start = async () => {
      try {
        const [{ createEngine }, factory] = await Promise.all([import("./engine"), loadEffect()]);
        if (cancelled) return;
        const engine = createEngine(canvas, factory, themeRef.current);
        if (engine) engineRef.current = engine;
        else setFailed(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    // Wait for an idle moment so the effect never competes with first paint.
    let idleHandle: number | undefined;
    let timeoutHandle: number | undefined;
    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(() => void start());
    } else {
      timeoutHandle = window.setTimeout(() => void start(), IDLE_FALLBACK_MS);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== undefined) window.cancelIdleCallback(idleHandle);
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [enabled, effect]);

  useEffect(() => {
    themeRef.current = theme;
    engineRef.current?.setTheme(theme);
  }, [theme]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      data-cursor-background
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 -z-10 h-lvh w-full"
    />
  );
}

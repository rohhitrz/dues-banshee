"use client";

/**
 * Live three.js background for the /landing hero (landing-hero-3d, Requirements 2, 3, 7).
 *
 * Renders nothing on the server and nothing while the Live_Gate is false, so the Lite_Hero
 * (fog + candle) shows. three.js is reached only through the dynamic import of the Stage below;
 * this file statically imports only the three-free gate and freeze modules.
 */

import { useEffect, useRef, useState } from "react";
import { MIN_LIVE_WIDTH, detectWebGL2, shouldRenderLive } from "@/lib/landing-hero-3d/gate";
import { parseHeroT } from "@/lib/landing-hero-3d/freeze";
import styles from "./hero-canvas.module.css";

type HeroCanvasState = "off" | "loading" | "live";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const WIDE_QUERY = "(min-width: 768px)";

export default function HeroCanvas() {
  const [state, setState] = useState<HeroCanvasState>("off");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Effect A: evaluate the Live_Gate and re-run it when either media query changes.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY);
    const wide = window.matchMedia(WIDE_QUERY);
    let webgl: boolean | null = null; // probed once, only when the other conditions hold

    const evaluate = () => {
      const width = window.innerWidth;
      // Skip the WebGL probe on phones and under reduced motion; the gate is false there anyway.
      const cheapPass = !reduced.matches && wide.matches && width >= MIN_LIVE_WIDTH;
      if (cheapPass && webgl === null) webgl = detectWebGL2();
      const live = cheapPass && shouldRenderLive({ webgl: webgl === true, reducedMotion: reduced.matches, width });
      setState((prev) => (live ? (prev === "off" ? "loading" : prev) : "off"));
    };

    evaluate();
    reduced.addEventListener("change", evaluate);
    wide.addEventListener("change", evaluate);
    return () => {
      reduced.removeEventListener("change", evaluate);
      wide.removeEventListener("change", evaluate);
    };
  }, []);

  // Effect B: build the Stage while the canvas is mounted; dispose it when the canvas goes away.
  const mounted = state !== "off";
  useEffect(() => {
    if (!mounted) return;
    const canvas = canvasRef.current;
    if (canvas === null) return;

    let cancelled = false;
    let stage: { dispose(): void } | null = null;
    const frozenPhase = parseHeroT(window.location.search, process.env.NODE_ENV === "production");

    import("@/lib/landing-hero-3d/stage")
      .then(({ createStage }) =>
        cancelled
          ? null
          : createStage({
              canvas,
              frozenPhase,
              onFirstFrame: () => {
                if (!cancelled) setState((prev) => (prev === "off" ? prev : "live"));
              },
              onContextLost: () => {
                if (!cancelled) setState("off");
              },
            }),
      )
      .then((s) => {
        if (cancelled) s?.dispose();
        else stage = s;
      })
      .catch(() => {
        if (!cancelled) setState("off");
      });

    return () => {
      cancelled = true;
      stage?.dispose();
      stage = null;
    };
  }, [mounted]);

  if (state === "off") return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={state === "live" ? `${styles.canvas} ${styles.visible}` : styles.canvas}
    />
  );
}

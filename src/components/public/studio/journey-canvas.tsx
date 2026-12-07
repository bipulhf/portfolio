import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { JourneyEngine } from "./journey-engine";
import { BuildCancelled } from "./schedule";

const INTENT_EVENTS = ["pointermove", "pointerdown", "wheel", "touchstart", "keydown", "scroll"] as const;

function canUseWebGL() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") ?? probe.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * The 3D river behind the journey. The page is complete without it: the
 * painted backdrop and every station's text are already there. three.js is
 * only fetched once the visitor starts interacting, so first paint and the
 * main thread stay free on load.
 */
export function JourneyCanvas({
  engineRef,
  initialStop,
}: Readonly<{
  engineRef: MutableRefObject<JourneyEngine | null>;
  initialStop: MutableRefObject<number>;
}>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new AbortController();
    let engine: JourneyEngine | null = null;
    let started = false;

    async function start() {
      if (started || !canvas) return;
      started = true;
      removeListeners();
      if (!canUseWebGL()) return;
      try {
        const { createJourneyEngine } = await import("./journey-engine");
        engine = await createJourneyEngine(canvas, {
          compact: window.matchMedia("(max-width: 760px)").matches,
          signal: controller.signal,
        });
        if (controller.signal.aborted) {
          engine.dispose();
          return;
        }
        engine.setTarget(initialStop.current);
        engineRef.current = engine;
        setReady(true);
      } catch (error) {
        if (!(error instanceof BuildCancelled)) console.warn("3D journey unavailable", error);
      }
    }

    function removeListeners() {
      for (const name of INTENT_EVENTS) window.removeEventListener(name, start);
    }

    for (const name of INTENT_EVENTS) window.addEventListener(name, start, { passive: true, once: true });
    if (window.scrollY > 0) void start();

    return () => {
      removeListeners();
      controller.abort();
      engineRef.current = null;
      engine?.dispose();
    };
  }, [engineRef, initialStop]);

  return (
    <canvas
      aria-hidden="true"
      className={`journey-canvas${ready ? " is-ready" : ""}`}
      ref={canvasRef}
    />
  );
}

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { JourneyEngine, JourneyProgress } from "./journey-engine";
import { COMPACT_QUERY } from "./journey-quality";
import { BuildCancelled } from "./schedule";

type LoadStatus = "idle" | "loading" | "ready" | "unavailable";

function canUseWebGL() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") ?? probe.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * The 3D river behind the journey. Starts loading right after first paint so
 * switching to Studio 3D shows a smooth progress overlay and transitions straight
 * into the live WebGL voyage without waiting for scroll.
 */
export function JourneyCanvas({
  engineRef,
  initialPaused,
  initialStop,
}: Readonly<{
  engineRef: MutableRefObject<JourneyEngine | null>;
  initialPaused?: MutableRefObject<boolean>;
  initialStop: MutableRefObject<number>;
}>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [loaderVisible, setLoaderVisible] = useState(false);
  const [loadState, setLoadState] = useState<JourneyProgress>({
    label: "Loading 3D engine…",
    progress: 12,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!canUseWebGL()) {
      setStatus("unavailable");
      setLoaderVisible(false);
      return;
    }

    const controller = new AbortController();
    let engine: JourneyEngine | null = null;
    let fadeTimer: number | null = null;
    let rafId = 0;

    setStatus("loading");
    setLoaderVisible(true);
    setLoadState({ label: "Loading 3D engine…", progress: 12 });

    async function start() {
      if (!canvas || controller.signal.aborted) return;
      try {
        const { createJourneyEngine } = await import("./journey-engine");
        if (controller.signal.aborted) return;
        engine = await createJourneyEngine(canvas, {
          compact: window.matchMedia(COMPACT_QUERY).matches,
          signal: controller.signal,
          onProgress(update) {
            if (!controller.signal.aborted) setLoadState(update);
          },
        });
        if (controller.signal.aborted) {
          engine.dispose();
          return;
        }
        engine.setTarget(initialStop.current);
        if (initialPaused?.current) engine.setPaused(true);
        engineRef.current = engine;
        setLoadState({ label: "Ready to sail", progress: 100 });
        setStatus("ready");
        fadeTimer = window.setTimeout(() => setLoaderVisible(false), 300);
      } catch (error) {
        if (!(error instanceof BuildCancelled)) {
          console.warn("3D journey unavailable", error);
          if (!controller.signal.aborted) {
            setStatus("unavailable");
            setLoaderVisible(false);
          }
        }
      }
    }

    rafId = window.requestAnimationFrame(() => void start());

    return () => {
      window.cancelAnimationFrame(rafId);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      controller.abort();
      engineRef.current = null;
      engine?.dispose();
    };
  }, [engineRef, initialPaused, initialStop]);

  const ready = status === "ready";

  return (
    <>
      <canvas
        aria-hidden="true"
        className={`journey-canvas${ready ? " is-ready" : ""}`}
        ref={canvasRef}
      />
      {loaderVisible ? (
        <div
          aria-busy={status === "loading"}
          aria-live="polite"
          className={`journey-loader${ready ? " is-done" : ""}`}
          role="status"
        >
          <div className="journey-loader__card">
            <svg aria-hidden="true" className="journey-loader__emblem" fill="none" viewBox="0 0 64 40">
              <path
                className="journey-loader__boat"
                d="M11 22 C18 28 46 28 53 22 L47 25 H17 Z M31 22 V6 L45 18 H31"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
              />
              <path
                className="journey-loader__wave"
                d="M6 31 Q14 27 22 31 T38 31 T58 31"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2"
              />
            </svg>
            <p className="journey-loader__title">Preparing the 3D river voyage</p>
            <p className="journey-loader__step">{loadState.label}</p>
            <div aria-hidden="true" className="journey-loader__track">
              <span
                className="journey-loader__bar"
                style={{ width: `${Math.min(100, Math.max(4, loadState.progress))}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

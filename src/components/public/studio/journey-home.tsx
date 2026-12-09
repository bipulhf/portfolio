import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { SerializedBlogCard, SerializedProjectCard } from "~/lib/content/types";
import { rafThrottle } from "~/lib/raf-throttle";
import { JourneyCanvas } from "./journey-canvas";
import { JOURNEY_CHAPTERS, JOURNEY_STATIONS } from "./journey-data";
import type { JourneyEngine } from "./journey-engine";
import { StudioBlogGrid, StudioProjectGrid } from "./studio-grids";
import "~/styles/journey.css";

const TOTAL = JOURNEY_STATIONS.length;

/** Inline hills, river and sky, painted before (or instead of) the 3D river. */
function PaintedBackdrop() {
  return (
    <div aria-hidden="true" className="journey-backdrop">
      <div className="journey-backdrop__sun" />
      <svg preserveAspectRatio="none" viewBox="0 0 1440 400">
        <path d="M0 250 Q180 170 360 220 T720 200 T1080 230 T1440 190 V400 H0Z" fill="#7f9f8e" />
        <path d="M0 300 Q240 230 480 280 T960 260 T1440 290 V400 H0Z" fill="#5e8a5c" />
        <path d="M0 350 Q300 300 620 340 T1240 330 T1440 340 V400 H0Z" fill="#46703f" />
        <path d="M560 400 Q660 350 700 320 Q716 306 730 300 Q744 306 760 320 Q800 350 900 400Z" fill="#5c97ad" />
      </svg>
    </div>
  );
}

function SoundToggle() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => audioRef.current?.pause(), []);

  async function toggle() {
    if (!audioRef.current) {
      audioRef.current = new Audio("/audio/tour/camp-music.mp3");
      audioRef.current.loop = true;
      audioRef.current.volume = 0.35;
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }
    try {
      await audioRef.current.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }

  return (
    <button aria-pressed={playing} className="journey-sound" onClick={() => void toggle()} type="button">
      <span aria-hidden="true" className={`journey-sound__bars${playing ? " is-on" : ""}`}>
        <i />
        <i />
        <i />
      </span>
      {playing ? "Music on" : "Music off"}
    </button>
  );
}

export default function JourneyHome({
  blogs,
  projects,
}: Readonly<{ blogs: SerializedBlogCard[]; projects: SerializedProjectCard[] }>) {
  const engineRef = useRef<JourneyEngine | null>(null);
  const stopRef = useRef(0);
  const pausedRef = useRef(false);
  const heroRef = useRef<HTMLElement>(null);
  const outroRef = useRef<HTMLElement>(null);
  const stationRefs = useRef<(HTMLElement | null)[]>([]);
  const progressRef = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);

  const featured = (projects.some((p) => p.featured) ? projects.filter((p) => p.featured) : projects).slice(0, 4);

  useEffect(() => {
    let anchors: number[] = [];
    let outroTop = Infinity;

    function measure() {
      const half = window.innerHeight / 2;
      const sections = [heroRef.current, ...stationRefs.current];
      anchors = sections.map((el, index) =>
        index === 0 || !el ? 0 : el.offsetTop + el.offsetHeight / 2 - half,
      );
      outroTop = outroRef.current ? outroRef.current.offsetTop : Infinity;
    }

    function syncEngine() {
      const y = window.scrollY;
      let stop = anchors.length - 1;
      for (let i = 1; i < anchors.length; i++) {
        if (y < anchors[i]) {
          const span = anchors[i] - anchors[i - 1] || 1;
          stop = i - 1 + Math.max(0, (y - anchors[i - 1]) / span);
          break;
        }
      }
      const occluded = y >= outroTop;
      stopRef.current = stop;
      pausedRef.current = occluded;
      engineRef.current?.setTarget(stop);
      engineRef.current?.setPaused(occluded);
    }

    function syncUi() {
      const stop = stopRef.current;
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${(stop / TOTAL).toFixed(4)})`;
      }
      setActive((previous) => (previous === Math.round(stop) ? previous : Math.round(stop)));
    }

    const onUiScroll = rafThrottle(syncUi);
    function onScroll() {
      syncEngine();
      onUiScroll();
    }
    const onResize = rafThrottle(() => {
      measure();
      syncEngine();
      syncUi();
    });
    measure();
    syncEngine();
    syncUi();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      onUiScroll.cancel();
      onResize.cancel();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const activeChapter = JOURNEY_STATIONS[Math.max(0, active - 1)]?.chapter;

  return (
    <div className="journey">
      <PaintedBackdrop />
      <JourneyCanvas engineRef={engineRef} initialPaused={pausedRef} initialStop={stopRef} />
      <div aria-hidden="true" className="journey-progress">
        <span ref={progressRef} />
      </div>

      <nav aria-label="Journey chapters" className="journey-rail">
        <ol>
          {JOURNEY_CHAPTERS.map((chapter) => (
            <li className={chapter === activeChapter && active > 0 ? "is-current" : undefined} key={chapter}>
              <span className="journey-rail__chapter">{chapter}</span>
              <ol>
                {JOURNEY_STATIONS.map((station, index) =>
                  station.chapter === chapter ? (
                    <li key={station.id}>
                      <a
                        aria-current={active === index + 1 ? "step" : undefined}
                        aria-label={`${station.when}: ${station.title}`}
                        className="journey-rail__dot"
                        href={`#${station.id}`}
                      />
                    </li>
                  ) : null,
                )}
              </ol>
            </li>
          ))}
        </ol>
      </nav>

      <section className="journey-hero" id="about" ref={heroRef}>
        <div className="journey-hero__inner">
          <p className="journey-eyebrow journey-hero__badge">
            <span aria-hidden="true" className="journey-hero__dot" />
            Full-stack &amp; AI engineer · Dhaka, Bangladesh
          </p>
          <h1>
            <span className="journey-hero__prefix">Md. Shahiduzzaman</span>
            <span className="journey-hero__name">
              Bipul<span aria-hidden="true" className="journey-hero__accent">.</span>
            </span>
          </h1>
          <p className="journey-hero__lead">
            I build AI-powered web and mobile products and ship them to production. This is the journey
            so far: a campus in Sylhet, a run of hackathons, and three teams across Bangladesh and
            Germany. Scroll to sail it with me.
          </p>
          <ul aria-label="At a glance" className="journey-stats">
            <li>
              <strong>2.5+ yrs</strong>
              <span>shipping production software</span>
            </li>
            <li>
              <strong>2 national</strong>
              <span>hackathon wins</span>
            </li>
            <li>
              <strong>3 roles</strong>
              <span>running in parallel</span>
            </li>
          </ul>
          <div className="journey-actions">
            <a className="journey-button is-primary" href={`#${JOURNEY_STATIONS[0].id}`}>
              Begin the journey <span aria-hidden="true">↓</span>
            </a>
            <Link className="journey-button" to="/projects">
              See my work
            </Link>
            <a className="journey-button is-quiet" href="mailto:bipulhf@gmail.com">
              Email me
            </a>
          </div>
        </div>
        <p aria-hidden="true" className="journey-hint">
          <span className="journey-hint__line" />
          Scroll to set sail
        </p>
      </section>

      <ol className="journey-stations">
        {JOURNEY_STATIONS.map((station, index) => (
          <li
            className={`journey-station ${station.side > 0 ? "is-left" : "is-right"}`}
            id={station.id}
            key={station.id}
            ref={(el) => {
              stationRefs.current[index] = el;
            }}
          >
            <article className="journey-card">
              <header>
                <p className="journey-card__meta">
                  <span>{station.chapter}</span>
                  <span>
                    Stop {index + 1} of {TOTAL}
                  </span>
                </p>
                <p className="journey-eyebrow">
                  <time>{station.when}</time> · {station.place}
                </p>
                <h2>{station.title}</h2>
              </header>
              <p>{station.body}</p>
              <ul className="journey-card__facts">
                {station.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              {station.links?.length ? (
                <p className="journey-card__links">
                  {station.links.map((link) =>
                    link.href.startsWith("/") ? (
                      <Link key={link.href} to={link.href}>
                        {link.label} <span aria-hidden="true">→</span>
                      </Link>
                    ) : (
                      <a href={link.href} key={link.href} rel="noreferrer" target={link.href.startsWith("mailto:") ? undefined : "_blank"}>
                        {link.label} <span aria-hidden="true">↗</span>
                      </a>
                    ),
                  )}
                </p>
              ) : null}
            </article>
          </li>
        ))}
      </ol>

      <section aria-labelledby="journey-work-title" className="journey-outro" id="work" ref={outroRef}>
        <div className="studio-container">
          <p className="journey-eyebrow">Selected work</p>
          <h2 id="journey-work-title">What I've shipped</h2>
          <p className="journey-outro__lead">
            Case studies with the AI, backend and DevOps decisions behind each one.
          </p>
          <StudioProjectGrid items={featured} />
          <p className="journey-outro__more">
            <Link className="journey-button" to="/projects">
              All projects →
            </Link>
          </p>
          {blogs.length ? (
            <>
              <h2 className="journey-outro__notes">Field notes</h2>
              <StudioBlogGrid items={blogs.slice(0, 3)} />
            </>
          ) : null}
        </div>
      </section>

      <SoundToggle />
    </div>
  );
}

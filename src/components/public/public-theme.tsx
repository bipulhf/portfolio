import { SITE_META } from "~/lib/seo";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_PUBLIC_THEME,
  isPublicTheme,
  PUBLIC_THEME_COOKIE_KEY,
  PUBLIC_THEME_COOKIE_MAX_AGE,
  PUBLIC_THEME_FONT_STYLESHEETS,
  PUBLIC_THEME_STORAGE_KEY,
  PUBLIC_THEME_OPTIONS,
  themeOnlyClass,
  type PublicTheme,
} from "~/lib/public-theme";
import { primeStudioAudioFromGesture } from "~/components/public/studio/studio-audio";

export { themeOnlyClass, type PublicTheme } from "~/lib/public-theme";
export type PublicPageKey = "home" | "projects" | "blog";

type NavLink = {
  href: string;
  label: string;
};

type PublicThemeConfig = {
  footerText: string;
  hero: {
    artAlt: string;
    artSrc: string;
    ctaPrimary: string;
    ctaSecondary: string;
    intro: string;
    lead: string;
    note: string;
    support: string;
    title: string;
  };
  home: {
    contactDescription: string;
    contactEyebrow: string;
    contactTitle: string;
    seoDescription: string;
    workDescription: string;
    workEyebrow: string;
    workTitle: string;
  };
  meta: Record<
    PublicPageKey,
    {
      description: string;
      title: string;
    }
  >;
  nav: {
    ctaHref: string;
    ctaLabel: string;
    links: NavLink[];
    logoAlt: string;
    logoSrc: string;
    subtitle: string;
    title: string;
  };
  pages: {
    blog: {
      description: string;
      eyebrow: string;
      primaryLabel: string;
      secondaryLabel: string;
      title: string;
    };
    projects: {
      description: string;
      eyebrow: string;
      primaryLabel: string;
      secondaryLabel: string;
      title: string;
    };
  };
};

type PublicThemeContextValue = {
  setTheme: (theme: PublicTheme) => void;
  theme: PublicTheme;
  toggleTheme: () => void;
};

declare global {
  interface Window {
    __PUBLIC_THEME__?: PublicTheme;
  }
}

const PUBLIC_THEME_TRANSITION_MS = 420;

const BASE_THEME_CONFIG: Record<Exclude<PublicTheme, "studio">, PublicThemeConfig> = {
  crayon: {
    footerText:
      "Made with a box of crayons and careful thinking. © YEAR Bipul Hf",
    hero: {
      artAlt: "Portrait of Bipul in a crayon illustration style",
      artSrc: "/my-image.webp",
      ctaPrimary: "See selected work →",
      ctaSecondary: "Start a conversation",
      intro: "Md. Shahiduzzaman Bipul",
      lead: "A full-stack and AI engineer crafting calm, considered software one careful detail at a time.",
      note: "illustrated, still me",
      support: "full-stack & AI engineer",
      title: "Bipul",
    },
    home: {
      contactDescription:
        "The best next step is usually a simple hello. If there is a role, product, or idea worth building carefully, I'd love to hear about it.",
      contactEyebrow: "08 - say hi",
      contactTitle: "Let's make something",
      seoDescription:
        "A crayon-styled portfolio for Bipul featuring projects, writing, and achievements.",
      workDescription:
        "A few projects where product thinking, engineering quality, and interface craft come through most clearly.",
      workEyebrow: "05 - selected work",
      workTitle: "Things I've built",
    },
    meta: SITE_META,
    nav: {
      ctaHref: "/#contact",
      ctaLabel: "Open to remote roles",
      links: [
        { href: "/#about", label: "About" },
        { href: "/#experience", label: "Experience" },
        { href: "/#projects", label: "Projects" },
        { href: "/#achievements", label: "Achievements" },
        { href: "/#blog", label: "Blog" },
        { href: "/#contact", label: "Contact" },
      ],
      logoAlt: "Bipul logo",
      logoSrc: "/logo.png",
      subtitle: "full-stack & AI engineer",
      title: "Bipul",
    },
    pages: {
      blog: {
        description:
          "Writing about product engineering, frontend craft, and the thinking behind the work.",
        eyebrow: "Writing",
        primaryLabel: "Back to home",
        secondaryLabel: "See projects",
        title: "Blog and essays",
      },
      projects: {
        description:
          "Selected case studies, engineering decisions, and the small details that shaped each build.",
        eyebrow: "Selected work",
        primaryLabel: "Back to home",
        secondaryLabel: "Read the blog",
        title: "Projects and case studies",
      },
    },
  },
  minimal: {
    footerText: "Bipul Hf, software engineer. © YEAR Bipul Hf",
    hero: {
      artAlt: "Minimal hero artwork for Bipul portfolio mode",
      artSrc: "/minimal-portrait.svg",
      ctaPrimary: "View work",
      ctaSecondary: "Email",
      intro: "Md. Shahiduzzaman Bipul",
      lead: "I build web and mobile products with AI where it helps: clear interfaces, dependable backends, and pipelines that ship them.",
      note: "alternate public mode",
      support: "full-stack / AI / CI-CD",
      title: "Bipul",
    },
    home: {
      contactDescription:
        "If the work feels aligned, email is still the fastest way in. I keep this version lean on purpose.",
      contactEyebrow: "04 / contact",
      contactTitle: "Open for selective work",
      seoDescription:
        "A reduced minimalist portfolio for Bipul focused on selected work and direct contact.",
      workDescription:
        "A tighter edit of projects that show how I think about product, interfaces, and system reliability.",
      workEyebrow: "02 / selected work",
      workTitle: "A quieter portfolio. A stronger work story.",
    },
    meta: SITE_META,
    nav: {
      ctaHref: "/#contact",
      ctaLabel: "Email",
      links: [
        { href: "/#experience", label: "Experience" },
        { href: "/projects", label: "Work" },
        { href: "/blog", label: "Notes" },
      ],
      logoAlt: "Minimal Bipul mark",
      logoSrc: "/minimal-mark.svg",
      subtitle: "full-stack & AI engineer",
      title: "Bipul",
    },
    pages: {
      blog: {
        description:
          "Short writing on product work, interface decisions, and software craft.",
        eyebrow: "/notes/index.md",
        primaryLabel: "Home",
        secondaryLabel: "Projects",
        title: "Notes",
      },
      projects: {
        description:
          "Selected builds, shipped interfaces, and engineering case studies.",
        eyebrow: "/projects/index.ts",
        primaryLabel: "Home",
        secondaryLabel: "Notes",
        title: "Projects",
      },
    },
  },
};

export const PUBLIC_THEME_CONFIG: Record<PublicTheme, PublicThemeConfig> = {
  ...BASE_THEME_CONFIG,
  studio: {
    ...BASE_THEME_CONFIG.minimal,
    footerText: "Designed with depth. Built with care. © YEAR Bipul Hf",
    meta: SITE_META,
    pages: {
      projects: { eyebrow: "01 / The collection", title: "Selected work.", description: "Ideas turned into working software. A closer look at the products, decisions, and details.", primaryLabel: "Back to studio", secondaryLabel: "Read field notes" },
      blog: { eyebrow: "02 / The notebook", title: "Field notes.", description: "What I learn along the way. Thoughts on interfaces, engineering, and making things work.", primaryLabel: "Back to studio", secondaryLabel: "Explore projects" },
    },
  },
};

const PublicThemeContext = createContext<PublicThemeContextValue | null>(null);

function getCookieTheme() {
  if (typeof document === "undefined") {
    return undefined;
  }

  const cookiePrefix = `${PUBLIC_THEME_COOKIE_KEY}=`;
  const match = document.cookie
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(cookiePrefix));

  if (!match) {
    return undefined;
  }

  const cookieTheme = decodeURIComponent(match.slice(cookiePrefix.length));
  return isPublicTheme(cookieTheme) ? cookieTheme : undefined;
}

function getBrowserTheme() {
  if (typeof window === "undefined") {
    return DEFAULT_PUBLIC_THEME;
  }

  if (isPublicTheme(window.__PUBLIC_THEME__)) {
    return window.__PUBLIC_THEME__;
  }

  const fromDom = document.documentElement.dataset.publicTheme;
  if (isPublicTheme(fromDom)) {
    return fromDom;
  }

  const fromCookie = getCookieTheme();
  if (fromCookie) {
    return fromCookie;
  }

  try {
    const fromStorage = window.localStorage.getItem(PUBLIC_THEME_STORAGE_KEY);
    return isPublicTheme(fromStorage) ? fromStorage : DEFAULT_PUBLIC_THEME;
  } catch {
    return DEFAULT_PUBLIC_THEME;
  }
}

function applyThemeToDocument(theme: PublicTheme) {
  document.documentElement.dataset.publicTheme = theme;
  window.__PUBLIC_THEME__ = theme;
  ensureThemeFontStylesheet(theme);
}

// The document ships with the fonts for the theme it was rendered in. Switching
// themes in the browser needs the other family set fetched on the spot.
function ensureThemeFontStylesheet(theme: PublicTheme) {
  const href = PUBLIC_THEME_FONT_STYLESHEETS[theme];

  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) {
    return;
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function persistTheme(theme: PublicTheme) {
  try {
    window.localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage failures and keep the live theme in memory.
  }

  document.cookie = `${PUBLIC_THEME_COOKIE_KEY}=${theme}; Path=/; Max-Age=${PUBLIC_THEME_COOKIE_MAX_AGE}; SameSite=Lax`;
}

function clearThemeTransitionState() {
  delete document.documentElement.dataset.publicThemeTransition;
}

function shouldAnimateThemeTransition() {
  return (
    typeof window !== "undefined" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export const PUBLIC_THEME_BOOTSTRAP_SCRIPT = `(() => {
  const key = '${PUBLIC_THEME_STORAGE_KEY}';
  const cookieKey = '${PUBLIC_THEME_COOKIE_KEY}';
  const fallback = '${DEFAULT_PUBLIC_THEME}';
  const themes = ${JSON.stringify(PUBLIC_THEME_OPTIONS.map((option) => option.value))};
  const cookiePrefix = cookieKey + '=';

  function readThemeFromCookie() {
    const match = document.cookie
      .split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith(cookiePrefix));

    if (!match) {
      return null;
    }

    const theme = decodeURIComponent(match.slice(cookiePrefix.length));
    return themes.includes(theme) ? theme : null;
  }

  try {
    const stored = window.localStorage.getItem(key);
    const cookieTheme = readThemeFromCookie();
    const theme =
      cookieTheme ??
      (themes.includes(stored) ? stored : fallback);
    document.documentElement.dataset.publicTheme = theme;
    window.__PUBLIC_THEME__ = theme;
  } catch {
    const theme = readThemeFromCookie() ?? fallback;
    document.documentElement.dataset.publicTheme = theme;
    window.__PUBLIC_THEME__ = theme;
  }
})();`;

export function PublicThemeProvider({
  children,
  initialTheme = DEFAULT_PUBLIC_THEME,
}: Readonly<{
  children: ReactNode;
  initialTheme?: PublicTheme;
}>) {
  const [theme, setThemeState] = useState<PublicTheme>(initialTheme);
  const themeTransitionTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const nextTheme = getBrowserTheme();
    applyThemeToDocument(nextTheme);
    setThemeState(nextTheme);
    persistTheme(nextTheme);

    function handleStorage(event: StorageEvent) {
      if (
        event.key !== PUBLIC_THEME_STORAGE_KEY ||
        !isPublicTheme(event.newValue)
      ) {
        return;
      }

      applyThemeToDocument(event.newValue);
      setThemeState(event.newValue);
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);

      if (themeTransitionTimeoutRef.current !== null) {
        window.clearTimeout(themeTransitionTimeoutRef.current);
      }

      clearThemeTransitionState();
    };
  }, []);

  function updateTheme(
    nextTheme: PublicTheme,
    options?: { animate?: boolean },
  ) {
    const shouldAnimate =
      options?.animate === true && shouldAnimateThemeTransition();

    if (themeTransitionTimeoutRef.current !== null) {
      window.clearTimeout(themeTransitionTimeoutRef.current);
      themeTransitionTimeoutRef.current = null;
    }

    if (shouldAnimate) {
      document.documentElement.dataset.publicThemeTransition = "true";
    } else {
      clearThemeTransitionState();
    }

    setThemeState(nextTheme);
    applyThemeToDocument(nextTheme);

    if (shouldAnimate) {
      themeTransitionTimeoutRef.current = window.setTimeout(() => {
        clearThemeTransitionState();
        themeTransitionTimeoutRef.current = null;
      }, PUBLIC_THEME_TRANSITION_MS);
    }
  }

  const value = useMemo<PublicThemeContextValue>(
    () => ({
      setTheme: (nextTheme) => {
        if (nextTheme === theme) {
          return;
        }

        if (nextTheme === "studio") {
          primeStudioAudioFromGesture();
        }
        updateTheme(nextTheme, { animate: true });
        persistTheme(nextTheme);
      },
      theme,
      toggleTheme: () => {
        const index = PUBLIC_THEME_OPTIONS.findIndex((option) => option.value === theme);
        const nextTheme = PUBLIC_THEME_OPTIONS[(index + 1) % PUBLIC_THEME_OPTIONS.length].value;
        if (nextTheme === "studio") {
          primeStudioAudioFromGesture();
        }
        updateTheme(nextTheme, { animate: true });
        persistTheme(nextTheme);
      },
    }),
    [theme],
  );

  return (
    <PublicThemeContext.Provider value={value}>
      {children}
    </PublicThemeContext.Provider>
  );
}

export function usePublicTheme() {
  const context = useContext(PublicThemeContext);

  if (!context) {
    throw new Error("usePublicTheme must be used within a PublicThemeProvider");
  }

  return context;
}

export function usePublicThemePageMeta(page: PublicPageKey) {
  const { theme } = usePublicTheme();

  useEffect(() => {
    const nextMeta = PUBLIC_THEME_CONFIG[theme].meta[page];
    document.title = nextMeta.title;

    let description = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    if (!description) {
      description = document.createElement("meta");
      description.name = "description";
      document.head.appendChild(description);
    }

    description.content = nextMeta.description;
  }, [page, theme]);
}

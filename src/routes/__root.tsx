/// <reference types="vite/client" />
import type { ReactNode } from "react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import themeControlsCss from "~/styles/theme-controls.css?url";
import appCss from "~/styles/app.css?url";
import journeyCss from "~/styles/journey.css?url";
import minimalCss from "~/styles/minimal.css?url";
import studioCss from "~/styles/studio.css?url";
import { AppProviders } from "~/components/app/app-providers";
import { DefaultCatchBoundary } from "~/components/errors/default-catch-boundary";
import { NotFound } from "~/components/errors/not-found";
import {
  PUBLIC_THEME_BOOTSTRAP_SCRIPT,
} from "~/components/public/public-theme";
import { getInitialPublicThemeFn } from "~/lib/server-fns/public-theme";
import {
  DEFAULT_PUBLIC_THEME,
  isPublicTheme,
  PUBLIC_THEME_FONT_PRELOADS,
  type PublicTheme,
} from "~/lib/public-theme";

// Fonts are bundled with the app CSS; preloading the active theme's first-screen
// files lets text render in its real face without a late swap.
function fontLinksFor(theme: PublicTheme) {
  return PUBLIC_THEME_FONT_PRELOADS[theme].map((href) => ({
    rel: "preload",
    href,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous" as const,
  }));
}

export const Route = createRootRoute({
  staleTime: Infinity,
  loader: async () => {
    if (typeof window !== "undefined") {
      const fromWindow = window.__PUBLIC_THEME__;
      const fromDom = document.documentElement.dataset.publicTheme;
      const clientTheme = isPublicTheme(fromWindow)
        ? fromWindow
        : isPublicTheme(fromDom)
          ? fromDom
          : DEFAULT_PUBLIC_THEME;
      return { initialTheme: clientTheme };
    }

    return {
      initialTheme: await getInitialPublicThemeFn(),
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Md. Shahiduzzaman Bipul | Full-Stack & AI Engineer in Dhaka, Bangladesh",
      },
      {
        name: "description",
        content:
          "Portfolio of Md. Shahiduzzaman Bipul (bipulhf), a full-stack and AI engineer in Dhaka, Bangladesh.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: themeControlsCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "shortcut icon", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ...fontLinksFor(loaderData?.initialTheme ?? DEFAULT_PUBLIC_THEME),
      // The studio shell and journey load lazily; linking their CSS up front
      // when the page is rendered in that theme keeps the first paint styled.
      ...(loaderData?.initialTheme === "minimal"
        ? [{ rel: "stylesheet", href: minimalCss }]
        : []),
      ...(loaderData?.initialTheme === "studio"
        ? [
            { rel: "stylesheet", href: studioCss },
            { rel: "stylesheet", href: journeyCss },
          ]
        : []),
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  component: RootApp,
  shellComponent: RootDocument,
});

function RootApp() {
  const { initialTheme } = Route.useLoaderData();

  return (
    <AppProviders initialTheme={initialTheme}>
      <Outlet />
    </AppProviders>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const { initialTheme } = Route.useLoaderData();

  return (
    <html data-public-theme={initialTheme} lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: PUBLIC_THEME_BOOTSTRAP_SCRIPT }}
        />
        <HeadContent />
      </head>
      <body>
        {children}
        {import.meta.env.DEV ? (
          <TanStackRouterDevtools position="bottom-right" />
        ) : null}
        <Analytics />
        <SpeedInsights />
        <Scripts />
      </body>
    </html>
  );
}

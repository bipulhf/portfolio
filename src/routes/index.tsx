import { createFileRoute } from "@tanstack/react-router";
import { CrayonPendingPage } from "~/components/loaders/crayon-pending";
import { PortfolioPage } from "~/components/portfolio/portfolio-page";
import { usePublicThemePageMeta } from "~/components/public/public-theme";
import { SiteShell } from "~/components/public/site-shell";
import { PUBLIC_LIST_CACHE_CONTROL } from "~/lib/http";
import { resolveSiteOrigin } from "~/lib/server-fns/site-url";
import { getHomeContentFn } from "~/lib/server-fns/content";
import { baseMeta, homeJsonLd, SITE_META } from "~/lib/seo";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [content, siteOrigin] = await Promise.all([
      getHomeContentFn(),
      resolveSiteOrigin(),
    ]);

    return {
      ...content,
      siteOrigin,
    };
  },
  pendingComponent: () => (
    <SiteShell>
      <CrayonPendingPage title="Loading home" />
    </SiteShell>
  ),
  headers: () => ({
    "Cache-Control": PUBLIC_LIST_CACHE_CONTROL,
    Vary: "Cookie",
  }),
  head: ({ loaderData }) => {
    const meta = baseMeta({
      description: SITE_META.home.description,
      ogImage: "/home-crayon.jpg",
      origin: loaderData?.siteOrigin,
      pathname: "/",
      title: SITE_META.home.title,
    });

    return {
      ...meta,
      meta: [
        ...meta.meta,
        { property: "og:type", content: "profile" },
        { property: "profile:first_name", content: "Md. Shahiduzzaman" },
        { property: "profile:last_name", content: "Bipul" },
        { property: "profile:username", content: "bipulhf" },
        { "script:ld+json": homeJsonLd(loaderData?.siteOrigin) },
      ],
    };
  },
  component: HomePage,
});

function HomePage() {
  const { blogs, projects } = Route.useLoaderData();
  usePublicThemePageMeta("home");

  return <PortfolioPage blogs={blogs} projects={projects} />;
}

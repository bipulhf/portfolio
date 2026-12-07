import { buildExcerpt, stripHtml } from "./utils/text";

type SeoRecord = {
  bodyHtml?: string | null;
  coverImagePath?: string | null;
  excerpt?: string | null;
  ogImagePath?: string | null;
  seoDescription?: string | null;
  seoTitle?: string | null;
  title: string;
};

const DEFAULT_OG_IMAGE_PATH = "/home-crayon.jpg";

export const SITE_NAME = "Md. Shahiduzzaman Bipul";

export const SITE_AUTHOR = {
  name: "Md. Shahiduzzaman Bipul",
  alternateName: ["Bipul", "Shahiduzzaman Bipul", "bipulhf", "Bipul Hf"],
  jobTitle: "Full-Stack Software Engineer & AI Engineer",
  email: "bipulhf@gmail.com",
  image: "/my-image.webp",
  sameAs: [
    "https://www.linkedin.com/in/bipulhf",
    "https://github.com/bipulhf",
    "https://gitlab.com/bipulhf",
    "https://twitter.com/bipulhf",
    "https://www.npmjs.com/package/bijoy-to-unicode",
  ],
  knowsAbout: [
    "Full-Stack Development",
    "AI Engineering",
    "Large Language Models",
    "Retrieval-Augmented Generation",
    "AI Agents",
    "TypeScript",
    "React",
    "Next.js",
    "TanStack Start",
    "Node.js",
    "Laravel",
    "FastAPI",
    "PostgreSQL",
    "pgvector",
    "Docker",
    "Kubernetes",
    "CI/CD",
    "GitHub Actions",
    "Bangla Unicode",
  ],
} as const;

/** Page titles and descriptions shared by every public theme. */
export const SITE_META = {
  home: {
    title: "Md. Shahiduzzaman Bipul | Full-Stack & AI Engineer in Dhaka, Bangladesh",
    description:
      "Bipul (bipulhf) is a full-stack software engineer from SUST building AI-powered web and mobile apps with TypeScript, React, Next.js, Laravel and FastAPI: RAG, LLM agents, pgvector search and CI/CD to Docker and Kubernetes.",
  },
  projects: {
    title: "Projects | Md. Shahiduzzaman Bipul, Full-Stack & AI Engineer",
    description:
      "Case studies by Bipul: Jotno AI medical records, Tick & Taka AI assistant, the bijoy-to-unicode npm package, LMS and conference platforms, with the AI, backend and DevOps details behind each.",
  },
  blog: {
    title: "Blog | Md. Shahiduzzaman Bipul",
    description:
      "Notes by Bipul on full-stack engineering, AI and LLM features, Bangla software, and shipping products with CI/CD.",
  },
} as const;

function resolveOrigin(origin?: string | null) {
  if (origin) {
    return origin;
  }

  if (typeof window !== "undefined") {
    return window.location.origin;
  }

  return process.env.SITE_URL || "http://localhost:3000";
}

function getSiteUrl(pathname = "/", origin?: string | null) {
  const resolvedOrigin = resolveOrigin(origin);
  return new URL(pathname, resolvedOrigin).toString();
}

function resolveAbsoluteUrl(urlOrPath: string, origin?: string | null) {
  return getSiteUrl(urlOrPath, origin);
}

export function resolveSeoTitle(record: SeoRecord, suffix = "Md. Shahiduzzaman Bipul") {
  return record.seoTitle?.trim() || `${record.title} — ${suffix}`;
}

export function resolveSeoDescription(record: SeoRecord) {
  return (
    record.seoDescription?.trim() ||
    record.excerpt?.trim() ||
    buildExcerpt(record.bodyHtml || "", 180) ||
    record.title
  );
}

export function resolveOgImage(record: SeoRecord) {
  const value = record.ogImagePath?.trim() || record.coverImagePath?.trim() || null;

  if (!value) {
    return null;
  }

  return value;
}

export function baseMeta({
  description,
  pathname,
  title,
  ogImage,
  origin,
}: {
  description: string;
  ogImage?: string | null;
  origin?: string | null;
  pathname: string;
  title: string;
}): any {
  const canonical = getSiteUrl(pathname, origin);
  const absoluteOgImage = resolveAbsoluteUrl(
    ogImage || DEFAULT_OG_IMAGE_PATH,
    origin,
  );

  return {
    canonical,
    meta: [
      { title },
      { name: "description", content: description },
      { name: "author", content: SITE_AUTHOR.name },
      { name: "robots", content: "index,follow,max-image-preview:large" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "en_US" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: canonical },
      {
        name: "twitter:card",
        content: absoluteOgImage ? "summary_large_image" : "summary",
      },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      ...(absoluteOgImage
        ? [
            { property: "og:image", content: absoluteOgImage },
            { name: "twitter:image", content: absoluteOgImage },
          ]
        : []),
    ],
    links: [{ rel: "canonical", href: canonical }],
  };
}

export function blogJsonLd({
  coverImagePath,
  description,
  pathname,
  publishedAt,
  title,
}: {
  coverImagePath?: string | null;
  description: string;
  pathname: string;
  publishedAt?: string | null;
  title: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: title,
    description,
    url: getSiteUrl(pathname),
    datePublished: publishedAt ?? undefined,
    image: coverImagePath ? getSiteUrl(coverImagePath) : undefined,
    author: authorRef(),
  };
}

export function projectJsonLd({
  bodyHtml,
  liveUrl,
  pathname,
  publishedAt,
  repoUrl,
  techStack,
  title,
  updatedAt,
}: {
  bodyHtml: string;
  liveUrl?: string | null;
  pathname: string;
  publishedAt?: string | null;
  repoUrl?: string | null;
  techStack?: readonly string[];
  title: string;
  updatedAt?: string | null;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: title,
    description: buildExcerpt(stripHtml(bodyHtml), 180),
    url: getSiteUrl(pathname),
    codeRepository: repoUrl || undefined,
    sameAs: liveUrl || undefined,
    keywords: techStack?.length ? techStack.join(", ") : undefined,
    programmingLanguage: techStack?.length ? [...techStack] : undefined,
    datePublished: publishedAt ?? undefined,
    dateModified: updatedAt ?? undefined,
    author: authorRef(),
  };
}

function authorRef() {
  return {
    "@type": "Person",
    name: SITE_AUTHOR.name,
    url: getSiteUrl("/"),
  };
}

/** Person + WebSite graph for the home page, so search engines tie the name, profiles and site together. */
export function homeJsonLd(origin?: string | null) {
  const home = getSiteUrl("/", origin);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": `${home}#person`,
        name: SITE_AUTHOR.name,
        alternateName: [...SITE_AUTHOR.alternateName],
        url: home,
        image: getSiteUrl(SITE_AUTHOR.image, origin),
        email: `mailto:${SITE_AUTHOR.email}`,
        jobTitle: SITE_AUTHOR.jobTitle,
        description: SITE_META.home.description,
        address: {
          "@type": "PostalAddress",
          addressLocality: "Dhaka",
          addressCountry: "BD",
        },
        alumniOf: {
          "@type": "CollegeOrUniversity",
          name: "Shahjalal University of Science and Technology",
          alternateName: "SUST",
        },
        worksFor: [
          { "@type": "Organization", name: "InfancyIT Ltd." },
          { "@type": "Organization", name: "app-concept.com GmbH" },
          { "@type": "Organization", name: "APYZ Ventures" },
        ],
        award: [
          "Champion, AI Meets Climate Action Hackathon 2025 (Oxfam Bangladesh)",
          "Champion, Leading University Hackathon 2024",
          "Runner-up, HackTheAI 2025",
          "Honorable Mention, Solvio AI Hackathon 2025",
          "8th of 100+ teams, CodeSamurai 2024",
        ],
        knowsAbout: [...SITE_AUTHOR.knowsAbout],
        knowsLanguage: ["Bengali", "English"],
        sameAs: [...SITE_AUTHOR.sameAs],
      },
      {
        "@type": "WebSite",
        "@id": `${home}#website`,
        url: home,
        name: SITE_NAME,
        alternateName: "bipulhf.dev",
        publisher: { "@id": `${home}#person` },
        inLanguage: "en",
      },
      {
        "@type": "ProfilePage",
        "@id": `${home}#profile`,
        url: home,
        name: SITE_META.home.title,
        mainEntity: { "@id": `${home}#person` },
        isPartOf: { "@id": `${home}#website` },
      },
    ],
  };
}

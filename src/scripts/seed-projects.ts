import "dotenv/config";

import { eq } from "drizzle-orm";
import { createProject, updateProject } from "~/lib/content/queries";
import { db } from "~/lib/db";
import { projects } from "~/lib/db/schema";
import {
  projectInputSchema,
  type ProjectInput,
} from "~/lib/validation/content";

function buildSection(
  title: string,
  paragraphs: string[] = [],
  items: string[] = [],
) {
  const paragraphHtml = paragraphs
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join("\n");
  const listHtml = items.length
    ? `<ul>\n${items.map((item) => `  <li>${item}</li>`).join("\n")}\n</ul>`
    : "";

  return [`<h2>${title}</h2>`, paragraphHtml, listHtml]
    .filter(Boolean)
    .join("\n");
}

function buildProjectBody(sections: string[]) {
  return sections.join("\n\n");
}

const seedProjects: ProjectInput[] = [
  {
    title: "Jotno",
    slug: "jotno",
    summary:
      "A bilingual PWA where Bangladeshi families keep their prescriptions, test reports and bills: an LLM reads each scan into a structured record, and a tool-calling chat answers questions over them with citations.",
    excerpt:
      "AI medical records for Bangladeshi families: scan a prescription, get a structured record, ask questions in Bangla or English.",
    status: "published",
    publishedAt: "2026-11-16T12:13:29.000Z",
    seoTitle: "Jotno: AI Medical Records PWA",
    seoDescription:
      "Bilingual medical records PWA with LLM extraction, pgvector hybrid search, reranking and a tool-calling RAG chat with citations.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "Families in Bangladesh keep paper prescriptions, lab reports and pharmacy bills they cannot search. Jotno (যত্ন, \"care\") is a mobile-first PWA that turns those papers into records a family can browse, chart and ask questions about, in Bangla or English.",
        "It is a Bun monorepo: a TanStack Start PWA, a Hono API with a background worker, a Drizzle/PostgreSQL data layer and a separate <code>packages/ai</code> package that holds every model call behind an interface.",
      ]),
      buildSection(
        "The AI part",
        [],
        [
          "<strong>Extraction:</strong> the worker straightens and normalises each page, then a vision model reads all pages of a record in one request with strict JSON-schema structured output. Medicines, doses, lab values and bill items come back as typed fields for the person to review before saving.",
          "<strong>Lab normalisation:</strong> raw test names are matched to a reference table by alias and trigram similarity, with panel-aware rules (\"TC\" means WBC count in a CBC but cholesterol in a lipid profile), and units are converted so values can be charted over time.",
          "<strong>Hybrid search:</strong> each record is indexed as text chunks with pgvector HNSW embeddings. Queries run full-text, trigram and vector search side by side and merge them with reciprocal rank fusion, with Bangla and romanised words expanded to match English record text.",
          "<strong>RAG chat:</strong> a tool-calling agent (12 tools such as search_records, get_lab_series, list_medications and get_spending) answers over the family's records. Tools run with the asking user's permissions, a small model reranks search hits, and every claim cites the record it came from.",
          "<strong>Guardrails:</strong> answers only state what the tools returned, give no medical advice, and end by pointing to a doctor. Answers keep streaming server-side if the phone drops its connection.",
          "<strong>Cost and quality:</strong> versioned prompts with prompt caching, per-plan quotas, an AI usage log with estimated cost, an evaluation harness for extraction and chat, and per-field tracking of how often people correct the AI's draft.",
        ],
      ),
      buildSection(
        "Engineering",
        [],
        [
          "23,900+ Bangladeshi medicine brands imported from a custom scraper for brand-to-generic lookup.",
          "A deterministic fake AI provider so unit, API and Playwright tests run without network or cost.",
          "Dev, test, prod-like and production Docker Compose stacks behind Nginx, with automated backups.",
        ],
      ),
      buildSection("Links", [
        'Live: <a href="https://jotno.bipulhf.dev" target="_blank" rel="noreferrer">jotno.bipulhf.dev</a>.',
      ]),
    ]),
    techStack: [
      "TanStack Start",
      "Hono",
      "Bun",
      "PostgreSQL",
      "pgvector",
      "Drizzle ORM",
      "OpenAI",
      "RAG",
      "PWA",
      "Docker",
    ],
    liveUrl: "https://jotno.bipulhf.dev",
    repoUrl: "",
    featured: true,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "Tick & Taka",
    slug: "tick-taka",
    summary:
      "A Bangla/English planner and money app for Android and the web, with Tiki, an AI assistant you can type or talk to that adds, edits and answers questions about your tasks, budgets and spending through tool calls.",
    excerpt:
      "Your days and your money on one screen, with a voice and chat AI assistant that works in Bangla and English.",
    status: "published",
    publishedAt: "2026-11-02T15:15:10.000Z",
    seoTitle: "Tick & Taka: AI Personal Assistant",
    seoDescription:
      "Offline-first Expo and web app for tasks and money with a bilingual tool-calling AI assistant, voice input and per-user AI cost tracking.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "\"Tick\" is time and \"Taka\" is money. The app is for people juggling work, study and home: open it and see what to do next and how much is safe to spend today, then log a task, an expense or an hour of work in a few seconds.",
        "It runs as an Expo Android app and a web app on one Hono API, with one SQLite database per user so no query can reach another user's rows. Reads come from a cache and writes queue up offline, then replay in order.",
      ]),
      buildSection(
        "The AI part",
        [],
        [
          "<strong>Tiki, the assistant:</strong> a tool-calling agent that can add, change, delete or answer questions about tasks, habits, budgets, bills and transactions, in Bangla or English. Every change comes back with Undo in the chat, and deletions always wait for a tap.",
          "<strong>Voice input:</strong> speech is transcribed with a hint prompt so the model expects mixed Bangla, English and app words, and transcripts that only echo the hint on silence are dropped.",
          "<strong>Model routing:</strong> short messages start on a fast model and move to a stronger one after a failed step, with caps on rounds, writes and repeated failures, and a turn deadline.",
          "<strong>Smart capture:</strong> quick-add parses plain text such as \"cha 20\" or \"2h thesis\" locally and asks the AI only when the text is unclear. Receipt photos are scanned by AI.",
          "<strong>Planning help:</strong> \"Plan my day\", a weekly coach, budget suggestions and \"break it down\" for big tasks.",
          "<strong>Cost control:</strong> every call is logged with its token cost, each user has a monthly AI budget checked before each call, and a failed or unusable answer falls back to the plain forms.",
        ],
      ),
      buildSection(
        "Engineering",
        [],
        [
          "Typed end to end with Hono RPC and shared Zod schemas, so a breaking API change fails the app's type-check.",
          "Native Google sign-in with revocable, sliding sessions, biometric lock and a full JSON export.",
          "180+ tests, including a fake AI client for the assistant's tool loop and limits.",
        ],
      ),
      buildSection("Links", [
        'Live: <a href="https://tick.bipulhf.dev" target="_blank" rel="noreferrer">tick.bipulhf.dev</a>.',
        'Repository: <a href="https://github.com/bipulhf/tick-taka" target="_blank" rel="noreferrer">github.com/bipulhf/tick-taka</a>.',
      ]),
    ]),
    techStack: [
      "Expo",
      "React Native",
      "Hono",
      "Bun",
      "SQLite",
      "Drizzle ORM",
      "TanStack Query",
      "OpenAI",
      "AI Agents",
      "Speech-to-text",
    ],
    liveUrl: "https://tick.bipulhf.dev",
    repoUrl: "https://github.com/bipulhf/tick-taka",
    featured: true,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "bijoy-to-unicode (npm package)",
    slug: "bijoy-to-unicode-latex",
    summary:
      "An open-source npm package that converts old Bijoy (SutonnyMJ) Bangla text into proper Unicode: plain strings, formatted text pasted from Word, Word equations to LaTeX, and whole .docx question papers.",
    excerpt:
      "npm install bijoy-to-unicode: turn Bijoy-typed Bangla, Word pastes and .docx question papers into clean Unicode with LaTeX math.",
    status: "published",
    publishedAt: "2026-03-17T14:14:14.000Z",
    seoTitle: "bijoy-to-unicode: Bijoy to Unicode Bangla converter on npm",
    seoDescription:
      "Open-source TypeScript npm package by Bipul that converts Bijoy SutonnyMJ Bangla to Unicode, Word HTML to clean Unicode HTML, OMML equations to LaTeX and .docx question papers to JSON.",
    bodyHtml: buildProjectBody([
      buildSection("Why it exists", [
        "A huge amount of Bangla text in Bangladesh, especially exam papers and question banks, is still typed in Bijoy with fonts like SutonnyMJ. On screen it looks like Bangla, but underneath it is Latin characters, so it breaks the moment it leaves that font: search engines, databases and websites see gibberish like <code>Avwg evsjvq Mvb MvB</code>.",
        "I first built this as a tool to move Bangla MCQ papers into a web platform, then turned the converter into a package anyone can install: <code>npm install bijoy-to-unicode</code>.",
      ]),
      buildSection(
        "What it does",
        [],
        [
          "<strong>Plain text:</strong> <code>convertBijoyToUnicode(\"Avwg evsjvq Mvb MvB\")</code> returns <code>আমি বাংলায় গান গাই</code>, with the reordering Bangla needs (vowel signs and reph moved to the right place).",
          "<strong>Pasted from Word:</strong> a paste handler for any rich text editor that keeps bold, colours, lists, tables and images while converting the Bangla inside them, even when Word splits one word across several styled pieces.",
          "<strong>Math:</strong> Word equations (OMML) become LaTeX, ready for KaTeX or MathJax.",
          "<strong>Whole papers:</strong> a <code>.docx</code> question paper becomes structured questions and options, including common two-column option layouts.",
          "<strong>Safe to run twice:</strong> helpers detect text that is already Unicode and fonts that are Bijoy, so converted text is not converted again.",
        ],
      ),
      buildSection(
        "Under the hood",
        [],
        [
          "Strict TypeScript with its own type declarations, ESM only, about 25 kB packed with one dependency.",
          "Four entry points so you only load what you need: the text and HTML converters have no dependencies and run in the browser.",
          "Also ships a browser upload UI and a CLI for batch-converting files.",
        ],
      ),
      buildSection("Links", [
        'npm: <a href="https://www.npmjs.com/package/bijoy-to-unicode" target="_blank" rel="noreferrer">npmjs.com/package/bijoy-to-unicode</a>.',
        'Repository: <a href="https://github.com/bipulhf/bijoy-to-unicode-latex" target="_blank" rel="noreferrer">github.com/bipulhf/bijoy-to-unicode-latex</a>.',
      ]),
    ]),
    techStack: [
      "TypeScript",
      "npm package",
      "Bangla Unicode",
      "Bijoy / SutonnyMJ",
      "DOCX parsing",
      "OMML",
      "LaTeX",
      "Open Source",
    ],
    liveUrl: "https://www.npmjs.com/package/bijoy-to-unicode",
    repoUrl: "https://github.com/bipulhf/bijoy-to-unicode-latex",
    featured: true,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "Thryve",
    slug: "thryve-youtubers-toolkit",
    summary:
      "An AI-powered toolkit for YouTube creators that combines channel analysis, competitor research, idea generation, thumbnail workflows, reels creation, SEO help, and comment intelligence.",
    excerpt:
      "An AI platform for YouTube creators covering channel analysis, idea generation, thumbnails, reels, and creator workflows.",
    status: "published",
    publishedAt: "2025-10-02T18:06:25.000Z",
    seoTitle: "Thryve",
    seoDescription:
      "AI-powered YouTube creator toolkit for research, planning, thumbnails, reels, and growth workflows.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "Thryve is a creator-ops platform aimed at making YouTube production more systematic, from research and planning to packaging and audience feedback.",
        "The product combines channel and competitor analysis with AI-generated ideas, voice workflows, thumbnails, reels, and comment insight features in one place.",
      ]),
      buildSection(
        "Highlights",
        [],
        [
          "Fetches channel content, transcripts, comments, and competitor signals for idea generation.",
          "Supports thumbnail generation, short-form reel creation, SEO suggestions, and CTR-oriented packaging.",
          "Includes subscription tiers, onboarding, dashboard workflows, and calendar-based planning.",
          "Blends web app tooling with a Python backend and external AI services for specialized tasks.",
        ],
      ),
      buildSection("Links", [
        'Live product: <a href="https://thryve-gold.vercel.app/" target="_blank" rel="noreferrer">thryve-gold.vercel.app</a>.',
        'Repository: <a href="https://github.com/Unayes09/Thryve-Youtubers-Toolkit-SmythOS-HackTheAI-2025" target="_blank" rel="noreferrer">github.com/Unayes09/Thryve-Youtubers-Toolkit-SmythOS-HackTheAI-2025</a>.',
      ]),
    ]),
    techStack: [
      "TypeScript",
      "Next.js",
      "Python",
      "Clerk",
      "Prisma",
      "Stripe",
      "Pinecone",
      "OpenAI",
      "SmythOS",
      "UploadThing",
    ],
    liveUrl: "https://thryve-gold.vercel.app/",
    repoUrl:
      "https://github.com/Unayes09/Thryve-Youtubers-Toolkit-SmythOS-HackTheAI-2025",
    featured: true,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "System Visualizer",
    slug: "system-visualizer",
    summary:
      "An interactive distributed-systems learning platform that runs real Redis, BullMQ, RabbitMQ, Kafka, and PostgreSQL flows and visualizes them live through a TanStack Start frontend and Elysia backend.",
    excerpt:
      "A live distributed-systems visualizer with real infrastructure in the loop, built for learning and demos.",
    status: "published",
    publishedAt: "2026-03-29T14:53:10.000Z",
    seoTitle: "System Visualizer",
    seoDescription:
      "Interactive distributed-systems learning platform with real infra, live flow visualization, and scenario playback.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "System Visualizer is a learning-focused product that makes backend infrastructure behavior visible instead of abstract.",
        "Rather than mocking traces, it runs scenarios through a real backend and streams live events so learners can watch how Redis, BullMQ, RabbitMQ, Kafka, and PostgreSQL interact during each step.",
      ]),
      buildSection(
        "Highlights",
        [],
        [
          "Visualizes scenario execution with animated flows, metrics, replay controls, and event logs.",
          "Uses a TanStack Start web app for the frontend and an Elysia service on Bun for orchestration.",
          "Ships with a production-ready container stack for the app and supporting infrastructure.",
          "Currently an active working project focused on educational quality and system clarity.",
        ],
      ),
      buildSection("Architecture", [
        "The repository is organized as a monorepo with separate web, server, and shared packages so the visualization layer and runtime simulation layer stay loosely coupled.",
        'Repository: <a href="https://github.com/bipulhf/system-visualizer" target="_blank" rel="noreferrer">github.com/bipulhf/system-visualizer</a>.',
      ]),
    ]),
    techStack: [
      "TanStack Start",
      "React 19",
      "TypeScript",
      "Tailwind CSS",
      "Elysia",
      "Bun",
      "Redis",
      "BullMQ",
      "RabbitMQ",
      "Kafka",
      "PostgreSQL",
      "WebSocket",
    ],
    liveUrl: "",
    repoUrl: "https://github.com/bipulhf/system-visualizer",
    featured: true,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "ICERIE 2027",
    slug: "icerie-2027",
    summary:
      "A conference website and submission workflow for the 9th International Conference on Engineering Research, Innovation, and Education, presenting deadlines, tracks, notices, and author information for SUST.",
    excerpt:
      "Conference platform for ICERIE 2027 with deadlines, research tracks, registration paths, and author information.",
    status: "published",
    publishedAt: "2026-05-05T00:00:00.000Z",
    seoTitle: "ICERIE 2027",
    seoDescription:
      "Conference website for ICERIE 2027 at SUST, covering deadlines, tracks, submissions, and event information.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "ICERIE 2027 is the public-facing conference site for the 9th International Conference on Engineering Research, Innovation, and Education at Shahjalal University of Science and Technology.",
        "The experience is structured around the core information attendees and authors need most: conference dates, track discovery, submission deadlines, publication workflow, and venue details.",
      ]),
      buildSection(
        "Highlights",
        [],
        [
          "Publishes important dates for abstract, full-paper, and camera-ready submissions.",
          "Organizes the conference across multiple engineering and research tracks.",
          "Supports author-facing navigation for registration, notices, submissions, and local information.",
          "Connects the conference brand, logistical information, and paper workflow into a single web presence.",
        ],
      ),
      buildSection("Links", [
        'Live site: <a href="https://icerie2027.sust.edu/" target="_blank" rel="noreferrer">icerie2027.sust.edu</a>.',
        "The GitHub repository was not publicly accessible during seeding, so this entry is based on the live conference site content.",
      ]),
    ]),
    techStack: [
      "Conference platform",
      "Submission workflow",
      "Responsive web design",
      "Content publishing",
      "Schedule and deadline management",
    ],
    liveUrl: "https://icerie2027.sust.edu/",
    repoUrl: "https://github.com/bipulhf/icerie2027",
    featured: false,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "Endpt",
    slug: "endpt",
    summary:
      "A desktop API client built with Tauri, React, TypeScript, and Rust that delivers native networking, a polished request editor, and cross-platform packaging as a fast Postman alternative.",
    excerpt:
      "A Tauri-based desktop API client with native Rust networking and a focused developer experience.",
    status: "published",
    publishedAt: "2026-03-19T20:00:39.000Z",
    seoTitle: "Endpt",
    seoDescription:
      "Cross-platform desktop API client built with Tauri, React, TypeScript, and Rust.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "Endpt is a native desktop API client designed as a lighter and faster alternative to browser-like tools such as Postman or Insomnia.",
        "Requests are executed through a Rust backend using <code>reqwest</code>, which avoids webview CORS limitations while keeping the React UI responsive and familiar.",
      ]),
      buildSection(
        "Highlights",
        [],
        [
          "Supports a full request editor with params, headers, auth, multiple body modes, and response inspection.",
          "Uses a workspace model with folders, tabs, import/export, and resizable panels.",
          "Packages the product with Tauri v2 for Linux, Windows, and macOS.",
          "Combines native networking performance with a modern React and Tailwind frontend.",
        ],
      ),
      buildSection("Links", [
        'Repository: <a href="https://github.com/bipulhf/endpt" target="_blank" rel="noreferrer">github.com/bipulhf/endpt</a>.',
      ]),
    ]),
    techStack: [
      "Tauri v2",
      "React 19",
      "TypeScript",
      "Rust",
      "reqwest",
      "Tailwind CSS",
      "Zustand",
    ],
    liveUrl: "",
    repoUrl: "https://github.com/bipulhf/endpt",
    featured: false,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
  {
    title: "Mehedi's Math Academy LMS",
    slug: "mehedi-math-lms",
    summary:
      "A multi-platform LMS monorepo for Mehedi Math Academy that brings together a TanStack Start web app, Hono API, shared packages, and a React Native mobile app.",
    excerpt:
      "A full-stack LMS monorepo spanning web, API, shared packages, and a React Native mobile app.",
    status: "published",
    publishedAt: "2026-03-26T12:34:15.000Z",
    seoTitle: "Mehedi's Math Academy LMS",
    seoDescription:
      "Multi-platform LMS monorepo with TanStack Start, Hono, Drizzle ORM, Bun, and React Native.",
    bodyHtml: buildProjectBody([
      buildSection("Overview", [
        "This project is a full-stack learning platform for mehedismathacademy.com, organized as a Bun and Turborepo monorepo.",
        "It spans the full product surface: the web app, API, mobile app, shared packages, database layer, and internal tooling required to run an education business across platforms.",
      ]),
      buildSection(
        "Highlights",
        [],
        [
          "Includes course publishing, structured learning content, enrollments, payments, messaging, notices, analytics, and admin operations.",
          "Uses TanStack Start for the web experience, Hono for the API, and Expo for the mobile app.",
          "Keeps validators, auth, config, and database concerns shared through workspace packages.",
          "Currently an active working project with both product and platform scope.",
        ],
      ),
      buildSection("Links", [
        'Repository: <a href="https://github.com/bipulhf/mehedi_math_lms" target="_blank" rel="noreferrer">github.com/bipulhf/mehedi_math_lms</a>.',
        'Product domain: <a href="https://mehedismathacademy.com" target="_blank" rel="noreferrer">mehedismathacademy.com</a>.',
      ]),
    ]),
    techStack: [
      "Bun",
      "Turborepo",
      "TanStack Start",
      "Hono",
      "Drizzle ORM",
      "PostgreSQL",
      "Redis",
      "BullMQ",
      "React Native",
      "Expo",
    ],
    liveUrl: "https://mehedismathacademy.com",
    repoUrl: "https://github.com/bipulhf/mehedi_math_lms",
    featured: false,
    coverImagePath: "",
    ogImagePath: "",
    bodyJson: null,
  },
];

async function upsertProject(input: ProjectInput) {
  const parsed = projectInputSchema.parse(input);
  const slug = parsed.slug ?? parsed.title;

  const [existing] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);

  if (existing) {
    const project = await updateProject(existing.id, parsed);
    return { action: "updated", project };
  }

  const project = await createProject(parsed);
  return { action: "created", project };
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run");

  if (isDryRun) {
    for (const input of seedProjects) {
      const parsed = projectInputSchema.parse(input);
      console.log(`${parsed.slug ?? parsed.title}: ${parsed.title}`);
    }
    return;
  }

  for (const input of seedProjects) {
    const result = await upsertProject(input);
    console.log(`${result.action}: ${result.project?.slug ?? input.slug}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

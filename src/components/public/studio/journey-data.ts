// The Studio 3D journey: Bipul's real timeline as stations along one road.
// Text here is rendered as plain HTML first (SEO, no-WebGL, reduced motion);
// the 3D world only places a landmark for each station.

export type LandmarkKind =
  | "gate"
  | "campus"
  | "tent"
  | "podium"
  | "tea"
  | "house"
  | "climate"
  | "council"
  | "tower"
  | "stage"
  | "workshop"
  | "campfire";

export type JourneyLink = Readonly<{ label: string; href: string }>;

export type JourneyStation = Readonly<{
  id: string;
  chapter: string;
  when: string;
  place: string;
  title: string;
  body: string;
  facts: readonly string[];
  links?: readonly JourneyLink[];
  landmark: LandmarkKind;
  /** Which side of the road the landmark stands on. */
  side: -1 | 1;
}>;

export const JOURNEY_CHAPTERS = [
  "Roots",
  "First builds",
  "Into industry",
  "Winning with AI",
  "Leading",
  "Building my own",
] as const;

export type JourneyChapter = (typeof JOURNEY_CHAPTERS)[number];

export const JOURNEY_STATIONS: readonly (JourneyStation & { chapter: JourneyChapter })[] = [
  {
    id: "campus",
    chapter: "Roots",
    when: "2022",
    place: "SUST, Sylhet",
    title: "It starts on a campus in Sylhet.",
    body: "I joined Shahjalal University of Science and Technology to study Computer Science and Engineering. Contest problems taught me to think in systems; the hackathon crowd taught me to ship.",
    facts: ["B.Sc. in CSE, 2022 to 2026", "GPA 3.54 / 4.0"],
    landmark: "campus",
    side: 1,
  },
  {
    id: "first-hackathons",
    chapter: "First builds",
    when: "2023",
    place: "Therap Javafest · SUST CSE Hackathon",
    title: "The first all-nighters.",
    body: "My first hackathons pulled me into building under pressure: pick a real problem, cut the scope, demo something that works by morning. GreenRoof came out of that year.",
    facts: ["Therap Javafest 2023", "SUST CSE Hackathon 2023"],
    links: [{ label: "GreenRoof on GitHub", href: "https://github.com/bipulhf/GreenRoof" }],
    landmark: "tent",
    side: -1,
  },
  {
    id: "codesamurai",
    chapter: "First builds",
    when: "2024",
    place: "CodeSamurai 2024",
    title: "8th of 100+ teams, onsite.",
    body: "EcoSync was a smart waste-management system that made city collection more data-driven. It was my first onsite hackathon, and seeing it work live in the competition is when building stopped feeling like homework.",
    facts: ["8th place out of 100+ teams", "First onsite hackathon"],
    links: [{ label: "EcoSync on GitHub", href: "https://github.com/bipulhf/EcoSync" }],
    landmark: "podium",
    side: 1,
  },
  {
    id: "infancyit-trainee",
    chapter: "Into industry",
    when: "Jun 2024",
    place: "InfancyIT Ltd. · Sylhet",
    title: "First job, among the tea hills.",
    body: "As a trainee software engineer I built the SUST Research Center grant portal almost alone: applications, reviewer scoring, agreements and bank advice. I added a pooled PDF service and CI that runs unit, database and frontend tests on every push.",
    facts: ["383 of 385 commits on the grant portal", "Express, Prisma, Next.js", "Shopify apps and a guest house booking system"],
    landmark: "tea",
    side: -1,
  },
  {
    id: "leading-university",
    chapter: "Into industry",
    when: "2024",
    place: "Leading University Hackathon",
    title: "Champions with Shakkhat.",
    body: "I led the frontend of Shakkhat, an AI meeting scheduler that matched time slots to what people actually needed. A clear demo and a working product won it.",
    facts: ["1st place", "Frontend lead"],
    links: [{ label: "Shakkhat on GitHub", href: "https://github.com/bipulhf/shakkhat-frontend" }],
    landmark: "podium",
    side: 1,
  },
  {
    id: "app-concept",
    chapter: "Into industry",
    when: "Nov 2024",
    place: "app-concept.com GmbH · Remote, Germany",
    title: "Shipping a SaaS for car dealers.",
    body: "I became the main author of C-AR, a SaaS for car dealers: AI studio backgrounds for vehicle photos, mobile.de sync, Stripe credit billing and a website builder. Later came a Kafka and Celery pipeline running 8 LLM workflows, and RoleMatch, an AI skill-assessment platform I built alone in 9 days.",
    facts: ["1,100+ commits over two years", "OpenAI, Anthropic and Gemini in production", "Playwright end-to-end tests"],
    landmark: "house",
    side: -1,
  },
  {
    id: "hacktheai",
    chapter: "Winning with AI",
    when: "2025",
    place: "HackTheAI · Solvio AI Hackathon",
    title: "Runner-up, then 18 services live.",
    body: "Thryve, a toolkit that turns trends and comments into video ideas for YouTubers, took runner-up at HackTheAI. At Solvio I deployed 18 Spring Boot microservices on DigitalOcean and kept them up for the whole event, earning an honorable mention.",
    facts: ["Runner-up, HackTheAI 2025", "Honorable mention, Solvio 2025"],
    links: [{ label: "Thryve on GitHub", href: "https://github.com/Unayes09/Thryve-Youtubers-Toolkit-SmythOS-HackTheAI-2025" }],
    landmark: "podium",
    side: 1,
  },
  {
    id: "oxfam",
    chapter: "Winning with AI",
    when: "2025",
    place: "AI Meets Climate Action · Oxfam Bangladesh",
    title: "A phone call becomes climate data.",
    body: "People in climate-hit areas call a toll-free number and speak in Bengali. Our pipeline transcribed the call, pulled out what happened and where, and put it on a live dashboard. We fine-tuned Whisper for Bengali speech and won.",
    facts: ["Champions", "Whisper fine-tuning for Bengali"],
    links: [{ label: "Project on GitHub", href: "https://github.com/bipulhf/oxfam-voice" }],
    landmark: "climate",
    side: -1,
  },
  {
    id: "council",
    chapter: "Leading",
    when: "Apr 2026",
    place: "InfancyIT Ltd. · Full-Stack Developer",
    title: "The system a university governs with.",
    body: "I lead development of the SUST Council System, used by the Syndicate, Academic Council and Board of Advanced Studies. Resolutions render to PDF on queue workers, and it ships with Docker Compose and Dokploy as separate backend, worker, PDF and web services.",
    facts: ["880+ commits", "260+ API routes, 120+ tests", "Laravel 13 and TanStack Start"],
    landmark: "council",
    side: 1,
  },
  {
    id: "apyz",
    chapter: "Leading",
    when: "Jul 2026",
    place: "APYZ Ventures · Remote",
    title: "A product group, end to end.",
    body: "I wrote the first backend of a telecaller sales CRM with live call queues, Claude and WhatsApp, owned the frontend of the group's finance ERP, built an offline-first Flutter delivery app, and made a 3D shareholder AGM site. All of it ships to Google Kubernetes Engine through GitHub Actions.",
    facts: ["Laravel 13, Next.js 16, Flutter", "Kubernetes (GKE) deploys"],
    links: [{ label: "The AGM site", href: "https://agm.apyzventures.com" }],
    landmark: "tower",
    side: -1,
  },
  {
    id: "carnival",
    chapter: "Leading",
    when: "2026",
    place: "SUST CSE Carnival 2026",
    title: "From competitor to organizer.",
    body: "I was the main organizer of the Carnival hackathon. I built its event platform for registration, payments, rooms and food tokens, with blue-green deploys so releases never dropped a live registration, and an AI-agent judging kit that scored 21 finalist teams.",
    facts: ["400 commits on the event platform", "Zero-downtime blue-green releases", "21 finalist teams judged"],
    landmark: "stage",
    side: 1,
  },
  {
    id: "own-products",
    chapter: "Building my own",
    when: "2026",
    place: "Personal and open source",
    title: "Tools for people like my family.",
    body: "Jotno reads a family's prescriptions and reports and answers questions about them with cited sources. Tick & Taka is a Bangla and English planner with a voice assistant. bijoy-to-unicode, my npm package, turns old Bijoy-typed Bangla into real Unicode.",
    facts: ["RAG, pgvector hybrid search, tool-calling agents", "Open source on npm"],
    links: [
      { label: "Jotno", href: "/projects/jotno" },
      { label: "Tick & Taka", href: "/projects/tick-taka" },
      { label: "bijoy-to-unicode", href: "/projects/bijoy-to-unicode-latex" },
    ],
    landmark: "workshop",
    side: -1,
  },
  {
    id: "today",
    chapter: "Building my own",
    when: "Today",
    place: "Dhaka, Bangladesh · GMT+6",
    title: "The next stop could be your team.",
    body: "I'm looking for a full-time remote role in full-stack, AI or DevOps-focused engineering, and I enjoy building products with founders. Bengali is my first language; I work professionally in English.",
    facts: ["Open to remote full-time roles", "GMT+6, overlaps with Europe and Asia"],
    links: [
      { label: "Email me", href: "mailto:bipulhf@gmail.com" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/bipulhf" },
      { label: "GitHub", href: "https://github.com/bipulhf" },
    ],
    landmark: "campfire",
    side: 1,
  },
];

/** Distance between stations along the road, in world units. */
export const STATION_SPACING = 22;

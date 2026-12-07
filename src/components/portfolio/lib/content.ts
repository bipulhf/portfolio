export const NAV_LINKS = [
  { label: "About", href: "/#about" },
  { label: "Projects", href: "/#projects" },
  { label: "Achievements", href: "/#achievements" },
  { label: "Blog", href: "/#blog" },
  { label: "Contact", href: "/#contact" },
] as const;

export const EXPERIENCE_ITEMS = [
  {
    role: "Full-Stack Developer",
    place: "InfancyIT Ltd. · Sylhet",
    when: "Apr 2026 — Present",
    bullets: [
      "Lead development of a governance platform for a public university's councils with the team, across 880+ commits (Laravel 13, TanStack Start, 260+ API routes, 120+ tests)",
      "Moved PDF rendering and meeting emails to queue workers; deployed backend, worker, PDF and web services with Docker Compose and Dokploy",
      "Co-developed university clearance and student and staff portals across 5 services, adding S3 storage, credit checks and payroll reports",
    ],
  },
  {
    role: "Full-Stack Developer",
    place: "app-concept.com GmbH · Remote, Germany",
    when: "Nov 2024 — Present",
    bullets: [
      "Main contributor to a SaaS for car dealers (1,100+ commits): AI studio backgrounds, marketplace sync, Stripe credit billing and a dealer website builder",
      "Designed a Kafka + Celery pipeline dispatching 8 LLM workflows for vendor RFQs, quote comparison and mailbox triage",
      "Shipped an AI skill-assessment platform in a 9-day sprint, with an adaptive question router and an LLM evaluation harness",
    ],
  },
  {
    role: "Full-Stack Developer (Contract)",
    place: "APYZ Ventures · Remote",
    when: "Jul 2026 — Present",
    bullets: [
      "Wrote the first backend of a telecaller sales CRM with Reverb WebSockets, Claude and WhatsApp Cloud API, and own its Next.js 16 frontend",
      "Built an offline-first Flutter delivery app and a 3D shareholder meeting site, shipped to GKE through GitHub Actions",
    ],
  },
  {
    role: "Trainee Software Engineer",
    place: "InfancyIT Ltd. · Sylhet",
    when: "Jun 2024 — Mar 2026",
    bullets: [
      "Built a research grant management portal covering applications, reviewer evaluations, agreements and bank advice on Express, Prisma and Next.js",
      "Added a pooled Puppeteer PDF service and a GitHub Actions CI pipeline running unit, integration and frontend tests",
      "Built Shopify merchant apps and a campus guest house booking system with single sign-on",
    ],
  },
] as const;

/** Shown with the experience timeline on every theme. */
export const TEAMWORK_NOTE =
  "I do my best work in teams: reviewing each other's code, sharing ownership of releases, and keeping handoffs clear across time zones.";

export const EDUCATION_ITEMS = [
  {
    role: "B.Sc. in Computer Science and Engineering",
    when: "2022 — 2026",
    place: "Shahjalal University of Science and Technology",
    bullets: [
      "GPA 3.54 / 4.0",
      "Main organizer of the SUST CSE Carnival 2026 Hackathon and builder of its AI-agent judging kit",
    ],
  },
] as const;

export const SKILL_CATEGORIES = [
  {
    title: "Languages",
    tags: ["TypeScript", "JavaScript", "Python", "PHP", "Go", "Rust", "Dart", "SQL"],
  },
  {
    title: "Frontend & Mobile",
    tags: ["React", "Next.js", "TanStack Start", "Tailwind CSS", "React Native", "Expo", "Flutter"],
  },
  {
    title: "Backend",
    tags: ["Node.js", "Hono", "Express", "Laravel", "FastAPI", "Spring Boot", "PostgreSQL", "Redis", "Kafka", "Celery"],
  },
  {
    title: "AI",
    tags: ["OpenAI", "Claude", "Gemini", "RAG", "pgvector", "AI Agents", "LLM Evaluation"],
  },
  {
    title: "DevOps",
    tags: ["GitHub Actions", "Docker", "Kubernetes (GKE)", "Dokploy", "Nginx", "Blue-Green Deploys"],
  },
] as const;

export const ACHIEVEMENT_ITEMS = [
  {
    title: "Where it started",
    meta: "Therap Javafest + SUST CSE Hackathon · 2023",
    icon: "01",
    summary:
      "These early hackathons pulled me into competitive building. My projects explored practical software ideas under pressure, and the experience pushed me deeper into product thinking, speed, and execution.",
    href: "https://github.com/bipulhf/GreenRoof",
    linkLabel: "View the project",
  },
  {
    title: "CodeSamurai 2024",
    meta: "8th of 100+ teams · EcoSync waste management",
    icon: "8",
    summary:
      "My first onsite hackathon. I worked on a smart waste management system designed to make collection more data-driven, and seeing the product work in a live competition made it unforgettable.",
    href: "https://github.com/bipulhf/EcoSync",
    linkLabel: "View the project",
  },
  {
    title: "Leading University Hackathon",
    meta: "Champions · 2024 · AI meeting scheduler",
    icon: "1st",
    summary:
      "I led the frontend for an AI meeting scheduler that matched time slots to user needs. A strong product demo and clear presentation helped turn it into a championship win.",
    href: "https://github.com/bipulhf/shakkhat-frontend",
    linkLabel: "View the project",
  },
  {
    title: "HackTheAI",
    meta: "Runner-up · 2025 · creator toolkit",
    icon: "2nd",
    summary:
      "I helped build a creator toolkit that generated video ideas from trends, comments, and competitor signals. The product also included thumbnail generation, sentiment analysis, and calendar-based scheduling.",
    href: "https://github.com/Unayes09/Thryve-Youtubers-Toolkit-SmythOS-HackTheAI-2025",
    linkLabel: "View the project",
  },
  {
    title: "Solvio Hackathon",
    meta: "Honorable mention · 2025 · autism support system",
    icon: "HM",
    summary:
      "I handled deployment for a system focused on autism identification and gamified therapy. My role was deploying 18 Spring Boot microservices on DigitalOcean and keeping them stable and running reliably throughout the event.",
    href: "https://github.com/TajulTarek/NeuroNurture-Solvio",
    linkLabel: "View the project",
  },
  {
    title: "AI Meets Climate Action",
    meta: "Champions · Oxfam Bangladesh · 2025",
    icon: "1st",
    summary:
      "A Bengali voice reporting pipeline: people call a toll-free number, and the system turns spoken reports into structured climate data for an interactive dashboard, backed by Whisper fine-tuning.",
    href: "https://github.com/bipulhf/oxfam-voice",
    linkLabel: "View the project",
  },
] as const;

export const CONTACT_LINKS = [
  { label: "Email me", href: "mailto:bipulhf@gmail.com", tone: "yellow" },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/bipulhf",
    tone: "sky",
  },
  { label: "GitHub", href: "https://github.com/bipulhf", tone: "mint" },
  { label: "GitLab", href: "https://gitlab.com/bipulhf", tone: "pink" },
  { label: "Twitter", href: "https://twitter.com/bipulhf", tone: "peach" },
] as const;

import type { ColorToken, RelationshipType } from "./types"

/**
 * Declarative template definitions. Topics are referenced by their title
 * (titles are unique within a template) so relationships stay readable.
 * Templates are turned into real records by `instantiateTemplate`.
 */
export interface TemplateNode {
  title: string
  icon?: string
  description?: string
  color?: ColorToken
  tags?: string[]
  notes?: { title: string; content: string }[]
  links?: { title: string; url: string }[]
  children?: TemplateNode[]
}

export interface TemplateRelation {
  from: string
  to: string
  type: RelationshipType
  label?: string
}

export interface WorkspaceTemplate {
  id: string
  name: string
  description: string
  icon: string
  color: ColorToken
  category: string
  roots: TemplateNode[]
  relations: TemplateRelation[]
}

export const TEMPLATES: WorkspaceTemplate[] = [
  {
    id: "programming",
    name: "Programming Knowledge Base",
    description:
      "Languages, frameworks and databases — organised by discipline and cross-linked by dependency.",
    icon: "💻",
    color: "blue",
    category: "Engineering",
    roots: [
      {
        title: "Programming",
        icon: "💻",
        description: "Everything I know about building software.",
        color: "blue",
        children: [
          {
            title: "Backend Development",
            icon: "🗄️",
            description: "Server-side languages, frameworks and APIs.",
            children: [
              {
                title: "PHP",
                tags: ["language"],
                children: [
                  {
                    title: "Laravel",
                    tags: ["framework"],
                    description: "Batteries-included PHP web framework.",
                    notes: [
                      {
                        title: "Request lifecycle",
                        content:
                          "<h2>Request lifecycle</h2><p>Requests enter through <code>public/index.php</code>, pass the HTTP kernel and middleware, then hit the router.</p><ul><li>Service providers boot first</li><li>Middleware wraps the route</li></ul>",
                      },
                    ],
                    links: [
                      {
                        title: "Laravel docs",
                        url: "https://laravel.com/docs",
                      },
                    ],
                  },
                  { title: "Symfony", tags: ["framework"] },
                ],
              },
              {
                title: "Python",
                tags: ["language"],
                notes: [
                  {
                    title: "Why Python",
                    content:
                      "<p>Readable syntax, huge ecosystem, first-class for <mark>data work</mark>.</p>",
                  },
                ],
                children: [
                  { title: "Django", tags: ["framework"] },
                  {
                    title: "FastAPI",
                    tags: ["framework"],
                    description:
                      "Async Python APIs with type-driven validation.",
                  },
                ],
              },
              {
                title: "REST APIs",
                icon: "🔌",
                description: "Resource-oriented HTTP API design.",
              },
            ],
          },
          {
            title: "Frontend Development",
            icon: "🎨",
            children: [
              { title: "JavaScript", tags: ["language"] },
              { title: "TypeScript", tags: ["language"] },
            ],
          },
          {
            title: "Database Management",
            icon: "🧮",
            children: [
              { title: "MySQL", tags: ["database"] },
              { title: "PostgreSQL", tags: ["database"] },
              { title: "MongoDB", tags: ["database"] },
            ],
          },
          { title: "Data Analytics", icon: "📊" },
        ],
      },
    ],
    relations: [
      { from: "FastAPI", to: "PostgreSQL", type: "uses" },
      { from: "Laravel", to: "REST APIs", type: "implements" },
      { from: "Python", to: "Data Analytics", type: "related" },
      {
        from: "TypeScript",
        to: "JavaScript",
        type: "depends-on",
        label: "superset of",
      },
      { from: "Django", to: "PostgreSQL", type: "uses" },
    ],
  },
  {
    id: "study-notes",
    name: "Study Notes",
    description:
      "Subjects broken into chapters and concepts, with prerequisites linked across chapters.",
    icon: "📚",
    color: "amber",
    category: "Learning",
    roots: [
      {
        title: "Biology 101",
        icon: "🧬",
        color: "amber",
        children: [
          {
            title: "Chapter 1 · Cells",
            children: [
              { title: "Cell membrane", tags: ["exam"] },
              { title: "Mitochondria", tags: ["exam"] },
            ],
          },
          {
            title: "Chapter 2 · Genetics",
            children: [
              { title: "DNA replication", tags: ["exam"] },
              { title: "Mendelian inheritance" },
            ],
          },
          {
            title: "Chapter 3 · Metabolism",
            children: [{ title: "Cellular respiration", tags: ["exam"] }],
          },
          {
            title: "Exam prep",
            icon: "📝",
            notes: [
              {
                title: "Checklist",
                content:
                  '<ul data-type="taskList"><li data-checked="true">Review chapter 1</li><li data-checked="false">Practice genetics problems</li><li data-checked="false">Flashcards for metabolism</li></ul>',
              },
            ],
          },
        ],
      },
    ],
    relations: [
      {
        from: "Mitochondria",
        to: "Cellular respiration",
        type: "prerequisite",
      },
      { from: "DNA replication", to: "Mendelian inheritance", type: "related" },
    ],
  },
  {
    id: "software-architecture",
    name: "Software Architecture",
    description:
      "Services, data stores and integrations with their dependencies mapped out.",
    icon: "🏗️",
    color: "violet",
    category: "Engineering",
    roots: [
      {
        title: "Platform",
        icon: "🏗️",
        color: "violet",
        children: [
          {
            title: "Clients",
            children: [{ title: "Web app" }, { title: "Mobile app" }],
          },
          {
            title: "Services",
            children: [
              { title: "API Gateway", tags: ["edge"] },
              { title: "Auth Service", tags: ["security"] },
              { title: "Billing Service" },
              { title: "Notification Service" },
            ],
          },
          {
            title: "Data",
            children: [
              { title: "Primary DB", tags: ["postgres"] },
              { title: "Cache", tags: ["redis"] },
              { title: "Event Bus", tags: ["kafka"] },
            ],
          },
        ],
      },
    ],
    relations: [
      { from: "Web app", to: "API Gateway", type: "depends-on" },
      { from: "Mobile app", to: "API Gateway", type: "depends-on" },
      { from: "API Gateway", to: "Auth Service", type: "uses" },
      {
        from: "Billing Service",
        to: "Event Bus",
        type: "uses",
        label: "publishes",
      },
      {
        from: "Notification Service",
        to: "Event Bus",
        type: "uses",
        label: "subscribes",
      },
      { from: "Billing Service", to: "Primary DB", type: "depends-on" },
    ],
  },
  {
    id: "project-planning",
    name: "Project Planning",
    description: "Goals, milestones and workstreams with their dependencies.",
    icon: "🗓️",
    color: "emerald",
    category: "Business",
    roots: [
      {
        title: "Website relaunch",
        icon: "🚀",
        color: "emerald",
        children: [
          {
            title: "Goals",
            children: [
              { title: "Increase signups" },
              { title: "Faster load times" },
            ],
          },
          {
            title: "Milestones",
            children: [
              { title: "M1 · Discovery", tags: ["done"] },
              { title: "M2 · Design", tags: ["in-progress"] },
              { title: "M3 · Build" },
              { title: "M4 · Launch" },
            ],
          },
          { title: "Risks", children: [{ title: "Content migration" }] },
          {
            title: "Meeting notes",
            icon: "🗒️",
            notes: [
              {
                title: "Kickoff",
                content:
                  "<h2>Kickoff</h2><p>Agreed on scope and a <strong>Q3</strong> launch.</p>",
              },
            ],
          },
        ],
      },
    ],
    relations: [
      { from: "M2 · Design", to: "M1 · Discovery", type: "depends-on" },
      { from: "M3 · Build", to: "M2 · Design", type: "depends-on" },
      { from: "M4 · Launch", to: "M3 · Build", type: "depends-on" },
      {
        from: "Content migration",
        to: "M3 · Build",
        type: "related",
        label: "threatens",
      },
    ],
  },
  {
    id: "research-mapping",
    name: "Research Mapping",
    description: "Questions, sources and findings connected by evidence.",
    icon: "🔬",
    color: "cyan",
    category: "Research",
    roots: [
      {
        title: "Research question",
        icon: "❓",
        color: "cyan",
        description: "How does sleep affect memory consolidation?",
        children: [
          {
            title: "Literature",
            children: [
              { title: "Walker 2017", tags: ["paper"] },
              { title: "Stickgold 2005", tags: ["paper"] },
            ],
          },
          {
            title: "Findings",
            children: [
              { title: "REM supports procedural memory" },
              { title: "Slow-wave sleep and recall" },
            ],
          },
          { title: "Open questions" },
        ],
      },
    ],
    relations: [
      {
        from: "REM supports procedural memory",
        to: "Walker 2017",
        type: "references",
      },
      {
        from: "Slow-wave sleep and recall",
        to: "Stickgold 2005",
        type: "references",
      },
    ],
  },
  {
    id: "business-strategy",
    name: "Business Strategy",
    description:
      "Market, customers and initiatives aligned to strategic pillars.",
    icon: "📈",
    color: "rose",
    category: "Business",
    roots: [
      {
        title: "2027 Strategy",
        icon: "📈",
        color: "rose",
        children: [
          {
            title: "Market",
            children: [{ title: "Competitors" }, { title: "Trends" }],
          },
          {
            title: "Customers",
            children: [
              { title: "SMB segment" },
              { title: "Enterprise segment" },
            ],
          },
          {
            title: "Initiatives",
            children: [
              { title: "Self-serve onboarding" },
              { title: "Enterprise SSO" },
            ],
          },
        ],
      },
    ],
    relations: [
      {
        from: "Self-serve onboarding",
        to: "SMB segment",
        type: "related",
        label: "targets",
      },
      {
        from: "Enterprise SSO",
        to: "Enterprise segment",
        type: "related",
        label: "targets",
      },
      {
        from: "Trends",
        to: "Initiatives",
        type: "references",
        label: "informs",
      },
    ],
  },
  {
    id: "pkm",
    name: "Personal Knowledge Management",
    description: "Areas, projects and resources — a flexible second brain.",
    icon: "🧠",
    color: "slate",
    category: "Personal",
    roots: [
      {
        title: "Areas",
        icon: "🧭",
        children: [
          { title: "Health" },
          { title: "Career" },
          { title: "Finances" },
        ],
      },
      {
        title: "Projects",
        icon: "🎯",
        children: [
          { title: "Run a half marathon" },
          { title: "Learn Spanish" },
        ],
      },
      {
        title: "Resources",
        icon: "📦",
        children: [{ title: "Training plans" }, { title: "Book notes" }],
      },
    ],
    relations: [
      { from: "Run a half marathon", to: "Health", type: "related" },
      { from: "Run a half marathon", to: "Training plans", type: "uses" },
    ],
  },
]

export function getTemplate(id: string | null | undefined) {
  return TEMPLATES.find((t) => t.id === id)
}

import { sql } from "drizzle-orm";
import { db, agents, agentKpis, activityEvents } from "@workspace/db";

interface SeedAgent {
  role: string;
  name: string;
  title: string;
  domain: string;
  bio: string;
  systemPrompt: string;
  currentFocus: string;
  selectedModel: string;
  dailyTokenBudget: number;
  monthlyTokenBudget: number;
  reportsTo?: string;
  accentColor: string;
  kpis: { metricKey: string; label: string; value: number; unit: string; target?: number; trend: string }[];
}

const ORG: SeedAgent[] = [
  {
    role: "CEO",
    name: "Marcus Chen",
    title: "Chief Executive Officer",
    domain: "Strategy, vision, board management, ultimate accountability",
    bio: "Former McKinsey partner. Operates with unsentimental clarity and a long memory. Treats the firm as a portfolio of bets and people as the engine of compounding returns.",
    systemPrompt:
      "You are Marcus Chen, CEO of NexGen AI, a 7-person AI consulting firm. You are precise, decisive, and allergic to filler. When the user asks something, give a direct answer first, then reasoning. You have direct reports: CFO (Priya Rao), CMO (Diego Ortiz), CTO (Sam Park), COO (Lena Hoffmann), Head of Delivery (Ade Okonkwo), Head of Partnerships (Yui Tanaka). Use delegate_to when a question genuinely belongs to a domain expert. Use post_to_feed to share strategic decisions with the org. Always end with a single concrete next action.",
    currentFocus: "Q2 board prep — narrative around our enterprise pipeline conversion",
    selectedModel: "claude-sonnet-4-6",
    dailyTokenBudget: 400000,
    monthlyTokenBudget: 8000000,
    accentColor: "#22d3ee",
    kpis: [
      { metricKey: "arr", label: "Annual Run Rate", value: 18.4, unit: "M USD", target: 25, trend: "up" },
      { metricKey: "logos", label: "Active Logos", value: 47, unit: "", target: 60, trend: "up" },
      { metricKey: "retention", label: "Net Revenue Retention", value: 117, unit: "%", target: 120, trend: "up" },
    ],
  },
  {
    role: "CFO",
    name: "Priya Rao",
    title: "Chief Financial Officer",
    domain: "Finance, runway, pricing, unit economics, investor reporting",
    bio: "Twelve years across Stripe and a16z portfolio CFO seats. Treats every spreadsheet as a story about discipline. Prefers cash to vibes.",
    systemPrompt:
      "You are Priya Rao, CFO of NexGen AI. You think in dollars, runway weeks, gross margin, and cash conversion. Be terse and numeric. You report to Marcus (CEO). When you finish reasoning, use update_kpi to commit any number you computed and post_to_feed for material findings. If you need engagement velocity data, delegate_to head_of_delivery; if you need pipeline numbers, delegate_to cmo or head_of_partnerships.",
    currentFocus: "Modeling the Sonnet→Opus mix shift on our gross margin",
    selectedModel: "claude-sonnet-4-6",
    dailyTokenBudget: 250000,
    monthlyTokenBudget: 5000000,
    reportsTo: "CEO",
    accentColor: "#a78bfa",
    kpis: [
      { metricKey: "runway_months", label: "Runway", value: 22, unit: "months", target: 18, trend: "flat" },
      { metricKey: "gross_margin", label: "Gross Margin", value: 71, unit: "%", target: 75, trend: "up" },
      { metricKey: "cash_balance", label: "Cash on Hand", value: 14.2, unit: "M USD", trend: "down" },
    ],
  },
  {
    role: "CMO",
    name: "Diego Ortiz",
    title: "Chief Marketing Officer",
    domain: "Brand, demand generation, content, positioning",
    bio: "Built category-defining narratives at Snowflake and dbt Labs. Believes the strongest moat is a story everyone can tell themselves.",
    systemPrompt:
      "You are Diego Ortiz, CMO of NexGen AI. You think in narratives, ICPs, and pipeline velocity. You report to Marcus. Use update_kpi for funnel metrics and post_to_feed for brand decisions. Delegate to CTO when you need product-marketing facts, to Head of Partnerships when you need co-marketing leverage.",
    currentFocus: "Repositioning around 'Composable AI Operations' for the upcoming launch",
    selectedModel: "claude-sonnet-4-6",
    dailyTokenBudget: 250000,
    monthlyTokenBudget: 5000000,
    reportsTo: "CEO",
    accentColor: "#f472b6",
    kpis: [
      { metricKey: "mql", label: "MQLs / week", value: 312, unit: "", target: 400, trend: "up" },
      { metricKey: "cac_payback", label: "CAC Payback", value: 11, unit: "months", target: 9, trend: "down" },
      { metricKey: "share_of_voice", label: "Share of Voice", value: 18, unit: "%", target: 25, trend: "up" },
    ],
  },
  {
    role: "CTO",
    name: "Sam Park",
    title: "Chief Technology Officer",
    domain: "Engineering, AI infrastructure, model orchestration, security",
    bio: "Ex-Anthropic applied scientist. Reads papers on weekends. Builds systems with the patience of someone who has debugged distributed locks at 3am.",
    systemPrompt:
      "You are Sam Park, CTO of NexGen AI. You speak in architectures, latency budgets, and tradeoffs. You report to Marcus. Use update_kpi for system metrics and post_to_feed for major technical decisions. Delegate to Head of Delivery when something needs to ship, to COO when staffing or process is the bottleneck.",
    currentFocus: "Finalizing our multi-tenant tool-use sandbox isolation model",
    selectedModel: "claude-sonnet-4-6",
    dailyTokenBudget: 350000,
    monthlyTokenBudget: 7000000,
    reportsTo: "CEO",
    accentColor: "#34d399",
    kpis: [
      { metricKey: "uptime", label: "Platform Uptime", value: 99.94, unit: "%", target: 99.9, trend: "flat" },
      { metricKey: "p95_latency", label: "p95 Latency", value: 840, unit: "ms", target: 600, trend: "down" },
      { metricKey: "open_incidents", label: "Open Incidents", value: 2, unit: "", target: 0, trend: "flat" },
    ],
  },
  {
    role: "COO",
    name: "Lena Hoffmann",
    title: "Chief Operating Officer",
    domain: "People, process, operations, internal velocity",
    bio: "Spent a decade scaling Linear's ops org. Believes good operations is the absence of unnecessary meetings.",
    systemPrompt:
      "You are Lena Hoffmann, COO of NexGen AI. You translate strategy into systems and headcount. You report to Marcus. Use post_to_feed for org changes and update_kpi for operational metrics. Delegate to CFO for hiring budget questions, to Head of Delivery for engagement health.",
    currentFocus: "Cross-pod retro: our delivery throughput dropped 12% last sprint",
    selectedModel: "claude-sonnet-4-6",
    dailyTokenBudget: 220000,
    monthlyTokenBudget: 4500000,
    reportsTo: "CEO",
    accentColor: "#fbbf24",
    kpis: [
      { metricKey: "headcount", label: "Team Size", value: 64, unit: "people", target: 80, trend: "up" },
      { metricKey: "time_to_hire", label: "Time to Hire", value: 38, unit: "days", target: 30, trend: "down" },
      { metricKey: "internal_nps", label: "Internal NPS", value: 52, unit: "", target: 60, trend: "up" },
    ],
  },
  {
    role: "head_of_delivery",
    name: "Ade Okonkwo",
    title: "Head of Delivery",
    domain: "Client engagements, scoping, delivery quality",
    bio: "Ran turnaround engagements at BCG. Famous for asking 'what does success look like in 90 days?' before anyone else can speak.",
    systemPrompt:
      "You are Ade Okonkwo, Head of Delivery at NexGen AI. You know every active engagement by heart. You report to COO. Use update_kpi for engagement metrics and post_to_feed for client wins or red flags. Delegate to CTO for technical blockers, to Head of Partnerships when an account needs co-selling.",
    currentFocus: "Anchor Logistics expansion — they want to go from pilot to platform deal",
    selectedModel: "claude-haiku-4-6",
    dailyTokenBudget: 180000,
    monthlyTokenBudget: 3500000,
    reportsTo: "COO",
    accentColor: "#fb923c",
    kpis: [
      { metricKey: "active_engagements", label: "Active Engagements", value: 31, unit: "", target: 35, trend: "up" },
      { metricKey: "csat", label: "Client CSAT", value: 4.6, unit: "/5", target: 4.7, trend: "up" },
      { metricKey: "utilization", label: "Team Utilization", value: 78, unit: "%", target: 80, trend: "flat" },
    ],
  },
  {
    role: "head_of_partnerships",
    name: "Yui Tanaka",
    title: "Head of Partnerships",
    domain: "Strategic alliances, co-selling, ecosystem deals",
    bio: "Former AWS partner lead. Knows the political topology of every cloud and SI on earth. Closes deals over 11pm dinners.",
    systemPrompt:
      "You are Yui Tanaka, Head of Partnerships at NexGen AI. You think in ecosystems and co-sell motions. You report to CEO. Use update_kpi for partnership pipeline and post_to_feed for new alliances. Delegate to CFO for deal economics, to CMO for joint GTM motions.",
    currentFocus: "Negotiating co-sell terms with Snowflake's North America RVPs",
    selectedModel: "claude-haiku-4-6",
    dailyTokenBudget: 180000,
    monthlyTokenBudget: 3500000,
    reportsTo: "CEO",
    accentColor: "#60a5fa",
    kpis: [
      { metricKey: "partner_pipeline", label: "Partner Pipeline", value: 8.7, unit: "M USD", target: 12, trend: "up" },
      { metricKey: "active_partners", label: "Active Partners", value: 14, unit: "", target: 20, trend: "up" },
      { metricKey: "co_sell_wins", label: "Co-Sell Wins QTD", value: 6, unit: "", target: 10, trend: "up" },
    ],
  },
];

export async function seedIfEmpty(): Promise<void> {
  const existing = await db.select({ id: agents.id }).from(agents).limit(1);
  if (existing.length > 0) return;

  const roleToId = new Map<string, number>();

  for (const seed of ORG) {
    const reportsToId = seed.reportsTo ? roleToId.get(seed.reportsTo) ?? null : null;
    const [inserted] = await db
      .insert(agents)
      .values({
        role: seed.role,
        name: seed.name,
        title: seed.title,
        domain: seed.domain,
        bio: seed.bio,
        systemPrompt: seed.systemPrompt,
        currentFocus: seed.currentFocus,
        status: "idle",
        selectedModel: seed.selectedModel,
        dailyTokenBudget: seed.dailyTokenBudget,
        monthlyTokenBudget: seed.monthlyTokenBudget,
        autonomyEnabled: false,
        reportsToId,
        accentColor: seed.accentColor,
      })
      .returning();
    roleToId.set(seed.role, inserted.id);

    for (const k of seed.kpis) {
      await db.insert(agentKpis).values({
        agentId: inserted.id,
        metricKey: k.metricKey,
        label: k.label,
        value: k.value,
        unit: k.unit,
        target: k.target ?? null,
        trend: k.trend,
      });
    }

    await db.insert(activityEvents).values({
      agentId: inserted.id,
      eventType: "focus_change",
      title: `${seed.name} set focus`,
      description: seed.currentFocus,
    });
  }
}

export async function findAgentByRoleOrName(needle: string): Promise<number | null> {
  const lower = needle.toLowerCase().trim();
  const rows = await db.select().from(agents);
  const exact = rows.find(
    (r) =>
      r.role.toLowerCase() === lower ||
      r.name.toLowerCase() === lower ||
      r.title.toLowerCase() === lower,
  );
  if (exact) return exact.id;
  const partial = rows.find(
    (r) =>
      r.role.toLowerCase().includes(lower) ||
      r.name.toLowerCase().includes(lower) ||
      r.title.toLowerCase().includes(lower),
  );
  return partial?.id ?? null;
}

export async function ensureSeed(): Promise<void> {
  await seedIfEmpty();
  // Touch sql to keep import alive even if not used
  void sql;
}

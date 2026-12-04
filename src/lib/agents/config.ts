import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";

export const AgentConfig = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  version: z.number().int().positive(),
  enabled: z.boolean().default(true),
  domain: z.string(),
  personality: z.string(),
  topics: z.array(z.string()).min(1),           // matched against source/provider topics
  keywords: z.array(z.string()).default([]),    // matched against titles/summaries
  source_preferences: z.object({
    prefer: z.array(z.string()).default([]),    // provider ids
    avoid: z.array(z.string()).default([]),
    min_tier_for_lead: z.number().int().min(1).max(3).default(2),
  }),
  model: z.object({
    provider: z.string(),                       // id in config/models.yaml
    name: z.string(),
    temperature: z.number().min(0).max(2).default(0.4),
    max_tokens: z.number().int().positive().default(4000),
    top_p: z.number().optional(),
    fallback: z.object({ provider: z.string(), name: z.string() }).optional(),
  }),
  prompts: z.object({
    system: z.string(),                          // relative to repo root
    editorial_policy: z.string(),
    writing_guidelines: z.string(),
  }),
  output: z.object({
    language: z.string().default("ru"),
    perspective_words: z.tuple([z.number(), z.number()]).default([60, 120]),
    article_words: z.tuple([z.number(), z.number()]).default([500, 1000]),
    write_article_when_score_at_least: z.number().default(0.55),
  }),
  research_workflow: z.array(z.string()).min(1),
  quality: z.object({
    banned_phrases: z.array(z.string()).default([]),
    min_citations_article: z.number().int().default(2),
    min_citations_perspective: z.number().int().default(1),
  }),
  schedule: z.enum(["daily", "weekdays", "manual"]).default("daily"),
  /** Section label on the site (Russian). */
  kicker: z.string().default(""),
  /**
   * Which of this editor's articles become channel posts.
   * always — every article; tech_only — only articles about technology's impact (owner reads the rest);
   * never — reading only.
   */
  publishing: z.object({
    mode: z.enum(["always", "tech_only", "never"]).default("always"),
    channels: z.array(z.enum(["linkedin", "telegram", "x"])).default(["linkedin", "telegram", "x"]),
    /** Extra instructions for this editor's posts (e.g. structure of a model-release post). */
    brief: z.string().default(""),
  }).default({ mode: "always", channels: ["linkedin", "telegram", "x"], brief: "" }),
  research: z.object({
    /** Attach community reactions (sources tagged `community`) that mention the same model/product. */
    attach_community: z.boolean().default(false),
    max_community_items: z.number().int().min(0).max(8).default(4),
  }).default({ attach_community: false, max_community_items: 4 }),
});
export type AgentConfig = z.infer<typeof AgentConfig>;

const AGENTS_DIR = path.join(process.cwd(), "agents");

export type LoadedAgent = { config: AgentConfig; systemPrompt: string; editorialPolicy: string; writingGuidelines: string; contentHash: string; edited: boolean };

/** Fields the owner may change on the site (/agents). Everything else stays in the repository files. */
export const EditablePatch = z.object({
  enabled: z.boolean().optional(),
  domain: z.string().min(3).max(400).optional(),
  personality: z.string().min(3).max(600).optional(),
  kicker: z.string().max(60).optional(),
  topics: z.array(z.string()).min(1).optional(),
  keywords: z.array(z.string()).optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  banned_phrases: z.array(z.string()).optional(),
  publishing: z.object({ mode: z.enum(["always", "tech_only", "never"]), channels: z.array(z.enum(["linkedin", "telegram", "x"])), brief: z.string().max(4000) }).partial().optional(),
});
export type EditablePatch = z.infer<typeof EditablePatch>;
export type AgentOverride = { patch: EditablePatch; systemPrompt: string | null; updatedAt: Date };

// Site edits are stored in the database (agent_overrides) and cached here; entry points call refreshAgentOverrides().
let overrides = new Map<string, AgentOverride>();
export async function refreshAgentOverrides() {
  try {
    const { db, schema } = await import("@/db/client");
    const rows = await db.select().from(schema.agentOverrides);
    overrides = new Map(rows.map((r) => [r.agentId, { patch: EditablePatch.parse(r.patch ?? {}), systemPrompt: r.systemPrompt, updatedAt: r.updatedAt }]));
  } catch {
    // No database (tests, manual CLI without DB) or table not migrated yet: files only.
  }
  return overrides;
}
export const getOverride = (id: string) => overrides.get(id);
/** Test hook. */
export const setOverridesForTest = (m: Map<string, AgentOverride>) => { overrides = m; };

export function applyPatch(base: AgentConfig, p: EditablePatch): AgentConfig {
  return AgentConfig.parse({
    ...base,
    ...(p.enabled !== undefined && { enabled: p.enabled }),
    ...(p.domain && { domain: p.domain }),
    ...(p.personality && { personality: p.personality }),
    ...(p.kicker !== undefined && { kicker: p.kicker }),
    ...(p.topics && { topics: p.topics }),
    ...(p.keywords && { keywords: p.keywords }),
    model: { ...base.model, ...(p.temperature !== undefined && { temperature: p.temperature }) },
    quality: { ...base.quality, ...(p.banned_phrases && { banned_phrases: p.banned_phrases }) },
    publishing: { ...base.publishing, ...(p.publishing ?? {}) },
  });
}

/** `{{name}}`, `{{domain}}`, `{{personality}}` in system.md follow the (possibly edited) config. */
export const renderPrompt = (t: string, c: AgentConfig) =>
  t.replaceAll("{{name}}", c.name).replaceAll("{{domain}}", c.domain).replaceAll("{{personality}}", c.personality);

export function loadFileAgent(id: string): { config: AgentConfig; systemPrompt: string } {
  const file = path.join(AGENTS_DIR, id, "agent.yaml");
  const config = AgentConfig.parse(YAML.parse(readFileSync(file, "utf8")));
  return { config, systemPrompt: readFileSync(path.join(process.cwd(), config.prompts.system), "utf8") };
}

export function loadAgent(id: string): LoadedAgent {
  const file = loadFileAgent(id);
  const ov = overrides.get(id);
  const config = ov ? applyPatch(file.config, ov.patch) : file.config;
  const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
  const systemPrompt = renderPrompt(ov?.systemPrompt ?? file.systemPrompt, config);
  const editorialPolicy = read(config.prompts.editorial_policy);
  const writingGuidelines = read(config.prompts.writing_guidelines);
  const contentHash = createHash("sha256").update(JSON.stringify(config) + systemPrompt + editorialPolicy + writingGuidelines).digest("hex").slice(0, 16);
  return { config, systemPrompt, editorialPolicy, writingGuidelines, contentHash, edited: !!ov };
}

export function listAgentIds(): string[] {
  return readdirSync(AGENTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "shared" && existsSync(path.join(AGENTS_DIR, d.name, "agent.yaml")))
    .map((d) => d.name).sort();
}

export const loadAllAgents = () => listAgentIds().map(loadAgent);

/** Display order: technology first (what the owner publishes), then the reading-only desks. */
export const AGENT_ORDER = ["orbix", "glitch", "meridian", "lexicon", "apex", "gaya", "archive"];
export const orderAgents = (ids: string[]) =>
  [...ids].sort((a, b) => (AGENT_ORDER.indexOf(a) + 1 || 99) - (AGENT_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));

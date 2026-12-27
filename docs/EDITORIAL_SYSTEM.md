# Editorial system — N4U[42]

Seven independent editors. Each lives in `agents/<id>/` with `agent.yaml` (validated by `AgentConfig` in `src/lib/agents/config.ts`) and `system.md`; all share `agents/shared/editorial.md`, `writing.md` and the output contract `output.md`.

| Agent | Domain | Personality | Posts |
|---|---|---|---|
| ORBIX | Technology, AI, software, infrastructure; model releases: maker's claim → community verdict → showcases → confirmed or not | rigorous, curious, precise, independent | always |
| GLITCH | Curious and costly AI incidents, with truth status (подтверждено / со слов автора / спорно) | dry, amused, precise | always (short) |
| APEX | Geopolitics, power, regulation | strategic, measured, attentive to interests | tech_only |
| MERIDIAN | Economics, monetary policy, economic effects of AI; no investing | evidence-driven, sceptical of narratives | tech_only |
| LEXICON | Science and methods | precise, careful about uncertainty | tech_only |
| ARCHIVE | History, culture, philosophy | reflective, pattern-seeking | tech_only |
| GAYA | Climate, energy, ecology | systems-oriented, long-horizon | tech_only |

Each config sets: topics/keywords (routing), source preferences, provider/model/temperature/max tokens, output language and lengths, article threshold, research workflow, banned phrases, citation minimums, schedule.

## Run flow
1. **Pack:** top routed stories ranked by score + domain fit; up to 5 sources each, numbered `[n]` with publisher, tier, publication date, URL, text, verification status and notes. For the first `articles.max_per_story` sources of each story the page itself is read (`src/lib/sources/article.ts`: robots.txt respected, paywalled and unreadable pages skipped) and stored in `source_items.raw.article`; otherwise the editor gets the feed excerpt, marked `Excerpt only`. The post fact-checker reads the same stored text.
2. **Generate** via the configured provider (or manual mode).
3. **QA gate** (`validateOutput`): schema; every citation number exists in the pack; story IDs exist in the pack; citation minimums; length bounds; banned phrases. Errors → one repair round with the findings → else run fails. Warnings are stored.
4. **Persist:** perspective, optional article (paragraphs keep citation refs, renumbered densely), facts as `claims` with source IDs and corroboration status.

## Standards (enforced by prompt + gate)
Facts only from the pack · cite every factual sentence · ≤15-word quotes · event date ≠ publication date · facts vs interpretation separated · conflicts and single-sourcing disclosed · no hype vocabulary · Pyramid Principle / «Пиши, сокращай».

## Publishing rule (owner, 04.12.2026)
Technology and its impact go to posts; geopolitics, climate, culture etc. are for reading. `publishing.mode` per agent: `always` (ORBIX, GLITCH), `tech_only` (posts only when the story's topics include ai/technology/software/infrastructure/incidents or the text has ≥2 technology terms — `isTechRelated` in `src/lib/aimos/adapt.ts`), `never`. `publishing.channels` limits channels; `publishing.brief` adds the editor's own post format to the channel prompt.

## Community reception
`research.attach_community` (ORBIX, GLITCH): for each routed story the pack also gets up to N items from sources tagged `community` (Hacker News 150+, Simon Willison, Zvi, Interconnects) that name the same versioned model (`productNames` / `mentionsAny` in `run.ts`). They are marked `· community` in the pack.

## Changing an agent
On the site: /agents («Редакторы») — enabled, rubric, domain, personality, topics, keywords, temperature, publishing mode/channels/brief, full instruction, banned phrases. Stored in `agent_overrides` (only fields that differ from the files), merged over `agents/<id>/`; `{{domain}}`/`{{personality}}` in system.md follow the edited values. «Вернуть как в репозитории» deletes the override.
In the repository: edit its YAML or prompt → next run records a new config version. Switch model or provider per agent in `model:`; providers are defined in `config/models.yaml`.

## First edition (2026-11-15)
Produced in manual mode: sources retrieved with web tools (recorded as `retrieval_method = manual_webfetch`), each editor's output written against its exact generated prompt and passed through the same QA gate. Three articles came in slightly under the 450-word target (stored warnings).

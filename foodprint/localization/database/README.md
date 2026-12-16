# Database language bundles

This translation inventory covers generic ingredients, recipe/food-guide
records, ingredient descriptions and parent groups. It is separate from interface messages.
Names and search aliases retain their existing canonical IDs; translations must
never supply, remove or infer a scanned product's ingredients. Manufacturer label
text, registered brand names and source links remain available in their original
form. The 60,000 saved packaged products are excluded from machine translation.
Branded/menu entries in the food guide also retain published names. A local
product name is used only when supplied by its published source record. Generic
native-language search concepts can find the original product records without
renaming them. All input to the build-time translator is public reference data. It never
imports diary storage, photographs, notes or custom ingredients.

From `foodprint`:

1. `node --import tsx scripts/database-inventory.mts`
2. Prepare missing whole food names in `direct-translations.json`. This is static
   public terminology authored directly; no account or translation API is required.
3. `node scripts/seed-database-translations.mjs` (published names, reviewed dictionary
   names, direct terms and unambiguous whole-phrase spelling reuse)
4. `node scripts/build-database-localization.mjs`
5. `npm run check:database`
6. `node --import tsx scripts/audit-database-search.mts`

The importer saves each completed batch, obeys rate-limit responses with a shared
persisted cooldown and resumes from `cache/`. `--locales=fr,ar` and
`--stages=ingredient,ingredient-alias,group,description,meal,meal-alias` allow focused work.
Do not run two importers concurrently against the same cache. Seed before
starting an importer, never while one is writing the cache.

The active workflow uses published sources and directly prepared terminology.
The rate-limited public importer and optional hosted importer are not running.
Do not restart account/key setup as a prerequisite for this workflow.

`collect-wiktionary-food-candidates.mjs` streams the public English Wiktionary
dictionary extracted by Wiktextract/Kaikki, retaining only complete catalogue
headwords with translations. The raw dictionary is not saved or shipped. It
does **not** import candidates into Bellywise. Review complete translation senses
against the food's catalogue context in `wiktionary-review.json` first. The
review pins both the original stream hash and retained candidate-file hash.
`prepare-wiktionary-food-names.mjs` then exports approved terms only, preserving
word-level source/history links and CC-BY-SA-4.0 attribution. A changed snapshot
requires a new review. Whole Mandarin names are normalised into simplified and
traditional script at build time using pinned `opencc-js` 1.4.2. Slash-separated
forms are accepted only when they are equivalent after script conversion; other
alternatives, regional qualifiers and Cantonese entries are excluded. Explicit
review blocks prevent different-food aliases such as star anise for aniseed or
potato starch for cornstarch. This is orthographic conversion of an existing
whole name, not English-to-Chinese translation or ingredient extraction.

The French-edition supplement uses `collect-french-wiktionary-food-candidates.mjs`,
`fr-wiktionary-review.json` and `prepare-french-wiktionary-food-names.mjs`.
Both snapshot hashes are pinned. Each approval identifies a specific French
sense and complete English equivalents within that sense. Only exact canonical
English food names may supply primary labels; alias anchors supply search terms
without renaming subtypes. The exported `fr-wiktionary-food-names.json` includes
CC-BY-SA-4.0 attribution and entry/history links, with no quotations or definitions.

No dictionary substring matching or sense-free word translation is used.

Published native ingredient-background paragraphs are separately selected in
`published-description-review.json`, using a pinned ingredient-taxonomy snapshot
and a SHA-256 of each reviewed paragraph. `prepare-published-descriptions.mjs`
requires both the complete ingredient name and its unchanged English source
description to match. These are native paragraphs supplied by Open Food Facts,
which may be phrased differently from the English reference; they are not
machine-generated summaries. They retain ODbL attribution in
`published-descriptions.json`. Wrong food/subtype definitions, source UI artifacts
and unsupported claims are held for correction. The compiler reports their count
as `publishedDescriptions`. They supply background text only and cannot change
ingredients, exposure groups, correlations or saved diary records.
Fruit, plant, colour, company and figurative senses stay distinct. Narrower
qualified translations and obsolete/nonstandard/slang entries are excluded.
The supplemental `wiktionary-food-names.json` is separately licensed
CC-BY-SA-4.0, and remains available as a transparent public source dataset.

`node scripts/seed-cnf-food-names.mjs` exports published French names from
Health Canada's Canadian Nutrient File 2026, under the Open Government Licence –
Canada. Only unique, complete English descriptions matching a generic catalogue
source are accepted (case/whitespace differences only). No substring matching,
USDA-code inference, nutritional values or recipe mappings are imported. The
source CSV is pinned by SHA-256; changed bytes require inspection. Food codes,
source descriptions and attribution accompany `cnf-food-names.json`.

`node scripts/seed-wikidata-ingredient-names.mjs` can refresh supplementary CC0
native names before step 2. It follows only ingredient entity links in the pinned
OFF taxonomy (plus explicitly reviewed ingredient article links), requires an exact English ingredient-name match on both sources,
and records each accepted entity and revision. Conflicting entities are rejected.
Existing OFF native names take priority. This supplies names only, never product
names, ingredient mappings or health claims. The resulting public data file is
`wikidata-ingredient-names.json`; cached API responses are not shipped.

Published meal/category names also come from the food-category taxonomy at the
same pinned OFF revision. Only whole canonical English meal names are matched;
branded/menu records marked `published-name` are excluded. These names change
display and search vocabulary, never the underlying recipe ingredient mappings.

Pinned taxonomy names take priority over machine translations. Reviewed labels
and aliases in `overrides.json` take priority over both. Ambiguous translations
produce separate choices; they never merge unrelated substances. English
qualifiers are included only when needed to distinguish otherwise identical
translated choices. Normal spelling variants, accents and keyboard diacritics
are searchable. Whole phrases and free-from claims retain their context.

If published/cache names confuse different foods, a reviewed row override can
set `replaceAliases: true` with the exact `sourceAliases` list being reviewed.
The builder rejects a changed source-alias scope rather than silently extending
that review to a new meaning. Incorrect older synonyms are removed from that
row's lookup index. Use `preferAliases: false` when native words may be ambiguous;
an explicit preferred alias is reserved for reviewed local false friends, such
as Turkish `pasta` (cake) versus English `pasta` (noodles).

The generated files in `src/i18n/database/` contain Base64-encoded gzip UTF-8 JSON
(`labels`, `aliases`, `preferredAliases`). They are machine-readable public
reference data, not encrypted user data. Only the selected language is unpacked.
`databaseCodec.ts` and `build-database-localization.mjs` document the format.
Ingredient descriptions and parent-group names are translated reference text,
not additional ingredient exposures. Regional locales sharing a language use the same food-name bundle; the interface,
formats and shopping country remain independently configured.

`coverage.json` records coverage and output hashes. A normal build refuses to
write incomplete bundles. `--allow-partial` exists for local implementation work
only. CI's `check:database` must pass before any release; an interface/screenshot
coverage check is not proof of database coverage. Machine-generated text still
requires linguistic review, including food-specific meanings and local terms.

## Reviewed qualified food descriptions

`qualified-foods.json` contains directly prepared native food names and complete
qualifier fields for generic catalogue descriptions. `database-qualified-foods.mjs`
renders a known whole food followed by its native descriptors, separated by dots.
It does not construct sentences by translating individual words.

Each food family has an explicit list of allowed complete fields. Unknown fields,
missing native terms and damaged parentheses reject the entire rendering. Reviewed
compound fields have explicit term lists; fractional fat-trimming measurements
and named quality grades are retained. A known original source phrase may reuse
the complete translated label for its associated search alias. All base foods
must have a native label; there is no English fallback counted as translated.

This applies only to generic meal-reference display names. It never parses OCR,
manufacturer ingredient lists, products or diary text, and never adds ingredient
exposures or changes saved food IDs. Distinct cuts, free-from claims and
preparation details remain attached to their original records. Coverage reports
count these renderings separately as `qualifiedDescriptions`.

## Dormant hosted translation experiment

The user chose the public-source/direct-translation route. The hosted experiment
below is unused and is **not** a prerequisite for completing or using Bellywise.
Do not start its account/key setup as a response to incomplete coverage.

The public translator can be rate-limited. A separate build-time OpenAI provider
is prepared for controlled quality tests and imports. It is not used by the iOS
app. Preparing or dry-running it makes no API requests; `--execute` is required.

Set `OPENAI_API_KEY` privately in the build shell, or use `--api-key-file` with a
private file outside the checkout. Never use an `EXPO_PUBLIC_` variable for a key.
Do not run two importers against the same catalogue caches.

```sh
node scripts/translate-database.mjs --provider=openai --dry-run
node scripts/translate-database.mjs --provider=openai --execute --probe --max-cost-usd=1 --locales=fr,ar,gu,zh-Hans,te
```

The dry run makes no network requests. A probe saves `hosted-quality-probe.json`
for review without replacing catalogue caches. Validate food identities and
free-from wording before a bulk import. Run the probe for every intended target
language, then record an approval in `hosted-quality-approval.json` containing
`model`, `approved: true`, the final probe's `reviewHash`, and `reviewedAt` (ISO
timestamp). The hash prevents approval being reused for altered results. This is
a content-quality review, not a request for the app owner's separate permission.
Never approve a probe with incorrect food identities. A bulk import omits `--probe` and requires
an explicit `--max-cost-usd` limit. It resumes from the same verified caches.

The provider uses Structured Outputs with stable item IDs and `store: false`.
Only public reference text is supplied; product/brand-name exclusions remain in
force. The selected model is `gpt-6.1-terra`, with reasoning disabled. Published
standard prices were checked on 2026-11-30; check them again before running.
The local usage ledger retains outstanding reservations across crashes and
network failures, and serialises reservations from parallel requests. Its
conservative standard-rate accounting bounds this importer, not unrelated usage
in the API account, taxes, or future provider price changes. API credentials and
the ignored usage ledger must never be shipped with the app.

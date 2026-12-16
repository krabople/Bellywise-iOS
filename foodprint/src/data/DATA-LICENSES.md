# Data sources and licences

Contains information from [Open Food Facts contributors](https://world.openfoodfacts.org/), available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

The following adapted databases are distributed under ODbL 1.0. Complete, unrestricted machine-readable copies are available free of charge:

- [Ingredient taxonomy JSON](https://raw.githubusercontent.com/krabople/Bellywise-iOS/main/foodprint/src/data/openFoodFactsIngredients.json).
- [Multilingual ingredient names and aliases JSON](https://raw.githubusercontent.com/krabople/Bellywise-iOS/main/foodprint/src/data/internationalIngredients.json), adapted from the same pinned Open Food Facts revision. Translated names retain Bellywise's existing canonical ingredient IDs; ambiguous names are not used to merge substances. Supplemental translations of curated names are included in the same ODbL database.
- [Brand taxonomy JSON](https://raw.githubusercontent.com/krabople/Bellywise-iOS/main/foodprint/src/data/openFoodFactsBrands.json).
- [Food guide with ingredient mappings JSON](https://raw.githubusercontent.com/krabople/Bellywise-iOS/main/foodprint/src/data/extendedFoodGuide.json). The USDA source descriptions are public domain / CC0; the adapted ingredient-mapping database uses Open Food Facts taxonomy and Bellywise curated entries and is distributed under ODbL 1.0.

Raw USDA data in `usdaFoodDescriptions.json`, `brandCatalog.json` and `brandedProducts.json` are public domain / CC0. Attribution: U.S. Department of Agriculture, Agricultural Research Service, Beltsville Human Nutrition Research Center. FoodData Central. [Internet]. [cited 7 October 2026]. Available from [FoodData Central](https://fdc.nal.usda.gov/).

Database licences cover these data, separately from application software and privately stored user diary entries. Recipe mappings are estimates, not manufacturer-confirmed product recipes. Online Open Food Facts product results retain their source link and attribution in the app.

The [per-language database bundles](../i18n/database/) are adapted reference data
under ODbL 1.0, including pinned Open Food Facts names and supplemental machine
translations of public food names. Their gzip/Base64 JSON format and reproducible
generation steps are documented in [the database localisation README](../../localization/database/README.md).
They contain no private diary records. Commercial product names are not machine
translated. Local product names are used only when provided by published product
records; manufacturer ingredient lists remain unchanged. Generic food-query
aliases can help locate the original product records in another language.

Supplementary ingredient names in `localization/database/wikidata-ingredient-names.json`
come from [Wikidata](https://www.wikidata.org/) under CC0 1.0. Entity IDs and
revisions accompany the labels; only ingredient entities linked by the pinned OFF
taxonomy (or explicitly reviewed ingredient article links) and matching the English ingredient name are accepted. These labels
supplement the ODbL bundles without altering product names or health information.

Published generic meal names additionally use the food-category taxonomy from
the same pinned Open Food Facts revision, under ODbL 1.0. Whole canonical English
meal names are matched; branded/menu entries retain published product names.

The public [data sources and licences notice](https://krabople.github.io/Bellywise-iOS/data-sources.html) is linked from My space and the privacy sheet. No copied restaurant menu snapshots or direct restaurant ingredient APIs are distributed in this release. Restaurant aliases identify brands for optional Open Food Facts searches; they do not claim a complete menu or affiliation.

Reviewed dictionary terminology is separately licensed under
[CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), attributed to
Wiktionary contributors. The complete selected terms, English sense references,
entry URLs and contributor-history links are provided in
[`wiktionary-food-names.json`](../../localization/database/wiktionary-food-names.json).
It is extracted from the English Wiktionary data published by
[Kaikki/Wiktextract](https://kaikki.org/dictionary/English/index.html), filtered to
explicitly reviewed whole food senses and catalogue matches. Definitions,
quotations and branded-product names are not included. Original source and
filtered-file hashes identify the reviewed snapshot. These dictionary-derived
terms retain their CC-BY-SA licence when included in the per-language collections;
they are not relicensed as ODbL. The other independent data sources retain the
licences described above.

The additional selected French-edition terminology in
[`fr-wiktionary-food-names.json`](../../localization/database/fr-wiktionary-food-names.json)
is also attributed to Wiktionary contributors under CC-BY-SA 4.0. It comes from
[French Wiktionary through Kaikki/Wiktextract](https://kaikki.org/frwiktionary/).
Its source hashes, French sense references, entry and contributor-history links
are retained. Complete English equivalents from the same reviewed French sense
anchor each catalogue match; aliases cannot rename a more specific food. No
definitions, quotations or manufacturer product names are included.

Additional individually reviewed food names from the
[Spanish](https://kaikki.org/eswiktionary/) and
[German](https://kaikki.org/dewiktionary/) editions are attributed to Wiktionary
contributors under CC-BY-SA 4.0. Their source hashes, selected senses, complete
English anchors, entry links and contributor-history links are retained in
[`native-dictionary-root-review-batch-1.json`](../../localization/database/native-dictionary-root-review-batch-1.json).
These selected names also retain CC-BY-SA 4.0 within the language collections.
Definitions, quotations and product names are excluded.

Reviewed native background paragraphs in
[`published-descriptions.json`](../../localization/database/published-descriptions.json)
come from the Open Food Facts ingredient taxonomy under ODbL 1.0, as described
above. The source snapshot and individual review hashes preserve their provenance.

Whole-name Chinese script conversion uses
[opencc-js 1.4.2](https://github.com/nk2028/opencc-js) at build time only. Its code
and dictionary data are licensed under MIT and Apache 2.0. Original Wiktionary
name attribution and CC-BY-SA 4.0 remain attached to the selected terminology;
no OpenCC code is loaded by the app.

Contains information licensed under the Open Government Licence – Canada.
Published bilingual food descriptions in
[`cnf-food-names.json`](../../localization/database/cnf-food-names.json) are from
Health Canada's [Canadian Nutrient File 2026](https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109),
under the [Open Government Licence – Canada 2.0](https://open.canada.ca/en/open-government-licence-canada).
Only complete English descriptions exactly matching generic catalogue records
are used to select their published French names. Source food codes and the source
CSV hash accompany the selected data. No nutritional values or product ingredient
mappings are imported. This use does not imply endorsement by Health Canada.

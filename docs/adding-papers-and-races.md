# Adding Research Papers and Endurance Races

Research papers (`src/_data/papers.json`) and outdoor endurance races (`src/_data/sports.json`) feed both the standalone pages (`/research/`, `/about/`) and the homepage house objects (the oak filing cabinet in the Study, the trail corkboard behind the Mountain Door, and the Places globe).

During `bun run verify` and `bun run build`, `lib/validate-house-data.mjs` checks every entry and reports any missing or mistyped field with the exact entry index/ID and field name.

## Adding a research paper (`src/_data/papers.json`)

Add an entry to `"published"` (upper drawer) or `"working"` (lower drawer):

```json
{
  "id": "survey-context-2027",
  "year": 2027,
  "shortLabel": {
    "en": "Survey Context",
    "zh-CN": "语境民调建模"
  },
  "title": {
    "en": "Context-Aware Survey Imputation Across Longitudinal Panels",
    "zh-CN": "跨纵贯面板的语境感知民调数据插补"
  },
  "authors": {
    "en": ["Yuxin Hou", "Coauthor Name"],
    "zh-CN": ["侯煜欣", "合作者"]
  },
  "journal": {
    "en": "Sociological Methods & Research",
    "zh-CN": "社会学方法与研究"
  },
  "volume": "56(2), 101–134",
  "doi": "10.1177/00000000000000",
  "abstract": {
    "en": "Full English abstract text.",
    "zh-CN": "完整中文摘要。"
  }
}
```

- **Required for both `published` and `working`**: `id` (unique ASCII slug), `title` (`{ "en", "zh-CN" }`), and `authors` (`{ "en": [...], "zh-CN": [...] }`, non-empty arrays).
- **Additional required fields for `published`**: `year` (4-digit integer), `journal` (`{ "en", "zh-CN" }`), and `volume`. `abstract` may be `null` or `{ "en", "zh-CN" }`.
- **Optional `shortLabel` (`{ "en", "zh-CN" }`)**: short label printed on the Manila folder tab inside the open filing drawer (keep to about 1–2 English words / 14 characters, or 4–6 Chinese characters). If omitted, the build derives a whole-word short label automatically without cutting mid-word.
- **Optional links**: `doi`, `abstractURL`, and `readingListUrl`. When a drawer has more than five papers, extra folders automatically appear on the next folder page.

## Adding a race (`src/_data/sports.json`)

Prepend or insert an entry in chronological order (`YYYY-MM`) in `src/_data/sports.json`:

```json
{
  "date": "2027-05",
  "name": {
    "en": "Mt. Siguniang Ridge Trail",
    "zh-CN": "四姑娘山山脊越野赛"
  },
  "distance": {
    "en": "42 km",
    "zh-CN": "42 km"
  },
  "url": "https://example.org/results",
  "placeId": "pin-siguniang",
  "place": {
    "en": "Mt. Siguniang · Sichuan",
    "zh-CN": "四川 · 四姑娘山"
  },
  "lat": 31.11,
  "lon": 102.90
}
```

- **Required fields**: `date` (`YYYY-MM` or `YYYY-MM-DD`), bilingual `name` (`{ "en", "zh-CN" }`), bilingual `distance` (`{ "en", "zh-CN" }`), bilingual `place` (`{ "en", "zh-CN" }`), and numeric coordinates `lat` (`-90..90`) and `lon` (`-180..180`).
- **Places globe synchronization**: `place`, `lat`, and `lon` are mandatory so no race is ever silently missing from the Places globe. Reuse an existing `placeId` (such as `"pin-siguniang"`) when multiple races take place at the same mountain or venue so they share one globe pin; omit `placeId` or assign a new one for a new location.
- **Optional `url`**: official result or course-record URL (or `null` when unavailable). When `sports.json` exceeds nine entries, the corkboard automatically adds a next page of cards.

Run `bun run verify` after editing either file to validate all entries, links, and layouts.

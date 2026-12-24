// Schema & content validator for src/_data/papers.json and src/_data/sports.json (B5 & C7).
// Every validation failure names both the offending entry and the exact field so authoring mistakes
// never fail with cryptic TypeError stack traces or silently omit places on the globe.

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function assertNonEmptyString(val, entryRef, fieldName) {
  if (typeof val !== 'string' || !val.trim()) {
    throw new Error(`${entryRef}: field "${fieldName}" must be a non-empty string.`);
  }
}

function assertBilingualObject(obj, entryRef, fieldName, { allowZhAlias = false } = {}) {
  if (typeof obj === 'string') {
    throw new Error(
      `${entryRef}: field "${fieldName}" must be a bilingual object { "en": "...", "zh-CN": "..." }, not a plain string.`
    );
  }
  if (!isPlainObject(obj)) {
    throw new Error(
      `${entryRef}: field "${fieldName}" is required and must be an object { "en": "...", "zh-CN": "..." }.`
    );
  }
  assertNonEmptyString(obj.en, entryRef, `${fieldName}.en`);
  const zhVal = allowZhAlias ? (obj['zh-CN'] ?? obj.zh) : obj['zh-CN'];
  assertNonEmptyString(zhVal, entryRef, `${fieldName}.zh-CN`);
}

function assertAuthorsField(authors, entryRef) {
  if (!isPlainObject(authors)) {
    throw new Error(
      `${entryRef}: field "authors" is required and must be an object { "en": ["..."], "zh-CN": ["..."] }.`
    );
  }
  for (const key of ['en', 'zh-CN']) {
    const arr = authors[key];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error(`${entryRef}: field "authors.${key}" must be a non-empty array of author names.`);
    }
    arr.forEach((name, idx) => {
      if (typeof name !== 'string' || !name.trim()) {
        throw new Error(`${entryRef}: field "authors.${key}[${idx}]" must be a non-empty string.`);
      }
    });
  }
}

export function shortenFolderEarTitle(rawTitle, lang = 'en') {
  const clean = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const leadClause = clean.split(/[：:—–-]/)[0].trim() || clean;
  if (lang === 'zh') {
    return leadClause.length <= 6 ? leadClause : leadClause.slice(0, 6);
  }
  const stripped = leadClause.replace(/^(?:The|An?)\s+/i, '').trim() || leadClause;
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length === 0) return clean;
  let acc = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${acc} ${words[i]}`;
    if (candidate.length > 14) break;
    acc = candidate;
  }
  const trimmedStop = acc.replace(/(?:\s+(?:on|in|of|to|at|by|for|and|or|the|a|an|with|from))+$/i, '').trim();
  return trimmedStop || words[0];
}

export function resolvePaperEarLabel(paper, builtinMap = {}) {
  if (isPlainObject(paper?.shortLabel)) {
    const zh = paper.shortLabel['zh-CN'] ?? paper.shortLabel.zh;
    return {
      en: String(paper.shortLabel.en || '').trim(),
      zh: String(zh || '').trim(),
    };
  }
  if (paper?.id && builtinMap[paper.id]) {
    return builtinMap[paper.id];
  }
  return {
    en: shortenFolderEarTitle(paper?.title?.en, 'en'),
    zh: shortenFolderEarTitle(paper?.title?.['zh-CN'], 'zh'),
  };
}

export function validatePapersData(rawPapers) {
  if (!isPlainObject(rawPapers)) {
    throw new Error('papers.json: root value must be an object with "published" and "working" arrays.');
  }
  const seenIds = new Set();

  for (const section of ['published', 'working']) {
    const list = rawPapers[section];
    if (!Array.isArray(list)) {
      throw new Error(`papers.json: field "${section}" must be an array.`);
    }
    list.forEach((p, idx) => {
      const idHint = isPlainObject(p) && typeof p.id === 'string' && p.id.trim() ? p.id.trim() : '';
      const titleHint = !idHint && isPlainObject(p)
        ? (typeof p.title === 'string' ? p.title : (p.title?.en || p.title?.['zh-CN'] || ''))
        : '';
      const hint = idHint || titleHint;
      const entryRef = hint ? `papers.${section}[${idx}] ("${hint}")` : `papers.${section}[${idx}]`;

      if (!isPlainObject(p)) {
        throw new Error(`${entryRef}: entry must be an object.`);
      }
      assertNonEmptyString(p.id, entryRef, 'id');
      if (!/^[a-z0-9][a-z0-9-]*$/i.test(p.id.trim())) {
        throw new Error(`${entryRef}: field "id" must be an ASCII slug (letters, digits, hyphens).`);
      }
      if (seenIds.has(p.id.trim())) {
        throw new Error(`${entryRef}: duplicate paper id "${p.id.trim()}".`);
      }
      seenIds.add(p.id.trim());

      assertBilingualObject(p.title, entryRef, 'title');
      assertAuthorsField(p.authors, entryRef);

      if (section === 'published') {
        if (!Number.isInteger(p.year) || p.year < 1900 || p.year > 2100) {
          throw new Error(`${entryRef}: field "year" must be a 4-digit integer year.`);
        }
        assertBilingualObject(p.journal, entryRef, 'journal');
        assertNonEmptyString(p.volume, entryRef, 'volume');
        if (p.abstract !== null && p.abstract !== undefined) {
          if (!isPlainObject(p.abstract)) {
            throw new Error(`${entryRef}: field "abstract" must be null or { "en": "...", "zh-CN": "..." }.`);
          }
          assertNonEmptyString(p.abstract.en, entryRef, 'abstract.en');
          assertNonEmptyString(p.abstract['zh-CN'], entryRef, 'abstract.zh-CN');
        }
      }

      if (p.shortLabel !== null && p.shortLabel !== undefined) {
        assertBilingualObject(p.shortLabel, entryRef, 'shortLabel', { allowZhAlias: true });
      }
      for (const optUrlField of ['doi', 'abstractURL', 'readingListUrl']) {
        if (p[optUrlField] !== null && p[optUrlField] !== undefined) {
          assertNonEmptyString(p[optUrlField], entryRef, optUrlField);
        }
      }
    });
  }
}

export function validateSportsData(rawSports) {
  if (!Array.isArray(rawSports)) {
    throw new Error('sports.json: root value must be an array of race entries.');
  }
  rawSports.forEach((r, idx) => {
    const nameHint = isPlainObject(r)
      ? (typeof r.name === 'string' ? r.name : (r.name?.en || r.name?.['zh-CN'] || r.date || ''))
      : '';
    const entryRef = nameHint ? `sports[${idx}] ("${nameHint}")` : `sports[${idx}]`;

    if (!isPlainObject(r)) {
      throw new Error(`${entryRef}: entry must be an object.`);
    }
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}(?:-\d{2})?$/.test(r.date.trim())) {
      throw new Error(`${entryRef}: field "date" must be a "YYYY-MM" or "YYYY-MM-DD" string.`);
    }
    assertBilingualObject(r.name, entryRef, 'name');
    assertBilingualObject(r.distance, entryRef, 'distance');
    assertBilingualObject(r.place, entryRef, 'place', { allowZhAlias: true });

    if (typeof r.lat !== 'number' || !Number.isFinite(r.lat) || r.lat < -90 || r.lat > 90) {
      throw new Error(`${entryRef}: field "lat" is required and must be a finite number between -90 and 90.`);
    }
    if (typeof r.lon !== 'number' || !Number.isFinite(r.lon) || r.lon < -180 || r.lon > 180) {
      throw new Error(`${entryRef}: field "lon" is required and must be a finite number between -180 and 180.`);
    }
    if (r.url !== null && r.url !== undefined) {
      assertNonEmptyString(r.url, entryRef, 'url');
    }
    if (r.placeId !== null && r.placeId !== undefined) {
      assertNonEmptyString(r.placeId, entryRef, 'placeId');
    }
  });
}

export function validateHouseData({ rawPapers, rawSports }) {
  validatePapersData(rawPapers);
  validateSportsData(rawSports);
}

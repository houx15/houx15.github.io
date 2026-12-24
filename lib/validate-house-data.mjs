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

function assertLatLon(obj, entryRef) {
  if (typeof obj.lat !== 'number' || !Number.isFinite(obj.lat) || obj.lat < -90 || obj.lat > 90) {
    throw new Error(`${entryRef}: field "lat" is required and must be a finite number between -90 and 90.`);
  }
  if (typeof obj.lon !== 'number' || !Number.isFinite(obj.lon) || obj.lon < -180 || obj.lon > 180) {
    throw new Error(`${entryRef}: field "lon" is required and must be a finite number between -180 and 180.`);
  }
}

export function validatePlacesData(rawPlaces) {
  if (Array.isArray(rawPlaces)) {
    rawPlaces.forEach((c, idx) => {
      const ref = `places[${idx}]`;
      if (!isPlainObject(c)) throw new Error(`${ref}: entry must be an object.`);
      assertNonEmptyString(c.id, ref, 'id');
      assertBilingualObject(c.place, ref, 'place', { allowZhAlias: true });
      assertLatLon(c, ref);
    });
    return;
  }
  if (!isPlainObject(rawPlaces)) {
    throw new Error('places.json: root value must be an object { "now": "<id>", "cards": [...] }.');
  }
  assertNonEmptyString(rawPlaces.now, 'places.json', 'now');
  if (!Array.isArray(rawPlaces.cards) || rawPlaces.cards.length === 0) {
    throw new Error('places.json: field "cards" must be a non-empty array.');
  }

  const cardIds = new Set();
  const namedIds = new Set();
  const resolvableNowIds = new Set();

  rawPlaces.cards.forEach((card, idx) => {
    const idHint = isPlainObject(card) && typeof card.id === 'string' ? card.id : '';
    const ref = idHint ? `places.cards[${idx}] ("${idHint}")` : `places.cards[${idx}]`;
    if (!isPlainObject(card)) throw new Error(`${ref}: card must be an object.`);
    assertNonEmptyString(card.id, ref, 'id');
    if (cardIds.has(card.id)) {
      throw new Error(`${ref}: duplicate card id "${card.id}".`);
    }
    cardIds.add(card.id);
    resolvableNowIds.add(card.id);

    assertBilingualObject(card.place, ref, 'place', { allowZhAlias: true });
    assertLatLon(card, ref);

    if (Array.isArray(card.aliases)) {
      card.aliases.forEach((al, aIdx) => {
        assertNonEmptyString(al, ref, `aliases[${aIdx}]`);
        resolvableNowIds.add(al.trim());
      });
    }

    if (Array.isArray(card.stops)) {
      card.stops.forEach((st, sIdx) => {
        const sRef = `${ref}.stops[${sIdx}]`;
        if (!isPlainObject(st)) throw new Error(`${sRef}: stop must be an object.`);
        assertNonEmptyString(st.id, sRef, 'id');
        if (namedIds.has(st.id)) {
          throw new Error(`${sRef}: duplicate named place id "${st.id}".`);
        }
        namedIds.add(st.id);
        resolvableNowIds.add(st.id);
        assertBilingualObject(st.name, sRef, 'name', { allowZhAlias: true });
        if (st.country !== undefined && st.country !== null) {
          assertBilingualObject(st.country, sRef, 'country', { allowZhAlias: true });
        }
        assertLatLon(st, sRef);
        if (st.pin !== undefined && st.pin !== null) {
          if (!isPlainObject(st.pin)) throw new Error(`${sRef}.pin: must be an object.`);
          assertNonEmptyString(st.pin.id, `${sRef}.pin`, 'id');
          resolvableNowIds.add(st.pin.id);
        }
      });
    }

    if (Array.isArray(card.provinces)) {
      card.provinces.forEach((pr, pIdx) => {
        const pRef = `${ref}.provinces[${pIdx}]`;
        if (!isPlainObject(pr)) throw new Error(`${pRef}: province must be an object.`);
        assertNonEmptyString(pr.id, pRef, 'id');
        if (namedIds.has(pr.id)) {
          throw new Error(`${pRef}: duplicate named province id "${pr.id}".`);
        }
        namedIds.add(pr.id);
        resolvableNowIds.add(pr.id);
        assertBilingualObject(pr.name, pRef, 'name', { allowZhAlias: true });
        if (pr.pin !== undefined && pr.pin !== null) {
          if (!isPlainObject(pr.pin)) throw new Error(`${pRef}.pin: must be an object.`);
          assertNonEmptyString(pr.pin.id, `${pRef}.pin`, 'id');
          assertLatLon(pr.pin, `${pRef}.pin`);
          resolvableNowIds.add(pr.pin.id);
        }
      });
    }
  });
}

const PRIVATE_PATH_OR_SECRET_RE = /(?:^|[/\\])(?:Users|home|private|var[/\\]folders)(?:[/\\]|$)|^[A-Za-z]:\\|^file:|\.\.(?:[/\\]|$)|(?:^|[/\\])originals?(?:[/\\]|$)/i;
const FORBIDDEN_PICTURE_FIELDS = [
  'originalPath',
  'sourcePath',
  'localPath',
  'exif',
  'gps',
  'location',
  'latitude',
  'longitude',
  'accountId',
];

function assertBilingualOrString(val, entryRef, fieldName) {
  if (typeof val === 'string') {
    assertNonEmptyString(val, entryRef, fieldName);
    return;
  }
  assertBilingualObject(val, entryRef, fieldName, { allowZhAlias: true });
}

export function validatePictureWorksData(rawWorks) {
  if (!isPlainObject(rawWorks)) {
    throw new Error('pictureWorks.json: root value must be an object { "baseUrl": "", "series": [...] }.');
  }
  for (const bad of FORBIDDEN_PICTURE_FIELDS) {
    if (bad in rawWorks) {
      throw new Error(`pictureWorks.json: forbidden private field "${bad}" must not appear in public manifest.`);
    }
  }
  if (rawWorks.baseUrl !== undefined && rawWorks.baseUrl !== null) {
    if (typeof rawWorks.baseUrl !== 'string') {
      throw new Error('pictureWorks.json: field "baseUrl" must be a string.');
    }
    if (rawWorks.baseUrl && PRIVATE_PATH_OR_SECRET_RE.test(rawWorks.baseUrl)) {
      throw new Error('pictureWorks.json: field "baseUrl" must not contain a private filesystem or originals path.');
    }
  }
  if (!Array.isArray(rawWorks.series)) {
    throw new Error('pictureWorks.json: field "series" must be an array.');
  }

  const seenSeriesIds = new Set();
  rawWorks.series.forEach((s, sIdx) => {
    const sHint = isPlainObject(s) && typeof s.id === 'string' ? s.id.trim() : '';
    const sRef = sHint ? `pictureWorks.series[${sIdx}] ("${sHint}")` : `pictureWorks.series[${sIdx}]`;
    if (!isPlainObject(s)) {
      throw new Error(`${sRef}: series entry must be an object.`);
    }
    for (const bad of FORBIDDEN_PICTURE_FIELDS) {
      if (bad in s) {
        throw new Error(`${sRef}: forbidden private field "${bad}" must not appear in public manifest.`);
      }
    }
    assertNonEmptyString(s.id, sRef, 'id');
    const sid = s.id.trim();
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(sid)) {
      throw new Error(`${sRef}: field "id" must be an ASCII slug (letters, digits, hyphens, underscores).`);
    }
    if (seenSeriesIds.has(sid)) {
      throw new Error(`${sRef}: duplicate series id "${sid}".`);
    }
    seenSeriesIds.add(sid);

    assertBilingualOrString(s.name, sRef, 'name');
    if (!Array.isArray(s.works) || s.works.length === 0) {
      throw new Error(`${sRef}: field "works" must be a non-empty array.`);
    }

    const seenWorkIds = new Set();
    s.works.forEach((w, wIdx) => {
      const wHint = isPlainObject(w) && typeof w.id === 'string' ? w.id.trim() : '';
      const wRef = wHint ? `${sRef}.works[${wIdx}] ("${wHint}")` : `${sRef}.works[${wIdx}]`;
      if (!isPlainObject(w)) {
        throw new Error(`${wRef}: work entry must be an object.`);
      }
      for (const bad of FORBIDDEN_PICTURE_FIELDS) {
        if (bad in w) {
          throw new Error(`${wRef}: forbidden private field "${bad}" must not appear in public manifest.`);
        }
      }
      assertNonEmptyString(w.id, wRef, 'id');
      const wid = w.id.trim();
      if (!/^[a-z0-9][a-z0-9-_]*$/i.test(wid)) {
        throw new Error(`${wRef}: field "id" must be an ASCII slug.`);
      }
      if (seenWorkIds.has(wid)) {
        throw new Error(`${wRef}: duplicate work id "${wid}" in series "${sid}".`);
      }
      seenWorkIds.add(wid);

      if (!Number.isInteger(w.width) || w.width <= 0) {
        throw new Error(`${wRef}: field "width" must be a positive integer.`);
      }
      if (!Number.isInteger(w.height) || w.height <= 0) {
        throw new Error(`${wRef}: field "height" must be a positive integer.`);
      }

      if (w.title !== null && w.title !== undefined && w.title !== '') {
        assertBilingualOrString(w.title, wRef, 'title');
      }
      if (w.year !== null && w.year !== undefined && w.year !== '') {
        if (typeof w.year !== 'string' && !Number.isInteger(w.year)) {
          throw new Error(`${wRef}: field "year" must be a string or integer year.`);
        }
      }
      if (w.note !== null && w.note !== undefined && w.note !== '') {
        assertBilingualOrString(w.note, wRef, 'note');
      }
      assertBilingualOrString(w.alt, wRef, 'alt');

      if (!Array.isArray(w.sizes) || w.sizes.length === 0) {
        throw new Error(`${wRef}: field "sizes" must be a non-empty array.`);
      }
      const origLong = Math.max(w.width, w.height);
      w.sizes.forEach((sz, zIdx) => {
        const zRef = `${wRef}.sizes[${zIdx}]`;
        if (!isPlainObject(sz)) throw new Error(`${zRef}: size entry must be an object.`);
        if (!Number.isInteger(sz.w) || sz.w <= 0 || !Number.isInteger(sz.h) || sz.h <= 0) {
          throw new Error(`${zRef}: fields "w" and "h" must be positive integers.`);
        }
        if (Math.max(sz.w, sz.h) > origLong) {
          throw new Error(`${zRef}: public size (${sz.w}x${sz.h}) must never enlarge beyond original (${w.width}x${w.height}).`);
        }
        assertNonEmptyString(sz.path, zRef, 'path');
        if (PRIVATE_PATH_OR_SECRET_RE.test(sz.path) || /^[a-z]+:\/\//i.test(sz.path)) {
          throw new Error(`${zRef}: field "path" must be a safe relative public object key.`);
        }
      });
    });
  });
}

export function validateHouseData({ rawPapers, rawSports, rawPlaces, rawPictureWorks }) {
  validatePapersData(rawPapers);
  validateSportsData(rawSports);
  if (rawPlaces !== undefined) {
    validatePlacesData(rawPlaces);
  }
  if (rawPictureWorks !== undefined) {
    validatePictureWorksData(rawPictureWorks);
  }
}

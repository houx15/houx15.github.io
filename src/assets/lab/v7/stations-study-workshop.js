// In-World Direct-Object Close-Up Stations for Room 1 (The Study) & Room 2 (Geek Workshop) — Round 2
// - Touch-safe 3D two-sided curling leaf (touch-action: none, setPointerCapture, pointercancel/lostpointercapture recovery, deterministic backface switch)
// - Physically sliding upper & lower painted oak cabinet drawers (station-papers-cabinet.webp <-> station-papers-lower.webp) + angled stitched offprint booklet
// - Sepia-inked broadsheets directly on side-table newsprint stack
// - Hanging brass bead-chain + loose rag stationery sheets directly inside painted green leather desk blotter
// - CRT cathode scanline + ROM boot sequence + overlapping draggable WorkbenchOS windows + expanded zsh
// - Anodized oscilloscope + masking-taped cyanotype blueprint & Polaroid test print directly on blue ESD cutting mat
// - Zero internal authoring notes, zero cream web cards.

import { escapeHtml } from '../lab-common.js';

export function mountStudyOrWorkshopStation(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  const cleanups = [];

  if (station.id === 'study-bookshelf') {
    mountBookshelf(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
  } else if (station.id === 'study-papers-cabinet') {
    mountPapersCabinet(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'study-newspapers') {
    mountNewspaperStack(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'study-desk-drafts') {
    mountDeskDrafts(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'study-hidden-diary') {
    mountHiddenDiary(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
  } else if (station.id === 'workshop-computer') {
    mountVintageComputer(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
  } else if (station.id === 'workshop-bench') {
    const cleanup = mountHardwareBench(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
    if (cleanup) cleanups.push(cleanup);
  }

  return {
    refreshLang() {
      if (!signal?.aborted) {
        mountEl.dispatchEvent(new CustomEvent('v7:lang'));
      }
    },
    destroy() {
      cleanups.forEach((fn) => fn());
    },
  };
}

function renderBrassBackButton(station, isZh) {
  const label = station.returnLabel[isZh ? 'zh' : 'en'];
  return `
    <button type="button" class="v7-brass-back" id="v7-station-back" aria-keyshortcuts="Escape">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/><path d="M5.5 8H14"/></svg>
      <span>${escapeHtml(label)}</span>
    </button>
  `;
}

// ---------------------------------------------------------------------------
// SHARED TOUCH-SAFE 3D TWO-SIDED CURLING BOOK LEAF ENGINE (R2-1, R2-6, R2-7)
// ---------------------------------------------------------------------------
function renderPageHalfHtml(pageSpec, { folio, isZh, linkLabel = null, navSide = null, canTurn = false }) {
  const headingText = ((pageSpec.heading || pageSpec.title)?.[isZh ? 'zh' : 'en'] || '').trim();
  const bodyText = (pageSpec.body?.[isZh ? 'zh' : 'en'] || '').trim();
  return `
    <div class="v7-page-head">
      <span class="v7-note-kicker">${escapeHtml(pageSpec.kicker ? pageSpec.kicker[isZh ? 'zh' : 'en'] : (pageSpec.date || ''))}</span>
      ${headingText ? `<h2 class="v7-page-heading">${escapeHtml(headingText)}</h2>` : ''}
      ${pageSpec.sub ? `<p class="v7-page-sub">${escapeHtml(pageSpec.sub[isZh ? 'zh' : 'en'])}</p>` : ''}
      ${bodyText ? `<p class="v7-page-body">${escapeHtml(bodyText)}</p>` : ''}
      ${pageSpec.url ? `<p><a class="v7-ink-link" href="${escapeHtml(pageSpec.url)}">${escapeHtml(linkLabel || (isZh ? '阅读全文' : 'Read full text'))}</a></p>` : ''}
    </div>
    <div class="v7-page-foot">
      ${navSide === 'left' ? `
        <button type="button" class="v7-dogear-btn" data-curl-dir="-1" ${canTurn ? '' : 'disabled'}>
          <span>${isZh ? '上一页' : 'Prev'}</span>
        </button>
      ` : '<span></span>'}
      <span class="v7-page-folio">${escapeHtml(folio)}</span>
      ${navSide === 'right' ? `
        <button type="button" class="v7-dogear-btn" data-curl-dir="1" ${canTurn ? '' : 'disabled'}>
          <span>${isZh ? '翻页' : 'Turn'}</span>
        </button>
      ` : '<span></span>'}
    </div>
  `;
}

function wireTwoSidedBookInteractions({ bookRoot, spreads, getSpreadIdx, setSpreadIdx, isZh, sfx, signal, reducedMotion, onReRender }) {
  if (!bookRoot) return null;
  const blockEl = bookRoot.querySelector('.v7-book-block');
  const leafEl = bookRoot.querySelector('.v7-curling-leaf');
  const leafFrontEl = bookRoot.querySelector('.v7-leaf-front');
  const leafBackEl = bookRoot.querySelector('.v7-leaf-back');
  const staticLeftEl = bookRoot.querySelector('.v7-static-left');
  const staticRightEl = bookRoot.querySelector('.v7-static-right');
  const castShadowEl = bookRoot.querySelector('.v7-leaf-cast-shadow');
  if (!blockEl || !leafEl || !leafFrontEl || !leafBackEl || !staticLeftEl || !staticRightEl) return null;

  let busy = false;
  let dragCtx = null;

  function setLeafAngleDeg(deg) {
    leafEl.style.setProperty('--leaf-angle', `${deg.toFixed(1)}deg`);
    leafEl.dataset.pastHalf = deg <= -90 ? '1' : '0';
  }

  function prepareCurlDom(dir) {
    const k = getSpreadIdx();
    const target = k + dir;
    if (target < 0 || target >= spreads.length) return false;
    const cur = spreads[k];
    const nxt = spreads[target];

    if (dir > 0) {
      staticLeftEl.innerHTML = renderPageHalfHtml(cur.left, {
        folio: `p. ${k * 2 + 1}`,
        isZh,
        navSide: 'left',
        canTurn: k > 0,
      });
      staticRightEl.innerHTML = renderPageHalfHtml(nxt.right, {
        folio: `p. ${target * 2 + 2}`,
        isZh,
        navSide: 'right',
        canTurn: target < spreads.length - 1,
      });
      leafFrontEl.innerHTML = renderPageHalfHtml(cur.right, {
        folio: `p. ${k * 2 + 2}`,
        isZh,
        navSide: 'right',
        canTurn: true,
      });
      leafBackEl.innerHTML = renderPageHalfHtml(nxt.left, {
        folio: `p. ${target * 2 + 1}`,
        isZh,
        navSide: 'left',
        canTurn: true,
      });
      setLeafAngleDeg(0);
    } else {
      staticLeftEl.innerHTML = renderPageHalfHtml(nxt.left, {
        folio: `p. ${target * 2 + 1}`,
        isZh,
        navSide: 'left',
        canTurn: target > 0,
      });
      staticRightEl.innerHTML = renderPageHalfHtml(cur.right, {
        folio: `p. ${k * 2 + 2}`,
        isZh,
        navSide: 'right',
        canTurn: k < spreads.length - 1,
      });
      leafBackEl.innerHTML = renderPageHalfHtml(cur.left, {
        folio: `p. ${k * 2 + 1}`,
        isZh,
        navSide: 'left',
        canTurn: true,
      });
      leafFrontEl.innerHTML = renderPageHalfHtml(nxt.right, {
        folio: `p. ${target * 2 + 2}`,
        isZh,
        navSide: 'right',
        canTurn: true,
      });
      setLeafAngleDeg(-180);
    }

    leafEl.classList.remove('is-animating');
    leafEl.hidden = false;
    return true;
  }

  function animateTurn(dir, fromAngleDeg = null) {
    if (busy) return;
    const k = getSpreadIdx();
    const target = k + dir;
    if (target < 0 || target >= spreads.length) return;

    if (reducedMotion) {
      sfx.playPageTurn();
      setSpreadIdx(target);
      onReRender();
      return;
    }

    busy = true;
    const startDeg = fromAngleDeg !== null ? fromAngleDeg : (dir > 0 ? 0 : -180);
    if (fromAngleDeg === null) {
      prepareCurlDom(dir);
    }
    sfx.playPageTurn();

    void leafEl.offsetWidth;
    leafEl.classList.add('is-animating');
    const endDeg = dir > 0 ? -180 : 0;
    leafEl.style.setProperty('--leaf-angle', `${endDeg}deg`);
    if (castShadowEl) castShadowEl.style.setProperty('--curl-shadow', '0.85');

    // Flip front/back visibility deterministically right as the leaf passes -90deg edge-on
    const needsCross = (startDeg > -90 && endDeg <= -90) || (startDeg <= -90 && endDeg > -90);
    if (needsCross) {
      const ratio = Math.abs((-90 - startDeg) / Math.max(1, Math.abs(endDeg - startDeg)));
      const crossMs = Math.max(30, Math.min(390, Math.round(ratio * 410)));
      setTimeout(() => {
        if (signal?.aborted) return;
        leafEl.dataset.pastHalf = endDeg <= -90 ? '1' : '0';
      }, crossMs);
    } else {
      leafEl.dataset.pastHalf = endDeg <= -90 ? '1' : '0';
    }

    setTimeout(() => {
      if (signal?.aborted) return;
      if (castShadowEl) castShadowEl.style.setProperty('--curl-shadow', '0');
    }, 230);

    setTimeout(() => {
      if (signal?.aborted) return;
      busy = false;
      setSpreadIdx(target);
      onReRender();
    }, 455);
  }

  function springLeafBack(ctxSnap) {
    busy = true;
    void leafEl.offsetWidth;
    leafEl.classList.add('is-animating');
    const restDeg = ctxSnap.dir > 0 ? 0 : -180;
    leafEl.style.setProperty('--leaf-angle', `${restDeg}deg`);
    leafEl.dataset.pastHalf = restDeg <= -90 ? '1' : '0';
    if (castShadowEl) castShadowEl.style.setProperty('--curl-shadow', '0');
    setTimeout(() => {
      if (signal?.aborted) return;
      busy = false;
      onReRender();
    }, 340);
  }

  function settleDrag(e, isCancel = false) {
    if (!dragCtx) return;
    if (e?.pointerId !== undefined && dragCtx.pointerId !== undefined && e.pointerId !== dragCtx.pointerId) {
      return;
    }
    const ctxSnap = dragCtx;
    dragCtx = null;

    if (ctxSnap.pointerId !== undefined) {
      try { blockEl.releasePointerCapture(ctxSnap.pointerId); } catch {}
    }

    if (!ctxSnap.moved) {
      if (!isCancel && ctxSnap.fromButton) {
        animateTurn(ctxSnap.dir);
      } else if (ctxSnap.prepared) {
        onReRender();
      }
      return;
    }

    // Deterministic commit threshold across both Bookshelf and Diary (including pointercancel!)
    const committed = isCancel
      ? (ctxSnap.dir > 0 ? ctxSnap.angle <= -80 : ctxSnap.angle >= -100)
      : (ctxSnap.dir > 0 ? ctxSnap.angle <= -42 : ctxSnap.angle >= -138);
    if (committed) {
      animateTurn(ctxSnap.dir, ctxSnap.angle);
    } else {
      springLeafBack(ctxSnap);
    }
  }

  blockEl.addEventListener('pointerdown', (e) => {
    if (busy || reducedMotion) return;
    if (e.target.closest('a')) return;
    const btn = e.target.closest('[data-curl-dir]');
    const rect = blockEl.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const isTouchPtr = e.pointerType === 'touch';

    let dir = 0;
    if (btn) {
      if (btn.disabled) return;
      dir = Number(btn.dataset.curlDir);
    } else if (relX > (isTouchPtr ? 0.52 : 0.72) && getSpreadIdx() < spreads.length - 1) {
      dir = 1;
    } else if (relX < (isTouchPtr ? 0.48 : 0.28) && getSpreadIdx() > 0) {
      dir = -1;
    }
    if (!dir) return;

    try { blockEl.setPointerCapture(e.pointerId); } catch {}

    dragCtx = {
      pointerId: e.pointerId,
      dir,
      startX: e.clientX,
      width: Math.max(180, rect.width),
      prepared: false,
      moved: false,
      angle: dir > 0 ? 0 : -180,
      fromButton: Boolean(btn),
    };
  }, { signal });

  window.addEventListener('pointermove', (e) => {
    if (!dragCtx || busy) return;
    if (e.pointerId !== undefined && dragCtx.pointerId !== undefined && e.pointerId !== dragCtx.pointerId) return;
    const dx = e.clientX - dragCtx.startX;
    if (Math.abs(dx) < 5 && !dragCtx.moved) return;

    if (!dragCtx.prepared) {
      if (!prepareCurlDom(dragCtx.dir)) {
        dragCtx = null;
        return;
      }
      dragCtx.prepared = true;
    }
    dragCtx.moved = true;

    const span = dragCtx.width * 0.56;
    if (dragCtx.dir > 0) {
      const frac = Math.max(0.02, Math.min(0.98, -dx / span));
      dragCtx.angle = -180 * frac;
      if (castShadowEl) castShadowEl.style.setProperty('--curl-shadow', Math.sin(frac * Math.PI).toFixed(3));
    } else {
      const frac = Math.max(0.02, Math.min(0.98, dx / span));
      dragCtx.angle = -180 * (1 - frac);
      if (castShadowEl) castShadowEl.style.setProperty('--curl-shadow', Math.sin(frac * Math.PI).toFixed(3));
    }
    setLeafAngleDeg(dragCtx.angle);
  }, { signal });

  window.addEventListener('pointerup', (e) => settleDrag(e, false), { signal });
  window.addEventListener('pointercancel', (e) => settleDrag(e, true), { signal });
  blockEl.addEventListener('lostpointercapture', (e) => settleDrag(e, true), { signal });

  blockEl.querySelectorAll('[data-curl-dir]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e.detail === 0 || reducedMotion) {
        animateTurn(Number(btn.dataset.curlDir));
      }
    }, { signal });
  });

  return { animateTurn };
}

// ---------------------------------------------------------------------------
// 1. STUDY · WALNUT BOOKSHELF (station-bookshelf.webp)
// ---------------------------------------------------------------------------
function mountBookshelf(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let pulledBookIdx = 0;
  let spreadIdx = 0;
  let bookController = null;

  function render() {
    const isZh = getLang() === 'zh';
    const book = pulledBookIdx !== null ? data.bookshelfBooks[pulledBookIdx] : null;
    const spreads = book ? book.spreads : [];
    if (spreadIdx >= spreads.length) spreadIdx = 0;
    const curSpread = spreads[spreadIdx];

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="bookshelf" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderBrassBackButton(station, isZh)}

        <div class="v7-painted-shelf-hotspots" role="group" aria-label="${isZh ? '胡桃木书架上的六册布面藏书' : 'Six clothbound volumes on the walnut bookshelf'}">
          ${data.bookshelfBooks.map((b, idx) => `
            <button type="button"
              class="v7-painted-spine${idx === pulledBookIdx ? ' is-pulled' : ''}"
              style="--spine-bg:${escapeHtml(b.spineColor)};--spine-band:${escapeHtml(b.spineBand)}"
              data-pull-book="${idx}"
              aria-pressed="${idx === pulledBookIdx ? 'true' : 'false'}"
              aria-label="${escapeHtml(`${b.spineTitle[isZh ? 'zh' : 'en']} — ${b.title[isZh ? 'zh' : 'en']}`)}">
              <span class="v7-painted-spine-label">${escapeHtml(b.spineTitle[isZh ? 'zh' : 'en'])}</span>
            </button>
          `).join('')}
        </div>

        ${book && curSpread ? `
          <div class="v7-ledge-book-wrap">
            <article class="v7-book-3d" id="v7-active-book" style="--cover-color:${escapeHtml(book.spineColor)}"
              aria-label="${escapeHtml(book.title[isZh ? 'zh' : 'en'])}">
              <button type="button" class="v7-book-ribbon-close" id="v7-shelve-book">
                ${isZh ? '推回书架' : 'Shelve'}
              </button>

              <div class="v7-book-block">
                <div class="v7-static-page v7-static-left">
                  ${renderPageHalfHtml(curSpread.left, {
                    folio: `p. ${spreadIdx * 2 + 1}`,
                    isZh,
                    navSide: 'left',
                    canTurn: spreadIdx > 0,
                  })}
                </div>

                <div class="v7-static-page v7-static-right">
                  ${renderPageHalfHtml(curSpread.right, {
                    folio: `p. ${spreadIdx * 2 + 2}`,
                    isZh,
                    navSide: 'right',
                    canTurn: spreadIdx < spreads.length - 1,
                  })}
                </div>

                <div class="v7-book-spine-shadow" aria-hidden="true"></div>
                <div class="v7-leaf-cast-shadow" aria-hidden="true"></div>

                <div class="v7-curling-leaf" data-past-half="0" hidden aria-hidden="true">
                  <div class="v7-leaf-face v7-leaf-front"></div>
                  <div class="v7-leaf-face v7-leaf-back"></div>
                </div>
              </div>
            </article>
          </div>
        ` : ''}
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playBookCover(false);
      onExit();
    }, { signal });

    mountEl.querySelector('#v7-shelve-book')?.addEventListener('click', () => {
      pulledBookIdx = null;
      spreadIdx = 0;
      sfx.playBookCover(false);
      render();
    }, { signal });

    mountEl.querySelectorAll('[data-pull-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pulledBookIdx = Number(btn.dataset.pullBook);
        spreadIdx = 0;
        sfx.playBookCover(true);
        render();
      }, { signal });
    });

    bookController = book
      ? wireTwoSidedBookInteractions({
          bookRoot: mountEl.querySelector('#v7-active-book'),
          spreads,
          getSpreadIdx: () => spreadIdx,
          setSpreadIdx: (v) => { spreadIdx = v; },
          isZh,
          sfx,
          signal,
          reducedMotion,
          onReRender: render,
        })
      : null;
  }

  window.addEventListener('keydown', (e) => {
    if (!bookController) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      bookController.animateTurn(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      bookController.animateTurn(-1);
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playBookCover(true);
  render();
}

// ---------------------------------------------------------------------------
// 2. STUDY · OAK OFFPRINT FILING CABINET (R2-4: Moving Upper & Lower Drawers!)
// ---------------------------------------------------------------------------
function mountPapersCabinet(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let drawer = 'published'; // 'published' -> top open (station.art); 'working' -> lower open (station.artAlt)
  let folderIdx = 0;
  let leafIdx = 0;
  const lowerArtUrl = station.artAlt || '/assets/lab/v7/art/station-papers-lower.webp';

  mountEl.innerHTML = `
    <div class="v7-object-scene" data-station="papers" data-drawer-open="published" style="background-image:url('${escapeHtml(station.art)}')">
      <div class="v7-papers-lower-layer" style="background-image:url('${escapeHtml(lowerArtUrl)}')" aria-hidden="true"></div>
      <div id="v7-papers-back-slot"></div>
      <div class="v7-open-drawer-mouth is-top-open" id="v7-papers-mouth" role="group"></div>
      <button type="button" class="v7-drawer-brass-plate is-active" id="v7-drawer-pub-btn" data-drawer="published" aria-pressed="true"></button>
      <button type="button" class="v7-drawer-brass-plate" id="v7-drawer-work-btn" data-drawer="working" aria-pressed="false"></button>
      <article class="v7-stitched-offprint" id="v7-papers-offprint"></article>
    </div>
  `;

  const sceneEl = mountEl.querySelector('.v7-object-scene');
  const backSlot = mountEl.querySelector('#v7-papers-back-slot');
  const mouthEl = mountEl.querySelector('#v7-papers-mouth');
  const pubBtn = mountEl.querySelector('#v7-drawer-pub-btn');
  const workBtn = mountEl.querySelector('#v7-drawer-work-btn');
  const offprintEl = mountEl.querySelector('#v7-papers-offprint');

  function render(animateSheet = false) {
    const isZh = getLang() === 'zh';
    const topOpen = drawer === 'published';
    const bgUrl = topOpen ? station.art : lowerArtUrl;
    const list = topOpen ? data.publishedPapers : data.workingPapers;
    const item = list[folderIdx] || list[0];
    const fullText = topOpen ? item.abstract[isZh ? 'zh' : 'en'] : item.note[isZh ? 'zh' : 'en'];
    const hasSecondLeaf = fullText.length > 350;
    const displayProse = !hasSecondLeaf
      ? fullText
      : (leafIdx === 0 ? `${fullText.slice(0, 350)}...` : fullText.slice(310));

    sceneEl.dataset.drawerOpen = drawer;

    backSlot.innerHTML = renderBrassBackButton(station, isZh);
    backSlot.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playDrawerSlide(false);
      onExit();
    }, { signal });

    mouthEl.className = `v7-open-drawer-mouth ${topOpen ? 'is-top-open' : 'is-bot-open'}`;
    mouthEl.setAttribute('aria-label', isZh ? '抽屉内牛皮纸抽印本文件夹' : 'Manila folders inside open oak drawer');
    mouthEl.innerHTML = list.map((p, idx) => {
      const label = (p.tabLabel || p.title)[isZh ? 'zh' : 'en'];
      return `
        <button type="button" class="v7-manila-ear${idx === folderIdx ? ' is-pulled' : ''}"
          data-folder="${idx}" aria-pressed="${idx === folderIdx ? 'true' : 'false'}"
          aria-label="${escapeHtml(`${p.tabCode} · ${label} — ${p.title[isZh ? 'zh' : 'en']}`)}">
          ${escapeHtml(`${p.tabCode} · ${label}`)}
        </button>
      `;
    }).join('');

    mouthEl.querySelectorAll('[data-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        folderIdx = Number(btn.dataset.folder);
        leafIdx = 0;
        sfx.playPageTurn();
        render(true);
      }, { signal });
    });

    pubBtn.classList.toggle('is-active', topOpen);
    pubBtn.setAttribute('aria-pressed', topOpen ? 'true' : 'false');
    pubBtn.setAttribute('style', topOpen ? 'left:10.5%;top:53%;' : 'left:20.5%;top:41%;');
    pubBtn.textContent = isZh ? '上层抽屉 · 已发表论文 (5)' : 'UPPER DRAWER · PUBLISHED (5)';

    workBtn.classList.toggle('is-active', !topOpen);
    workBtn.setAttribute('aria-pressed', !topOpen ? 'true' : 'false');
    workBtn.setAttribute('style', topOpen ? 'left:20.5%;top:83%;' : 'left:10.5%;top:84%;');
    workBtn.textContent = isZh ? '下层抽屉 · 工作手稿 (5)' : 'LOWER DRAWER · WORKING (5)';

    offprintEl.setAttribute('aria-label', item.title[isZh ? 'zh' : 'en']);
    offprintEl.innerHTML = `
      <header class="v7-offprint-masthead">
        <span>${topOpen
          ? escapeHtml(`${item.journal[isZh ? 'zh' : 'en']} · ${item.year} · ${item.volume}`)
          : (isZh ? 'WORKING PAPER · 档案抽印稿' : 'WORKING PAPER · PREPRINT')}</span>
        <span>${escapeHtml(item.tabCode)}</span>
      </header>

      <h2 class="v7-offprint-title">${escapeHtml(item.title[isZh ? 'zh' : 'en'])}</h2>
      <p class="v7-offprint-authors">${escapeHtml(item.authors[isZh ? 'zh' : 'en'])}</p>
      <p class="v7-offprint-prose">${escapeHtml(displayProse)}</p>

      <footer class="v7-offprint-foot">
        <div class="v7-offprint-links">
          <a class="v7-ink-link" href="${escapeHtml(item.url)}"${item.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
            ${isZh ? '研究页详情' : 'Research entry'}
          </a>
          ${item.externalUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.externalUrl)}" target="_blank" rel="noopener">DOI / Journal</a>` : ''}
          ${item.repoUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener">GitHub</a>` : ''}
        </div>
        ${hasSecondLeaf ? `
          <button type="button" class="v7-dogear-btn" data-curl-dir="1" id="v7-offprint-flip">
            <span>${leafIdx === 0 ? (isZh ? '翻页' : 'Turn leaf') : (isZh ? '首页' : 'Cover leaf')}</span>
          </button>
        ` : ''}
      </footer>
    `;

    if (animateSheet) {
      offprintEl.classList.remove('is-lifting');
      void offprintEl.offsetWidth;
      offprintEl.classList.add('is-lifting');
    }

    offprintEl.querySelector('#v7-offprint-flip')?.addEventListener('click', () => {
      leafIdx = leafIdx === 0 ? 1 : 0;
      sfx.playPageTurn();
      render(true);
    }, { signal });
  }

  [pubBtn, workBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.drawer !== drawer) {
        drawer = btn.dataset.drawer;
        folderIdx = 0;
        leafIdx = 0;
        sfx.playDrawerSlide(true);
        render(true);
      }
    }, { signal });
  });

  mountEl.addEventListener('v7:lang', () => render(false), { signal });
  sfx.playDrawerSlide(true);
  render(false);
}

// ---------------------------------------------------------------------------
// 3. STUDY · FOLDED BROADSHEET NEWSPAPER STACK (station-newspaper.webp)
// ---------------------------------------------------------------------------
function mountNewspaperStack(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let issueIdx = 0;
  let unfolded = false;

  function render() {
    const isZh = getLang() === 'zh';
    const issue = data.newspaperIssues[issueIdx];

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="newspaper" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderBrassBackButton(station, isZh)}

        <article class="v7-newsprint-sheet${unfolded ? ' is-unfolded' : ''}" aria-label="${escapeHtml(issue.headline[isZh ? 'zh' : 'en'])}">
          <header class="v7-broadsheet-banner">
            <span>THE HOU DISPATCH · ${escapeHtml(issue.date)}</span>
            <strong>${escapeHtml(issue.edition[isZh ? 'zh' : 'en'])}</strong>
            <span>NO. 0${issueIdx + 1} / 0${data.newspaperIssues.length}</span>
          </header>

          <h2 class="v7-broadsheet-headline">${escapeHtml(issue.headline[isZh ? 'zh' : 'en'])}</h2>
          <p class="v7-broadsheet-deck">${escapeHtml(issue.deck[isZh ? 'zh' : 'en'])}</p>

          <div class="v7-broadsheet-fold" aria-hidden="true"></div>

          <div class="v7-broadsheet-cols">
            <section class="v7-news-col">
              <h3>${escapeHtml(issue.colLeft.subhead[isZh ? 'zh' : 'en'])}</h3>
              <p>${escapeHtml(issue.colLeft.text[isZh ? 'zh' : 'en'])}</p>
            </section>
            <section class="v7-news-col">
              <h3>${escapeHtml(issue.colRight.subhead[isZh ? 'zh' : 'en'])}</h3>
              <p>${escapeHtml(issue.colRight.text[isZh ? 'zh' : 'en'])}</p>
            </section>
          </div>

          <footer class="v7-news-controls">
            <div class="v7-offprint-links">
              <a class="v7-ink-link" href="${escapeHtml(issue.url)}">${isZh ? '阅读全文' : 'Full article'}</a>
              ${(issue.extraLinks || []).map((l) => `<a class="v7-ink-link" href="${escapeHtml(l.url)}">${escapeHtml(l.label[isZh ? 'zh' : 'en'])}</a>`).join('')}
            </div>

            <div>
              <button type="button" class="v7-newsprint-ink-btn" id="v7-news-fold" aria-pressed="${unfolded ? 'true' : 'false'}">
                ${unfolded ? (isZh ? '折回对开' : 'Refold') : (isZh ? '展开全版' : 'Unfold')}
              </button>
              <button type="button" class="v7-newsprint-ink-btn" id="v7-news-prev" ${issueIdx === 0 ? 'disabled' : ''}>
                ${isZh ? '上一期' : 'Prev'}
              </button>
              <button type="button" class="v7-newsprint-ink-btn" id="v7-news-next" ${issueIdx >= data.newspaperIssues.length - 1 ? 'disabled' : ''}>
                ${isZh ? '下一份' : 'Next'}
              </button>
            </div>
          </footer>
        </article>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playNewsprintTurn();
      onExit();
    }, { signal });

    mountEl.querySelector('#v7-news-fold').addEventListener('click', () => {
      unfolded = !unfolded;
      sfx.playNewsprintTurn();
      render();
    }, { signal });

    mountEl.querySelector('#v7-news-prev')?.addEventListener('click', () => {
      if (issueIdx > 0) {
        issueIdx--;
        sfx.playNewsprintTurn();
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-news-next')?.addEventListener('click', () => {
      if (issueIdx < data.newspaperIssues.length - 1) {
        issueIdx++;
        sfx.playNewsprintTurn();
        render();
      }
    }, { signal });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' && issueIdx < data.newspaperIssues.length - 1) {
      e.preventDefault();
      issueIdx++;
      sfx.playNewsprintTurn();
      render();
    } else if (e.key === 'ArrowLeft' && issueIdx > 0) {
      e.preventDefault();
      issueIdx--;
      sfx.playNewsprintTurn();
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playNewsprintTurn();
  render();
}

// ---------------------------------------------------------------------------
// 4. STUDY · WRITING DESK & LOOSE RAG STATIONERY (closeup-study-desk.webp)
// ---------------------------------------------------------------------------
function mountDeskDrafts(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let lampWarm = true;
  let sheetIdx = 0;

  function render() {
    const isZh = getLang() === 'zh';
    const sheet = data.deskManuscripts[sheetIdx];

    mountEl.innerHTML = `
      <div class="v7-object-scene${lampWarm ? ' is-lamp-warm' : ' is-lamp-day'}" data-station="desk" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderBrassBackButton(station, isZh)}

        <!-- Physical hanging beaded brass pull-chain under the painted upper-left desk lamp -->
        <button type="button" class="v7-hanging-bead-chain" id="v7-lamp-chain" aria-pressed="${lampWarm ? 'true' : 'false'}">
          <span class="v7-bead-cord" aria-hidden="true"></span>
          <span class="v7-bead-acorn" aria-hidden="true"></span>
          <span class="v7-sr-only">${isZh ? '拉动黄铜台灯开关灯链' : 'Pull brass desk lamp chain'}</span>
        </button>

        <!-- Peeking underneath cotton rag sheet on the sage-green blotter -->
        <div class="v7-blotter-under-sheet" id="v7-under-sheet" aria-hidden="true"></div>

        <!-- Top ruled cotton rag stationery sheet clipped with a brass wire clip -->
        <article class="v7-blotter-rag-sheet" aria-label="${escapeHtml(sheet.title[isZh ? 'zh' : 'en'])}">
          <div class="v7-brass-clip-ring" aria-hidden="true"></div>
          <span class="v7-ms-tag">${escapeHtml(sheet.kicker[isZh ? 'zh' : 'en'])}</span>
          <h2>${escapeHtml(sheet.title[isZh ? 'zh' : 'en'])}</h2>
          ${sheet.body[isZh ? 'zh' : 'en'] ? `<p class="v7-ms-note">${escapeHtml(sheet.body[isZh ? 'zh' : 'en'])}</p>` : ''}
          <footer class="v7-page-foot">
            ${sheet.url ? `<a class="v7-ink-link" href="${escapeHtml(sheet.url)}">${isZh ? '阅读完整札记' : 'Read full note'}</a>` : '<span></span>'}
            <button type="button" class="v7-dogear-btn" data-curl-dir="1" id="v7-slide-sheet">
              <span>${isZh ? '换页' : 'Next sheet'}</span>
            </button>
          </footer>
        </article>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    mountEl.querySelector('#v7-lamp-chain').addEventListener('click', () => {
      lampWarm = !lampWarm;
      sfx.playLampChain();
      render();
    }, { signal });
    const flipSheet = () => {
      sheetIdx = (sheetIdx + 1) % data.deskManuscripts.length;
      sfx.playPageTurn();
      render();
    };
    mountEl.querySelector('#v7-slide-sheet').addEventListener('click', flipSheet, { signal });
    mountEl.querySelector('#v7-under-sheet').addEventListener('click', flipSheet, { signal });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playPageTurn();
  render();
}

// ---------------------------------------------------------------------------
// 5. STUDY · RECESSED WAINSCOT SECRET DIARY (station-diary.webp)
// ---------------------------------------------------------------------------
function mountHiddenDiary(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let clasped = true;
  let spreadIdx = 0;
  let diaryController = null;

  function render() {
    const isZh = getLang() === 'zh';
    const spreads = data.diarySpreads;
    const curSpread = spreads[spreadIdx] || spreads[0];

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="diary" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderBrassBackButton(station, isZh)}

        ${clasped ? `
          <button type="button" class="v7-cubby-diary-trigger" id="v7-unclasp-diary">
            <span class="v7-clasp-prompt">${isZh ? '拨开黄铜搭扣' : 'Unfasten Brass Clasp'}</span>
          </button>
        ` : `
          <div class="v7-ledge-book-wrap">
            <article class="v7-book-3d" id="v7-diary-book" style="--cover-color:#5a3726"
              aria-label="${isZh ? '护墙板暗格私人日记本' : 'Personal Diary from Wainscot Cubby'}">
              <button type="button" class="v7-book-ribbon-close" id="v7-reclasp-diary">
                ${isZh ? '扣回搭扣' : 'Fasten clasp'}
              </button>

              <div class="v7-book-block">
                <div class="v7-static-page v7-static-left v7-ruled-surface">
                  ${renderPageHalfHtml(curSpread.left, {
                    folio: `p. ${spreadIdx * 2 + 1}`,
                    isZh,
                    linkLabel: isZh ? '阅读随笔' : 'Read essay',
                    navSide: 'left',
                    canTurn: spreadIdx > 0,
                  })}
                </div>

                <div class="v7-static-page v7-static-right v7-ruled-surface">
                  ${renderPageHalfHtml(curSpread.right, {
                    folio: `p. ${spreadIdx * 2 + 2}`,
                    isZh,
                    linkLabel: isZh ? '阅读随笔' : 'Read essay',
                    navSide: 'right',
                    canTurn: spreadIdx < spreads.length - 1,
                  })}
                </div>

                <div class="v7-book-spine-shadow" aria-hidden="true"></div>
                <div class="v7-leaf-cast-shadow" aria-hidden="true"></div>

                <div class="v7-curling-leaf" data-past-half="0" hidden aria-hidden="true">
                  <div class="v7-leaf-face v7-leaf-front v7-ruled-surface"></div>
                  <div class="v7-leaf-face v7-leaf-back v7-ruled-surface"></div>
                </div>
              </div>
            </article>
          </div>
        `}
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });

    mountEl.querySelector('#v7-unclasp-diary')?.addEventListener('click', () => {
      clasped = false;
      sfx.playSecretLatch();
      render();
    }, { signal });

    mountEl.querySelector('#v7-reclasp-diary')?.addEventListener('click', () => {
      clasped = true;
      sfx.playSecretLatch();
      render();
    }, { signal });

    diaryController = !clasped
      ? wireTwoSidedBookInteractions({
          bookRoot: mountEl.querySelector('#v7-diary-book'),
          spreads,
          getSpreadIdx: () => spreadIdx,
          setSpreadIdx: (v) => { spreadIdx = v; },
          isZh,
          sfx,
          signal,
          reducedMotion,
          onReRender: render,
        })
      : null;
  }

  window.addEventListener('keydown', (e) => {
    if (!diaryController) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      diaryController.animateTurn(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      diaryController.animateTurn(-1);
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playSecretLatch();
  render();
}

// ---------------------------------------------------------------------------
// 6. GEEK WORKSHOP · VINTAGE CRT COMPUTER (Real CRT Degauss Boot + Multi-Window OS)
// ---------------------------------------------------------------------------
function mountVintageComputer(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let powerState = 'desktop'; // 'off' | 'booting' | 'desktop'
  let bootTimer = 0;
  let selectedAppIdx = 0;
  let hunchText = '';
  let hunchUnlocked = false;
  const edaPicked = new Set(['c1']);
  let lingIdx = 0;
  let lingFlipped = false;
  let zTop = 14;
  let cwd = '/Users/yuxin';
  const cmdHistory = [];
  let histCursor = -1;

  const windows = {
    projects: { id: 'projects', open: true, x: 74, y: 8, w: 79, h: 86, z: 13, titleEn: 'Projects.dir', titleZh: '软件作品目录' },
    terminal: { id: 'terminal', open: false, x: 82, y: 18, w: 76, h: 78, z: 12, titleEn: 'Terminal.zsh', titleZh: 'Terminal.zsh' },
    edadreams: { id: 'edadreams', open: false, x: 80, y: 12, w: 77, h: 82, z: 11, titleEn: 'EdaDreams.exe', titleZh: 'EdaDreams 探案台' },
    lingloom: { id: 'lingloom', open: false, x: 84, y: 14, w: 75, h: 80, z: 10, titleEn: 'Lingloom.app', titleZh: 'Lingloom 词卡' },
  };

  function openOrFocusWin(id) {
    const w = windows[id];
    if (!w) return;
    w.open = true;
    w.z = ++zTop;
  }

  function topWinId() {
    let best = null;
    let bestZ = -1;
    for (const w of Object.values(windows)) {
      if (w.open && w.z > bestZ) {
        bestZ = w.z;
        best = w.id;
      }
    }
    return best;
  }

  const edaClues = [
    { id: 'c1', cost: 3, truth: true, en: 'Raw missing-person email sample (hidden lead)', zh: '原始报案邮件样本（含关键隐藏线索）' },
    { id: 'c2', cost: 4, truth: false, en: 'Generic web search: namesake old news noise', zh: '宽泛全网搜索：重名旧闻干扰项' },
    { id: 'c3', cost: 4, truth: true, en: 'Corporate & domain WHOIS registration record', zh: '企业与域名注册档案记录' },
    { id: 'c4', cost: 3, truth: true, en: 'Server login log (prerequisite for phone forensics)', zh: '服务器登录日志（解锁手机取证前置条件）' },
  ];

  const lingCards = [
    { lang: 'Japanese · 日语', front: '飲む (のむ / nomu)', back: 'To drink — 朝、静かな部屋でコーヒーを飲む。(FSRS: 4d -> 11d)' },
    { lang: 'Spanish · 西语', front: 'gustar (me gusta...)', back: 'To be pleasing to — “Me gustan los senderos de montaña.” (FSRS: 6d -> 15d)' },
    { lang: 'French · 法语', front: 'commander', back: 'To order — “Je voudrais commander un thé chaud.” (FSRS: 3d -> 8d)' },
  ];

  const termLines = [
    'WorkbenchOS 7.0 (CRT-Phosphor tty0) · Type "help" for UNIX commands.',
    'yuxin@workbench ~ % ls',
    'README.md  projects/',
  ];

  function runTerminalCmd(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    cmdHistory.push(cmd);
    histCursor = cmdHistory.length;
    const promptDir = cwd === '/Users/yuxin' ? '~' : '~/projects';
    termLines.push(`yuxin@workbench ${promptDir} % ${cmd}`);

    const parts = cmd.split(/\s+/);
    const base = parts[0].toLowerCase();
    const arg = parts.slice(1).join(' ').trim();

    if (base === 'help') {
      termLines.push('Available: ls [-la] [dir] | cd <dir> | pwd | cat <file> | open <app> | whoami | uname | date | stack | edadreams | lingloom | history | clear');
    } else if (base === 'pwd') {
      termLines.push(cwd);
    } else if (base === 'whoami') {
      termLines.push('Yuxin Hou · PKU Computational Sociology PhD & Princeton VSRC (2026-27) · Software & AI Builder.');
    } else if (base === 'uname') {
      termLines.push('WorkbenchOS 7.0.4 CRT-Phosphor arm64-retro');
    } else if (base === 'date') {
      termLines.push(new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC');
    } else if (base === 'stack') {
      termLines.push('Rust + Tauri + SQLite · Python FastAPI + Multi-Agent · TypeScript/Web · R/Stata/Py Social Science.');
    } else if (base === 'history') {
      termLines.push(cmdHistory.map((h, i) => `  ${i + 1}  ${h}`).join('\n'));
    } else if (base === 'clear') {
      termLines.length = 0;
    } else if (base === 'cd') {
      if (!arg || arg === '~' || arg === '/Users/yuxin') {
        cwd = '/Users/yuxin';
      } else if (arg === 'projects' || arg === 'projects/' || arg === '~/projects') {
        cwd = '/Users/yuxin/projects';
      } else if (arg === '..') {
        cwd = '/Users/yuxin';
      } else {
        termLines.push(`cd: no such directory: ${arg}`);
      }
    } else if (base === 'ls') {
      const inProj = cwd.endsWith('/projects') || arg.includes('projects');
      if (inProj) {
        const files = data.computerApps.map((a) => `${a.cmd}.md`);
        termLines.push(arg.includes('-l') ? files.map((f) => `-rw-r--r--  yuxin  staff   4.2K  ${f}`).join('\n') : files.join('  '));
      } else {
        termLines.push(arg.includes('-l') ? '-rw-r--r--  README.md\ndrwxr-xr-x  projects/' : 'README.md  projects/');
      }
    } else if (base === 'cat') {
      const clean = arg.toLowerCase().replace(/^projects\//, '').replace(/\.md$/, '');
      if (!arg) {
        termLines.push('usage: cat README.md | cat <project>.md');
      } else if (clean === 'readme' || clean === 'readme.txt') {
        termLines.push('Geek Workshop CRT: drag window titlebars, launch EdaDreams (10-token mystery), or inspect 6 software builds.');
      } else {
        const found = data.computerApps.find((a) => a.cmd === clean || a.id === clean || a.cmd.includes(clean));
        if (found) {
          termLines.push(`# ${found.name.en} [${found.kind.en}]\n${found.summary.en}\nURL: ${found.url}`);
        } else {
          termLines.push(`cat: ${arg}: No such file (try: ls projects)`);
        }
      }
    } else if (base === 'edadreams') {
      openOrFocusWin('edadreams');
      termLines.push('Spawned window: EdaDreams.exe');
    } else if (base === 'lingloom') {
      openOrFocusWin('lingloom');
      termLines.push('Spawned window: Lingloom.app');
    } else if (base === 'open') {
      const target = arg.toLowerCase().replace(/\.md$/, '');
      if (target === 'edadreams') {
        openOrFocusWin('edadreams');
      } else if (target === 'lingloom') {
        openOrFocusWin('lingloom');
      } else {
        const idx = data.computerApps.findIndex((a) => a.cmd.includes(target) || a.id.includes(target));
        if (idx >= 0) {
          selectedAppIdx = idx;
          openOrFocusWin('projects');
          termLines.push(`Focused ${data.computerApps[idx].name.en} in Projects.dir`);
        } else {
          termLines.push(`open: unknown target "${arg}" (try: open mind-imprint)`);
        }
      }
    } else {
      termLines.push(`zsh: command not found: ${base} (type "help")`);
    }
    while (termLines.length > 12) termLines.shift();
  }

  function buildWinBody(winId, isZh) {
    if (winId === 'projects') {
      const app = data.computerApps[selectedAppIdx] || data.computerApps[0];
      return `
        <div class="v7-os-split">
          <div class="v7-os-sidebar" role="group" aria-label="${isZh ? '软件项目列表' : 'Software projects'}">
            ${data.computerApps.map((a, idx) => `
              <button type="button" class="v7-os-file${idx === selectedAppIdx ? ' is-selected' : ''}"
                data-app-idx="${idx}" aria-pressed="${idx === selectedAppIdx ? 'true' : 'false'}">
                [${idx + 1}] ${escapeHtml(a.iconLabel)}
              </button>
            `).join('')}
          </div>
          <div class="v7-os-detail">
            <div>
              <strong>${escapeHtml(app.name[isZh ? 'zh' : 'en'])}</strong>
              <span class="v7-os-badge">${escapeHtml(app.kind[isZh ? 'zh' : 'en'])}</span>
            </div>
            <p>${escapeHtml(app.summary[isZh ? 'zh' : 'en'])}</p>
            ${app.id === 'mind-imprint' ? `
              <div class="v7-os-miniapp">
                <label for="v7-hunch-input">${isZh ? '先写下你的第一判断再解锁 AI 追问：' : 'Write your own hunch first to unlock AI Socratic card:'}</label>
                <div class="v7-os-input-row">
                  <input id="v7-hunch-input" type="text" value="${escapeHtml(hunchText)}" placeholder="${isZh ? '输入一句你的判断...' : 'Type your hunch...'}" />
                  <button type="button" id="v7-hunch-btn">${isZh ? '提交' : 'Commit'}</button>
                </div>
                ${hunchUnlocked ? `<div>${isZh ? '已解锁追问：「哪一类可观测子群最可能证伪你刚才的初始假设？」' : 'Socratic Card: “Which observable subgroup would most sharply falsify your initial hunch?”'}</div>` : ''}
              </div>
            ` : ''}
            ${app.playable === 'edadreams' ? `<button type="button" class="v7-os-run-btn" data-open-win="edadreams">${isZh ? '运行 EdaDreams 10-Token 探案窗口' : 'Launch EdaDreams.exe'}</button>` : ''}
            ${app.playable === 'lingloom' ? `<button type="button" class="v7-os-run-btn" data-open-win="lingloom">${isZh ? '运行 Lingloom 词卡窗口' : 'Launch Lingloom.app'}</button>` : ''}
            <div class="v7-os-links">
              <a href="${escapeHtml(app.url)}"${app.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '打开应用' : 'Open App'}</a>
              ${app.articleUrl && app.articleUrl !== app.url ? `<a href="${escapeHtml(app.articleUrl)}">${isZh ? '设计文章' : 'Write-up'}</a>` : ''}
              ${app.repoUrl && app.repoUrl !== app.url ? `<a href="${escapeHtml(app.repoUrl)}" target="_blank" rel="noopener">GitHub</a>` : ''}
            </div>
          </div>
        </div>
      `;
    }

    if (winId === 'terminal') {
      return `
        <div class="v7-os-terminal">
          <div class="v7-term-log" id="v7-term-log">${escapeHtml(termLines.join('\n'))}</div>
          <form class="v7-term-form" id="v7-term-form">
            <label for="v7-term-input">%</label>
            <input id="v7-term-input" type="text" autocomplete="off" spellcheck="false"
              placeholder="ls, cd projects, cat mind-imprint.md, whoami..." />
          </form>
          <div class="v7-term-chips">
            ${['help', 'ls projects', 'cat mind-imprint.md', 'pwd', 'whoami', 'edadreams'].map((c) => `<button type="button" data-cmd="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
          </div>
        </div>
      `;
    }

    if (winId === 'edadreams') {
      let used = 0;
      let truthCount = 0;
      for (const c of edaClues) {
        if (edaPicked.has(c.id)) {
          used += c.cost;
          if (c.truth) truthCount++;
        }
      }
      const solved = used <= 10 && truthCount === 3;
      return `
        <div class="v7-os-edadreams">
          <div class="v7-eda-bar">
            <strong>CASE #01 · ENGINEER EDA</strong>
            <span class="${used > 10 ? 'is-over' : ''}">CONTEXT: ${used} / 10 TOK</span>
          </div>
          <div class="v7-eda-list">
            ${edaClues.map((c) => `
              <button type="button" class="v7-eda-clue${edaPicked.has(c.id) ? ' is-on' : ''}" data-clue="${c.id}" aria-pressed="${edaPicked.has(c.id) ? 'true' : 'false'}">
                <span>[${edaPicked.has(c.id) ? 'ON' : '--'}] ${escapeHtml(isZh ? c.zh : c.en)}</span>
                <strong>${c.cost}T</strong>
              </button>
            `).join('')}
          </div>
          <div class="v7-eda-status">
            ${used > 10
              ? (isZh ? '上下文溢出 (>10 TOK)！请卸载干扰项。' : 'Context overflow (>10 TOK)! Unload noise.')
              : solved
                ? (isZh ? '破案完成 (10/10 TOK)：三条前置证据解锁取证链！ ' : 'CASE SOLVED (10/10 TOK): Forensics chain unlocked! ')
                : (isZh ? `已装入 ${truthCount}/3 条真实线索。 ` : `${truthCount}/3 true leads loaded. `)}
            <a href="${escapeHtml(data.computerApps.find((a) => a.id === 'edadreams')?.url || '/projects/edadreams/')}">${isZh ? '设计文章' : 'Design doc'}</a>
          </div>
        </div>
      `;
    }

    const card = lingCards[lingIdx];
    return `
      <div class="v7-os-ling">
        <div class="v7-eda-bar">
          <strong>LINGLOOM FSRS + PHONICS</strong>
          <span>${escapeHtml(card.lang)}</span>
        </div>
        <button type="button" class="v7-os-flashcard" id="v7-ling-flip">
          <small>${lingFlipped ? 'MEANING & FSRS INTERVAL' : 'CLICK CARD TO FLIP'}</small>
          <strong>${escapeHtml(lingFlipped ? card.back : card.front)}</strong>
        </button>
        <div class="v7-os-phonics-row">
          <span>Unit 1: <code>sh-ee-p</code> vs <code>sh-i-p</code> · <code>c-a-t-s</code></span>
          <button type="button" id="v7-ling-next">${isZh ? '下一张' : 'Next'}</button>
        </div>
      </div>
    `;
  }

  let dragWin = null;

  function render() {
    const isZh = getLang() === 'zh';
    const focusedId = topWinId();
    const openList = Object.values(windows).filter((w) => w.open).sort((a, b) => a.z - b.z);

    let screenInner = '';
    if (powerState === 'off') {
      screenInner = `<div class="v7-crt-sleeping"><span>${isZh ? 'CRT 已断电 · 按右下角开关开机' : 'CRT Off · Press power switch below'}</span></div>`;
    } else if (powerState === 'booting') {
      screenInner = `
        <div class="v7-crt-boot-rom">
          <div>WORKBENCH ROM BIOS v7.04 (C) HOU LABS</div>
          <div>DEGAUSS COIL ............. OK</div>
          <div>640K BASE MEMORY ......... OK</div>
          <div>MOUNTING /Users/yuxin .... READY</div>
        </div>
      `;
    } else {
      screenInner = `
        <div class="v7-crt-desktop-root">
          <header class="v7-os-menubar">
            <div class="v7-os-menu-left">
              <span class="v7-os-brand">WorkbenchOS</span>
              <button type="button" class="${focusedId === 'projects' ? 'is-active' : ''}" data-open-win="projects">${isZh ? '软件库' : 'Projects'}</button>
              <button type="button" class="${focusedId === 'terminal' ? 'is-active' : ''}" data-open-win="terminal">Terminal.zsh</button>
              <button type="button" class="${focusedId === 'edadreams' ? 'is-active' : ''}" data-open-win="edadreams">EdaDreams</button>
              <button type="button" class="${focusedId === 'lingloom' ? 'is-active' : ''}" data-open-win="lingloom">Lingloom</button>
            </div>
            <span>640K OK</span>
          </header>

          <div class="v7-os-workspace" id="v7-os-workspace">
            <div class="v7-os-icons">
              <button type="button" class="v7-os-icon-btn" data-open-win="projects">
                <span class="v7-os-icon-glyph">DIR</span>
                <span>Projects</span>
              </button>
              <button type="button" class="v7-os-icon-btn" data-open-win="terminal">
                <span class="v7-os-icon-glyph">&gt;_</span>
                <span>Terminal</span>
              </button>
              <button type="button" class="v7-os-icon-btn" data-open-win="edadreams">
                <span class="v7-os-icon-glyph">10T</span>
                <span>EdaDreams</span>
              </button>
              <button type="button" class="v7-os-icon-btn" data-open-win="lingloom">
                <span class="v7-os-icon-glyph">ABC</span>
                <span>Lingloom</span>
              </button>
            </div>

            ${openList.map((w) => `
              <section class="v7-os-floating-win${w.id === focusedId ? ' is-focused' : ''}"
                data-win-box="${w.id}"
                style="left:${w.x}px;top:${w.y}px;width:calc(${w.w}% - 6px);height:${w.h}%;z-index:${w.z}"
                aria-label="${escapeHtml(isZh ? w.titleZh : w.titleEn)}">
                <header class="v7-os-titlebar" data-drag-win="${w.id}">
                  <span class="v7-os-win-title">${escapeHtml(isZh ? w.titleZh : w.titleEn)}</span>
                  <button type="button" class="v7-os-close-box" data-close-win="${w.id}"
                    aria-label="${escapeHtml(`Close ${isZh ? w.titleZh : w.titleEn}`)}"><span aria-hidden="true">x</span></button>
                </header>
                <div class="v7-os-win-body">
                  ${buildWinBody(w.id, isZh)}
                </div>
              </section>
            `).join('')}
          </div>
        </div>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="computer" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderBrassBackButton(station, isZh)}

        <div class="v7-crt-screen-bezel" role="region" aria-label="WorkbenchOS 7.0 CRT Monitor">
          ${screenInner}
          <div class="v7-crt-scanlines" aria-hidden="true"></div>
        </div>

        <button type="button" class="v7-crt-power-btn" id="v7-crt-power"
          aria-pressed="${powerState !== 'off' ? 'true' : 'false'}"
          aria-label="${isZh ? 'CRT 显示器电源开关' : 'CRT monitor power switch'}"></button>

        <button type="button" class="v7-floppy-box-hit" id="v7-insert-floppy"
          aria-label="${isZh ? '插入磁盘盒 3.5 寸软盘启动 EdaDreams' : 'Insert 3.5-inch floppy disk from desk tray to boot EdaDreams'}"></button>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    mountEl.querySelector('#v7-crt-power').addEventListener('click', () => {
      clearTimeout(bootTimer);
      if (powerState !== 'off') {
        powerState = 'off';
        sfx.playCrtPower(false);
        render();
      } else {
        sfx.playCrtPower(true);
        if (reducedMotion) {
          powerState = 'desktop';
          render();
        } else {
          powerState = 'booting';
          render();
          bootTimer = setTimeout(() => {
            if (signal?.aborted) return;
            powerState = 'desktop';
            render();
          }, 520);
        }
      }
    }, { signal });

    mountEl.querySelector('#v7-insert-floppy').addEventListener('click', () => {
      clearTimeout(bootTimer);
      powerState = 'desktop';
      openOrFocusWin('edadreams');
      sfx.playSwitchSnap();
      render();
    }, { signal });

    mountEl.querySelectorAll('[data-open-win]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.openWin;
        openOrFocusWin(id);
        sfx.playKeyClack();
        render();
        if (id === 'terminal') mountEl.querySelector('#v7-term-input')?.focus();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-close-win]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.closeWin;
        if (windows[id]) windows[id].open = false;
        sfx.playKeyClack();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-win-box]').forEach((winEl) => {
      winEl.addEventListener('pointerdown', () => {
        const id = winEl.dataset.winBox;
        if (windows[id] && windows[id].z !== zTop) {
          windows[id].z = ++zTop;
          mountEl.querySelectorAll('[data-win-box]').forEach((el) => {
            const wid = el.dataset.winBox;
            el.style.zIndex = String(windows[wid].z);
            el.classList.toggle('is-focused', wid === id);
          });
        }
      }, { signal });
    });

    mountEl.querySelectorAll('[data-drag-win]').forEach((bar) => {
      bar.addEventListener('pointerdown', (e) => {
        if (e.target.closest('[data-close-win]')) return;
        const id = bar.dataset.dragWin;
        const w = windows[id];
        const ws = mountEl.querySelector('#v7-os-workspace');
        if (!w || !ws) return;
        w.z = ++zTop;
        try { bar.setPointerCapture(e.pointerId); } catch {}
        dragWin = {
          id,
          startX: e.clientX,
          startY: e.clientY,
          origX: w.x,
          origY: w.y,
          maxW: ws.clientWidth,
          maxH: ws.clientHeight,
          el: mountEl.querySelector(`[data-win-box="${id}"]`),
        };
      }, { signal });
    });

    mountEl.querySelectorAll('[data-app-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedAppIdx = Number(btn.dataset.appIdx);
        sfx.playKeyClack();
        render();
      }, { signal });
    });

    const hunchInput = mountEl.querySelector('#v7-hunch-input');
    if (hunchInput) {
      hunchInput.addEventListener('keydown', () => sfx.playKeyClack(), { signal });
      hunchInput.addEventListener('input', (e) => { hunchText = e.target.value; }, { signal });
    }
    mountEl.querySelector('#v7-hunch-btn')?.addEventListener('click', () => {
      if (!hunchText.trim()) hunchText = isZh ? '框架效应取决于受众既有的风险信念。' : 'Framing effects depend on prior risk beliefs.';
      hunchUnlocked = true;
      sfx.playKeyClack();
      render();
    }, { signal });

    const termInput = mountEl.querySelector('#v7-term-input');
    if (termInput) {
      termInput.addEventListener('keydown', (e) => {
        sfx.playKeyClack();
        if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
          e.preventDefault();
          histCursor = Math.max(0, histCursor - 1);
          termInput.value = cmdHistory[histCursor] || '';
        } else if (e.key === 'ArrowDown' && cmdHistory.length > 0) {
          e.preventDefault();
          histCursor = Math.min(cmdHistory.length, histCursor + 1);
          termInput.value = cmdHistory[histCursor] || '';
        }
      }, { signal });
    }

    mountEl.querySelector('#v7-term-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runTerminalCmd(termInput?.value || '');
      sfx.playKeyClack();
      render();
      const logEl = mountEl.querySelector('#v7-term-log');
      if (logEl) logEl.scrollTop = logEl.scrollHeight;
      mountEl.querySelector('#v7-term-input')?.focus();
    }, { signal });

    mountEl.querySelectorAll('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runTerminalCmd(btn.dataset.cmd);
        sfx.playKeyClack();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-clue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.clue;
        if (edaPicked.has(id)) edaPicked.delete(id);
        else edaPicked.add(id);
        sfx.playKeyClack();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-ling-flip')?.addEventListener('click', () => {
      lingFlipped = !lingFlipped;
      sfx.playPageTurn();
      render();
    }, { signal });
    mountEl.querySelector('#v7-ling-next')?.addEventListener('click', () => {
      lingIdx = (lingIdx + 1) % lingCards.length;
      lingFlipped = false;
      sfx.playKeyClack();
      render();
    }, { signal });
  }

  window.addEventListener('pointermove', (e) => {
    if (!dragWin) return;
    const w = windows[dragWin.id];
    if (!w) return;
    w.x = Math.max(4, Math.min(dragWin.maxW - 110, dragWin.origX + (e.clientX - dragWin.startX)));
    w.y = Math.max(2, Math.min(dragWin.maxH - 42, dragWin.origY + (e.clientY - dragWin.startY)));
    if (dragWin.el) {
      dragWin.el.style.left = `${w.x}px`;
      dragWin.el.style.top = `${w.y}px`;
    }
  }, { signal });

  window.addEventListener('pointerup', () => { dragWin = null; }, { signal });
  window.addEventListener('pointercancel', () => { dragWin = null; }, { signal });

  signal?.addEventListener('abort', () => clearTimeout(bootTimer));
  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playCrtPower(true);
  render();
}

// ---------------------------------------------------------------------------
// 7. GEEK WORKSHOP · HARDWARE WORKBENCH (Anodized Scope + Taped Cyanotype Blueprint)
// ---------------------------------------------------------------------------
function mountHardwareBench(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let benchOn = true;
  let rigIdx = 0;
  let wakeActive = false;
  let rafId = 0;
  let phase = 0;

  function stopScopeLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function drawScopeFrame() {
    rafId = 0;
    if (signal?.aborted) return;
    const c = mountEl.querySelector('#v7-scope-canvas');
    if (c) {
      const g = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      g.fillStyle = '#0b1c16';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(110, 210, 165, 0.16)';
      g.lineWidth = 1;
      for (let x = 0; x < w; x += 26) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

      if (benchOn) {
        g.strokeStyle = '#6cf0b2';
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 0; x < w; x++) {
          const t = (x / w) * Math.PI * 6 + phase;
          const amp = rigIdx === 0 ? 18 : (wakeActive ? 25 : 9);
          const mod = rigIdx === 0 ? Math.sin(t * 2.5) * 6 : (wakeActive ? Math.cos(t * 4.1) * 7 : 0);
          const y = h * 0.5 + Math.sin(t) * amp + mod;
          if (x === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      } else {
        g.strokeStyle = 'rgba(108, 240, 178, 0.4)';
        g.beginPath();
        g.moveTo(0, h * 0.5);
        g.lineTo(w, h * 0.5);
        g.stroke();
      }
    }

    if (benchOn && !reducedMotion && !signal?.aborted) {
      phase += 0.08;
      rafId = requestAnimationFrame(drawScopeFrame);
    }
  }

  function render() {
    stopScopeLoop();
    const isZh = getLang() === 'zh';
    const rig = data.hardwareProjects[rigIdx] || data.hardwareProjects[0];

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="bench" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderBrassBackButton(station, isZh)}

        <div class="v7-mat-workspace">
          <!-- Anodized aluminum oscilloscope chassis resting on the blue ESD mat -->
          <div class="v7-scope-chassis">
            <div class="v7-scope-header">
              <span>BENCH SCOPE · CH1/CH2</span>
              <button type="button" class="v7-toggle-switch${benchOn ? ' is-on' : ''}" id="v7-bench-toggle" aria-pressed="${benchOn ? 'true' : 'false'}">
                ${benchOn ? (isZh ? '总线电源：开' : 'BUS POWER: ON') : (isZh ? '总线电源：关' : 'BUS POWER: OFF')}
              </button>
            </div>
            <canvas id="v7-scope-canvas" width="280" height="84"></canvas>

            <div class="v7-pcb-cartridges" role="group" aria-label="${isZh ? '实验台硬件原型板' : 'Hardware prototype cartridges'}">
              ${data.hardwareProjects.map((r, i) => `
                <button type="button" class="v7-pcb-btn${i === rigIdx ? ' is-plugged' : ''}"
                  data-rig="${i}" aria-pressed="${i === rigIdx ? 'true' : 'false'}">
                  ${escapeHtml(`${r.code} · ${r.name[isZh ? 'zh' : 'en'].split('·')[0].trim()}`)}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Cyanotype engineering schematic & Polaroid test print taped directly onto the blue cutting mat -->
          <article class="v7-cyanotype-blueprint" aria-label="${escapeHtml(rig.name[isZh ? 'zh' : 'en'])}">
            <span class="v7-cyanotype-kicker">${escapeHtml(`${rig.code} // ${rig.spec[isZh ? 'zh' : 'en']}`)}</span>
            <h2>${escapeHtml(rig.name[isZh ? 'zh' : 'en'])}</h2>
            <p>${escapeHtml(rig.summary[isZh ? 'zh' : 'en'])}</p>

            ${rig.image ? `
              <div class="v7-polaroid-clip">
                <img src="${escapeHtml(rig.image)}" alt="${escapeHtml(rig.imageCaption[isZh ? 'zh' : 'en'])}" loading="lazy" />
                <p>${escapeHtml(rig.imageCaption[isZh ? 'zh' : 'en'])}</p>
              </div>
            ` : ''}

            ${rig.id === 'hw-supernono' ? `
              <div>
                <button type="button" class="v7-brass-lever-btn" id="v7-wake-test" aria-pressed="${wakeActive ? 'true' : 'false'}">
                  ${wakeActive
                    ? (isZh ? '回声门控已闭合 · 点击恢复持续转写' : 'Speaker Echo-Gate Engaged · Resume Transcript')
                    : (isZh ? '触发唤醒词「嘿 Nono」测试双语音链路' : 'Trigger “Hey Nono” Wake-Word Router')}
                </button>
              </div>
            ` : ''}

            <div>
              <a class="v7-blueprint-link" href="${escapeHtml(rig.url)}">${isZh ? '打开完整架构说明' : 'Open system schematic write-up'}</a>
            </div>
          </article>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    mountEl.querySelector('#v7-bench-toggle').addEventListener('click', () => {
      benchOn = !benchOn;
      sfx.playSwitchSnap();
      render();
    }, { signal });
    mountEl.querySelectorAll('[data-rig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rigIdx = Number(btn.dataset.rig);
        sfx.playSwitchSnap();
        render();
      }, { signal });
    });
    mountEl.querySelector('#v7-wake-test')?.addEventListener('click', () => {
      wakeActive = !wakeActive;
      sfx.playSwitchSnap();
      render();
    }, { signal });

    drawScopeFrame();
  }

  signal?.addEventListener('abort', stopScopeLoop);
  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playSwitchSnap();
  render();

  return stopScopeLoop;
}

// In-World Full-Bleed Close-Up Stations for Room 1 (The Study) & Room 2 (Geek Workshop)
// Zero modal dialogs or dimmed card overlays: every interaction takes place directly on the painted desk, shelf, CRT glass, or ESD mat.

import { escapeHtml } from '../lab-common.js';

export function mountStudyOrWorkshopStation(mountEl, { station, data, getLang, sfx, reducedMotion, onExit }) {
  const cleanups = [];

  if (station.id === 'study-bookshelf') {
    mountBookshelf(mountEl, { station, data, getLang, sfx, reducedMotion, onExit });
  } else if (station.id === 'study-papers-cabinet') {
    mountPapersCabinet(mountEl, { station, data, getLang, sfx, reducedMotion, onExit });
  } else if (station.id === 'study-newspapers') {
    mountNewspaperStack(mountEl, { station, data, getLang, sfx, reducedMotion, onExit });
  } else if (station.id === 'study-desk-drafts') {
    mountDeskDrafts(mountEl, { station, data, getLang, sfx, onExit });
  } else if (station.id === 'study-hidden-diary') {
    mountHiddenDiary(mountEl, { station, data, getLang, sfx, reducedMotion, onExit });
  } else if (station.id === 'workshop-computer') {
    const cleanup = mountVintageComputer(mountEl, { station, data, getLang, sfx, onExit });
    if (cleanup) cleanups.push(cleanup);
  } else if (station.id === 'workshop-bench') {
    const cleanup = mountHardwareBench(mountEl, { station, data, getLang, sfx, reducedMotion, onExit });
    if (cleanup) cleanups.push(cleanup);
  }

  return {
    refreshLang() {
      mountEl.dispatchEvent(new CustomEvent('v7:lang'));
    },
    destroy() {
      cleanups.forEach((fn) => fn());
    },
  };
}

// ---------------------------------------------------------------------------
// 1. STUDY · WALNUT BOOKSHELF & PAGE-TURNING CLOTHBOUND BOOKS
// ---------------------------------------------------------------------------
function mountBookshelf(mountEl, { station, data, getLang, sfx, reducedMotion, onExit }) {
  let bookIdx = 0;
  let pageIdx = 0;
  let turningDir = 0; // -1 prev, +1 next

  function turnTo(nextPage) {
    const book = data.bookshelfBooks[bookIdx];
    const maxPage = book.pages.length - 1;
    const clamped = Math.max(0, Math.min(maxPage, nextPage));
    if (clamped === pageIdx) return;
    turningDir = clamped > pageIdx ? 1 : -1;
    pageIdx = clamped;
    sfx.playPageTurn();
    render();
    if (!reducedMotion) {
      setTimeout(() => {
        turningDir = 0;
        const sheet = mountEl.querySelector('.v7-open-book');
        if (sheet) sheet.classList.remove('is-turning-next', 'is-turning-prev');
      }, 340);
    }
  }

  function render() {
    const isZh = getLang() === 'zh';
    const book = data.bookshelfBooks[bookIdx];
    const page = book.pages[pageIdx] || book.pages[0];
    const turnClass = !reducedMotion && turningDir > 0 ? ' is-turning-next' : (!reducedMotion && turningDir < 0 ? ' is-turning-prev' : '');

    mountEl.innerHTML = `
      <div class="v7-closeup-scene" style="background-image:url('/assets/lab/v7/art/closeup-study-desk.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-shelf-spines" role="tablist" aria-label="${isZh ? '胡桃木书架藏书' : 'Walnut bookshelf volumes'}">
            ${data.bookshelfBooks.map((b, i) => `
              <button type="button" role="tab" aria-selected="${i === bookIdx ? 'true' : 'false'}"
                class="v7-spine-btn${i === bookIdx ? ' is-pulled' : ''}"
                style="--spine-bg:${b.spineColor};--spine-ink:${b.spineGold}"
                data-book-idx="${i}">
                <span>${escapeHtml(b.spineShort[isZh ? 'zh' : 'en'])}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="v7-blotter-center">
          <article class="v7-open-book${turnClass}" style="--cover-color:${book.spineColor}" aria-label="${escapeHtml(book.title[isZh ? 'zh' : 'en'])}">
            <div class="v7-book-spread">
              <div class="v7-book-page v7-book-left">
                <span class="v7-exlibris-stamp">${book.isGap ? 'EX LIBRIS · RESERVED SLOT' : 'EX LIBRIS · YUXIN HOU'}</span>
                <h2 class="v7-book-title">${escapeHtml(book.title[isZh ? 'zh' : 'en'])}</h2>
                <p class="v7-book-author">${escapeHtml(book.author[isZh ? 'zh' : 'en'])}</p>
                <div class="v7-book-divider"></div>
                <p class="v7-book-meta">
                  ${isZh
                    ? `馆藏卷号 #0${bookIdx + 1} · 共 ${book.pages.length} 页读书批注`
                    : `Shelf Volume #0${bookIdx + 1} · ${book.pages.length} annotated note page(s)`}
                </p>
                ${book.url ? `<a class="v7-ink-link" href="${escapeHtml(book.url)}">${isZh ? '打开完整文章 / 笔记 →' : 'Open full note / essay →'}</a>` : ''}
                <span class="v7-page-folio">p. ${pageIdx * 2 + 1}</span>
              </div>

              <div class="v7-book-gutter" aria-hidden="true"></div>

              <div class="v7-book-page v7-book-right">
                <span class="v7-note-kicker">${isZh ? '页边精读笔记' : 'READING MARGIN NOTE'}</span>
                <h3>${escapeHtml(page.heading[isZh ? 'zh' : 'en'])}</h3>
                <p class="v7-book-prose">${escapeHtml(page.body[isZh ? 'zh' : 'en'])}</p>

                <div class="v7-page-turn-bar">
                  <button type="button" class="v7-corner-turn" id="v7-book-prev" ${pageIdx === 0 ? 'disabled' : ''}>
                    ${isZh ? '← 往前翻页' : '← Turn back'}
                  </button>
                  <span class="v7-page-folio">${pageIdx + 1} / ${book.pages.length}</span>
                  <button type="button" class="v7-corner-turn" id="v7-book-next" ${pageIdx >= book.pages.length - 1 ? 'disabled' : ''}>
                    ${isZh ? '往后翻页 →' : 'Turn page →'}
                  </button>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playBookCover(false);
      onExit();
    });
    mountEl.querySelectorAll('[data-book-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bookIdx);
        if (idx !== bookIdx) {
          bookIdx = idx;
          pageIdx = 0;
          turningDir = 0;
          sfx.playBookCover(true);
          render();
        }
      });
    });
    mountEl.querySelector('#v7-book-prev')?.addEventListener('click', () => turnTo(pageIdx - 1));
    mountEl.querySelector('#v7-book-next')?.addEventListener('click', () => turnTo(pageIdx + 1));
  }

  const onKey = (e) => {
    if (e.key === 'ArrowRight') turnTo(pageIdx + 1);
    else if (e.key === 'ArrowLeft') turnTo(pageIdx - 1);
  };
  window.addEventListener('keydown', onKey);
  mountEl.addEventListener('v7:lang', render);
  const origExit = onExit;
  onExit = () => {
    window.removeEventListener('keydown', onKey);
    origExit();
  };

  sfx.playBookCover(true);
  render();
}

// ---------------------------------------------------------------------------
// 2. STUDY · BRASS-LABELED OAK OFFPRINT CABINET (ACADEMIC PAPERS)
// ---------------------------------------------------------------------------
function mountPapersCabinet(mountEl, { station, data, getLang, sfx, onExit }) {
  let drawer = 'published'; // 'published' | 'working'
  let folderIdx = 0;
  let page = 0; // 0 = cover/citation, 1 = abstract/method

  function render() {
    const isZh = getLang() === 'zh';
    const list = drawer === 'published' ? data.publishedPapers : data.workingPapers;
    const item = list[folderIdx] || list[0];

    mountEl.innerHTML = `
      <div class="v7-closeup-scene" style="background-image:url('/assets/lab/v7/art/closeup-study-desk.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-drawer-pulls" role="tablist" aria-label="${isZh ? '学术档案抽屉' : 'Archival cabinet drawers'}">
            <button type="button" role="tab" aria-selected="${drawer === 'published' ? 'true' : 'false'}" class="v7-brass-pull${drawer === 'published' ? ' is-open' : ''}" data-drawer="published">
              <span class="v7-brass-plate">${isZh ? '上层抽屉 · 已发表期刊抽印本 (5)' : 'TOP DRAWER · PUBLISHED OFFPRINTS (5)'}</span>
            </button>
            <button type="button" role="tab" aria-selected="${drawer === 'working' ? 'true' : 'false'}" class="v7-brass-pull${drawer === 'working' ? ' is-open' : ''}" data-drawer="working">
              <span class="v7-brass-plate">${isZh ? '下层抽屉 · 在研工作论文手稿 (5)' : 'LOWER DRAWER · WORKING MANUSCRIPTS (5)'}</span>
            </button>
          </div>
        </div>

        <div class="v7-cabinet-workspace">
          <div class="v7-folder-tray" role="listbox" aria-label="${isZh ? '牛皮纸档案夹标签' : 'Manila offprint folders'}">
            ${list.map((p, idx) => `
              <button type="button" role="option" aria-selected="${idx === folderIdx ? 'true' : 'false'}"
                class="v7-manila-tab${idx === folderIdx ? ' is-lifted' : ''}" data-folder="${idx}">
                <span class="v7-tab-code">${escapeHtml(p.tabCode)}</span>
                <span class="v7-tab-title">${escapeHtml(p.title[isZh ? 'zh' : 'en'])}</span>
              </button>
            `).join('')}
          </div>

          <article class="v7-offprint-booklet">
            <header class="v7-offprint-masthead">
              <span>${drawer === 'published'
                ? escapeHtml(`${item.journal[isZh ? 'zh' : 'en']} · ${item.year} · ${item.volume}`)
                : (isZh ? 'WORKING MANUSCRIPT · 工作手稿抽印夹' : 'WORKING MANUSCRIPT · ARCHIVAL PREPRINT')}</span>
              <span>${escapeHtml(item.tabCode)}</span>
            </header>

            <h2 class="v7-offprint-title">${escapeHtml(item.title[isZh ? 'zh' : 'en'])}</h2>
            <p class="v7-offprint-authors">${escapeHtml(item.authors[isZh ? 'zh' : 'en'])}</p>

            <div class="v7-offprint-body">
              ${drawer === 'published'
                ? (page === 0
                    ? `<p>${escapeHtml(item.abstract[isZh ? 'zh' : 'en'].slice(0, 390))}${item.abstract[isZh ? 'zh' : 'en'].length > 390 ? '…' : ''}</p>`
                    : `<p>${escapeHtml(item.abstract[isZh ? 'zh' : 'en'].slice(320) || item.abstract[isZh ? 'zh' : 'en'])}</p>`)
                : `<p>${escapeHtml(item.note[isZh ? 'zh' : 'en'])}</p>`}
            </div>

            <footer class="v7-offprint-foot">
              <div class="v7-offprint-links">
                <a class="v7-ink-link" href="${escapeHtml(item.url)}"${item.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
                  ${isZh ? '在研究页查看完整条目 →' : 'Inspect on Research page →'}
                </a>
                ${item.externalUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.externalUrl)}" target="_blank" rel="noopener">DOI / Journal ↗</a>` : ''}
                ${item.repoUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener">GitHub Code ↗</a>` : ''}
              </div>
              ${drawer === 'published' && item.abstract[isZh ? 'zh' : 'en'].length > 390 ? `
                <button type="button" class="v7-corner-turn" id="v7-offprint-flip">
                  ${page === 0 ? (isZh ? '翻到摘要下页 →' : 'Turn offprint leaf →') : (isZh ? '← 翻回封面页' : '← Back to cover leaf')}
                </button>
              ` : ''}
            </footer>
          </article>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playDrawerSlide(false);
      onExit();
    });
    mountEl.querySelectorAll('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.drawer !== drawer) {
          drawer = btn.dataset.drawer;
          folderIdx = 0;
          page = 0;
          sfx.playDrawerSlide(true);
          render();
        }
      });
    });
    mountEl.querySelectorAll('[data-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        folderIdx = Number(btn.dataset.folder);
        page = 0;
        sfx.playPageTurn();
        render();
      });
    });
    mountEl.querySelector('#v7-offprint-flip')?.addEventListener('click', () => {
      page = page === 0 ? 1 : 0;
      sfx.playPageTurn();
      render();
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playDrawerSlide(true);
  render();
}

// ---------------------------------------------------------------------------
// 3. STUDY · SIDE-TABLE FOLDED BROADSHEET NEWSPAPER STACK
// ---------------------------------------------------------------------------
function mountNewspaperStack(mountEl, { station, data, getLang, sfx, onExit }) {
  let issueIdx = 0;

  function render() {
    const isZh = getLang() === 'zh';
    const issue = data.newspaperIssues[issueIdx];

    mountEl.innerHTML = `
      <div class="v7-closeup-scene" style="background-image:url('/assets/lab/v7/art/closeup-study-desk.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-issue-strip" role="tablist" aria-label="${isZh ? '报纸期号选择' : 'Broadsheet editions'}">
            ${data.newspaperIssues.map((iss, idx) => `
              <button type="button" role="tab" aria-selected="${idx === issueIdx ? 'true' : 'false'}"
                class="v7-issue-tab${idx === issueIdx ? ' is-active' : ''}" data-issue="${idx}">
                ${escapeHtml(`No. 0${idx + 1} · ${iss.edition[isZh ? 'zh' : 'en']}`)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="v7-blotter-center">
          <article class="v7-broadsheet">
            <header class="v7-broadsheet-banner">
              <span>THE HOU DISPATCH · ${escapeHtml(issue.date)}</span>
              <strong>${isZh ? '侯煜欣文章与评论报刊' : 'ESSAYS, EMPIRICAL AUDITS & NOTES'}</strong>
              <span>EDITION 0${issueIdx + 1} / 0${data.newspaperIssues.length}</span>
            </header>

            <h2 class="v7-broadsheet-headline">${escapeHtml(issue.headline[isZh ? 'zh' : 'en'])}</h2>
            <p class="v7-broadsheet-deck">${escapeHtml(issue.deck[isZh ? 'zh' : 'en'])}</p>

            <div class="v7-broadsheet-fold" aria-hidden="true"></div>

            <div class="v7-broadsheet-cols">
              ${issue.columns.map((col) => `
                <section class="v7-news-col">
                  <h3>${escapeHtml(col.subhead[isZh ? 'zh' : 'en'])}</h3>
                  <p>${escapeHtml(col.text[isZh ? 'zh' : 'en'])}</p>
                </section>
              `).join('')}
            </div>

            <footer class="v7-broadsheet-foot">
              <div class="v7-news-links">
                <a class="v7-ink-link" href="${escapeHtml(issue.url)}">${isZh ? '阅读全文 →' : 'Read full article →'}</a>
                ${(issue.extraLinks || []).map((l) => `<a class="v7-ink-link" href="${escapeHtml(l.url)}">${escapeHtml(l.label[isZh ? 'zh' : 'en'])} →</a>`).join('')}
              </div>
              <div class="v7-news-nav">
                <button type="button" class="v7-corner-turn" id="v7-news-prev" ${issueIdx === 0 ? 'disabled' : ''}>
                  ${isZh ? '← 上一份报纸' : '← Previous issue'}
                </button>
                <button type="button" class="v7-corner-turn" id="v7-news-next" ${issueIdx >= data.newspaperIssues.length - 1 ? 'disabled' : ''}>
                  ${isZh ? '翻到下一份 →' : 'Next issue →'}
                </button>
              </div>
            </footer>
          </article>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playNewsprintTurn();
      onExit();
    });
    mountEl.querySelectorAll('[data-issue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        issueIdx = Number(btn.dataset.issue);
        sfx.playNewsprintTurn();
        render();
      });
    });
    mountEl.querySelector('#v7-news-prev')?.addEventListener('click', () => {
      if (issueIdx > 0) { issueIdx--; sfx.playNewsprintTurn(); render(); }
    });
    mountEl.querySelector('#v7-news-next')?.addEventListener('click', () => {
      if (issueIdx < data.newspaperIssues.length - 1) { issueIdx++; sfx.playNewsprintTurn(); render(); }
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playNewsprintTurn();
  render();
}

// ---------------------------------------------------------------------------
// 4. STUDY · WRITING DESK, PULL-CHAIN BRASS LAMP & MANUSCRIPTS IN POLISHING
// ---------------------------------------------------------------------------
function mountDeskDrafts(mountEl, { station, data, getLang, sfx, onExit }) {
  let lampWarm = true;
  let sheetIdx = 0;

  function render() {
    const isZh = getLang() === 'zh';
    const sheet = data.deskManuscripts[sheetIdx];

    mountEl.innerHTML = `
      <div class="v7-closeup-scene${lampWarm ? ' is-lamp-warm' : ' is-lamp-day'}" style="background-image:url('/assets/lab/v7/art/closeup-study-desk.webp')">
        <button type="button" class="v7-lamp-pullchain" id="v7-lamp-chain" aria-pressed="${lampWarm ? 'true' : 'false'}">
          <span class="v7-chain-beads" aria-hidden="true"></span>
          <span class="v7-chain-acorn">${isZh ? (lampWarm ? '拉链关台灯' : '拉链开暖灯') : (lampWarm ? 'Pull lamp chain (Warm)' : 'Pull lamp chain (Day)')}</span>
        </button>

        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-issue-strip" role="tablist">
            ${data.deskManuscripts.map((m, i) => `
              <button type="button" role="tab" aria-selected="${i === sheetIdx ? 'true' : 'false'}"
                class="v7-issue-tab${i === sheetIdx ? ' is-active' : ''}" data-sheet="${i}">
                ${escapeHtml(`0${i + 1} · ${m.title[isZh ? 'zh' : 'en'].slice(0, 22)}`)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="v7-blotter-center">
          <article class="v7-manuscript-folio">
            <div class="v7-brass-paperclip" aria-hidden="true"></div>
            <span class="v7-ms-tag">${escapeHtml(sheet.tag[isZh ? 'zh' : 'en'])}</span>
            <h2>${escapeHtml(sheet.title[isZh ? 'zh' : 'en'])}</h2>
            <p class="v7-ms-note">${escapeHtml(sheet.marginNote[isZh ? 'zh' : 'en'])}</p>
            <div class="v7-ms-pencil-rule">
              <span>${isZh
                ? '钢笔页边注：仓库内尚未定稿的 draft: true 草稿全部严格保持私密，不在此提前剧透。'
                : 'Fountain-pen margin rule: private repository drafts (draft: true) stay strictly withheld until the author approves publication.'}</span>
            </div>
            <footer class="v7-broadsheet-foot">
              ${sheet.url ? `<a class="v7-ink-link" href="${escapeHtml(sheet.url)}">${isZh ? '查看关联已发表文章 →' : 'Open related published page →'}</a>` : `<span class="v7-muted-note">${isZh ? '长篇与小说开篇留白夹 · 待作者放入稿页' : 'Long-form & novel folder · awaiting author pages'}</span>`}
              <button type="button" class="v7-corner-turn" id="v7-next-sheet">
                ${isZh ? '翻看下一页夹稿 →' : 'Slide next clipped sheet →'}
              </button>
            </footer>
          </article>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelector('#v7-lamp-chain').addEventListener('click', () => {
      lampWarm = !lampWarm;
      sfx.playLampChain();
      render();
    });
    mountEl.querySelectorAll('[data-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sheetIdx = Number(btn.dataset.sheet);
        sfx.playPageTurn();
        render();
      });
    });
    mountEl.querySelector('#v7-next-sheet').addEventListener('click', () => {
      sheetIdx = (sheetIdx + 1) % data.deskManuscripts.length;
      sfx.playPageTurn();
      render();
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playPageTurn();
  render();
}

// ---------------------------------------------------------------------------
// 5. STUDY · HARD-TO-FIND RECESSED WAINSCOT PERSONAL DIARY
// ---------------------------------------------------------------------------
function mountHiddenDiary(mountEl, { station, data, getLang, sfx, onExit }) {
  let clasped = true;
  let entryIdx = 0;

  function render() {
    const isZh = getLang() === 'zh';
    const entry = data.diaryEntries[entryIdx];

    mountEl.innerHTML = `
      <div class="v7-closeup-scene is-lamp-warm" style="background-image:url('/assets/lab/v7/art/closeup-study-desk.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <span class="v7-secret-found-tag">
            ${isZh ? '已在窗边护墙板暗格后发现私人日记本' : 'Discovered behind the window-bench wainscot panel'}
          </span>
        </div>

        <div class="v7-blotter-center">
          ${clasped ? `
            <div class="v7-diary-closed">
              <div class="v7-diary-cover">
                <span class="v7-diary-emboss">PERSONAL NOTEBOOK · YUXIN HOU</span>
                <h2>${isZh ? '亚麻布面黄铜搭扣日记本' : 'Linen & Brass-Clasped Personal Diary'}</h2>
                <p>${isZh ? '收纳着关于时间、悲伤、花园与个人来路的文字。拨开右侧黄铜锁扣翻阅。' : 'Holds personal essays on time, gardening a quiet life, and twelve years of footprints. Unfasten the brass clasp to open.'}</p>
                <button type="button" class="v7-brass-clasp-btn" id="v7-unclasp-btn">
                  ${isZh ? '拨开黄铜锁扣翻开日记 →' : 'Unfasten Brass Clasp & Open Diary →'}
                </button>
              </div>
            </div>
          ` : `
            <article class="v7-open-book v7-diary-book" style="--cover-color:#5A3828">
              <div class="v7-book-spread">
                <div class="v7-book-page v7-book-left v7-ruled-paper">
                  <span class="v7-note-kicker">${escapeHtml(entry.date)}</span>
                  <h2 class="v7-book-title">${escapeHtml(entry.title[isZh ? 'zh' : 'en'])}</h2>
                  <div class="v7-book-divider"></div>
                  <div class="v7-diary-toc">
                    ${data.diaryEntries.map((d, idx) => `
                      <button type="button" class="v7-diary-tab${idx === entryIdx ? ' is-current' : ''}" data-diary="${idx}">
                        ${escapeHtml(`${d.date} · ${d.title[isZh ? 'zh' : 'en']}`)}
                      </button>
                    `).join('')}
                  </div>
                </div>
                <div class="v7-book-gutter" aria-hidden="true"></div>
                <div class="v7-book-page v7-book-right v7-ruled-paper">
                  <p class="v7-diary-hand">${escapeHtml(entry.excerpt[isZh ? 'zh' : 'en'])}</p>
                  ${entry.url ? `<p><a class="v7-ink-link" href="${escapeHtml(entry.url)}">${isZh ? '阅读这篇个人随笔全文 →' : 'Read full personal writing →'}</a></p>` : ''}
                  <div class="v7-page-turn-bar">
                    <button type="button" class="v7-corner-turn" id="v7-diary-prev" ${entryIdx === 0 ? 'disabled' : ''}>
                      ${isZh ? '← 前一页' : '← Earlier page'}
                    </button>
                    <span class="v7-page-folio">${entryIdx + 1} / ${data.diaryEntries.length}</span>
                    <button type="button" class="v7-corner-turn" id="v7-diary-next" ${entryIdx >= data.diaryEntries.length - 1 ? 'disabled' : ''}>
                      ${isZh ? '后一页 →' : 'Next page →'}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          `}
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelector('#v7-unclasp-btn')?.addEventListener('click', () => {
      clasped = false;
      sfx.playSecretLatch();
      render();
    });
    mountEl.querySelectorAll('[data-diary]').forEach((btn) => {
      btn.addEventListener('click', () => {
        entryIdx = Number(btn.dataset.diary);
        sfx.playPageTurn();
        render();
      });
    });
    mountEl.querySelector('#v7-diary-prev')?.addEventListener('click', () => {
      if (entryIdx > 0) { entryIdx--; sfx.playPageTurn(); render(); }
    });
    mountEl.querySelector('#v7-diary-next')?.addEventListener('click', () => {
      if (entryIdx < data.diaryEntries.length - 1) { entryIdx++; sfx.playPageTurn(); render(); }
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playSecretLatch();
  render();
}

// ---------------------------------------------------------------------------
// 6. GEEK WORKSHOP · THE OLD COMPUTER (WORKBENCH OS 7.0 INSIDE PAINTED CRT)
// ---------------------------------------------------------------------------
function mountVintageComputer(mountEl, { station, data, getLang, sfx, onExit }) {
  let poweredOn = true;
  let activeWin = 'explorer'; // 'explorer' | 'terminal' | 'edadreams' | 'lingloom'
  let selectedAppIdx = 0;
  let hunchText = '';
  let hunchUnlocked = false;
  let edaPicked = new Set(['c1']);
  let lingIdx = 0;
  let lingFlipped = false;

  const edaClues = [
    { id: 'c1', cost: 3, truth: true, en: 'Raw missing-person email sample (hidden lead)', zh: '原始报案邮件样本（含关键隐藏线索）' },
    { id: 'c2', cost: 4, truth: false, en: 'Generic web search: namesake old news noise', zh: '宽泛全网搜索：重名旧闻干扰项' },
    { id: 'c3', cost: 4, truth: true, en: 'Corporate & domain WHOIS registration record', zh: '企业与域名注册档案记录' },
    { id: 'c4', cost: 3, truth: true, en: 'Server login log (prerequisite for phone forensics)', zh: '服务器登录日志（解锁手机取证前置条件）' },
  ];

  const lingCards = [
    { lang: 'Japanese · 日语', front: '飲む (のむ / nomu)', back: 'To drink — e.g. 朝、静かな部屋でコーヒーを飲む。(FSRS interval: 4d -> 11d)' },
    { lang: 'Spanish · 西语', front: 'gustar (me gusta…)', back: 'To be pleasing to — subject sits after the verb: “Me gustan los senderos de montaña.” (FSRS: 6d -> 15d)' },
    { lang: 'French · 法语', front: 'commander', back: 'To order (at a bistro) / command — “Je voudrais commander un thé chaud.” (FSRS: 3d -> 8d)' },
  ];

  const termLines = [
    'Workbench OS 7.0 (CRT-Phosphor tty0) · Type "help" or click a command chip.',
    'yuxin@workbench ~ % ls projects/',
    'mind-imprint  knoweia  epub-reader  edadreams  lingloom  vocab-builder  career-suite',
  ];

  function runTerminalCmd(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    const low = cmd.toLowerCase();
    termLines.push(`yuxin@workbench ~ % ${cmd}`);
    if (low === 'help') {
      termLines.push('Commands: ls | whoami | stack | open <project> | edadreams | clear');
    } else if (low === 'ls') {
      termLines.push(data.computerApps.map((a) => a.cmd).join('  '));
    } else if (low === 'whoami') {
      termLines.push('Yuxin Hou · PKU Computational Sociology PhD & Princeton VSRC (2026-27) · Builder.');
    } else if (low === 'stack') {
      termLines.push('Rust + Tauri + SQLite · Python FastAPI + Agents · TypeScript/Web · R/Stata/Py Social Science.');
    } else if (low === 'clear') {
      termLines.length = 0;
    } else if (low === 'edadreams' || low === 'play edadreams') {
      activeWin = 'edadreams';
      termLines.push('Launching EdaDreams.exe inside CRT workspace...');
    } else if (low.startsWith('open ')) {
      const target = low.replace(/^open\s+/, '').trim();
      const idx = data.computerApps.findIndex((a) => a.cmd.includes(target) || a.id.includes(target));
      if (idx >= 0) {
        selectedAppIdx = idx;
        activeWin = 'explorer';
        termLines.push(`Opened ${data.computerApps[idx].name.en} in Finder.`);
      } else {
        termLines.push(`open: unknown target "${target}". Try: open mind-imprint`);
      }
    } else {
      termLines.push(`zsh: command not found: ${cmd} (type "help")`);
    }
    while (termLines.length > 9) termLines.shift();
  }

  function render() {
    const isZh = getLang() === 'zh';
    const app = data.computerApps[selectedAppIdx] || data.computerApps[0];

    let winBodyHtml = '';
    if (activeWin === 'explorer') {
      winBodyHtml = `
        <div class="v7-os-split">
          <div class="v7-os-sidebar" role="listbox" aria-label="Software applications">
            ${data.computerApps.map((a, idx) => `
              <button type="button" role="option" aria-selected="${idx === selectedAppIdx ? 'true' : 'false'}"
                class="v7-os-file${idx === selectedAppIdx ? ' is-selected' : ''}" data-app-idx="${idx}">
                <span class="v7-os-glyph">[${idx + 1}]</span>
                <span>${escapeHtml(a.name[isZh ? 'zh' : 'en'])}</span>
              </button>
            `).join('')}
          </div>
          <div class="v7-os-detail">
            <div class="v7-os-detail-head">
              <strong>${escapeHtml(app.name[isZh ? 'zh' : 'en'])}</strong>
              <span class="v7-os-badge">${escapeHtml(app.kind[isZh ? 'zh' : 'en'])}</span>
            </div>
            <p>${escapeHtml(app.summary[isZh ? 'zh' : 'en'])}</p>
            ${app.id === 'app-mind-imprint' ? `
              <div class="v7-os-miniapp">
                <label for="v7-hunch-input">${isZh ? '现场体验「先写人类判断，再解锁 AI 追问」：' : 'Try Mind Imprint’s rule — write your own hunch first to unseal AI inquiry:'}</label>
                <div class="v7-os-input-row">
                  <input id="v7-hunch-input" type="text" value="${escapeHtml(hunchText)}" placeholder="${isZh ? '输入一句你的独立判断…' : 'Type a one-line hunch first...'}" />
                  <button type="button" id="v7-hunch-btn">${isZh ? '落墨解锁' : 'Commit Hunch'}</button>
                </div>
                ${hunchUnlocked ? `<div class="v7-os-socratic">${isZh ? 'AI 苏格拉底卡已解锁：「如果要用观测数据证伪你刚才的判断，最关键的反例会出现在哪一类人群？」' : 'Socratic Card Unsealed: “What observable subgroup would most sharply falsify your initial hunch?”'}</div>` : ''}
              </div>
            ` : ''}
            ${app.playable === 'edadreams' ? `<button type="button" class="v7-os-run-btn" data-switch-win="edadreams">${isZh ? '▶ 在终端运行 EdaDreams 10-Token 探案游戏' : '▶ Launch EdaDreams.exe (10-Token Case)'}</button>` : ''}
            ${app.playable === 'lingloom' || app.playable === 'vocab' ? `<button type="button" class="v7-os-run-btn" data-switch-win="lingloom">${isZh ? '▶ 打开词卡与自然拼读练习器' : '▶ Open Interactive Flashcard & Phonics Deck'}</button>` : ''}
            <div class="v7-os-links">
              <a href="${escapeHtml(app.url)}"${app.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '打开项目 / 应用 ↗' : 'Open project / live app ↗'}</a>
              ${app.articleUrl && app.articleUrl !== app.url ? `<a href="${escapeHtml(app.articleUrl)}">${isZh ? '设计文章 →' : 'Design write-up →'}</a>` : ''}
              ${app.repoUrl && app.repoUrl !== app.url ? `<a href="${escapeHtml(app.repoUrl)}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}
            </div>
          </div>
        </div>
      `;
    } else if (activeWin === 'terminal') {
      winBodyHtml = `
        <div class="v7-os-terminal">
          <div class="v7-term-log" id="v7-term-log">
            ${termLines.map((ln) => `<div>${escapeHtml(ln)}</div>`).join('')}
          </div>
          <form class="v7-term-form" id="v7-term-form">
            <label for="v7-term-input" class="v7-term-prompt">%</label>
            <input id="v7-term-input" type="text" autocomplete="off" spellcheck="false" placeholder="${isZh ? '输入命令并回车（如 help, ls, whoami, stack, edadreams）' : 'Type command + Enter (help, ls, whoami, stack, edadreams)'}" />
          </form>
          <div class="v7-term-chips">
            ${['help', 'ls', 'whoami', 'stack', 'open mind-imprint', 'edadreams'].map((c) => `<button type="button" data-cmd="${c}">${c}</button>`).join('')}
          </div>
        </div>
      `;
    } else if (activeWin === 'edadreams') {
      let used = 0;
      let truthCount = 0;
      for (const c of edaClues) {
        if (edaPicked.has(c.id)) {
          used += c.cost;
          if (c.truth) truthCount++;
        }
      }
      const solved = used <= 10 && truthCount === 3;
      winBodyHtml = `
        <div class="v7-os-edadreams">
          <div class="v7-eda-bar">
            <strong>EDADREAMS MYSTERY CONSOLE · CASE #01 (ENGINEER EDA)</strong>
            <span class="${used > 10 ? 'is-over' : ''}">CONTEXT WINDOW: ${used} / 10 TOK</span>
          </div>
          <p class="v7-eda-desc">${isZh ? '勾选线索装入 10 格上下文窗口（装齐全部 3 条真实前置证据且不超载即可破案）：' : 'Load all 3 genuine prerequisite leads without overflowing the 10-token context window:'}</p>
          <div class="v7-eda-list">
            ${edaClues.map((c) => `
              <button type="button" class="v7-eda-clue${edaPicked.has(c.id) ? ' is-on' : ''}" data-clue="${c.id}">
                <span>[${edaPicked.has(c.id) ? 'LOADED' : 'IDLE'}]</span>
                <span>${escapeHtml(isZh ? c.zh : c.en)}</span>
                <strong>${c.cost} TOK</strong>
              </button>
            `).join('')}
          </div>
          <div class="v7-eda-status">
            ${used > 10
              ? (isZh ? '上下文窗口溢出（>10 TOK）！请卸载重名旧闻干扰项。' : 'Context overflow (>10 TOK)! Unload generic namesake noise.')
              : solved
                ? (isZh ? '破案成功！邮件 + 域名记录 + 登录日志在 10/10 预算内完整锁定手机取证链。' : 'CASE SOLVED (10/10 TOK): Email + WHOIS + Login log unlocked phone forensics cleanly!')
                : (isZh ? `已装入 ${truthCount}/3 条有效证据。` : `${truthCount}/3 true leads loaded in context.`)}
            <a href="/projects/edadreams/">${isZh ? '阅读游戏设计全文 →' : 'Read EdaDreams design →'}</a>
          </div>
        </div>
      `;
    } else {
      const card = lingCards[lingIdx];
      winBodyHtml = `
        <div class="v7-os-ling">
          <div class="v7-eda-bar">
            <strong>LINGLOOM FSRS + VOCAB-BUILDER PHONICS</strong>
            <span>${escapeHtml(card.lang)}</span>
          </div>
          <button type="button" class="v7-os-flashcard" id="v7-ling-flip">
            <span class="v7-fc-tag">${lingFlipped ? 'MEANING & FSRS SCHEDULE' : 'TAP TO FLIP 3x5 CARD'}</span>
            <strong>${escapeHtml(lingFlipped ? card.back : card.front)}</strong>
          </button>
          <div class="v7-os-phonics-row">
            <span>Phonics Unit 1 (On the Farm): <code>sh · ee · p</code> (/ʃiːp/) vs. <code>sh · i · p</code> · <code>c · a · t · s</code></span>
            <button type="button" id="v7-ling-next">${isZh ? '下一张词卡 →' : 'Next card →'}</button>
          </div>
        </div>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-crt-desk-scene" style="background-image:url('/assets/lab/v7/art/closeup-computer.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
        </div>

        <div class="v7-crt-screen-bezel${poweredOn ? ' is-on' : ' is-off'}" role="region" aria-label="Workbench OS 7.0 Desktop Computer">
          ${poweredOn ? `
            <div class="v7-os-desktop">
              <header class="v7-os-menubar" role="tablist" aria-label="Workbench OS applications">
                <span class="v7-os-apple">WorkbenchOS 7.0</span>
                <button type="button" role="tab" aria-selected="${activeWin === 'explorer' ? 'true' : 'false'}" class="${activeWin === 'explorer' ? 'is-active' : ''}" data-switch-win="explorer">${isZh ? '软件作品库' : 'Projects'}</button>
                <button type="button" role="tab" aria-selected="${activeWin === 'terminal' ? 'true' : 'false'}" class="${activeWin === 'terminal' ? 'is-active' : ''}" data-switch-win="terminal">Terminal.zsh</button>
                <button type="button" role="tab" aria-selected="${activeWin === 'edadreams' ? 'true' : 'false'}" class="${activeWin === 'edadreams' ? 'is-active' : ''}" data-switch-win="edadreams">EdaDreams.exe</button>
                <button type="button" role="tab" aria-selected="${activeWin === 'lingloom' ? 'true' : 'false'}" class="${activeWin === 'lingloom' ? 'is-active' : ''}" data-switch-win="lingloom">Lingloom</button>
              </header>
              <div class="v7-os-window">
                ${winBodyHtml}
              </div>
            </div>
          ` : `
            <div class="v7-crt-sleeping">
              <span>${isZh ? 'CRT 显像管已断电 · 点击右下角电源键开机' : 'CRT Phosphor Off · Press power switch below to boot'}</span>
            </div>
          `}
          <div class="v7-crt-scanlines" aria-hidden="true"></div>
        </div>

        <button type="button" class="v7-crt-power-btn${poweredOn ? ' is-on' : ''}" id="v7-crt-power"
          aria-pressed="${poweredOn ? 'true' : 'false'}"
          title="${isZh ? '按下显像管电源开关' : 'Press CRT monitor power switch'}">
          <span class="v7-sr-only">${isZh ? '显示器电源开关' : 'Monitor power button'}</span>
        </button>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelector('#v7-crt-power').addEventListener('click', () => {
      poweredOn = !poweredOn;
      sfx.playCrtPower(poweredOn);
      render();
    });

    mountEl.querySelectorAll('[data-switch-win]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeWin = btn.dataset.switchWin;
        sfx.playKeyClack();
        render();
        if (activeWin === 'terminal') mountEl.querySelector('#v7-term-input')?.focus();
      });
    });

    mountEl.querySelectorAll('[data-app-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedAppIdx = Number(btn.dataset.appIdx);
        sfx.playKeyClack();
        render();
      });
    });

    const hunchInput = mountEl.querySelector('#v7-hunch-input');
    if (hunchInput) {
      hunchInput.addEventListener('keydown', () => sfx.playKeyClack());
      hunchInput.addEventListener('input', (e) => { hunchText = e.target.value; });
    }
    mountEl.querySelector('#v7-hunch-btn')?.addEventListener('click', () => {
      if (!hunchText.trim()) hunchText = isZh ? '可持续叙事的效果取决于受众原有的风险感知框架。' : 'Framing effects depend on prior risk beliefs.';
      hunchUnlocked = true;
      sfx.playKeyClack();
      render();
    });

    const termInput = mountEl.querySelector('#v7-term-input');
    if (termInput) {
      termInput.addEventListener('keydown', () => sfx.playKeyClack());
    }
    mountEl.querySelector('#v7-term-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = termInput?.value || '';
      runTerminalCmd(val);
      sfx.playKeyClack();
      render();
      mountEl.querySelector('#v7-term-input')?.focus();
    });
    mountEl.querySelectorAll('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runTerminalCmd(btn.dataset.cmd);
        sfx.playKeyClack();
        render();
      });
    });

    mountEl.querySelectorAll('[data-clue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.clue;
        if (edaPicked.has(id)) edaPicked.delete(id);
        else edaPicked.add(id);
        sfx.playKeyClack();
        render();
      });
    });

    mountEl.querySelector('#v7-ling-flip')?.addEventListener('click', () => {
      lingFlipped = !lingFlipped;
      sfx.playPageTurn();
      render();
    });
    mountEl.querySelector('#v7-ling-next')?.addEventListener('click', () => {
      lingIdx = (lingIdx + 1) % lingCards.length;
      lingFlipped = false;
      sfx.playKeyClack();
      render();
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playCrtPower(true);
  render();
  return null;
}

// ---------------------------------------------------------------------------
// 7. GEEK WORKSHOP · HARDWARE WORKBENCH & PARTS TRAY
// ---------------------------------------------------------------------------
function mountHardwareBench(mountEl, { station, data, getLang, sfx, reducedMotion, onExit }) {
  let benchOn = true;
  let rigIdx = 0;
  let wakeActive = false;
  let caliperMm = 42.5;
  let rafId = 0;
  let phase = 0;

  function drawScope() {
    const c = mountEl.querySelector('#v7-scope-canvas');
    if (c) {
      const g = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      g.fillStyle = '#10261e';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(110, 210, 165, 0.16)';
      g.lineWidth = 1;
      for (let x = 0; x < w; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

      if (benchOn) {
        g.strokeStyle = '#6cf0b2';
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 0; x < w; x++) {
          const t = (x / w) * Math.PI * 6 + phase;
          const amp = rigIdx === 0 ? 18 : rigIdx === 1 ? (wakeActive ? 26 : 9) : 14;
          const mod = rigIdx === 0 ? Math.sin(t * 2.5) * 6 : (wakeActive ? Math.cos(t * 4.1) * 7 : 0);
          const y = h * 0.5 + Math.sin(t) * amp + mod;
          if (x === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      } else {
        g.strokeStyle = 'rgba(108, 240, 178, 0.45)';
        g.beginPath();
        g.moveTo(0, h * 0.5);
        g.lineTo(w, h * 0.5);
        g.stroke();
      }
    }
    if (!reducedMotion) {
      phase += 0.08;
      rafId = requestAnimationFrame(drawScope);
    }
  }

  function render() {
    cancelAnimationFrame(rafId);
    const isZh = getLang() === 'zh';
    const rig = data.hardwareProjects[rigIdx];

    mountEl.innerHTML = `
      <div class="v7-closeup-scene" style="background-image:url('/assets/lab/v7/art/closeup-workbench.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-rig-tabs" role="tablist" aria-label="${isZh ? '实验台硬件模块' : 'Workbench hardware rigs'}">
            ${data.hardwareProjects.map((r, i) => `
              <button type="button" role="tab" aria-selected="${i === rigIdx ? 'true' : 'false'}"
                class="v7-issue-tab${i === rigIdx ? ' is-active' : ''}" data-rig="${i}">
                ${escapeHtml(`${r.code} · ${r.name[isZh ? 'zh' : 'en'].split('·')[0].trim()}`)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="v7-esd-mat-grid">
          <div class="v7-bench-instrument">
            <div class="v7-scope-header">
              <span>BENCH OSCILLOSCOPE · CH1/CH2</span>
              <button type="button" class="v7-toggle-switch${benchOn ? ' is-on' : ''}" id="v7-bench-toggle" aria-pressed="${benchOn ? 'true' : 'false'}">
                ${benchOn ? (isZh ? '总线电源：开' : 'BUS POWER: ON') : (isZh ? '总线电源：关' : 'BUS POWER: OFF')}
              </button>
            </div>
            <canvas id="v7-scope-canvas" width="336" height="96"></canvas>

            ${rig.image ? `
              <figure class="v7-hw-photo">
                <img src="${escapeHtml(rig.image)}" alt="${escapeHtml(rig.imageCaption[isZh ? 'zh' : 'en'])}" loading="lazy" />
                <figcaption>${escapeHtml(rig.imageCaption[isZh ? 'zh' : 'en'])}</figcaption>
              </figure>
            ` : `
              <div class="v7-caliper-widget">
                <label for="v7-caliper-range">${isZh ? `黄铜游标卡尺读数：${caliperMm.toFixed(1)} mm` : `Brass Vernier Caliper Reading: ${caliperMm.toFixed(1)} mm`}</label>
                <input id="v7-caliper-range" type="range" min="0" max="100" step="0.5" value="${caliperMm}" />
              </div>
            `}
          </div>

          <article class="v7-hw-schematic-card">
            <span class="v7-ms-tag">${escapeHtml(`${rig.code} · ${rig.spec[isZh ? 'zh' : 'en']}`)}</span>
            <h2>${escapeHtml(rig.name[isZh ? 'zh' : 'en'])}</h2>
            <p>${escapeHtml(rig.summary[isZh ? 'zh' : 'en'])}</p>

            ${rig.id === 'hw-supernono' ? `
              <div class="v7-hw-test-box">
                <button type="button" class="v7-brass-bell-btn" id="v7-wake-test">
                  ${wakeActive
                    ? (isZh ? '语音问答中（回声门控已锁定扬声器防自打断）· 点击切回持续转写' : 'Voice Q&A Active (Speaker Echo-Gate Engaged) · Click to resume transcript')
                    : (isZh ? '测试唤醒词「嘿 Nono」切换双语音路由' : 'Trigger “Hey Nono” Wake-Word Audio Router')}
                </button>
              </div>
            ` : ''}

            <footer class="v7-broadsheet-foot">
              <a class="v7-ink-link" href="${escapeHtml(rig.url)}">${isZh ? '查看完整架构与硬件说明 →' : 'Read full hardware & system architecture →'}</a>
            </footer>
          </article>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelector('#v7-bench-toggle').addEventListener('click', () => {
      benchOn = !benchOn;
      sfx.playSwitchSnap();
      render();
    });
    mountEl.querySelectorAll('[data-rig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rigIdx = Number(btn.dataset.rig);
        sfx.playSwitchSnap();
        render();
      });
    });
    mountEl.querySelector('#v7-wake-test')?.addEventListener('click', () => {
      wakeActive = !wakeActive;
      sfx.playSwitchSnap();
      render();
    });
    mountEl.querySelector('#v7-caliper-range')?.addEventListener('input', (e) => {
      caliperMm = Number(e.target.value);
      sfx.playGlobeTick(1);
      render();
    });

    drawScope();
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playSwitchSnap();
  render();

  return () => cancelAnimationFrame(rafId);
}

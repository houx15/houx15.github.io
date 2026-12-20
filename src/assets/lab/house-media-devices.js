// Medium-True Mechanical & Electronic Devices for /lab/house/ v5
// Vinyl Record & Turntable · Cassette Studio Deck · CRT Television · Laptop Tiny Desktop · Monitor OS · Nixie Chronometer · Gashapon Machine
import { escapeHtml } from './lab-common.js';
import {
  renderPrintedLinks,
  renderDiscoveryStampBadge,
  renderTabletopControls,
  wireCommonControls,
} from './house-panels.js';

export function renderDeviceMedium(root, medium, ctx) {
  switch (medium) {
    case 'vinyl-turntable':
      renderVinylTurntable(root, ctx);
      return true;
    case 'cassette-tape-deck':
      renderCassetteDeck(root, ctx);
      return true;
    case 'crt-television':
      renderCrtTelevision(root, ctx);
      return true;
    case 'laptop-desktop':
      renderLaptopTinyDesktop(root, ctx);
      return true;
    case 'monitor-os':
      renderMonitorWorkspace(root, ctx);
      return true;
    case 'nixie-chronometer':
      renderNixieChronometer(root, ctx);
      return true;
    case 'gashapon-machine':
      renderGashaponMachine(root, ctx);
      return true;
    default:
      return false;
  }
}

// 1. VINYL RECORD, ILLUSTRATED SLEEVE & SPINNING TURNTABLE (obj-time-essay)
function renderVinylTurntable(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';

  const tracks = [
    {
      side: 'SIDE A · 01',
      title: zh ? '第一轨 · 缓慢的人类转速' : 'Track I · Unhurried Human Cadence',
      passage: zh
        ? '“在飞速演进的技术工作旁边，诚实与缓慢的人类节奏同样重要。”'
        : '“Beside fast technological work, honest and unhurried human cadence still matters.”',
      armDeg: 24,
    },
    {
      side: 'SIDE A · 02',
      title: zh ? '第二轨 · 带着重量前行' : 'Track II · Carrying Weight Forward',
      passage: zh
        ? '“有些悲伤不会被效率消解，我们只是在时间的纹路里学会带着它继续前行。”'
        : '“Time does not erase every weight—in its grooves we learn how to carry on at a gentler rhythm.”',
      armDeg: 31,
    },
    {
      side: 'SIDE B · 03',
      title: zh ? '第三轨 · 留给停顿的空白' : 'Track III · Room to Pause',
      passage: zh
        ? '“不是所有珍贵的事物都发生在毫秒之间；愿意停下来倾听，本身就是生活的一部分。”'
        : '“Not everything worth keeping happens at millisecond speed; pausing to listen is part of living.”',
      armDeg: 38,
    },
  ];

  // Physical states: 'in-sleeve' -> 'on-platter' -> 'playing'
  let discOnPlatter = false;
  let needleDown = false;
  let trackIdx = 0;

  function draw() {
    const tr = tracks[trackIdx];
    const spinning = discOnPlatter && needleDown && !reducedMotion;
    const armAngle = needleDown ? tr.armDeg : 0;

    root.innerHTML = `
      <div class="hm-scene hm-vinyl-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-turntable-bench">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Illustrated Cardboard LP Jacket + Lyric Inner Print -->
          <div class="hm-lp-jacket${discOnPlatter ? ' is-emptied' : ''}">
            <div class="hm-jacket-art">
              <p class="hm-jacket-cat">HOUX15 PRESSING · 33⅓ RPM</p>
              <h3>${escapeHtml(catalogItem.title[lang])}</h3>
              <p class="hm-jacket-sub">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
              <blockquote class="hm-jacket-lyric" id="hm-vinyl-lyric">${escapeHtml(needleDown ? tr.passage : catalogItem.summary[lang])}</blockquote>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </div>

            ${!discOnPlatter ? `
              <button type="button" class="hm-peeking-disc" id="hm-slide-disc" title="${zh ? '将黑胶唱片从封套抽出放上唱机' : 'Slide vinyl record out of sleeve onto turntable'}">
                <span class="hm-disc-label-mini"><span>${zh ? '抽出黑胶 →' : 'Slide LP out →'}</span></span>
              </button>
            ` : ''}
          </div>

          <!-- Carved Walnut Turntable Plinth, Platter & Brass Tonearm -->
          <div class="hm-plinth">
            <div class="hm-platter-well" id="hm-platter-well">
              <div class="hm-platter-mat"></div>
              <div class="hm-vinyl-disc${discOnPlatter ? ' is-mounted' : ''}${spinning ? ' is-spinning' : ''}${needleDown ? ' is-active' : ''}" id="hm-vinyl-disc">
                <div class="hm-vinyl-grooves"></div>
                <div class="hm-vinyl-center-label">
                  <small>${escapeHtml(tr.side)}</small>
                  <strong>${escapeHtml(tr.title)}</strong>
                  <span>33⅓ RPM</span>
                </div>
                <div class="hm-spindle-dot"></div>
              </div>
            </div>

            <!-- Pivoting S-Shaped Brass Tonearm -->
            <button type="button" class="hm-tonearm-wrap" id="hm-tonearm-btn"
              style="--arm-rot:${armAngle}deg"
              aria-label="${!discOnPlatter ? (zh ? '先把唱片放上唱盘' : 'Place record on platter first') : (needleDown ? (zh ? '抬起唱针' : 'Lift needle') : (zh ? '落下唱针播放' : 'Drop needle to play'))}">
              <span class="hm-arm-pivot"></span>
              <span class="hm-arm-rod"></span>
              <span class="hm-arm-headshell"></span>
            </button>

            <!-- Physical Brass Turntable Controls etched on Walnut Plinth -->
            <div class="hm-plinth-controls">
              ${!discOnPlatter ? `
                <button type="button" class="hm-brass-switch is-primary" data-vinyl-act="mount">
                  ${zh ? '1. 抽出黑胶放上唱盘' : '1. Slide LP onto platter'}
                </button>
              ` : !needleDown ? `
                <button type="button" class="hm-brass-switch is-primary" data-vinyl-act="drop">
                  ${zh ? '2. 落下唱针 (33⅓ RPM)' : '2. Drop needle (33⅓ RPM)'}
                </button>
                <button type="button" class="hm-brass-switch" data-vinyl-act="sleeve">
                  ${zh ? '收回封套' : 'Return to sleeve'}
                </button>
              ` : `
                ${tracks.map((t, i) => `
                  <button type="button" class="hm-brass-switch${i === trackIdx ? ' is-lit' : ''}" data-vinyl-track="${i}">
                    ${zh ? `第 ${i + 1} 轨` : `Trk ${i + 1}`}
                  </button>
                `).join('')}
                <button type="button" class="hm-brass-switch" data-vinyl-act="lift">
                  ${zh ? '抬起唱针' : 'Lift needle'}
                </button>
              `}
            </div>
            <p class="hm-plinth-status" aria-live="polite">
              ${!discOnPlatter
                ? (zh ? '唱片尚在纸封套中 · 点击黑胶边缘或按钮抽上转盘' : 'LP tucked in paper jacket · Slide record onto platter')
                : (needleDown
                  ? (zh
                    ? `正在旋转：${tr.title}${sound.isEnabled() ? '（温暖和弦播放中）' : '（开启右上音效可听模拟和弦）'}`
                    : `Spinning: ${tr.title}${sound.isEnabled() ? ' (warm vinyl chord playing)' : ' (enable Sound for warm analog audio)'}`)
                  : (zh ? '黑胶已就位 · 点击黄铜唱臂或按钮落针旋转' : 'Vinyl seated on platter · Click tonearm or Drop needle'))}
            </p>
          </div>
        </div>
      </div>
    `;

    const mountDisc = () => {
      sound.pageTurn();
      discOnPlatter = true;
      draw();
    };
    const dropNeedle = (idx = trackIdx) => {
      discOnPlatter = true;
      needleDown = true;
      trackIdx = idx;
      sound.needleDrop(trackIdx);
      onTuanziSpeak(zh ? `唱针落下，正在慢速旋转：${tracks[trackIdx].title}` : `Needle dropped on groove: ${tracks[trackIdx].title}`);
      draw();
    };
    const liftNeedle = () => {
      needleDown = false;
      sound.needleLift();
      draw();
    };

    root.querySelector('#hm-slide-disc')?.addEventListener('click', mountDisc);
    root.querySelector('[data-vinyl-act="mount"]')?.addEventListener('click', mountDisc);
    root.querySelector('[data-vinyl-act="drop"]')?.addEventListener('click', () => dropNeedle(trackIdx));
    root.querySelector('[data-vinyl-act="lift"]')?.addEventListener('click', liftNeedle);
    root.querySelector('[data-vinyl-act="sleeve"]')?.addEventListener('click', () => {
      sound.needleLift();
      discOnPlatter = false;
      needleDown = false;
      draw();
    });
    root.querySelector('#hm-tonearm-btn')?.addEventListener('click', () => {
      if (!discOnPlatter) mountDisc();
      else if (!needleDown) dropNeedle(trackIdx);
      else liftNeedle();
    });
    root.querySelector('#hm-vinyl-disc')?.addEventListener('click', () => {
      if (discOnPlatter && !needleDown) dropNeedle(trackIdx);
      else if (needleDown) dropNeedle((trackIdx + 1) % tracks.length);
    });
    root.querySelectorAll('[data-vinyl-track]').forEach((b) => {
      b.addEventListener('click', () => dropNeedle(Number(b.dataset.vinylTrack)));
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.needleLift();
        onClose();
      },
    });
  }

  draw();
}

// 2. CASSETTE TAPE & BRUSHED-ALUMINUM STUDIO DECK (obj-podcast-cutter · 涌现FM)
function renderCassetteDeck(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';

  let inserted = false;
  let playing = false;
  const spliced = new Set();

  const segments = [
    { id: 'intro', cut: false, sec: 0, label: zh ? '00:00 开场问候' : '00:00 Intro' },
    { id: 'c1', cut: true, sec: 14, label: zh ? '14s 嗯…停顿 (AI 标红)' : '14s pause (AI mark)' },
    { id: 'mid', cut: false, sec: 0, label: zh ? '核心对谈 · 涌现FM' : 'Core dialogue · 涌现FM' },
    { id: 'c2', cut: true, sec: 22, label: zh ? '22s 重复口癖 (AI 标红)' : '22s repeat (AI mark)' },
    { id: 'out', cut: false, sec: 0, label: zh ? '片尾音乐' : 'Outro' },
  ];

  function draw() {
    const trimmedSec = [...spliced].reduce((acc, id) => {
      const s = segments.find((x) => x.id === id);
      return acc + (s ? s.sec : 0);
    }, 0);
    const reelsSpin = inserted && playing && !reducedMotion;

    root.innerHTML = `
      <div class="hm-scene hm-deck-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-studio-deck">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <div class="hm-deck-faceplate">
            <div class="hm-deck-toprow">
              <div class="hm-deck-brand">
                <span class="hm-onair-lamp${playing ? ' is-on' : ''}">ON AIR</span>
                <strong>涌现FM · MASTER SPLICE DECK</strong>
              </div>
              <div class="hm-vu-pair" aria-hidden="true">
                <div class="hm-vu-meter${reelsSpin ? ' is-bouncing' : ''}"><span>VU L</span><i></i></div>
                <div class="hm-vu-meter${reelsSpin ? ' is-bouncing is-alt' : ''}"><span>VU R</span><i></i></div>
              </div>
            </div>

            <!-- Smoked Acrylic Cassette Compartment + Floating Cassette when Ejected -->
            <div class="hm-cassette-stage">
              <div class="hm-cassette-well${inserted ? ' has-tape' : ''}">
                <div class="hm-cassette-shell${inserted ? ' is-inserted' : ' is-floating'}" id="hm-cassette-shell">
                  <div class="hm-cassette-label">
                    <span>涌现FM · 小猴monkey · SIDE A</span>
                    <strong>${escapeHtml(catalogItem.title[lang])}</strong>
                  </div>
                  <div class="hm-cassette-window">
                    <span class="hm-tape-hub${reelsSpin ? ' is-turning' : ''}"><i></i></span>
                    <span class="hm-tape-ribbon"></span>
                    <span class="hm-tape-hub${reelsSpin ? ' is-turning' : ''}"><i></i></span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Chunky Mechanical Piano-Key Transport Switches -->
            <div class="hm-piano-keys">
              ${!inserted ? `
                <button type="button" class="hm-piano-key is-accent" data-deck="insert">
                  ${zh ? '[ LOAD ] 推入磁带入舱' : '[ LOAD ] Push Cassette Into Deck'}
                </button>
              ` : `
                <button type="button" class="hm-piano-key${playing ? ' is-down' : ' is-accent'}" data-deck="play">
                  ${playing ? (zh ? '[ PAUSE ] 暂停转轮' : '[ PAUSE ] Pause Reels') : (zh ? '[ PLAY ] 按下播放键' : '[ PLAY ] Press Play Key')}
                </button>
                <button type="button" class="hm-piano-key" data-deck="eject">
                  ${zh ? '[ EJECT ] 弹出磁带' : '[ EJECT ] Eject Tape'}
                </button>
              `}
            </div>

            <!-- Magnetic Tape Splicing Block (Approve AI timestamp cuts directly on the tape!) -->
            <div class="hm-splice-block">
              <p class="hm-splice-title">${zh ? '磁带剪辑导轨 · 点击红线剪除口癖（已剪 ' + trimmedSec + ' 秒）：' : 'MAGNETIC SPLICE RAIL · TAP RED MARKS TO TRIM (' + trimmedSec + 's TRIMMED):'}</p>
              <div class="hm-magnetic-strip">
                ${segments.map((s) => s.cut ? `
                  <button type="button" class="hm-tape-seg is-cutmark${spliced.has(s.id) ? ' is-snipped' : ''}" data-splice="${s.id}">
                    ${escapeHtml(s.label)}
                  </button>
                ` : `<span class="hm-tape-seg">${escapeHtml(s.label)}</span>`).join('')}
              </div>
            </div>

            <div class="hm-deck-liner">
              <p>${escapeHtml(catalogItem.summary[lang])}</p>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </div>
          </div>
        </div>
      </div>
    `;

    const doInsert = () => {
      sound.cassetteClunk();
      inserted = true;
      playing = true;
      onTuanziSpeak(zh ? '咔哒！磁带入舱，走带轮开始转动啦！' : 'Clunk! Cassette loaded and tape reels are turning!');
      draw();
    };

    root.querySelector('#hm-cassette-shell')?.addEventListener('click', () => {
      if (!inserted) doInsert();
    });
    root.querySelector('[data-deck="insert"]')?.addEventListener('click', doInsert);
    root.querySelector('[data-deck="play"]')?.addEventListener('click', () => {
      sound.cassetteClunk();
      playing = !playing;
      draw();
    });
    root.querySelector('[data-deck="eject"]')?.addEventListener('click', () => {
      sound.cassetteClunk();
      playing = false;
      inserted = false;
      draw();
    });
    root.querySelectorAll('[data-splice]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        const id = b.dataset.splice;
        if (spliced.has(id)) spliced.delete(id);
        else spliced.add(id);
        draw();
      });
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 3. WALNUT CRT TELEVISION WITH CATHODE WARM-UP (obj-edadreams)
function renderCrtTelevision(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';

  let powered = true;
  let justPoweredOn = true;
  const picked = new Set();

  const clues = [
    { id: 'c1', cost: 3, key: true, text: zh ? '[01] 门禁刷卡时间戳日志 (3 tok)' : '[01] Door-badge timestamp log (3 tok)' },
    { id: 'c2', cost: 4, key: false, text: zh ? '[02] 200 条无关群聊噪音 (4 tok)' : '[02] 200 noisy group-chat lines (4 tok)' },
    { id: 'c3', cost: 4, key: true, text: zh ? '[03] 数据库夜间导出回执 (4 tok)' : '[03] Nightly server export receipt (4 tok)' },
    { id: 'c4', cost: 3, key: true, text: zh ? '[04] 代理委托权限变更单 (3 tok)' : '[04] Agent delegation diff (3 tok)' },
  ];

  function draw() {
    const spent = [...picked].reduce((sum, id) => sum + (clues.find((c) => c.id === id)?.cost || 0), 0);
    const left = 10 - spent;
    const solved = picked.size === 3 && [...picked].every((id) => clues.find((c) => c.id === id)?.key);

    root.innerHTML = `
      <div class="hm-scene hm-tv-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-crt-cabinet">
          <div class="hm-tv-antennas" aria-hidden="true"><i></i><i></i></div>
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <div class="hm-tv-body">
            <!-- Curved Glass Cathode-Ray Tube Screen -->
            <div class="hm-crt-bezel">
              <div class="hm-crt-tube${powered ? ' is-on' : ' is-off'}${justPoweredOn && !reducedMotion ? ' is-warming' : ''}" id="hm-crt-tube">
                <div class="hm-crt-beam" aria-hidden="true"></div>
                ${powered ? `
                  <div class="hm-crt-phosphor">
                    <header class="hm-crt-head">
                      <span>CH-03 · EDADREAMS MYSTERY OS</span>
                      <span>CTX BUDGET: ${left}/10 TOK</span>
                    </header>
                    <h3 class="hm-crt-title">${escapeHtml(catalogItem.title[lang])}</h3>
                    <p class="hm-crt-desc">${escapeHtml(catalogItem.summary[lang])}</p>

                    <div class="hm-crt-clues">
                      ${clues.map((c) => `
                        <button type="button" class="hm-crt-line${picked.has(c.id) ? ' is-loaded' : ''}" data-crt-clue="${c.id}">
                          <span>${picked.has(c.id) ? '[LOADED]' : '[LOAD]'}</span>
                          <span>${escapeHtml(c.text)}</span>
                        </button>
                      `).join('')}
                    </div>

                    <p class="hm-crt-verdict" id="hm-crt-msg" aria-live="polite">
                      ${solved
                        ? (zh ? '★ 破案通过：3 条核心证据恰好装满 10 格上下文，零噪音污染！' : '★ CASE SOLVED: 3 true clues fit cleanly in 10 tokens with zero noise!')
                        : (zh ? '任务：在 10 格上下文预算内挑出 3 条真正关键的破案线索。' : 'Goal: Fit all 3 true clues inside the 10-token context window.')}
                    </p>

                    <div class="hm-crt-links">
                      ${renderPrintedLinks(catalogItem, houseData, lang)}
                    </div>
                  </div>
                ` : `
                  <div class="hm-crt-off-glass">
                    <span>${zh ? '电视已关机 · 拧右侧电源旋钮开机' : 'CRT OFF · Click brass POWER knob to warm up tube'}</span>
                  </div>
                `}
              </div>
            </div>

            <!-- Walnut Control Strip with Physical Rotary Knobs & Speaker Grille -->
            <aside class="hm-tv-sidepanel">
              <button type="button" class="hm-rotary-knob${powered ? ' is-on' : ''}" id="hm-tv-power"
                title="${powered ? (zh ? '拧动旋钮关闭电视并返回' : 'Turn rotary knob to power off TV') : (zh ? '拧动旋钮开启电视' : 'Turn rotary knob to power on TV')}">
                <span class="hm-knob-dial" aria-hidden="true"><i></i></span>
                <small>POWER</small>
              </button>
              <button type="button" class="hm-rotary-knob" id="hm-tv-reset"
                title="${zh ? '重置线索频道' : 'Reset clues channel'}">
                <span class="hm-knob-dial is-ch" aria-hidden="true"><i></i></span>
                <small>RESET CH</small>
              </button>
              <div class="hm-tv-grille" aria-hidden="true">
                <i></i><i></i><i></i><i></i><i></i><i></i>
              </div>
            </aside>
          </div>
        </div>
      </div>
    `;

    justPoweredOn = false;

    root.querySelector('#hm-tv-power')?.addEventListener('click', () => {
      if (powered) {
        sound.tvOff();
        powered = false;
        draw();
        setTimeout(() => onClose(), reducedMotion ? 0 : 240);
      } else {
        sound.tvOn();
        powered = true;
        justPoweredOn = true;
        draw();
      }
    });

    root.querySelector('#hm-tv-reset')?.addEventListener('click', () => {
      sound.click();
      picked.clear();
      if (!powered) {
        powered = true;
        justPoweredOn = true;
        sound.tvOn();
      }
      draw();
    });

    root.querySelectorAll('[data-crt-clue]').forEach((b) => {
      b.addEventListener('click', () => {
        const c = clues.find((x) => x.id === b.dataset.crtClue);
        if (!c) return;
        if (picked.has(c.id)) {
          sound.click();
          picked.delete(c.id);
          draw();
          return;
        }
        if (left < c.cost) {
          sound.click();
          const msg = root.querySelector('#hm-crt-msg');
          if (msg) msg.textContent = zh ? '[窗口溢出] 上下文预算不足！请先卸载一条噪音记录。' : '[WINDOW FULL] Out of context tokens! Unload a noisy file first.';
          return;
        }
        picked.add(c.id);
        const nowSolved = picked.size === 3 && [...picked].every((id) => clues.find((x) => x.id === id)?.key);
        if (nowSolved) {
          sound.secret();
          onTuanziSpeak(zh ? '荧幕破案成功！10 格上下文精准锁定真相！' : 'CRT case cracked inside 10 context tokens!');
        } else {
          sound.click();
        }
        draw();
      });
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.tvOff();
        onClose();
      },
    });
  }

  draw();
}

// 4. HINGED SILVER LAPTOP OPENING TO A TINY PLAYABLE DESKTOP (obj-knoweia)
function renderLaptopTinyDesktop(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let step = 0;
  const prompts = [
    {
      ask: zh ? '输入请求：直接帮我把 ZeroDivisionError 修好' : 'Ask Tutor: “Just fix the ZeroDivisionError for me”',
      reply: zh
        ? 'knoweia> 先别急着贴补丁：当 xs == [] 时 len(xs) 返回 0。调用方期待空列表返回 None、0.0，还是显式异常？'
        : 'knoweia> Hold on before patching: when xs == [], len(xs) is 0. Should your caller receive None, 0.0, or a ValueError?',
    },
    {
      ask: zh ? '回答导师：空列表应该返回 None' : 'Reply: “It should return None on empty input”',
      reply: zh
        ? 'knoweia> 很清晰！那在计算 sum(xs) / len(xs) 之前，只需一行什么守卫条件就能表达这个契约？'
        : 'knoweia> Crisp contract! Now what single guard clause before sum(xs) / len(xs) expresses that rule cleanly?',
    },
  ];

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-laptop-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-laptop-shell">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Hinged Aluminum Lid + Tiny Illustrated Desktop OS -->
          <div class="hm-laptop-lid">
            <div class="hm-laptop-camera" aria-hidden="true"></div>
            <div class="hm-tiny-desktop">
              <div class="hm-os-menubar">
                <span>KnoweiaOS · Python Tutor</span>
                <span>${escapeHtml(catalogItem.langBadge[lang])} · local-agent</span>
              </div>

              <div class="hm-os-workspace">
                <!-- Terminal Window -->
                <div class="hm-os-window is-dark">
                  <div class="hm-win-bar">
                    <span class="hm-win-dots"><i></i><i></i><i></i></span>
                    <span>knoweia_tutor.py — zsh</span>
                  </div>
                  <div class="hm-win-body">
                    <pre class="hm-os-code" tabindex="0">def mean_non_empty(xs):\n    return sum(xs) / len(xs)  # fails on []</pre>
                    ${step > 0 ? `<p class="hm-os-reply">${escapeHtml(prompts[0].reply)}</p>` : ''}
                    ${step > 1 ? `<p class="hm-os-reply is-second">${escapeHtml(prompts[1].reply)}</p>` : ''}
                    <div class="hm-os-prompt-row">
                      ${step < prompts.length ? `
                        <button type="button" class="hm-os-cmd-btn" id="hm-laptop-ask">
                          $ ${escapeHtml(prompts[step].ask)}
                        </button>
                      ` : `
                        <button type="button" class="hm-os-cmd-btn" id="hm-laptop-reset">
                          $ ${zh ? '重新开始苏格拉底对话' : 'Restart Socratic dialogue'}
                        </button>
                      `}
                    </div>
                  </div>
                </div>

                <!-- Sticky README Note Window on Desktop -->
                <div class="hm-os-window is-paper">
                  <div class="hm-win-bar">
                    <span>README.md</span>
                  </div>
                  <div class="hm-win-body">
                    <strong>${escapeHtml(catalogItem.title[lang])}</strong>
                    <p>${escapeHtml(catalogItem.summary[lang])}</p>
                    ${renderPrintedLinks(catalogItem, houseData, lang)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Hinged Aluminum Keyboard Deck & Trackpad -->
          <div class="hm-laptop-base" aria-hidden="true">
            <div class="hm-keybed"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
            <div class="hm-trackpad"></div>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#hm-laptop-ask')?.addEventListener('click', () => {
      sound.click();
      step = Math.min(prompts.length, step + 1);
      draw();
    });
    root.querySelector('#hm-laptop-reset')?.addEventListener('click', () => {
      sound.click();
      step = 0;
      draw();
    });
    wireCommonControls(root, ctx);
  }

  draw();
}

// 5. DESK MONITOR THINKING-CARD WORKSPACE (obj-mind-imprint)
function renderMonitorWorkspace(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  let draft = '';
  let unlocked = false;

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-monitor-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-monitor-rig">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-monitor-frame">
            <div class="hm-bezel-sticky" aria-hidden="true">${zh ? '先写直觉！' : 'Hunch 1st!'}</div>

            <div class="hm-monitor-glass">
              <header class="hm-mi-topbar">
                <strong>Mind Imprint · ${zh ? '结构化思维画布' : 'Thinking-Card Canvas'}</strong>
                <span>${escapeHtml(catalogItem.dateLabel[lang])}</span>
              </header>

              <div class="hm-mi-board">
                <!-- Card 1: Human Hunch First -->
                <div class="hm-mi-card is-human">
                  <span class="hm-card-pin" aria-hidden="true"></span>
                  <p class="hm-book-kicker">${zh ? '卡片 01 · 先写下我的判断' : 'CARD 01 · MY OWN JUDGMENT FIRST'}</p>
                  <label class="lab-sr-only" for="hm-mi-note">${zh ? '写下你的初步直觉' : 'Write your initial hunch'}</label>
                  <textarea id="hm-mi-note" class="hm-mi-input" rows="3" placeholder="${zh ? '在此写一句你的初步判断（或点下方速填）…' : 'Jot one line of your own hunch here (or tap sample ink)…'}">${escapeHtml(draft)}</textarea>
                  <div class="hm-mi-btnrow">
                    <button type="button" class="hm-ink-chip" id="hm-mi-sample">${zh ? '速填示例直觉' : 'Sample hunch'}</button>
                    <button type="button" class="hm-ink-chip is-solid" id="hm-mi-commit">${zh ? '钉上思考卡 →' : 'Pin my card →'}</button>
                  </div>
                </div>

                <!-- Card 2: AI Scaffolding Second -->
                <div class="hm-mi-card is-ai${unlocked ? ' is-unlocked' : ' is-sealed'}">
                  <span class="hm-card-pin" aria-hidden="true"></span>
                  <p class="hm-book-kicker">${zh ? '卡片 02 · AI 追问脚手架' : 'CARD 02 · AI SCAFFOLDING PROMPT'}</p>
                  ${unlocked ? `
                    <p class="hm-mi-aiout">${zh
                      ? `基于你的判断「${escapeHtml(draft.slice(0, 44))}」：如果换一个极端反例场景，这条前提还成立吗？`
                      : `Building on “${escapeHtml(draft.slice(0, 56))}”: what concrete counter-example would stress-test this assumption?`}</p>
                  ` : `
                    <p class="hm-mi-locked">${zh ? '暂未解锁：先在左侧卡片钉下哪怕半句自己的想法，AI 才会在后面补位。' : 'Sealed until you pin your own hunch on Card 01—keeping human judgment in front.'}</p>
                  `}
                  <div class="hm-mi-links">
                    ${renderPrintedLinks(catalogItem, houseData, lang)}
                  </div>
                </div>
              </div>
            </div>

            <div class="hm-monitor-chin">
              <span>HOUX15 STUDIO DISPLAY</span>
              <button type="button" class="hm-power-led" data-hm-close title="${escapeHtml(entry.returnLabel[lang])}">
                <i></i><span>STANDBY</span>
              </button>
            </div>
          </div>
          <div class="hm-monitor-stand" aria-hidden="true"></div>
        </div>
      </div>
    `;

    const area = root.querySelector('#hm-mi-note');
    root.querySelector('#hm-mi-sample')?.addEventListener('click', () => {
      sound.click();
      draft = zh ? '如果跳过自己动笔，流畅的生成文本很容易让人误以为自己已经想清楚了。' : 'Skipping my own rough draft makes fluent AI text masquerade as real understanding.';
      unlocked = true;
      draw();
    });
    root.querySelector('#hm-mi-commit')?.addEventListener('click', () => {
      const val = (area?.value || '').trim();
      sound.click();
      if (!val) {
        area?.focus();
        return;
      }
      draft = val;
      unlocked = true;
      onTuanziSpeak(zh ? '太棒了！先钉住自己的思考，再看 AI 的反问。' : 'Pinned! Your own judgment came first, AI prompt second.');
      draw();
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 6. BRASS NIXIE CHRONOMETER CABINET (secret-time-machine)
function renderNixieChronometer(root, ctx) {
  const { entry, houseData, lang, isNewDiscovery, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  const eras = houseData.timelineEras;
  let activeIdx = Math.max(0, eras.findIndex((e) => e.id === 'princeton'));

  function draw() {
    const cur = eras[activeIdx];
    const digits = String(cur.start || 2026).padStart(4, '0').slice(0, 4).split('');
    const dialAngle = (activeIdx / Math.max(1, eras.length - 1)) * 260 - 130;

    root.innerHTML = `
      <div class="hm-scene hm-chrono-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-brass-cabinet">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-brass-rivets" aria-hidden="true"><i></i><i></i><i></i><i></i></div>

          <!-- 4 Glowing Amber Glass Nixie Tubes -->
          <div class="hm-nixie-bank" aria-label="${escapeHtml(cur.period[lang])}">
            ${digits.map((d) => `<span class="hm-nixie-bulb"><b>${escapeHtml(d)}</b></span>`).join('')}
          </div>

          <!-- Rotary Brass Gear Wheel + Era Stops -->
          <div class="hm-chrono-mid">
            <button type="button" class="hm-gear-wheel" id="hm-chrono-step"
              style="--gear-rot:${dialAngle.toFixed(1)}deg"
              aria-label="${zh ? '转动黄铜年份齿轮切换到下一段经历' : 'Turn brass gear wheel to advance era'}">
              <span class="hm-gear-hand"></span>
            </button>

            <div class="hm-era-stops">
              ${eras.map((e, i) => `
                <button type="button" class="hm-brass-stop${i === activeIdx ? ' is-engaged' : ''}" data-era-idx="${i}">
                  ${escapeHtml(String(e.start))} · ${escapeHtml(e.title[lang].slice(0, zh ? 7 : 14))}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Printed Telegraph Paper Strip -->
          <div class="hm-telegraph-tape">
            <p class="hm-tape-period">${escapeHtml(cur.period[lang])} · ${escapeHtml(cur.kind[lang])}</p>
            <h3>${escapeHtml(cur.title[lang])}</h3>
            <p>${escapeHtml(cur.description[lang])}</p>
            ${(cur.links || []).length ? `<p class="hm-tape-links">${cur.links.map((l) => `<a class="hm-ink-link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.label[lang])} ↗</a>`).join(' ')}</p>` : ''}
          </div>
        </div>
      </div>
    `;

    root.querySelector('#hm-chrono-step')?.addEventListener('click', () => {
      sound.timeShift();
      activeIdx = (activeIdx + 1) % eras.length;
      const e = eras[activeIdx];
      onTuanziSpeak(zh ? `辉光管跳至 ${e.period.zh}：${e.title.zh}` : `Chronometer dialed to ${e.period.en}: ${e.title.en}`);
      draw();
    });
    root.querySelectorAll('[data-era-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.timeShift();
        activeIdx = Number(b.dataset.eraIdx);
        draw();
      });
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 7. GLASS-DOME GASHAPON MACHINE WITH ROTARY CRANK & POP-OPEN CAPSULE (secret-gashapon)
function renderGashaponMachine(root, ctx) {
  const { entry, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';

  // States: 'ready' -> 'cranking' -> 'dropped' -> 'popped'
  let phase = 'ready';
  let crankTurns = 0;
  let capIdx = 0;
  const spheres = [
    ['#e07a5f', 18, 56], ['#81b29a', 38, 66], ['#f2cc8f', 60, 62], ['#7aa7c7', 78, 54],
    ['#d98fb3', 26, 40], ['#f4a261', 50, 44], ['#64b6ac', 70, 38], ['#e9c46a', 42, 24],
    ['#c86d51', 62, 24], ['#8ab17d', 24, 24],
  ];

  function draw() {
    const cap = houseData.capsules[capIdx % houseData.capsules.length];
    const crankDeg = crankTurns * 360;

    root.innerHTML = `
      <div class="hm-scene hm-gasha-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-gasha-rig">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Illustrated Glass Globe + Terracotta Body + Rotary Brass Crank -->
          <div class="hm-gasha-tower">
            <div class="hm-gasha-cap"></div>
            <div class="hm-gasha-globe${phase === 'cranking' && !reducedMotion ? ' is-tumbling' : ''}">
              ${spheres.map(([col, lx, ty], i) => `
                <span class="hm-dome-ball" style="--ball-col:${col};left:${lx}%;top:${ty}%;--i:${i}"></span>
              `).join('')}
              <div class="hm-globe-shine" aria-hidden="true"></div>
            </div>

            <div class="hm-gasha-body">
              <p class="hm-gasha-plate">TUANZI CAPSULE · 1 TURN</p>
              <button type="button" class="hm-brass-crank" id="hm-gasha-crank"
                style="--crank-deg:${crankDeg}deg"
                aria-label="${zh ? '顺时针拧动黄铜旋钮掉出扭蛋' : 'Turn brass crank 360 degrees to drop a story capsule'}">
                <span class="hm-crank-bar"><i></i></span>
              </button>
              <p class="hm-crank-cue">${zh ? '点击或拧动黄铜把手 ↻' : 'Turn brass crank ↻'}</p>

              <div class="hm-gasha-chute">
                ${phase === 'dropped' ? `
                  <button type="button" class="hm-dropped-capsule" id="hm-pop-capsule">
                    <span class="hm-cap-half is-top" aria-hidden="true"></span>
                    <span class="hm-cap-half is-bot" aria-hidden="true"></span>
                    <small>${zh ? '点按掰开扭蛋！' : 'Tap to pop open!'}</small>
                  </button>
                ` : ''}
              </div>
            </div>
          </div>

          <!-- Popped Capsule Halves & Unfurled Crinkled Paper Fortune Slip -->
          <div class="hm-gasha-tray">
            ${phase === 'popped' ? `
              <div class="hm-popped-wrap">
                <div class="hm-open-shells" aria-hidden="true">
                  <span class="hm-shell-left"></span>
                  <span class="hm-shell-right"></span>
                </div>
                <article class="hm-fortune-slip">
                  <p class="hm-book-kicker">STORY CAPSULE #${escapeHtml(String(cap.face))}</p>
                  <h3>${escapeHtml(cap.title[lang])}</h3>
                  <p>${escapeHtml(cap.text[lang])}</p>
                  <div class="hm-fortune-actions">
                    <a class="hm-ink-link is-main" href="${escapeHtml(cap.url)}">${zh ? '顺着纸条线索去看看 →' : 'Follow this story thread →'}</a>
                    <button type="button" class="hm-ink-chip" id="hm-crank-again">${zh ? '再拧一颗 ↻' : 'Turn crank again ↻'}</button>
                  </div>
                </article>
              </div>
            ` : `
              <p class="hm-tray-prompt">
                ${phase === 'dropped'
                  ? (zh ? '咕噜！一颗双色扭蛋掉进了取物口——快点一下把它掰开！' : 'Clunk! A capsule dropped into the chute—tap it to pop open the two halves!')
                  : (zh ? '握住机器正面的黄铜把手拧一圈，摇出一颗记录煜欣真实经历的故事胶囊。' : 'Give the brass rotary crank a full turn to tumble the glass dome and drop a story capsule.')}
              </p>
            `}
          </div>
        </div>
      </div>
    `;

    const triggerCrank = () => {
      if (phase === 'cranking') return;
      sound.crankRatchet();
      crankTurns += 1;
      capIdx = (capIdx + 1) % houseData.capsules.length;
      if (reducedMotion) {
        phase = 'dropped';
        draw();
        return;
      }
      phase = 'cranking';
      draw();
      setTimeout(() => {
        phase = 'dropped';
        draw();
      }, 420);
    };

    root.querySelector('#hm-gasha-crank')?.addEventListener('click', triggerCrank);
    root.querySelector('#hm-crank-again')?.addEventListener('click', triggerCrank);
    root.querySelector('#hm-pop-capsule')?.addEventListener('click', () => {
      sound.capsulePop();
      phase = 'popped';
      const c = houseData.capsules[capIdx % houseData.capsules.length];
      onTuanziSpeak(zh ? `啪嗒！扭蛋弹开啦：#${c.face}「${c.title.zh}」！` : `Pop! Capsule #${c.face} opened: “${c.title.en}”!`);
      draw();
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

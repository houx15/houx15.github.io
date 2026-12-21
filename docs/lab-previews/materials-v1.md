# `/lab/house/` v6 真实素材映射、公开边界确认与待补缺口清单（v1）

## 一、编写说明与核验原则

1. **零杜撰原则**：本版（v6）对小屋全部 **31 件可交互器物**（23 件作品器物 + 8 处隐藏彩蛋）进行了真实素材替换。每一处文字、引文、数字、词卡、代码指令、赛事记录与图片，均严格提取自本仓库已有内容（博客文章、学习笔记、项目页、`about` 与中英文简历 PDF、`papers.json`、`sports.json`、`biography.js`、`companion-stories.js`、仓库已入库图片）以及 `https://github.com/houx15` 下的 **公开（Public）仓库**（通过 `isPrivate === false` 严格过滤，未读取或引用任何私有仓库）。
2. **缺口只记入数据、不污染画面**：凡公开资料中尚无实证的个人细节（如非学术引用的私人书单、越野赛冲线照片与完赛分段用时、真实桌面杯子与外设型号等），均保守留白，在 `src/_data/labHouse.js` 数据层显式标记 `isGap: true` 与 `gapNeeded` 说明；在画面中则呈现为安静的空白相片卡纸、无字亚麻书脊或 `—` 记录栏，**界面上不再出现任何 `[PLACEHOLDER]` 或“占位说明”横幅**。
3. **公开边界交由作者拍板**：凡涉及尚未在主站正式亮相的近期 GitHub 公开仓库、项目别名、在投工作论文、个人随笔或仓库内 `draft: true` 草稿，均在第三节集中标注，不替作者做公开与否的决定。

---

## 二、分房间 · 31 件互动器物真实素材与来源对照

### （一）1 号房：书房（The Study · 共 21 件：17 件作品器物 + 4 处隐藏彩蛋）

| 序号 | 器物 ID | 物理媒介（v5/v6 开合形态） | 本次填入的真实素材内容 | 精确来源路径 / URL | 数据缺口 / 公开边界标记 |
|---|---|---|---|---|---|
| 1 | `obj-mind-imprint` | 书桌显示器（`monitor-os`） | 「思维印记 / Mind Imprint」先写人类独立判断、再解锁 AI 苏格拉底式追问的卡片机制；预置真实议题示例（可持续发展叙事如何因受众价值取向而变化，引导先区分规范判断与经验测量）及 4 智能体从 0 到 1 协作构建背景 | `content/projects/mind-imprint/index.md`、`src/_data/portfolio.json` | 已在主站公开 |
| 2 | `obj-booky-epub` | 亚麻阅读夹与墨水屏（`eink-folio-book`） | 桌面 EPUB 阅读器真实架构：`epub-reader-tauri`（Tauri + Rust + Foliate + SQLite 本地书库与 Markdown 笔记导出）与演进版 `my-epub-reader`（BM25 + SQLite FTS5 全书检索、Tiptap 笔记、按需唤起的 `Write \| Chat` 侧栏），支持正文划线与暖纸/夜墨切换 | `content/projects/epub-reader-tauri/index.md`、`https://github.com/houx15/epub-reader-tauri`、`https://github.com/houx15/my-epub-reader` | **[公开边界待确认]** 见第三节第 1 条（`Booky Lab` 命名与公开范围） |
| 3 | `obj-dailynuts` | 系绳晨间包裹与三栏晨报（`broadsheet-newspaper`） | 每日 `08:00 UTC` 由 `daily-ingest.yml` 自动抓取 `sources.json`（arXiv `cs.AI / cs.CL / cs.MA`、GitHub Trending、主流实验室博客）生成双语 AI 静态晨报的真实流水线，可红笔圈阅三栏简报 | `https://github.com/houx15/DailyNuts`（`README.md`） | **[公开边界待确认]** 见第三节第 2 条 |
| 4 | `obj-lingloom` | 雪松木三语索引词卡盒（`cedar-index-box`） | 提取自仓库词库源码的 3 张真实日/西/法词卡与助记说明：日语 `飲む / nomu`（生活场景咖啡例句）、西语 `gustar`（主语倒置结构提示）、法语 `commander`（巴黎小馆点单语境与 FSRS 间隔调度说明），支持 3D 翻面 | `https://github.com/houx15/lingloom`（`README.md`、`lib/content/ja.ts`、`lib/content/es.ts`、`lib/content/fr.ts`） | **[公开边界待确认]** 见第三节第 3 条 |
| 5 | `obj-vocab-builder` | 边桌抽屉与黄铜生词卡环（`drawer-word-ring`） | 提取自第一单元《On the Farm》（`tb1-g3a-u1`）的 3 张真实自然拼读拆分词卡：`sheep`（`sh·ee·p`，`/ʃiːp/`）、`ship`（`sh·i·p`，与长音 `ee` 对比）、`cats`（`c·a·t·s` 词尾复数），以及面向初到美国小学生的短文圈词、听写与 `mastered -> sleeping -> awakened` 唤醒复习机制 | `https://github.com/houx15/vocab-builder`（`docs/SPEC.md`、`content/tb1/tb1-g3a-u1/pack.126133e960.json`） | **[公开边界待确认]** 见第三节第 4 条 |
| 6 | `obj-knoweia` | 银色笔记本微缩桌面（`laptop-desktop`） | Knoweia 本地多智能体架构：`Companion Agent` 苏格拉底提问、`Roadmap Manager` 的 `[lock_until]` 阶段解锁机制、`Memo Agent` 学习记忆，以及 Python Sidecar 中围绕 `pd.read_csv("survey.csv")` 缺失编码排查的真实引导式终端交互 | `content/projects/knoweia/index.md`、`src/_data/portfolio.json` | 已在主站公开 |
| 7 | `obj-lit-flow` | 文献脉络软木板（`cork-pinboard`） | LitFlow 真实工作流：按 `---` 与 `>` 语法批量导入阅读摘录、基于 Cloudflare D1 嵌套集（nested-set）维护多主题文献树、将同一条带出处的卡片挂载到多处论证并执行子树 `Compose` 综述导出 | `content/projects/lit-flow/index.md`、`src/_data/portfolio.json` | 已在主站公开 |
| 8 | `obj-claude-coach` | 右侧书桌抽屉、黄铜哨与复盘本（`drawer-whistle-log`） | Claude Coach 真实三阶段自举演化：第一版读取 `/insights` 报告生成个性化 `/coach` 斜杠指令并在独立 git worktree 试用；第二版沉淀为结构化 spec skill；第三版加入执行前 SDK 预检提问 | `content/blog/claude-coach/index.md` | 已在主站公开 |
| 9 | `obj-opinion-structures` | 火漆封口三折工作论文信函（`creased-letter-survey`） | 美、欧、中跨社会意见结构比较研究的真实发现：代表性调查与社交媒体配对样本（美国 `ANES × Twitter`、英国 `EVS × Twitter`、中国 `WVS × 微博`），利用参与率/有效秩（`PR / eRank / srank`）衡量意见打包紧密度，并用 OpenAI 嵌入修正议题语义相似度 | `src/_data/papers.json#opinion-structures`、`https://github.com/houx15/opinion-structure-across-societies`（`README.md`） | **[公开边界待确认]** 见第三节第 6 条 |
| 10 | `obj-llm-as-reviewer` | 胡桃木评审夹板与红胶印章（`clipboard-rubber-stamp`） | `SSDataBench`（基于 `GSS 2018`）真实实验对照：基准 A 直接逐行生成民调回答、基准 B 直接口述边际分布（`S0–S7` 分层条件）、方法 C 让大模型作为候选集分布评审员（在 `500` 行开发集上检验零人类标注筛选能力），支持盖下校准红章 | `https://github.com/houx15/LLM-as-Reviewer`（`README.md`） | **[公开边界待确认]** 见第三节第 5 条 |
| 11 | `obj-trust-imputation` | 双页深绿布面调查台账（`two-page-ledger`） | 《国际政治科学》CFPS 国际信任缺失值插补论文真实设计：用放大镜检视随机缺失与非随机缺失（MNAR）单元格，对比传统多重插补与结合受访者社会人口学语境的大模型插补表现 | `src/_data/papers.json#llm-imputation-trust`、`src/assets/resumes/Hou_Yuxin_Resume_CN.pdf` | 已发表公开论文 |
| 12 | `obj-nlp-review` | 双页青色精装方法书（`two-page-book`） | *Chinese Journal of Sociology* 2025 年发表的 37 页英文综述《Natural Language Processing for Social Science Research》（`11(1), 121–157`），双页翻阅词典法、分布式嵌入与生成式大模型的方法演进树 | `src/_data/papers.json#nlp-review`、`https://doi.org/10.1177/2057150X241306784` | 已发表公开论文 |
| 13 | `obj-friends-polarization` | 黄铜几何动力学悬饰（`kinetic-brass-mobile`） | *Journal of Artificial Societies and Social Simulation (JASSS)* 2025 年发表论文《Why Friends' Interaction Leads to Polarization: Perceived Opinion Matters!》，拨动配重对比友谊悖论中心节点主导拓扑与随机连接基线 | `src/_data/papers.json#friends-polarization`、`https://www.jasss.org/28/4/3.html` | 已发表公开论文 |
| 14 | `obj-policy-diffusion` | 系带羊皮纸历史卷轴（`parchment-scroll`） | 完整呈现清华硕士阶段 3 篇教育政策扩散已发表论文：（1）2022《高等教育评论》省际「双一流」政策文本相似度；（2）2022《清华大学教育研究》基于 `12,356` 份央地政策文本的主题扩散；（3）2023《国家教育行政学院学报》基于 `2,163` 份省市政策文本的高等教育数字化转型扩散模式 | `src/_data/papers.json`、`src/assets/resumes/Hou_Yuxin_Resume_CN.pdf`、`src/assets/resumes/Yuxin_Hou_Resume_EN.pdf` | 已发表公开论文 |
| 15 | `obj-review-hub` | 红绳三折学术校样信封（`creased-letter-proof`） | `review-hub` 审稿辅助系统真实机制：按 `Problem / Clue / Decision` 三元结构组织审阅意见、在全新干净上下文中核查原文锚点以剔除幻觉指责、用 `review-learn` 记录作者采纳/驳回偏好，并引用 David Freedman 对研究设计证据链的启发 | `content/blog/review-hub/index.md` | 已在主站公开 |
| 16 | `obj-software-labor` | 牛皮简报与双盘黄铜天平（`physics-brass-scale`） | 软件开发入门岗位与 AI 冲击实证文章真实数据：Revelio Labs 岗位发布从 `130.75 万/月` 降至 `54.65 万/月` 后回升至 `87.48 万/月`、软件岗位占比 `9.30% -> 5.35%`、初级入职降幅 `-52.5%` 对比高级岗位 `-42.6%`，以及疫情后加息周期先于 ChatGPT 拐点的时间线砝码检验 | `content/blog/ai-software-entry-level-evidence/index.md`、`content/notes/ai-long-run-economic-development/index.md` | 已在主站公开（未引用草稿修订版） |
| 17 | `obj-mass-notes` | 方格线圈实验记录本（`spiral-graph-notebook`） | 多智能体工作流搜索与自监督微调笔记真实参数：`Qwen3.6-27B` 基座、`8 类任务 × 18 次采样`、Bradley–Terry 排序筛选前 `15` 名、汇总 `119 条轨迹 / 17.22M tokens`、在 `6×H100` 上进行 `19 小时` LoRA SFT，以及第二轮迭代边际收益递减的实验观察 | `content/notes/mass-multi-agent-self-supervision/index.md` | 已在主站公开 |
| 18 | `secret-photo-album` | 窗台深棕皮面四角插片相册（`photo-album-book`） | **第 1–4 页已填真实入库图片**：（1）`portrait.jpg` 个人近照（北大博士生 / 普林斯顿 VSRC）；（2）`pro-project.png` 思维印记 Pro 项目时间线历史实拍；（3）`reader.png` 作者保存的桌面 EPUB 阅读器历史界面；（4）`reading.jpg` LitFlow 文献主题树与摘录视图。**第 5–6 页**为安静无字亚麻留白卡纸 | `src/assets/portrait.jpg`、`content/projects/mind-imprint/pro-project.png`、`content/projects/epub-reader-tauri/reader.png`、`content/projects/lit-flow/reading.jpg` | **`isGap: true`（第 5–6 页）** 待补个人生活照，见第四节第 2 项 |
| 19 | `secret-time-machine` | 四管辉光管黄铜时光机（`nixie-chronometer`） | 完整接入 `biography.js` 全部 **12 段真实履历节点（2015–2027）**：西安交大物理与哲学辅修、清华教育政策硕士、是光诗歌志愿产品经理、北大计算社会学博士、计算传播学最佳论文奖、《涌现FM》主播、思维印记/Knoweia、2025–2026 九场耐力赛、普林斯顿访问研究合作者 | `src/assets/biography.js`、`src/about.njk`、`src/assets/resumes/Yuxin_Hou_Resume_EN.pdf` | **`isGap: true`（可选增补）** 见第四节第 5 项 |
| 20 | `secret-bookshelf` | 书架暗格抽拉书脊与藏书票（`secret-book-nook`） | **第 1–5 册已填作者本人撰述或文章直接引用的真实书目**：（1）李翊云 *Things in Nature Merely Grow*（2025）；（2）David A. Freedman *Statistical Models and Shoe Leather*（1991）；（3）Little & Rubin *Statistical Analysis with Missing Data (3rd ed.)*；（4）侯煜欣、黄俊铭 *NLP for Social Science Research*（*CJS* 2025）；（5）Narayanan & Kapoor *AI as Normal Technology*（2025）。**第 6 册**为无字深褐亚麻留白书脊与空白横线藏书票 | `content/blog/to-garden-this-world-from-a-wasteland/index.md`、`content/blog/review-hub/index.md`、`https://github.com/houx15/data-imputation-reading-list`、`src/_data/papers.json`、`content/blog/ai-long-run-economic-development/index.md` | **`isGap: true`（第 6 册及私人书单）** 见第四节第 1 项 |
| 21 | `secret-desk-tea` | 窗台热茶陶杯、软木杯垫与黄铜窗扣（`steaming-tea-window`） | 填入《我的效率系统：Claude Code 时代的个人工作习惯》中的真实书桌工作法：`2025-11-06` 起以每天 `16 个 30 分钟 block` 记录时间、原句「具体的事情是洪水，会自动填充所有的时间」，以及 Claude Code + 多 git worktree + 本地 Tauri 阅读器的真实软件桌面流；同时保留四档实时天光窗扣（晴昼 / 黄昏 / 听雨 / 夜灯） | `content/blog/claude-work-habits/index.md`、`content/projects/epub-reader-tauri/index.md` | **`isGap: true`（实体桌面小物）** 见第四节第 4 项 |

---

### （二）2 号房：运动房 · 补给站（Sports & Aid Station · 共 4 件：2 件作品器物 + 2 处隐藏彩蛋）

| 序号 | 器物 ID | 物理媒介（v5/v6 开合形态） | 本次填入的真实素材内容 | 精确来源路径 / URL | 数据缺口 / 公开边界标记 |
|---|---|---|---|---|---|
| 22 | `obj-personal-benchmark` | 050 号铁皮储物柜与机械分段秒表（`locker-stopwatch`） | 《搭一套只服务你自己的大模型评测集》真实工具链：`Personal AI Scorer Kit` 目录结构（YAML 题卡 + `EXAM.md` 评分细则）、按自身真实高频任务抽样配方、同一模型连跑 `3 次` 检验稳定性，以及先人工盲评校准再交给裁判模型打分的流程 | `content/blog/personal-model-benchmark/index.md` | 已在主站公开 |
| 23 | `obj-protect-brain` | 070 号训练储物柜与石板训练黑板（`locker-chalkboard`） | 《在 AI 时代保护大脑》真实核心机制：按 `2^(复杂 + 未知 + 重要)` 的 `1 / 2 / 4 / 8` 四档权重估算任务脑力负荷，区分必须亲自完成的核心判断（问题定义、研究设计审视、第一稿思路）与可安全委派给 AI 的机械执行 | `content/blog/protect-brain/index.md` | 已在主站公开 |
| 24 | `secret-aid-station` | 补给站木桌与 9 张双面可翻转杜邦纸号码布（`flip-race-bibs`） | 完整呈现 `sports.json` 全部 **9 场 2025–2026 真实赛事号码布**（2025-05 大连 100 越野赛 50 km、2025-06 北京昌平铁人三项标铁 51.5 km、2025-09 东北 100 越野赛 50 km DNF、2025-09 神农架森林越野赛 70 km、2025-10 宁海越野挑战赛 by UTMB 25 km、2025-11 四姑娘山云间花径越野跑 35 km、2025-12 深圳 100 越野赛 35 km、2026-03 厦门越野赛 by UTMB 50 km、2026-04 环敕木山越野赛 42 km）；翻转背面展示日期、组别、有效官方赛事链接（大连 100 旧域名证书异常已做无断链安全说明），未公开的完赛时间与爬升以 `—` 安静留白 | `src/_data/sports.json`、`SITE-REVIEW.md` | **`isGap: true`（完赛用时 / 爬升 / 赛道故事）** 见第四节第 3 项 |
| 25 | `secret-trail-map` | 镶金钉山野等高线地形图（`contour-trail-map`） | 9 枚山峰金钉精确对应上述 9 场真实耐力赛（累计已登记赛程 `351+ km` + `51.5 km` 标铁），点击任一金钉联动显示赛事日期、距离与官方页面入口 | `src/_data/sports.json` | **`isGap: true`（同上，待补海拔爬升数据）** |

---

### （三）3 号房：游乐房 · 小游乐园（Fun Room & Mini Park · 共 6 件：4 件作品器物 + 2 处隐藏彩蛋）

| 序号 | 器物 ID | 物理媒介（v5/v6 开合形态） | 本次填入的真实素材内容 | 精确来源路径 / URL | 数据缺口 / 公开边界标记 |
|---|---|---|---|---|---|
| 26 | `obj-edadreams` | 复古兔耳显像管电视（`crt-television`） | 《EdaDreams》真实「10 枚上下文行动代币」侦探调查机制：复现文中围绕网络安全工程师 `Eda` 的真实推理结构——在代币预算上限内筛选原始报案邮件、企业/域名注册记录、作为手机取证前置条件的服务器登录日志，避开通用搜索带来的重名噪音干扰 | `content/projects/edadreams/index.md`、`src/_data/portfolio.json` | 已在主站公开 |
| 27 | `obj-podcast-cutter` | 《涌现FM》铝合金母带磁带卡座（`cassette-tape-deck`） | `podcast-cutter-skills` 真实双轨音频剪辑流水线：逐词时间戳转录对齐、`[region]` 整段静音/寒暄、`[filler-run]` 连续语气词、`[editorial]` 口误重录三类剪接标记，以及「粗剪（Rough Cut）与精剪（Fine Cut）独立试听轨道」的核验流程 | `content/projects/podcast-cutter-skills/index.md`、`src/_data/portfolio.json` | 已在主站公开 |
| 28 | `obj-garden-wasteland` | 软木塞玻璃钟罩微景观与黄铜浇水壶（`bell-jar-terrarium`） | 英文随笔《To Garden This World from a Wasteland》的四段真实主题与原句摘录：引用李翊云 *"Things in nature merely grow"*、反思把人生当橱窗还是当花园、在废墟感中保留缓慢生长的个人尺度，倾倒水滴逐级绽放四阶段手绘植物 | `content/blog/to-garden-this-world-from-a-wasteland/index.md`（线上 `https://houx15.github.io/blog/to-garden-this-world-from-a-wasteland/`） | **[公开边界待确认]** 见第三节第 7 条 |
| 29 | `obj-time-essay` | 33⅓ 转黑胶封套与胡桃木唱机（`vinyl-turntable`） | 英文随笔《This Is How I Learn About Time》的三段原文节选印于黑胶圆标与内封歌词纸：从截止日期的外部时钟转向与体力、阅读和长周期研究共处的内部时间感（仅在访客主动开启声音时播放柔和模拟和弦） | `content/blog/this-is-how-i-learn-about-time/index.md`（线上 `https://houx15.github.io/blog/this-is-how-i-learn-about-time/`） | **[公开边界待确认]** 见第三节第 7 条 |
| 30 | `secret-gashapon` | 玻璃圆顶黄铜旋钮扭蛋机（`gashapon-machine`） | 旋转曲柄 360 度掉出双色扭蛋、敲开外壳展开 6 张真实故事纸条：5 张来自主站 `companion-stories.js`（Mind Imprint、Knoweia、LitFlow、EdaDreams、涌现FM 剪辑台）+ 1 张来自已发布项目 `Zrobot`（`/projects/zrobot/` 语音同步板书 AI 学习平板），**已剔除指向未发布草稿页 `evaluation-and-information-access` 的旧链接** | `src/assets/companion-stories.js`、`content/projects/zrobot/index.md` | **`isGap: true`（游乐房更多私人爱好心愿）** 见第四节第 6 项 |
| 31 | `secret-poetry-magnets` | 鼠尾草绿搪瓷诗歌磁贴板（`magnetic-poetry-board`） | 致敬 `2022–2024` 在公益机构「是光诗歌（Shiguang Poetry）」担任志愿产品经理、支持乡村儿童诗歌课程的真实经历；磁贴词块全部采自作者本人两篇英文随笔（`garden / wasteland / merely / grow / time / quiet / horizon / roots` 等），可自由拼贴成句 | `src/assets/biography.js#shiguang-volunteer`、`src/assets/resumes/Yuxin_Hou_Resume_EN.pdf`、`content/blog/to-garden-this-world-from-a-wasteland/index.md`、`content/blog/this-is-how-i-learn-about-time/index.md` | 已公开履历 + 个人随笔词块 |

---

## 三、需作者确认公开边界的条目清单（请逐项拍板，不替作者决定）

以下条目虽均来自公开 GitHub 仓库或已上线页面，但涉及**项目命名、原型成熟度、在投论文进度或私人写作边界**。请作者确认每一项希望「保留当前展示」「改名/收敛细节」还是「从小屋移除」：

1. **`Booky Lab` 与桌面阅读器命名（书房 `obj-booky-epub`）**
   - **现状**：公开 GitHub 下没有名为 `Booky Lab` 的仓库，公开可见的是 `houx15/epub-reader-tauri`（主站已有项目页 `/projects/epub-reader-tauri/`）与 `houx15/my-epub-reader`（公开仓库，含 BM25 全文检索与 `Write | Chat` 阅读面板）。当前器物以公开的 `epub-reader-tauri` 与 `my-epub-reader` 真实实现为主体，并保留了 `Booky Lab / EPUB Reader` 简称。
   - **待作者决定**：`Booky Lab` 是否为尚未准备对外公开的内部产品代号？若是，可立即统一改回 `Desktop EPUB Reader` 或 `my-epub-reader`。
2. **`DailyNuts`（书房 `obj-dailynuts`）**
   - **现状**：仓库 `https://github.com/houx15/DailyNuts` 为 Public，但主站 `/projects/` 尚未专门收录。
   - **待作者决定**：是否愿意在未来个人主页书桌上公开展示这份每日 AI 晨报仓库？
3. **`lingloom`（书房 `obj-lingloom`）**
   - **现状**：仓库 `https://github.com/houx15/lingloom` 为 Public，其 `README.md` 注明当前为「带 Mock 后端的交互原型（interactive prototype with mock backend）」。
   - **待作者决定**：作为尚未接入正式生产后端的多语学习原型，是否适合直接放在公开主页书房？
4. **`vocab-builder`（书房 `obj-vocab-builder`）**
   - **现状**：仓库 `https://github.com/houx15/vocab-builder` 为 Public（面向刚到美国的华裔小学生教材配套自然拼读与听写工具，无根目录 README，技术规格位于 `docs/SPEC.md`）。
   - **待作者决定**：这是否属于为特定亲友或小范围教学场景制作的工具？是否希望对外公开展示？
5. **`LLM-as-Reviewer`（书房 `obj-llm-as-reviewer`）**
   - **现状**：仓库 `https://github.com/houx15/LLM-as-Reviewer` 为 Public，内含基于 `GSS 2018` 的 `SSDataBench` 实验代码与研究设计文档（注：其仓库内部文档 `docs/Research Design.md` 含有 `@Evie Hou` 署名，**小屋界面与数据均未露出该英文名**）。
   - **待作者决定**：该研究在论文正式定稿发表前，是否适合在个人主页公开实验设置与仓库链接？
6. **`opinion-structure-across-societies`（书房 `obj-opinion-structures`）**
   - **现状**：`papers.json` 已列出工作论文标题与合作者，仓库 `https://github.com/houx15/opinion-structure-across-societies` 为 Public；同时本仓库 `content/projects/opinion-correlation/index.md` 仍处于 `draft: true` 草稿状态（未引用草稿页）。
   - **待作者决定**：当前展示的 `ANES/EVS/WVS × Twitter/微博` 与 `PR/eRank` 方法摘要（均取自公开 README）颗粒度是否合适？
7. **两篇英文个人随笔（游乐房 `obj-garden-wasteland` 与 `obj-time-essay`）**
   - **现状**：《To Garden This World from a Wasteland》与《This Is How I Learn About Time》在远端线上站均已可公开访问（HTTP 200），在本地工作区属于尚未提交进当前分支的未跟踪目录。
   - **待作者决定**：是否希望将偏私人感性的英文随笔放在小屋的游乐房黑胶唱机与玻璃微景观中长期展示？
8. **仓库内 `draft: true` 草稿与在研未公开论文（当前已全部保守排除，未放入小屋）**
   - 以下内容在本版中**完全没有暴露到公开界面**，仅列于此供作者确认是否维持隐藏：
     - `SSDataAgent` 项目页与《Evaluation and Information Access》技术报告（`content/projects/ssdata-agent/index.md`、`content/reports/evaluation-and-information-access/index.md`，均为 `draft: true`；扭蛋机原本引用该报告的第 6 颗胶囊已替换为已发布的 `Zrobot`）；
     - `AI Attitudes` 项目草稿（`content/projects/ai-attitudes/index.md`，`draft: true`）；
     - 软件行业就业证据修订稿与草稿（`content/blog/ai-software-entry-level-evidence-revision/`、`content/blog/ai-software-work-evidence-draft/`）；
     - `papers.json` 与简历中列有标题但尚无公开正文页的在研论文：《Embedding Gender Norms》《Gendered Participation in Information Domains（1.468 亿条微博实证）》《The Race between AI Superpowers》。
9. **`houx15` 公开 GitHub 上其他暂未放入小屋的仓库**
   - 公开列表中还有 `VeryBoring`（极简抽牌文字游戏）、`AgentDreams`、`TDDesign`、`SuperNONO`、`Agora`、`superpaper`、`CareerPal`、`WriteRight`、`OrgClaw`、`EvoHive`、`agenTerm` 等公开仓库。当前未擅自塞入小屋；若有希望纳入书房或游乐房的项目，请作者指定。

---

## 四、待作者补充的真实个人素材缺口清单（可直接在此增补）

以下 6 类个人生活素材在现有公开网页与公开仓库中无法查证，目前在 `src/_data/labHouse.js` 中均标记为 `isGap: true`。你可以按任意顺手的方式提供（哪怕先给三五条也可以随时填入）：

### 1. 书房 · 书架个人私藏书单（对应 `secret-bookshelf`，建议 10–20 本）
- **当前状态**：已先用你在随笔和论文里真实引述/撰写的 5 本书顶上，第 6 册留作无字布面书脊。
- **需要你补充**：论文引用之外真正塑造你或常翻看的个人书单（文学、诗歌、社会学、历史、设计、耐力运动均可），每本提供：**书名 + 作者 + 一句话个人感受**。
  - 示例格式：`《书名》 / 作者 —— 一句话为什么喜欢或何时读到它`

### 2. 书房 · 皮面相册个人生活照（对应 `secret-photo-album`，建议 5–10 张）
- **当前状态**：第 1 页为 `portrait.jpg` 个人近照，第 2–4 页为思维印记、EPUB 阅读器、LitFlow 三张真实历史界面实拍，第 5–6 页为安静留白衬纸。
- **需要你补充**：5–10 张真实生活照片文件（放入仓库图片目录或发给协调器处理），每张配：**拍摄时间（年月） + 地点/场景 + 一句话手写体说明**。
  - 推荐题材：越野赛冲线或山脊日出、清华/北大/普林斯顿校园角落、真实书桌一角、《涌现FM》录音瞬间、团子原型或手绘稿。

### 3. 运动房 · 2025–2026 九场真实赛事用时、爬升与赛道记忆（对应 `secret-aid-station` & `secret-trail-map`）
- **当前状态**：赛事日期、全称、公里数与 7 条有效官方链接已全部据 `sports.json` 填入，号码布背面的完赛用时、累计爬升与个人故事目前留作 `—`。
- **需要你逐场补充**（任选你愿意公开的字段即可）：
  1. `2025-05` **大连 100 越野赛（50 km）**：完赛用时 / 累计爬升 / 一句话记忆 / 有效成绩链接（原 `race.leiut.cn` 证书失效）
  2. `2025-06` **北京昌平铁人三项赛（标准距离 51.5 km）**：完赛总用时（或游/骑/跑分段）/ 一句话首铁或赛场记忆
  3. `2025-09` **东北 100 越野赛（50 km · DNF）**：停在哪个 CP 点或公里数 / 当时发生了什么、收获了什么经验
  4. `2025-09` **神农架森林越野赛（70 km）**：完赛用时 / 累计爬升 / 一句话首次 70 km 记忆
  5. `2025-10` **宁海越野挑战赛 by UTMB（25 km）**：完赛用时 / 累计爬升 / 一句话赛道印象
  6. `2025-11` **四姑娘山云间花径越野跑（35 km）**：完赛用时 / 海拔或爬升 / 高原赛道一句话记忆
  7. `2025-12` **深圳 100 越野赛（35 km）**：完赛用时 / 累计爬升 / 一句话冬日收官记忆
  8. `2026-03` **厦门越野赛 by UTMB（50 km）**：完赛用时 / 累计爬升 / 一句话开春 50 km 记忆
  9. `2026-04` **环敕木山越野赛（42 km）**：完赛用时 / 累计爬升 / 一句话记忆 / 官方赛事或成绩链接（`sports.json` 中此场原无外链）
  - **附**：你在越野补给站最期待吃/喝的一两样东西（如热汤、可乐、橙子、榨菜等，可画进补给桌细节）。

### 4. 书房 · 真实书桌实体小物（对应 `secret-desk-tea`，建议 3–5 件）
- **当前状态**：已填入《效率系统》里的 `16 × 30 分钟 block` 时间记录法与 Claude Code 工作流。
- **需要你补充**：你真实书桌上常年陪伴的 3–5 件实体物件（例如：平时喝什么茶或咖啡、用哪只杯子、键盘/耳机/显示器型号、桌上的小植物或摆件）。

### 5. 书房 · 黄铜时光机可选私人里程碑（对应 `secret-time-machine`）
- **当前状态**：已完整填入 `2015–2027` 共 12 段官方求学、研究、志愿、播客与运动节点。
- **需要你补充**：是否想加入 2–4 个不写在正式简历上、但对你很重要的私人时间节点（例如《涌现FM》第一期上线日、第一次跑进山野的日子、决定做独立产品的那个晚上、初到普林斯顿的印象）。

### 6. 游乐房 · 私藏爱好、随手画作与趣味心愿（对应 `Fun Room`）
- **当前状态**：游乐房包含 `EdaDreams` 电视机、《涌现FM》磁带机、玻璃微景观、黑胶唱机、团子故事扭蛋机与是光诗歌磁贴板。
- **需要你补充**：
  - 你在《效率系统》文末提到想留出不被填满的时间去「画画」——是否有愿意放进游乐房墙面或画架的随手画作/速写？
  - 平时真正喜欢玩的游戏、玩具或日常消遣，以及是否希望把公开仓库里的 `VeryBoring`（抽牌小游戏）或 `AgentDreams` 放进游乐房？

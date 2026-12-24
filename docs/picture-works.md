# 图片作品上传与管理

图片作品展示在主页画室（`/#works` 与 `/zh/#works`）：木质作品匣按系列收纳，画架按原作比例展示单幅作品。原图保存在 Cloudflare R2 私有存储桶，剥离全部元数据后的多尺寸 WebP 保存在公开存储桶，由只读 Worker（`workers/pictures/`）提供访问，站点只提交公开清单 `src/_data/pictureWorks.json`，不保存任何密钥、账号 ID 或本机路径。

## 文件夹结构

在 Mac 上准备一个总文件夹，每个系列一个子文件夹：

```text
MyPictures/
  水彩与速写/
    series.txt          # 可选，写顺序、年份、说明、英文名及必填的 alt
    石桥秋色.jpg
    林间小径.heic
    study-05.png
  旅途胶片/
    series.txt
    海港暮色.tiff
```

- 子文件夹名即系列名；图片文件名（去掉后缀）即默认作品标题，支持 `jpg`、`png`、`heic`、`webp`、`tiff`。
- 未提供的年份或说明绝不编造。正式上传前，每幅作品需在 `series.txt` 中提供 `alt` 无障碍画面描述。
- 命令会在总文件夹内维护一个隐藏文件 `.pictures-memory.json`，记录每幅作品固定的 ID 与已上传的对象，请勿删除。

`series.txt` 示例：

```text
en: Watercolors & Sketches
order: 石桥秋色.jpg, 林间小径.heic, study-05.png

[石桥秋色.jpg]
en: Stone Bridge in Autumn
year: 2026
text: 午后河岸石桥边的水彩写生。
text_en: Afternoon watercolor wash along the old stone bridge.
alt: 秋日暖色树影与石拱桥倒影的水彩风景写生。
alt_en: Watercolor landscape of a stone arch bridge over calm water.

[study-05.png]
title: none
alt: 秋风中湖畔芦苇的竖幅淡彩速写。
alt_en: Vertical ink wash of lakeside reeds in an autumn breeze.
```

## 一次性准备（两步）

1. **开启 R2 并创建两个存储桶**：在 Cloudflare 账号中开启 R2 后，在 Mac 终端登录一次并创建私有原图桶与公开展示桶：
   ```bash
   wrangler login
   wrangler r2 bucket create houx15-pictures-originals
   wrangler r2 bucket create houx15-pictures-public
   ```
2. **部署只读访问 Worker**：进入 `workers/pictures` 部署一次，记下输出的 `https://...workers.dev` 地址：
   ```bash
   cd workers/pictures && wrangler deploy
   ```

## 日常三个命令

1. **本机预览（没有任何数据离开本机）**
   ```bash
   bun run pictures preview /path/to/MyPictures
   ```
   自动应用旋转方向、将广色域（如 Display P3）转为 sRGB、彻底清除定位（GPS）与相机元数据，生成长边不超过 `640`、`1600`、`2560` 的 WebP（小图不放大），重新构建当前页面并打开本机画室预览 `http://127.0.0.1:8082/zh/#works`。

2. **上传并更新站点清单（仅发送刚预览过的内容）**
   ```bash
   bun run pictures publish /path/to/MyPictures --public-url https://houx15-pictures.<subdomain>.workers.dev
   ```
   若文件夹与上次 `preview` 有任何差异，或有作品缺少 `alt`，命令会列出原因并停止。通过检查后，仅上传新增或修改的文件（每传完一个即时写入 `.pictures-memory.json`，中断后重跑可续传），并更新 `src/_data/pictureWorks.json`，随后按常规 PR 合并上线。将图片移出文件夹后默认保留在清单中并提示；确认撤下时需先移出文件、预览后显式指定 `--remove <系列ID/作品ID>`。

3. **清理云端不再使用的旧文件（待新页面上线后执行）**
   ```bash
   bun run pictures clean /path/to/MyPictures
   ```
   待撤下或替换图片后的新页面合并上线后运行：列出已无人使用的旧原图与公开尺寸，输入 `yes` 确认后逐个从 R2 删除并更新记录。注意：此前已经浏览过旧图的浏览器，可能仍会在本地缓存中保留一段时间（最长一年）。

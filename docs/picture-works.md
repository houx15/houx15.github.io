# 图片作品上传与管理

图片作品展示在主页画室（`/#works` 与 `/zh/#works`）：木质作品匣按系列收纳，画架按原作比例展示单幅作品。

图片存放在 Cloudflare 的云端存储 R2 中，分为两处：原图放在不对外公开的存储桶；网站展示用的图片去掉拍摄地点等全部附带信息后，放在公开存储桶，由一个只能读取的小程序（Worker）提供给访客。网站仓库里只有一份公开的作品清单 `src/_data/pictureWorks.json`，不含原图、密钥、账号 ID 或本机路径。

## 文件夹结构

在 Mac 上准备一个总文件夹（放在网站仓库之外），每个系列一个子文件夹：

```text
MyPictures/
  水彩与速写/
    series.txt          # 写每幅作品的画面描述（alt，上传前必填），以及可选的顺序、年份、说明、英文名
    石桥秋色.jpg
    林间小径.heic
    study-05.png
  旅途胶片/
    series.txt
    海港暮色.tiff
```

- 子文件夹名即系列名；图片文件名（去掉后缀）即默认作品标题，支持 `jpg`、`png`、`heic`、`webp`、`tiff`。
- 年份和说明没有写就不会显示。上传前，每幅作品都要在 `series.txt` 中写好 `alt`：一句话描述画面，供看不到图片的访客使用。
- 命令会在总文件夹内维护一个隐藏文件 `.pictures-memory.json`，记录每幅作品固定的 ID 与已上传的文件，请勿删除或修改；移动或备份总文件夹时请一并带上。

`series.txt` 是纯文本文件，示例如下。开头的 `en` 是系列英文名，`order` 是排列顺序；方括号里是图片文件名，其下依次可写英文标题 `en`、年份 `year`、说明 `text` 与 `text_en`、画面描述 `alt` 与 `alt_en`。`title: none` 表示不显示标题。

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

以下所有命令都在 Mac 的“终端”里、网站仓库的文件夹中运行。如果还没有安装 Cloudflare 的命令行工具 `wrangler`，先运行一次 `npm install -g wrangler`。

1. **开启 R2 并创建两个存储桶**：先在 Cloudflare 网站上为账号开启 R2，再在终端登录一次，并创建存放原图的私有桶与存放展示图的公开桶：
   ```bash
   wrangler login
   wrangler r2 bucket create houx15-pictures-originals
   wrangler r2 bucket create houx15-pictures-public
   ```
2. **部署只读 Worker**：运行一次下面的命令，记下输出中的 `https://...workers.dev` 地址，以后上传时要用：
   ```bash
   (cd workers/pictures && wrangler deploy)
   ```

## 日常三个命令

把命令中的 `/path/to/MyPictures` 换成自己的总文件夹；可以直接把文件夹从“访达”拖进终端窗口。

1. **本机预览（图片不会离开本机）**
   ```bash
   bun run pictures preview /path/to/MyPictures
   ```
   命令会摆正图片方向，把颜色转换为网页通用的 sRGB，清除拍摄地点与相机信息，并生成长边不超过 `640`、`1600`、`2560` 像素的展示图（小图不放大）。完成后在浏览器中打开 `http://127.0.0.1:8082/zh/#works` 查看；看完回到终端按 `Control + C` 结束预览。

2. **上传并更新作品清单（只发送刚预览过的内容）**
   ```bash
   bun run pictures publish /path/to/MyPictures --public-url https://houx15-pictures.<subdomain>.workers.dev
   ```
   把 `--public-url` 后面换成第二步记下的地址。如果文件夹与上次预览时不同，或有作品缺少 `alt`，命令会列出原因并停止；改好后重新预览即可。命令只上传新增或修改过的文件；中途断开时，再运行一次就会接着上传。

   上传完成后，作品清单 `src/_data/pictureWorks.json` 随之更新，但网站还没有变化：把这份清单像其他改动一样通过 PR 合并后，新作品才会上线。

   **撤下作品**：只把图片移出文件夹，作品仍会留在网站上，命令会提示它的名称，形式为 `系列ID/作品ID`。确定撤下时，先移出图片并重新预览，再在上传命令末尾加上 `--remove 系列ID/作品ID`。

3. **清理云端不再使用的旧文件（必须等新页面上线后再运行）**
   ```bash
   bun run pictures clean /path/to/MyPictures
   ```
   撤下或替换图片后，旧文件仍留在云端。请先打开网站，确认已经看不到旧图，再运行这个命令；运行得太早，线上页面会出现打不开的图片。命令会列出不再使用的原图和展示图，输入 `yes` 后才会删除，删除后无法恢复。看过旧图的浏览器可能仍会保留一段时间（最长一年）。

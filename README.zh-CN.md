# Road Atlas

[English](README.md) · 简体中文

Road Atlas 是一本个人公路旅行地图集。你可以沿着地图查看路线，点开停靠点阅读当天的手记，也可以翻看整段旅行的照片。旅行目录默认把最新的行程排在最前面，也可以改成最早或里程最长的在前，浏览器会记住这个选择。界面支持中英文切换，行程内容始终按原文显示。

## 本地运行与部署

使用 Node.js 22.12 及以上的 22.x 版本，或 Node.js 24 及以上版本。在项目根目录执行：

```sh
npm ci
npm run dev
```

打开 Vite 在终端中显示的地址。`/` 是旅行地图集，`/demo/` 可以并排比较三种地图样式。详细地图在线加载瓦片；当浏览器不支持 WebGL 或瓦片服务不可用时，页面会显示随站点打包的概览地图。

运行 `npm run typecheck`、`npm run lint` 和 `npm test` 检查改动。用 `npm run build` 构建，再用 `npm run preview` 预览。将 `dist/` 的内容发布到支持目录索引的 HTTPS 静态服务器，旅行和停靠点的链接就可以直接打开。更新行程后需要重新构建。

## 添加行程

1. 将[行程模板](templates/trip.geojson)复制到 `content/trips/`。为 `id` 设置唯一的小写标识，例如 `florida-keys-loop`。文件名使用 `YYYY-MM-DD-<id>.geojson`，未定日期时使用 `<id>.geojson`。只要 ID 不变，重命名文件不会改变行程链接。
2. 路线使用 GeoJSON 的 `LineString` 或 `MultiLineString`，坐标顺序为 `[经度, 纬度]`。将标题等信息写入 Feature 的 `properties`。真实行程将 `demo` 设为 `false`，示例行程保留 `true`。
3. 按需填写日期、距离（公里）、停靠点和每日行程。每天的 `stopIds` 引用本次行程中的停靠点；`segmentIndices` 用从 0 开始的序号指定当天经过的路线段。只有路线也能显示行程概览。

### 公开照片

Florida Keys 和 Sedona / Monument Valley 的行程照片由项目所有者提供。Big Sur、Monument Valley 和 Bridal Veil Falls 的演示照片分别由 Andrew A、Roberto Shumski 和 Tanya Nevidoma 拍摄，使用 [Unsplash 许可](https://unsplash.com/license)。

每段行程的照片放在 `content/photos/<trip-id>/`。停靠点代表照以地名命名，放入对应天数的目录，例如第一天的 `d1/sedona.webp`。其他公开照片依次放入 `all/001.webp`、`all/002.webp` 等。

GeoJSON 中的照片路径相对于 `content/photos/`。每张照片填写路径 `src` 和描述画面内容的替代文字 `alt`，需要图注时再加 `caption`。停靠点和相册可以引用同一张照片，浏览顺序由 `photos` 数组决定。[完整命名规则](AGENTS.md#trip-photo-files)

### 私密相册

把原始照片（HEIC、JPEG、PNG、WebP、AVIF 或 TIFF）复制到 Git 已忽略的 `temp/` 下的一个目录，例如 `temp/TRIP_ID/`。目录里的照片会全部按文件名顺序放进相册，文件名里的数字按大小比较，所以 `IMG_2` 排在 `IMG_10` 前面。想调整顺序就改文件名。私密照片不需要写替代文字，页面会按位置为每张照片命名，例如“私密照片，第 3 张，共 6 张”。

在项目根目录用 Bash 或 Zsh 执行以下命令，将 `TRIP_ID` 替换为实际行程 ID。第一行会等待你输入相册的共享密码，输入时屏幕不会显示字符。

```sh
read -rs atlas_photo_password
printf '%s' "$atlas_photo_password" | node scripts/encrypt-private-photos.mjs TRIP_ID temp/TRIP_ID
unset atlas_photo_password
```

命令需要 macOS、Xcode Command Line Tools 和 `cwebp`（`brew install webp`）。它会把每张照片转正，缩放到长边 2560 像素，保存为质量 82 的 WebP，并去掉位置和相机信息。可以用 `--max-edge` 和 `--quality` 调整这两个设置。最后创建或替换 `content/photos/<trip-id>/private/album.sealed`。只提交这个加密相册。

网站上，行程的私密照片默认隐藏。在行程页面上按 <kbd>⌘</kbd> <kbd>K</kbd>（macOS）或 <kbd>Ctrl</kbd> <kbd>K</kbd>（Windows），私密区域就会出现，光标直接落在密码框里。再按一次就会隐藏并重新上锁，正在大图里看照片时也可以。可以在[品牌设置](src/brand.ts)的 `privateKey` 里换一个字母，设为空字符串则始终显示。任何设备都可以通过链接免输入打开相册：在任意图集地址（目录、行程、某一天或停靠点）末尾加上 `?pwd=经过URL编码的密码`。密码会一直留在地址栏和图集内的每个链接里，点击链接、在地图上选择、新标签页打开、刷新以及前进后退都会保留，有私密相册的行程会直接显示解锁后的照片。点“重新上锁”后，浏览期间相册保持上锁，密码留在输入框里，点“解锁”即可再次打开；用快捷键隐藏后，再按一次快捷键就会显示并解锁。重新打开或刷新这个链接也会再次解锁。指向其他网站的链接不会带上密码，其他网站收到的来源信息也只有图集的域名。拿到链接的人就拥有共享密码，密码还会出现在浏览记录和书签中，每次刷新或新开标签页时也可能被托管服务的访问日志记录。快捷键只是把区域藏起来，真正保护照片的是密码。所有私密相册共用一个密码。手动输入密码时，访客可在 HTTPS 或 localhost 下解锁，刷新页面或手动上锁后需要重新输入。曾经公开发布的副本和 Git 历史中的原图仍可被访问。

开发参考见[品牌设置](src/brand.ts)、[项目约定](AGENTS.md)、[浏览器测试](docs/browser-qa.md)和[路线重建说明](docs/trip-routes.md)。

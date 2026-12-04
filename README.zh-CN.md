# Road Atlas

[English](README.md) · 简体中文

Road Atlas 是一本个人公路旅行地图集。你可以沿着地图查看路线，点开停靠点阅读当天的手记，也可以翻看整段旅行的照片。界面支持中英文切换，地名保留原有拼写。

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

每段行程的照片放在 `content/photos/<trip-id>/`。停靠点代表照以地名命名，放入对应天数的目录，例如第一天的 `d1/sedona.webp`。其他公开照片依次放入 `all/001.webp`、`all/002.webp` 等。

GeoJSON 中的照片路径相对于 `content/photos/`。每张照片填写路径 `src` 和描述画面内容的替代文字 `alt`，需要图注时再加 `caption`。停靠点和相册可以引用同一张照片，浏览顺序由 `photos` 数组决定。[完整命名规则](AGENTS.md#trip-photo-files)

### 私密相册

将编号后的 WebP 放在 Git 已忽略的 `temp/` 目录。在同一目录创建 `photos.json`，按浏览顺序列出本次行程的全部私密照片：

```json
[
  { "src": "001.webp", "alt": "两位旅人在砂岩观景台上合影。" }
]
```

在项目根目录用 Bash 或 Zsh 执行以下命令，将 `TRIP_ID` 替换为实际行程 ID。第一行会等待你输入相册的共享密码，输入时屏幕不会显示字符。

```sh
read -rs atlas_photo_password
printf '%s' "$atlas_photo_password" | node scripts/encrypt-private-photos.mjs TRIP_ID temp/photos.json
unset atlas_photo_password
```

命令会创建或替换 `content/photos/<trip-id>/private/album.sealed`。只提交这个加密相册。所有私密相册共用一个密码，访客可在 HTTPS 或 localhost 下解锁，刷新页面或手动上锁后需要重新输入。曾经公开发布的副本和 Git 历史中的原图仍可被访问。

开发参考：[品牌设置](src/brand.ts) · [项目约定](AGENTS.md) · [设计说明](docs/design-review.md) · [浏览器测试](docs/browser-qa.md) · [图片与地图署名](docs/credits.md#中文)。

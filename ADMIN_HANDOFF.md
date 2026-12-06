下载次数

# Fimel Studio / 独立 Admin 开发交接

核实日期：2026-10-14（Asia/Shanghai）。本文件供新 Codex 对话接续开发，不是已经实现的 Admin 方案。

本次依据当前源码、配置、数据、迁移和测试文件核实，仅创建本交接文档。没有访问凭据文件、修改其他项目文件或云端配置。代码事实、历史验证和待确认事项在下文分别标明。

## 1. 先读结论与边界

- 现有项目是 Fimel 的公开门面和作品网站，不是 CMS。当前没有 Admin 路由、管理员登录、内容写入 API、草稿/发布系统或角色权限模块。
- 当前运行时作品内容是 **Git 仓库中的静态 JSON + Markdown + 图片**；Supabase 不是作品内容数据库，之后不再用了。R2 目前用于作品发行文件，不是现成的内容管理后端。
- 用户下一步希望开发**独立 Admin 管理系统**。独立应用的位置、域名、服务端、登录方案、管理员授权方式、内容发布流程均尚未由现有代码确定。不要把建议写成已完成事实。
- 官网默认保留现有品牌、字体、动效和交互，优化信息呈现，不默认推翻或重构。开发 Admin 不能顺带改掉官网路由、主导航、作品 slug、下载统计或部署方式。
- 原 GitHub Pages 部署必须保留；Cloudflare Workers 是另一个部署目标。不要假设 GitHub Pages 能运行服务器代码，也不要只在 Cloudflare 可用就宣布双部署兼容。
- 没有明确确认，不得覆盖/删除 R2 文件、删库重建、执行数据库迁移、修改云端安全策略或发布生产服务。已有上传授权不等于永久授权覆盖、删除或操作其他资源。

### 本次 Git 状态

核实时分支为 `main`，HEAD 为 `e018113`（`feat: 优化品牌与首页精选，统一作品文件的 R2 分发`）。官网与 R2 迁移代码已在此提交中，不再是待提交修改。工作树另有用户未跟踪的 `Fimel_Studio_Admin_Codex_开发提示词.md`；本次没有读取、改动它，应由下一对话结合用户要求使用，不能覆盖。

HEAD、工作树和线上服务都可能继续变化。新对话必须重新执行只读检查，不能凭本文件进行 reset、checkout 或覆盖用户修改。本次没有确认该提交是否已成功部署到生产。

## 2. 工作室定位与用户约束

Fimel 当前以 Minecraft 创作为主：地图与玩法、PvP/PvE/RPG/解谜/逃生、建筑与环境、数据包/命令/红石/逻辑、模组/插件/创作者工具。未来希望扩展到游戏、互动体验和数字创作。

网站以产品与作品展示为主，品牌形象其次，社区与合作为补充。不要把品牌改成传统 MC 服务器、纯地图下载站或商业外包公司；既保留 Minecraft 特征，也不锁死未来非 Minecraft 内容。不要新增机械、空洞的 AI 宣言或伪造社区成绩。

当前用户包括玩家、内容创作者、工具使用者和潜在合作方。作品类型、发行状态和真实体验入口必须清晰。未发布项目不能出现虚构下载，历史商店数据不能伪装成当前实时数据。

## 3. 技术栈与运行方式

以下版本是 `package.json` 声明范围，安装的实际补丁版本以 lockfile 为准：

| 用途      | 当前实现                                                                               |
| --------- | -------------------------------------------------------------------------------------- |
| 应用      | React `^19.2.5` + TypeScript `~6.0.2`，ES Modules                                  |
| 构建      | Vite `^8.0.10` + `@vitejs/plugin-react` `^6.0.1`                                 |
| 路由      | React Router DOM `^7.18.3`，`HashRouter`                                           |
| 样式      | Tailwind CSS `^4.3.0`、PostCSS；CSS `@theme` 语义 token                            |
| 动效      | Motion `^13.2.0`、GSAP `^3.15.0`、Lenis `^1.3.23`                                |
| 3D        | Three.js `^0.184.0`、React Three Fiber `^9.6.1`、Drei `^10.7.7`                  |
| 内容      | i18next `^26.0.10`、react-i18next、react-markdown `^10.1.0`、remark-gfm `^4.0.1` |
| 数据统计  | `@supabase/supabase-js` `^2.105.4`                                                 |
| 字体/图标 | 本地 Minecraft Seven 子集、`@fontsource/geist-sans`、Lucide                          |
| 部署/测试 | Wrangler `^4.112.0`、Playwright `^1.64.0`、ESLint 10                               |

GitHub Actions 使用 Node 22，依赖通过 `npm ci` 安装。入口 `src/main.tsx` 加载字体、CSS、i18n，并用 React `StrictMode` 挂载 App；不要靠关闭 StrictMode 掩盖副作用清理问题。

```text
npm run dev          # Vite 开发服务
npm run check:content # 两项只读内容/资源校验
npm run build        # 校验 + tsc -b + vite build + R2 兼容产物生成
npm run lint
npm run test:e2e
npm run preview
```

TypeScript 为 bundler resolution、ES2023、noEmit，启用 unused 检查及 `verbatimModuleSyntax`。`tsconfig.app.json` 的 include 为 `src`；独立 Admin 放到其他目录不会自动进入该编译项目，需要明确自己的构建边界。

## 4. 目录与职责

```text
src/
  App.tsx                     公共路由与懒加载
  Layout.tsx                  导航、主题、语言、滚动、HUD、转场、页脚
  pages/Home.tsx              首页首屏、快捷入口、介绍、精选
  pages/Studio.tsx            关于我们、能力、团队、联系与社区
  pages/Works/Catalogue.tsx   统一作品索引、搜索、分类、排序
  pages/Works/ProjectDetail.tsx 详情页与三个正文页签
  components/                交互、Markdown、图片轮播、下载与 3D
  content/projects.ts        Project 类型、分类/页签、文案及 URL 工具、运行时校验
  content/project-tags.json  稳定玩法/用途标签词典（三语）
  content/home-featured.ts   首页人工精选 slug 与顺序
  content/messages.ts        catalogue/project/contact/homeFeatured 三语文案
  hooks/useProjectCatalogue.ts 作品目录共享内存缓存
  hooks/useDownloadCounters.ts 下载点击计数
  hooks/useWorksData.ts       Studio 元信息及历史页面数据兼容层
  lib/supabase.ts            公开下载计数客户端与数据库类型
  i18n.ts / index.css         其他站点文案与样式 token
  worker.ts                 Cloudflare 静态资源、旧下载跳转、定时保活
public/
  works/catalogue.json       唯一运行时作品目录
  works/catalogue.schema.json 数据契约
  works/<slug>/              概述、更新日志、版本 Markdown
  assets/brand/              SVG 标识 + 原 PNG
  assets/fonts/              本地字体、来源与许可证
  assets/images/works/<slug>/ 封面与 gallery 图片
  assets/images/team/         四个成员像素头像
  assets/images/ui/minecraft/ HUD 等界面资源
  assets/textures/minecraft/  方块材质
  assets/audio/minecraft/     TNT 等音效
  assets/icons/               公共图标
  mods/ / plugins/            既有发行原件、Blockbench 元数据、旧路径兼容
content-sources/netease/       商店来源快照，不部署、不直接驱动前端
scripts/                      校验、R2 上传、兼容产物和冒烟测试
tests/                        Playwright 测试及小型离线测试素材
supabase/migrations/          下载计数的历史 SQL 迁移
docs/                         维护说明、来源说明、历史验证记录
docs/archive/                 旧代码/模板档案，不作为当前实现
.artifacts/                   忽略的本机测试/构建产物
```

旧 `pages/Works/Maps.tsx`、`Mods.tsx`、`Tools.tsx`、`WorkLayout.tsx` 及部分卡片/OverlayMenu 仍存在，但不是当前 App 的活动路由。不要按这些旧页面或 `docs/archive/oldApp.txt` 重建现状，也不要再维护一份完整作品目录。

`validate-assets.mjs` 目前允许的 `public/` 根项仅为 `assets`、`works`、`mods`、`plugins`、`robots.txt`。Admin 不得直接把 `public/admin/`、临时上传或私有草稿塞进官网静态目录；若要改契约，需明确设计、调整校验并保证没有私有内容被部署。

## 5. 路由与浏览体验约定

| 地址片段                                       | 职责/兼容                      |
| ---------------------------------------------- | ------------------------------ |
| `#/`                                         | Home                           |
| `#/works`                                    | Catalogue                      |
| `#/works?type=bedrock`                       | 网易基岩版地图，其他 type 同理 |
| `#/works?q=...&sort=updated`                 | 搜索和排序，状态可分享/恢复    |
| `#/works/:slug`                              | ProjectDetail                  |
| `#/works/:slug?tab=changelog` / `versions` | 更新日志/版本页签              |
| `#/studio`                                   | Studio，含联系模块             |
| `#/studio#contact`                           | 联系锚点                       |
| `#/works/maps`、`mods`、`tools`          | Navigate 到统一索引对应分类    |
| `#/contact`                                  | Navigate 到 Studio 联系锚点    |

未知路由返回首页。`#` 是当前路由机制，不是无用字符：路径片段不发送到静态服务器。Cloudflare 的 SPA 回退只是未来无 hash 路由的部署前提，不代表已经改成 BrowserRouter。迁移必须同时处理旧分享链接、GitHub Pages 子目录、锚点、刷新和前进后退；不能为 Admin 顺带删掉官网的 hash。

- 顶部仅有**主页、作品、关于我们**三个常显入口，没有再点开才显示的主菜单。手机也是常显导航，不改回隐藏汉堡菜单。
- `Layout` 的 Outlet context 是 `{ isDark, basePath }`。`PageTransition` 的 key 是 `location.pathname`，搜索与页签变化不应重新进入整页退出动画。
- 列表到详情携带 `location.state.catalogueSearch`；返回保留筛选/搜索。直接进入详情时默认返回该作品类型列表。
- Layout 按 history entry 保存滚动位置，最多 50 条；POP 恢复位置，锚点使用 `state.scrollTo` 或 `location.hash`。不要丢失返回逻辑。
- 索引为 Modrinth 风格横向列表：左封面、中名称/作者/简介/真实标签、右更新时间等。当前无复杂左侧筛选、服务器搜索 API 或结果分页。
- 排序 `featured` 实际保留 JSON 数组顺序，不是根据下载量或某个 boolean 字段自动排名；`updated` / `name` 在前端排序。
- 中文/日文 IME 的 preedit 由输入框本地 draft 管理；composition 结束才同步 URL。不要把 URL search 直接反向驱动合成文本，这曾造成 `ffufuz...` 重复与退格失效。参见 `catalogue-ime.spec.ts`。

## 6. 设计与必须保留的组件

### 视觉和主题

官网保留高对比排版、Minecraft 体素/像素、游戏 UI 抽象及原有场景交互。暗色为 GitHub 风格：canvas `#0d1117`、surface `#151b23`、surface-raised `#212830`；浅色 canvas `#f4f4f5`。使用 `content`、`content-muted`、`line`、`link`、`brand` 等语义色，不给新模块硬塞纯黑背景或额外赛博/霓虹风格。

- 主文字 Geist Sans，中文有系统字体 fallback。导航 `Fimel Studio` 单独使用本地 Minecraft Seven ASCII 子集（CSS alias `Fimel Pixel`），不是 Monocraft 编程字体，也不是未经许可复制 Animated Java 的 MinecraftFull。
- 字标明暗主题分别有青绿渐变，hover/focus 为紫蓝，180ms 透明度过渡；减少动态效果与强制对比度模式有降级。
- 导航 SVG 来自原 Logo 轮廓，原 PNG 没有替换或重新设计。SVG → PNG → 字母 F 为失败回退，品牌文字仍可点击。
- 字体许可证在各字体目录中。旧 Monocraft 文件保留但不再加载。像素字体只有 ASCII，不要拿它渲染全部中文/日文正文。
- `index.html` 在 React 前恢复主题防闪白；`.dark`、`color-scheme` 与持久化须保持一致。
- 保存主题：`fimel_theme`；语言：`fimel_user_lang`；首次介绍标记：sessionStorage `fimel_intro_seen`。
- i18n 支持 `zh/en/ja`，首次默认中文，i18next fallback 为英文。`content/messages.ts` 合入 `i18n.ts`，改命名/分类要同步三语。

### 组件/功能对照

| 文件                                         | 必须保留的职责                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| `HomeFeaturedWorks.tsx`                    | 从共享目录读取真实作品信息；地图主展示、已发布软件、制作中分开；加载失败不挡住首页 |
| `HeroTitleReveal`、`ScrollTextReveal`    | 首屏与滚动文字节奏                                                                 |
| `DraggableCube.tsx`                        | 方块拖动/TNT 等原有品牌交互及音效                                                  |
| `TiltGlareCard`、`Magnetic`              | 快捷入口的既有 hover 反馈                                                          |
| `CustomCursor.tsx`                         | 官网桌面指针交互与 `hover-target` 标记；不要让遮罩吞掉链接点击                   |
| `HotbarNav.tsx`                            | 可选 Minecraft HUD；scroll progress 在 memo 子组件更新，避免整页重渲染             |
| `PageTransition.tsx`                       | 最新路由立即挂载，CSS 幕布不控制导航进度，600ms 清理保险                           |
| `CurtainLoading.tsx` / Layout              | 首次介绍按 850ms 定时结束，与 3D/全部资源是否加载完无关                            |
| `DeferredScene.tsx`、`sceneLifecycle.ts` | 3D 延后、错误/WebGL 降级和生命周期清理                                             |
| `ProjectMarkdown.tsx`                      | GFM、相对路径、缓存、超时、重试、HTML fallback 检测、安全正文                      |
| `ProjectGallery.tsx`                       | 图片手动轮播、触摸、键盘、懒加载，不自动播放                                       |
| `ProjectDownload.tsx`                      | R2 下载优先，保留旧 GitHub/备用逻辑和下载计数回调                                  |
| `TeamHoverRoster.tsx` / Studio             | 原成员像素头像、信息及失败回退                                                     |

首页当前仍有首屏、三个快捷类型入口、Java/数据包补充入口、工作室介绍与精选，不在首页放完整作品库、核心领域或完整团队；能力和团队位于 Studio。Studio 合并了关于我们与联系，保留项目合作、创作者联动、玩家反馈/技术支持分类，公共邮箱/QQ/X/Discord 入口以 `Studio.tsx` 为准，不用历史商店联系方式替换它们。

### 性能/降级不可回退

- App 对 Home、Studio、Catalogue、ProjectDetail 分路由 lazy，Markdown 另行 lazy。Works 不应加载 Three.js。
- 3D import 只能在前景已绘制后启动：普通延迟 1500ms，受限设备 2500ms，再使用 idle 调度；不要把 import 改回模块顶层或用全局 Suspense 等待画布。
- `useAnimationActivity` 根据可见性、进入视口、输入设备、saveData、CPU/内存控制活动；reduced-motion/saveData 使用静态模式。
- 不支持 WebGL2、模块失败、纹理挂起、context loss 仅降级装饰场景；8 秒局部 watchdog 不影响正文或导航。
- 不把实时 Outlet 放回 `AnimatePresence mode="wait"` 的退出树。旧版长停留后快速往返曾有正文空白风险。
- 桌面 Lenis/GSAP ticker 在卸载时清理；触摸或 reduced-motion 用原生滚动。照片/画廊懒加载、尺寸预留，手机不能横向撑开。
- 原有官网交互要保留，但独立 Admin 不应直接套上完整 Layout 的 3D、全局自定义指针或平滑滚动来干扰表单。后台可复用品牌/主题和必要内容组件，原生输入/键盘可用性优先。

## 7. 作品数据契约与实际现状

### 唯一目录和类型

`public/works/catalogue.json`：`schemaVersion: 1`，`projects` 数组。当前核实为 **28 个作品**：21 bedrock、2 java、1 datapacks、3 tools、1 mods；24 released、4 development。没有 planned 记录，但类型与 Schema 支持它。

Java 地图与数据包已经拆开，不能再合并为“Java 地图/数据包”。网易音乐制作命令包 `music-command-pack` 按用户要求仍属 bedrock，不因名字改到 datapacks/tools。Bingo 属 mods，不放入“插件与工具”。

必填字段为 `slug/type/title/image/status/platform/creators/content/tags`。Schema 项目禁止未知属性。其他字段包括简介、翻译指针、日期、版本、平台、作者、商店/源码/反馈链接、下载及来源信息，详见 `src/content/projects.ts` 和 JSON Schema。

- `slug` 是持久分享 ID，必须唯一、小写字母/数字/连字符，不能因为改中文标题而重命名。
- `status` 为 `released/development/planned`，前端文案将 released 映射为 live。历史已发布不代表当前仍维护或可用。
- `title` / `summary` / 各 content 路径可以是字符串或 `{ zh, en, ja }`；`translations.title/summary` 则指向 i18n 键。
- **有 translations 指针时它优先于直接 title/summary。** Admin 只修改被覆盖的字符串会导致页面看起来没有变化；必须展示/处理实际文案来源。
- `localizedText` 的回退顺序是当前主语言 → zh → en → ja，与 i18next 的英文 fallback 不同。缺少正文翻译时明确标注展示中文原文，不编造自动翻译。
- 日期用 `YYYY-MM-DD`，日期显示按 UTC 避免时区偏移；缺失日期/版本保持未知，不补假值。
- `tags` 是 `src/content/project-tags.json` 中稳定 ID，最多 4 个、不可重复，三语名称由词典提供。比如 pvp/pve/asymmetric/rpg/parkour/board-game/creator-tools；禁止截取 description 或功能清单生成标签。
- `imageFit` 可为 cover/contain；每个项目使用自己的封面，不能借其他地图图片。
- 构建要求 description/changelog/versions 三个路径都可用，即使当前没有实际日志，正文也需诚实写未公布。TypeScript 的 `content` 是 Partial，不代表构建允许缺三个页签。
- `parseCatalogue` 是基本运行时检查；构建脚本自定义验证更多约束，不是完整 AJV Schema 执行器。Admin 服务端不能只依赖浏览器检查或只复用这一基本解析器就当作完整安全验证。

当前制作中：`island-escape-java`、`spoiler-rpg`、`fimel-card`、`production-toolchain`。不要让它们拥有虚构公开下载地址。Fimel Card 仓库为 `FimelStudio/fimelcard-dp`，目前未发布。

### 首页精选是另一份小型策展配置

`src/content/home-featured.ts` 只存 slug 和顺序，不复制作品内容：

- maps：`island-escape-before-dawn`、`amethyst-salvation`、`es-atrium-showdown`。
- released：`minecraft-explorer`、`minecraft-obj-cubizer`、`bingo-but-dont-do-it`。
- development：`fimel-card`、`spoiler-rpg`、`island-escape-java`。

组件过滤分组与发行状态不匹配的记录。因此“制作中项目改为已发布”还要更新精选分组；只编辑 catalogue 不能管理所有首页策展。Admin 若要管理精选，需要明确这一配置如何发布，不能另加一个前端根本不读取的 `featured` 属性。

### Markdown 与画廊

正文在 `public/works/<slug>/`，实际路径以 catalogue 为准；既有文件混用 `description.zh.md` / `description.md`、`versions.md` 等命名，不机械重命名。三个页签就是 description/changelog/versions，目前不是结构化版本列表或独立 release 实体数据库。

连续、无空行的纯图片 Markdown 会转为左右滑动轮播：

```markdown
![场景一](../../assets/images/works/my-map/gallery-01.webp)
![场景二](../../assets/images/works/my-map/gallery-02.webp)
```

夹杂文字或链接图片不会按纯图片段落转换。画廊支持触摸、左右键/Home/End、按钮、计数、图片失败状态；接近视口后只给当前及相邻图片分配 src。不能把 Admin 编辑器改成必须插入自定义 HTML carousel 的格式。

Markdown 使用 `react-markdown` + GFM，`skipHtml`，相对媒体/链接按 **正文文件 URL** 解析；`#/` 内链转为 Router Link，外链有 noopener/noreferrer，表格包横向滚动容器。正文请求 10 秒超时，拒绝把 SPA fallback HTML 当作 Markdown。Admin 预览/保存不得引入任意脚本 HTML 或绕过相同路径规则。

### 网易内容来源不是重复运行时目录

`content-sources/netease/` 有 21 份来源快照。它们用于溯源，记录公开商店链接、原始 HTML、历史数据、未核实版本字段、作者角色、正文路径、gallery 来源和加工信息；Vite 不把它们复制到部署目录。网页使用 catalogue/Markdown/本地图片，不在访客浏览时调用网易 API。

已收录 63 张商店展示图。图片放在对应作品目录，快照中 `sourceUrl/sourceKind/localPath/bytes` 等证据要保留。校验会核对图片字节数及来源类型，不能后台换图后仍保留错误来源或字节记录。替换为工作室自己的新图也不能冒充原商店图。

下载量/评分是历史快照，前端明确提示以平台最新信息为准；`mod_version/res_version` 未明确语义，不能自动当作作品版本。旧城迷行真实日志是 v2.0，不因接口字段 2.2 改标；中国象棋有更新后实体缺失/无法游玩的警告；无作者署名不从发布账户猜个人作者；旧联系内容不替换工作室当前联系方式。

## 8. R2 发行文件与下载优先级

公共网站 `https://studiofimel.com`；R2 桶 `fimel-downloads`；下载域名 `https://download.studiofimel.com`；本机 rclone remote `fimel-r2`。这些是公开资源标识，不是凭据。

新发行文件统一上传 R2，路径为 `works/{type}/{slug}/{版本目录}/{文件名}`；catalogue 中 **`downloadUrl`** 是当前 canonical 下载地址。它优先于 `latestReleaseRepo` 以及旧本地 `download`。当前三个作品的主按钮都直接下载 R2，不再依赖每次点击查询 GitHub 最新版。

| 作品                  | 网站展示版本 | R2 版本目录                | 文件                                      |
| --------------------- | ------------ | -------------------------- | ----------------------------------------- |
| Minecraft OBJ Cubizer | 1.4.0        | `1.4.0`                  | `minecraft_obj_cubizer-1.4.0.zip`       |
| Minecraft Explorer    | 1.0.2        | `1.0.2`                  | `MinecraftExplorer-1.0-win-x64.exe`     |
| Bingo But Don't Do It | 1.0          | **`1.21.11-v1.0`** | `bingo-but-dont-do-it-1.21.11-v1.0.jar` |

Bingo 文件夹不能退回仅 `1.0`；网站展示版本、Minecraft 兼容版本和内嵌 mod 版本不是同一字段。按已验证记录，其 JAR 内嵌版本为 `0.10.0+mc1.21.11`，没有为了匹配目录标签重新打包。Explorer 稳定文件名保留 `1.0`，也不因此把目录版本从 1.0.2 改回 1.0。

三个文件合计 82,127,618 字节，发行清单及哈希在 `docs/r2-release-manifest.json`。上一阶段已验证 S3 完整回读与公开 HTTPS 完整下载的 SHA-256、大小一致，响应具有正确 MIME、attachment 和不可变缓存。本次没有重新访问 R2。早先 smoke 对象及 Bingo 旧 `1.0` 对象当时保留；不要假设它们已经删除，也不要擅自清理。

### 本机上传工具

`scripts/upload-r2.ps1` → `R2Upload.psm1`：Windows PowerShell 5.1；支持 ZIP/JAR/EXE/MCWORLD/MCPACK/MCTEMPLATE，1 字节至 1 GiB，包括小插件及 100 MB～1 GB 包。检查归档/PE 格式，但不是恶意软件扫描，也不执行 EXE。

- 默认上传前确认，`-WhatIf` 只读预检查；`-FullVerification` 完整流式回读 SHA-256。
- 已有目标直接拒绝（即使哈希一样），网络/权限错误失败关闭；双预检查、immutable/ignore-existing、本机互斥锁与源文件只读锁。
- 32 MiB 以上分块，16 MiB 块、4 并发；默认 3 次高层/10 次底层重试，带进度。
- 远端大小/MD5 校验，无 MD5 或 FullVerification 时完整回读；不把 multipart ETag 当作 MD5。
- 新对象设置 Content-Disposition attachment、相应 Content-Type 和一年 immutable 缓存。只有校验成功才返回成功 DownloadUrl。
- 无覆盖/删除选项，失败不自动清理远程对象；这些防护不是跨机器的服务器原子锁。
- rclone 配置存用户目录，脚本不存凭据。远程上传不会自动修改 JSON、提交或部署。

这些是**本机发行辅助工具，不是 Workers 可直接执行的上传服务**。Admin 在线大文件上传、multipart、重试/断点续传、条件创建、发布与回滚是待设计能力，不能把一个前端 URL 或公开 R2 域名当成可写接口，也不能照搬 CLI 的 1 GiB 支持就宣称网页大文件上传已经可靠。

校验要求 downloadUrl 是上述 HTTPS 域名，与 type/slug 对应，后面正好是版本和文件名，无凭据、query 或 fragment，且作品 released。不要用带短期签名的私有 URL 替换永久公开下载字段。

## 9. 双部署与 Worker 的特殊约定

### Vite / GitHub Pages

`vite.config.ts`：base = `process.env.VITE_BASE_PATH || '/'`。Cloudflare 为根目录，GitHub Pages workflow 注入项目子目录（通常 `/Fimel/`）。静态资源通过 `assetUrl()` 或 `BASE_URL/basePath`；不要拼 Windows 路径、`public/` 或硬编码 `/Fimel/`。Markdown 相对链接不能写域名根目录绝对资源路径。R2 完整 HTTPS 链接不加 BASE_URL。

`.github/workflows/deploy.yml` 在 main/master push 或手动触发时：Node 22 → npm ci → npm run build → 上传 `dist` → GitHub Pages。它不是 Cloudflare GitHub Actions 部署流程。

### Cloudflare Workers Builds

本地目标配置是 Worker `fimel`，`main: ./src/worker.ts`，`assets.directory: ./dist`，binding `ASSETS`，`single-page-application` 回退，`keep_vars: true`。当前实际 compatibility_date 为 **2026-07-28**，不是此前请求中泛指的“当前日期”；本交接不修改它。

目标 Build command：`npm run build`；Deploy command：`npx wrangler deploy`。Dashboard 的 Git 集成/权限配置不保存在这些文件里；历史上曾出现 GitHub 用户/组织读取错误、push 不触发构建，本次没有远程核验解决情况。不能以存在 wrangler 配置或曾 CLI 部署成功作为“自动构建已连接”的证明。

### 不再生成 Bingo 分片

当前 build 仍调用名为 `prepare-bingo-download.mjs` 的脚本，但它只是兼容入口，实际导入 `prepare-r2-downloads.mjs`。

- 后者读取已构建的 catalogue，生成 `dist/downloads/r2-redirects.json` 和 `dist/.assetsignore`。
- `.assetsignore` 排除三个原发行文件，**Wrangler** 不再次上传它们；不等于 GitHub Pages 会应用这一忽略清单。
- 现有 public 原件暂时保留，GitHub Pages 旧文件仍静态可下载；没有删除原件，也没有把所有旧地址都改成服务器跳转。
- Worker 与 `run_worker_first` 对三个既有 JAR/ZIP/EXE 路径的 GET/HEAD 返回到 R2 的 302；其他方法 405，映射错误 502；普通请求交给 ASSETS。
- 不要再恢复 20 MiB JAR 分片/流式合并代码。新增发行文件仅放 R2，不需添加旧兼容路径；若真要新增旧路径跳转，需同步 Worker 固定匹配集合、wrangler 配置和构建映射。
- 使用 `vite build` 而跳过整个 npm build，会缺少上述后处理。生成产物不手工编辑。

## 10. Supabase 的真实职责与高风险边界，之后不再用了，统一用cloudflare的数据库统计

`src/lib/supabase.ts` 只提供公开下载计数客户端。需要构建变量名称：`VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY`，兼容旧 `VITE_SUPABASE_ANON_KEY`。本文件不记录任何值。没有配置时计数降级，不应阻止作品或下载。

- 表：`work_download_targets`（slug/label/is_public）、`work_downloads`（slug/download_count/时间）。
- RPC：`increment_work_download(p_slug)`，校验 target 后累计；前端乐观计数，失败回退。
- 当前 catalogue 只有 OBJ Cubizer 设置 `downloadSlug: minecraft-obj-cubizer`。不要声称 Bingo/Explorer 已接入 Supabase 实时下载统计。
- 这是点击计数，不保证完成下载、不按真实用户去重；catalogue 的网易 `downloads` 是另一套历史数据。Admin 不得混为同一个 KPI。
- 客户端 auth 设置 `persistSession: false`、`autoRefreshToken: false`，没有登录 UI 或管理员判断。不能直接视为 Admin 会话客户端。
- SQL 对 anon/authenticated 允许读公开记录及调用计数 RPC，禁止直接 insert/update/delete；authenticated 并不自动等于管理员。

**危险：** `supabase/migrations/20260514000000_create_work_download_counts.sql` 开头含 drop function、drop 两张表。不要为了开发 Admin 在已有库中直接重跑它，否则会丢失现有数据。未来数据库变化使用新的增量迁移，执行需确认；不能重新初始化统计表。

Worker 的 cron 是 `17 */8 * * *`（UTC，每 8 小时的第 17 分钟；上海时间每天 00:17、08:17、16:17），读取 `work_download_targets` 一条记录，15 秒超时，目的是增加数据库活动，不是内容同步、定期写入或统计清理，也不保证免费项目永不暂停。

Worker runtime 也要配置上述变量名称；Vite 构建变量不会自动变成 Worker runtime binding。新的 Admin server credentials 必须单独保存在服务端 secret，不加 `VITE_`、不提交 Git、不放公开 JSON。不能使用 service-role/R2/GitHub 写令牌作为网页变量。

## 11. 验证入口与当前已知问题

### 本次实际只读核验

本次运行了两项只读脚本，结果为 28 个项目、241 个精确大小写资源/正文路径、21 份来源快照校验通过。没有运行 build/test、创建测试产物或重部署，以遵守“只写本交接文件”。

上一阶段完成记录：完整 81 项 Playwright 通过；Bingo 版本路径修正后另重跑 6 项下载测试通过；上传脚本 14 项离线测试通过；build/lint、Wrangler dry-run、根目录与 GitHub Pages 子目录冒烟通过。它们是此前记录，不代表本次重测或当前线上已部署。

| 回归文件                                                    | 不得忽略的覆盖                                 |
| ----------------------------------------------------------- | ---------------------------------------------- |
| `catalogue-ime.spec.ts`                                   | 输入法合成、退格与 URL 状态                    |
| `catalogue.spec.ts`                                       | 索引/详情/页签/语言/主题/旧 GitHub 下载兼容    |
| `datapack-categories.spec.ts`                             | Java 与 datapacks 分离、未发布 Fimel Card      |
| `project-tags.spec.ts`                                    | 真实分类标签、三语搜索、历史数据               |
| `home-featured.spec.ts`                                   | 精选统一目录、状态分组、错误/加载与缓存        |
| `project-gallery.spec.ts` / `netease-catalogue.spec.ts` | 轮播、来源、平台链接与历史内容                 |
| `route-navigation.spec.ts` / `deferred-scene.spec.ts`   | 长停留/快速切换/挂起模块/冻结动画/3D 降级      |
| `public-assets.spec.ts`                                   | 资源目录、大小写、媒体与来源路径               |
| `brand-header.spec.ts` / `team-avatars.spec.ts`         | 字标、导航、主题、头像、失败回退与手机         |
| `r2-downloads.spec.ts` / `minecraft-explorer.spec.ts`   | R2 优先、文件名、旧 Worker 跳转及实际 EXE 字节 |
| `scripts/test-r2-upload.ps1`                              | 离线上传边界、拒绝覆盖、WhatIf、哈希校验       |

Playwright 默认 Windows 使用 Edge，1 worker，baseURL 127.0.0.1:5173，并默认 reduced-motion。验证正常动画时另显式关闭 reduced-motion，不能只靠静态模式通过就宣布动效正确。`scripts/deployment-smoke.mjs` 通过 PREVIEW_URL/TEST_BASE_PATH 检查两种生产前缀，并可能请求真实 R2 地址。

### 尚未解决或不能宣称已解决

1. **没有内容发布接口和管理员鉴权。** 公开 JSON、Markdown、图片不是在浏览器保存一下就能永久写回 GitHub；需要可验证的服务端发布流程。
2. **内存缓存缺少在线发布失效策略。** `useProjectCatalogue` 会缓存当前页面生命周期的目录；Markdown 用 path 作 Map key，无 TTL/版本号。Admin 更新同路径后，已打开官网可能继续显示旧内容，需要另设计重验证/版本化，不要把它误判成保存失败。
3. **性能仍有空间。** 历史本机 Lighthouse 首页 Performance 76、LCP 约 4.81s，非线上 CWV/同条件前后对比；Three.js 与首屏动效仍有主线程开销。大分块警告阈值 1000 不表示体积问题已解决。勿把 Admin SDK、富编辑器或表格大依赖塞入公共首屏 bundle。
4. **SEO/分享预览不是完整独立项目 SEO。** 详情只在客户端改变 document.title，index.html 的 OG/Twitter 仍是全站信息，没有每个项目的服务端 OG/SSR。独立 Admin 不自动修复这一点。
5. **来源/翻译/精选分散于多种文件。** 编辑 catalogue 不等于编辑 translations 指向的 i18n、Markdown、标签词典、精选 TS 或团队信息。需要先列清可管理字段和真实发布目标。
6. **旧兼容文件还有仓库体积。** 原件仍在 public/GitHub Pages；只在 Wrangler 排除，不应声称已从 Git 删除全部发行文件。清理需另外批准并保持旧地址可访问。
7. **网络与外部服务状态未实时核验。** Cloudflare Git 自动构建、Supabase 暂停/权限、当前 R2 对象/DNS/SSL 状态不能从本地配置推断。
8. **当前上传格式检查不是安全扫描，防覆盖不是跨机器原子创建。** 在线 Admin 若引入多人并发发布、大文件上传、权限更细的下载或恢复操作，需要新的安全与一致性方案。
9. **环境文件忽略范围需单独核实。** 当前 `.gitignore` 忽略 `*.local`、`.vscode/` 的大部分文件及 rclone 配置，但没有通用忽略所有 `.env` / `.env.production`。不能假设这些文件可安全放凭据；本次不修改忽略规则，未来新增服务端配置前须确认不会进入 Git 或公开构建。

## 12. 新对话的起步要求（建议，不是既有实现）

1. 重新读取本文件、用户 Admin 提示词、git status、package/lockfile、数据契约及部署配置；保护未提交/未跟踪用户文件。不要先改官网。
2. 先与用户确认独立 Admin 的边界：单独子项目还是新仓库、域名、管理员登录/授权、哪些字段可编辑、发布到 Git 还是改内容源、是否保留审稿/草稿、何时允许生产操作。
3. 优先维持现有公开数据合同。如果采用服务端写 Git 的发布路径，必须验证 JSON/Markdown/媒体，原子或受控提交、多文件一致性、审计、冲突与失败回滚；上传 R2 成功和网站部署成功必须分别反馈。仓库路径、分支、Token 权限、Builds 状态都需实际核实，不在浏览器存 Git 写令牌。
4. 若改为动态 API/数据库/R2 中的内容源，必须先设计官网与 GitHub Pages 同时读取的方式、CORS/缓存/失效、迁移兼容和回滚。不要新增平行真相源或默认更换现有 Supabase 业务。
5. Admin 鉴权必须由服务端执行，不能靠隐藏入口、localStorage、查询参数或前端按钮判断。公开官网只持有原有 publishable/anon 级别配置；私密凭据仅放受控服务端配置。独立域名的会话、管理员授权、CSRF/CORS、退出与失效、写操作审计及私有草稿隔离需要明确设计，不能只加一页登录表单。
6. 图片与发行文件分开管理：图片保留真实归属与来源，发行对象用新版本不可变路径，确认后发布 downloadUrl；删除/覆盖/清库另行确认。处理 slug、版本目录和文件名的路径穿越、类型、大小、上传失败与孤立对象，不能用长期 Loading 掩盖失败。
7. 不直接复用官网完整动画 Layout 作为后台工作台。三语、明暗主题、清晰导航、键盘/IME、移动端表单与正常鼠标交互都要可用；需要共享时抽取明确组件/类型，不改现有官网行为。
8. 先做小范围验证再扩展，提交前运行相关内容校验、类型检查、lint、回归及双部署前缀检查。测试通过不等于已经修改生产资源；如需要发布，取得明确授权。

本项目保留 `.agents/skills/design-taste-frontend/SKILL.md` 作为官网视觉任务的参考；下一对话若任务触发 skill，按当时技能规则先完整读取。后台鉴权/发布/数据架构不能由视觉技能替代。

## 13. 深入阅读索引

- [内容与文案维护](docs/content-maintenance.md)
- [项目/资源目录规范](docs/project-structure.md)
- [网易来源与历史数据边界](docs/netease-content-sources.md)
- [R2 上传、确认与迁移](docs/r2-uploads.md)
- [R2 已验证发行清单](docs/r2-release-manifest.json)
- [Supabase 下载计数](docs/supabase-download-counts.md)
- [路由长停留稳定性修复](docs/route-navigation-fix.md)
- [字标与首页精选记录](docs/home-brand-refresh.md)
- [前端验证历史](docs/frontend-verification.md)

这些文档有时间顺序：早期的单页作品区、合并 Java/数据包分类、Bingo GitHub 自动下载、本地分片、旧作品数量/旧 EXE 哈希等描述可能已过时。遇到冲突，以当前代码、catalogue 和用户最新确认为准；不能照抄旧文档恢复已退役逻辑。

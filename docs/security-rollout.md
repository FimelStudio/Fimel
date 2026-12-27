# 网站安全加固与上线核对

仓库变更包含三个 Worker、前端、后台以及本机上传脚本。以下是待执行的环境配置。构建、模拟测试和 Wrangler 的 `--dry-run` 都不会替代生产验收。先在隔离环境使用测试域名、测试账号、无害小文件和独立的桶验证，保留当前 Worker 版本与可恢复的数据副本。

## 一、先保护管理入口

- 对 `admin.studiofimel.com` 整站使用 Cloudflare Access，覆盖页面、静态资源与 API。继续使用 `ACCESS_ISSUER`、`ACCESS_AUD`、`ADMIN_EMAILS` 和后台的同源检查。关闭绕过 Access 的其他入口。保留至少一个经过验证的恢复途径。
- 核对全局、应用、策略和身份提供方的会话时长。建议将管理员应用会话先降至一个工作班次，例如 8 小时，启用安全密钥或 Access 独立 MFA。撤销旧会话后用已登录浏览器验证旧会话失效，再测试重新登录与普通草稿保存。参阅 [Access 多因素认证](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/) 和 [会话管理](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/)。
- 额外的操作验证为可选项，默认关闭。开关位于 `admin/wrangler.jsonc` 的 `vars.ADMIN_STEP_UP_ENABLED`，取字符串 `"false"` 或 `"true"`。未设置时关闭，其他值会阻止敏感写入。关闭时仍需通过原有 Access 身份、邮箱白名单、同源和 CSRF 检查，发行文件的签名要求由扫描公钥单独控制。访客不受此设置影响。
- 若需开启，先在隔离环境配置下述密钥与限流器，核对管理员均能使用验证器，再把开关改为 `"true"` 并部署后台 Worker。要关闭时改回 `"false"` 并重新部署。每次发布前核对最终配置，避免覆盖线上已选择的设置。
- 开启时，后台 Worker 单独使用 `ADMIN_TOTP_KEYS` Secret。内容为 JSON 对象，键是管理员小写邮箱，值是该账号独享的 20 字节随机密钥编码成的 32 位大写 Base32。使用受控密码管理器生成并安全交付，验证器按 SHA-1、6 位、30 秒配置。不要复用邮箱验证码、身份提供方密钥或其他管理员的种子。入职、离职、设备遗失时同时维护 Access 策略、白名单、种子和会话。
- 启用操作验证时，配置 `STEP_UP_LIMITER` 前核对命名空间 11003 是否独立。每个边缘位置对每个管理员每分钟限 5 次。发布、下架、同步排序、停发或恢复下载、恢复备份、校正统计、删除、修改清理策略和恢复维护锁需要动态码。相邻时间步允许时钟偏差，每组码只用一次。缺少配置时拒绝高权限操作。草稿编辑仍使用原会话。可以给私有桶 `security/otp/` 单独配置 1 天过期，禁止把同一过期规则套到停发记录。
- 仅 `admin/worker/local.ts` 允许本机测试身份。生产包使用 `admin/worker/index.ts`。不要将本地配置用于发布。

## 二、可选的文件扫描签名

默认发布时仍会检查权限、上传文件和摘要，无需额外签名。维护人员应在上传前核实文件来源和安全性。只有设置后台 Worker 的 `RELEASE_SCAN_PUBLIC_KEY` 后，才会强制验证新增文件的签名，此时公钥无效或签名缺失均会阻止发布。本机上传脚本通过单独的环境变量启用此检查。以下步骤仅用于开启签名验证。

1. 选择受控 Windows 审核机，启用 Microsoft Defender，更新安全情报，核对归档扫描、排除项、归档大小与解压限制。先核对来源、发布者、构建记录和文件摘要。对于加密包、嵌套包或扫描范围不明的文件，先独立检查通过再签发。参阅 [Microsoft Defender 命令行](https://learn.microsoft.com/en-us/defender-endpoint/command-line-arguments-microsoft-defender-antivirus) 和 [OWASP 文件上传指南](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)。
2. 在仓库外预先创建仅审核员可读的受限目录。以下命令只需初始化一次，使用实际路径替换示例。私钥不进入 Worker、仓库、浏览器、CI 或公开桶。

```powershell
node scripts/scan-release.mjs --init 'D:\ReviewKeys\release.pem'
```

3. 将生成的 `release.pem.pub` 的完整 PEM 内容作为后台 Worker 的 `RELEASE_SCAN_PUBLIC_KEY`，保留换行。审核员完成来源核查后运行下列命令。脚本持有拒绝并发改写的文件句柄，检查服务与签名库时效，执行文件扫描，成功后签发绑定大小、SHA-256、来源确认和 7 天有效期的 ES256 凭证。工具不执行发行包。扫描结果有覆盖范围限制，仍需要人工核对来源。

```powershell
node scripts/scan-release.mjs --source-reviewed 'D:\ReviewKeys\release.pem' 'D:\Releases\example.zip'
```

4. 将同名 `.jwt` 文件交给发布员。后台保存草稿后展开“下载管理”，导入凭证，再打开“发布预览”。服务器在公开复制之前校验全部新增文件。已公开、标识和摘要均未改变的文件允许原样保留。重新上架、替换或恢复已不在当前目录中的发行文件需要有效凭证。缺失历史摘要或新增旧式直接链接时，先用发行版本重新上传并审核。轮换公钥后旧签名失效。可以为私有桶 `security/scans/` 单独设置超过 7 天的保留期。
5. 若需在 `scripts/upload-r2.ps1` 强制检查签名，先设置 `FIMEL_SCAN_PUBLIC_KEY_PATH` 指向同一可信公钥文件，保留包旁边的 `.jwt`。实际上传会核对签名、大小和摘要。`-WhatIf` 只做原有预检。收紧存储写权限，避免工作流以外的直接写入。签名校验无法限制有权自行改写存储桶的人员。外部平台和镜像需另行审核。

## 三、接管下载域名与演练停发

- 先核对现有公开对象清单。网关只提供 `works/`、`images/`、`docs/`、`content/`、`data/works.json` 和 `data/docs.json`。未列入的人工维护路径先核对用途。关闭 R2 公共开发地址和其他源站旁路，将 `download.studiofimel.com` 从原 R2 自定义域名切换到 `admin/download-gateway/wrangler.jsonc` 对应的 Worker。安排切换窗口并预先准备回滚。下载桶只通过 R2 绑定供网关读取。参阅 [R2 公开访问说明](https://developers.cloudflare.com/r2/buckets/public-buckets/)。
- 主站的 `/api/public/` 从同一公开桶读取目录、文档、作品正文、图片和发行包，复用同一停发规则。主站优先使用此路径，保留下载子域名用于历史地址和独立托管。主站只允许安全类型的资源直接展示，发行包强制作为附件。禁止对两个域名的目录与发行包强制缓存。
- 在中国大陆多家运营商网络分别测试首次访问、目录、图片、下载及续传，并记录域名解析、连接耗时和最终响应。在隔离环境单独模拟下载子域名与 GitHub 不可用，确认主站仍可读取已发布资源。外部网盘、GitHub、第三方图片和纯静态站点仍依赖各自的网络条件。
- 清理下载域名旧缓存并禁用覆盖 `works/*` 的强制缓存规则。核对目录、图片、文档、Range、HEAD、ETag 和跨域请求。新发行文件使用 `private, no-store`。测试作品在后台输入完整 slug 确认“紧急停发”，再验证主站 `/api/public/works/`、下载子域名直链、所有历史版本和官网旧跳转的最终响应均为 410。验证普通下架只更新目录。检查源站无旁路、统计和内部记录无法经网关读取、私有备份仍在。
- 真实事件先停发，同时常规下架、通知镜像运营者、清理 CDN、发布风险通知和安全替代版本。已缓存在第三方或用户设备上的副本无法远程收回。停发以作品为单位，规则保存在 `security/recalls/<slug>.json`。保存规则的回执只确认写入，必须再核对实际域名。只有确认所有历史版本都可安全提供后才恢复，否则保留停发并使用新的安全发行路径。恢复会重新开放该作品全部仍存在的文件。

## 四、迁移统计后切换官网与后台

可选的队列配置如下。

```json
{
  "queues": {
    "producers": [{ "binding": "EVENTS", "queue": "fimel-work-events" }],
    "consumers": [{ "queue": "fimel-work-events", "max_batch_size": 100, "max_batch_timeout": 5,
      "max_concurrency": 1, "max_retries": 5, "retry_delay": 5, "dead_letter_queue": "fimel-work-events-failed" }]
  }
}
```

1. 核对 Cloudflare 计划、费用、命名与配额。在同一账号准备私有桶 `fimel-metrics`。未配置队列时，官网使用条件写直接更新该桶。缺少私有桶绑定时，停止采集，不回写公开桶。官网与后台通过 `METRICS` 读取统计，官网不绑定后台私有桶。旧桶的 `metrics/` 必须已由下载网关隔离。
2. 切换窗口暂停旧采集和人工校正写入，记录 UTC 时间及作品分项、校正后的公开总数、对象数和字节数。用已获授权的存储工具将原桶 `metrics/works/` 和存在时的 `metrics/download-corrections.json` 按原键复制到空的私有桶。不要覆盖非空目标。核对逐文件内容、计数及校正记录。只复制，不删除原件。保持暂停直到两端都指向相同桶，防止分叉或将空库当成零。
3. 切换两个 Worker。若启用批处理，先创建死信队列 `fimel-work-events-failed` 和队列 `fimel-work-events`，将下方配置合并到根目录 `wrangler.jsonc` 后部署并验证消费者。绑定队列后，入队失败返回 503，不再尝试直接写入。每批最多 100 条，最长等待 5 秒，按 UTC 日聚合，单个消费者串行处理。每天在同一条件写中保留最近 8192 个随机事件 ID，覆盖常规重试，超出窗口的延迟重放需单独核账。队列重试耗尽后检查死信，不盲目重放。参阅 [队列批量处理与重试](https://developers.cloudflare.com/queues/configuration/batching-retries/)。
4. 比对迁移前后的公开总数、私有历史与校正基数。再恢复写入，使用测试作品验证浏览、下载点击、语言分项、同一事件重复投递、校正和下架后的可见范围。校正时仍在队列里的点击可能稍后入账，准确对账前等待积压清空。官网以“下载数”显示入口点击累计值，校正详情在后台核对，商店历史数保持独立。
5. 监控 `work-event-unavailable`、`work-events-retry`、`work-events-recovered`、`work-events-failed`、死信与队列积压。遇到 `storage-writer-release-pending`、`storage-cleaner-release-pending` 或 `X-Fimel-Storage-Pending: 1` 时先按请求编号核对已写结果，在“存储与清理”排查锁。不要重复发布或直接清除锁。回滚时先暂停写入并核对切换后的增量，保留停发网关和安全策略。

## 五、上线验收

- 先在隔离域验证 CSP 和主题首屏，测试三种语言、3D、字体、统计、SVG 预览与公开下载。确认 HTTPS 可用后采用当前一天的 HSTS，暂不包含子域或预加载。后台脚本仅允许同源。官网 Worker 和构建输出的 `_headers` 分别覆盖动态页面与静态资源。GitHub Pages 直连托管无法靠 Cloudflare 的 `_headers` 获得同样的响应头。参阅 [Cloudflare 静态响应头规则](https://developers.cloudflare.com/workers/static-assets/headers/)。
- GitHub Pages 仅部署任务申请 Pages 和身份令牌写权限。审查 `github-pages` 环境保护与分支范围。仓库中的每周 Dependabot 更新需审阅后合并。参阅 [GitHub Pages 工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。
- 保留本次部署前的版本号、测试记录与回滚负责人。验证各域实际响应、验证器时钟、失效会话、凭证过期、存储故障和停发流程后，再将线上状态标记为通过。

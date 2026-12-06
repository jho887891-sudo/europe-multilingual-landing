# WhatsApp 管理后台部署说明

## 管理后台地址

部署完成后访问：

`https://story-journal.wellness-stories.workers.dev/admin/`

如果账户子域名或 Worker 名称发生变化，请使用 Cloudflare 显示的实际域名。

## 首次启用前：设置两个 Cloudflare Secrets

进入 Cloudflare Dashboard → Workers & Pages → `story-journal` → Settings → Variables and Secrets，为 Production 环境添加以下 **Secret**（不要添加为普通明文变量）：

1. `ADMIN_PASSWORD`
   - 管理后台登录密码。
   - 至少 12 个字符。
   - 使用独立、不可猜测的密码，不要与其他网站共用。

2. `SESSION_SECRET`
   - 用于签署管理员登录会话。
   - 至少 32 个随机字符。
   - 建议由密码管理器生成随机值。
   - 不要与 `ADMIN_PASSWORD` 使用相同内容。

保存 Secrets 后，按 Cloudflare Dashboard 提示部署/重试最新版本。

## 功能

- 管理员登录（HttpOnly、Secure、SameSite=Strict 会话 Cookie）。
- 登录失败限制：同一来源在 15 分钟窗口内最多 8 次失败尝试。
- 添加、编辑、删除 WhatsApp 联系号码。
- 最多保存 20 个号码。
- 号码按国际格式校验并保存为纯数字。
- 数据保存到 SQLite-backed Durable Object。
- 管理后台保存后不需要修改 GitHub，也不需要重新部署。
- 产品介绍网站通过 `/api/public-config` 读取最新号码，并使用现有的随机号码选择逻辑。

## 使用方式

1. 打开 `/admin/`。
2. 输入 `ADMIN_PASSWORD`。
3. 添加或修改号码，号码必须包含国家/地区区号，例如法国号码可写成 `33612345678`。
4. 点击“保存修改”。
5. 产品介绍网站的新访问会读取最新配置。

## 重要说明

- 这个后台管理的是网站使用的 WhatsApp 联系号码，不会检测号码是否注册、是否被封禁，也不会验证能否收消息。
- 产品网站读取的是 Durable Object 中的动态配置；`config.js` 仍保留品牌名称及静态回退配置，不再是号码的主要数据源。
- 号码列表中的所有号码都会参与产品网站现有的随机分配。
- 管理后台页面本身可以被访问，但所有管理 API 都需要有效管理员会话；页面使用 `noindex,nofollow`。
- 请勿把 `ADMIN_PASSWORD` 或 `SESSION_SECRET` 写进 GitHub 文件、网页 JavaScript 或聊天链接。

<img src="assets/icon-180.png" width="72" align="right" alt="dsh-Aimy">

# dsh-Aimy

DSH（DeepSeek Harness）插件 **dsh-Aimy**：解决中转站多分组多倍率不方便管理的问题——把中转站作为模型来源接入 DSH，**支持就地切换中转站分组**，同步刷新模型列表与计费倍率。

配合的中转站接口：`GET/PUT /v1/token/group`（见 [../docs/dsh-aimy.md](../docs/dsh-aimy.md)）。

## 入口

| 入口 | 插槽 | 说明 |
|---|---|---|
| 首页左侧栏图标 + 主区面板「**Aimy-艾米**」 | `sidebar.panellist`（order 30）+ `main`（key `dsh-aimy`） | 整页面板，撑满主区、自带滚动 |
| 输入框下方统计栏右侧的余额 + 分组 | `conversation.composer.dock`（id `dsh-aimy-balance`，order 10） | 两颗胶囊：`分组：DeepSeek-自部署`（点开可切）与 `Aimy余额：$93.45`（点击立即刷新） |

- 面板 id、`main` 的 key、包名一致，都是 `dsh-aimy`；sidebar 点图标时把 `activePanelId` 设成该 id，`main` 据此命中。
- 两处注册都在 `src/client/app.ts` 的 `apply()` 里，`inject = ['slots']`。
- client 侧必须用 `react.createElement`（可变 children）；`react/jsx-runtime` 的 `jsx(type, props, key)` 第三参是 key，会把 `h(type, props, ...children)` 的子节点全部丢掉。
- 面板头部与侧栏图标共用 `src/shared/brand.ts` 里的两条品牌路径（`BRAND_ICON_PATH` 主体跟随主题色 + `BRAND_RING_PATH` 蓝色斜环），斜环必须后画才能盖在描边上。

> **为什么不放设置页**：宿主 `dsh-client-ui-settings-general` 的 `navIcon(id)` 按分区 id
> 硬编码图标，只认 `account` / `models` / `agent-presets` / `plugins` / `archived-sessions`，
> 其余一律回落到齿轮；`settings.section` 插槽也只消费 `id`/`order`/`label`，从不读 `icon`，
> 插件侧无法覆盖。借用已知 id 同样不可行——它们已被内置分区占用，重复 id 会让
> `renderSlot(only: active)` 同时渲染两个分区。所以只保留侧栏入口，避免设置页出现一行齿轮。

## 截图（市场详情页）

市场（dsh-market）详情页会展示插件截图。**在你自己的仓库里声明**，改图无需再提 PR：

```json
// screenshots.json（与 package.json 同级）
["assets/screenshots/01-panel.png", "assets/screenshots/02-group.png"]
```

- 放图目录：`assets/screenshots/`（见该目录下的 README）
- 1–8 张；dsh-market 只展示**前 6 张**
- 支持相对路径（不得以 `/` 开头、不得含 `..`），或 **GitHub 托管的 https 绝对 URL**
  （`raw.githubusercontent.com` / `user-images.githubusercontent.com` /
  `camo.githubusercontent.com` / `github.com`）。第三方图床会被拒——截图 URL 会带上访问者 IP
- 未声明时市场会从本 README 自动抽取图片（回退行为）

自检：`npm run check:screenshots`（校验格式、数量、主机白名单、文件是否存在）

> 当前未声明 `screenshots.json`：保留「从 README 自动抽取」的回退。
> 想显示真实面板截图时，把图放进 `assets/screenshots/` 再声明即可。

## 状态

- ✅ P1：包骨架、host 路由、侧栏面板、分组读取与切换、旧版降级
- ✅ P2：复用 `@deepseek-ai/dsh-llm-pi-ai` 挂载模型路由，切组后重挂载刷新模型目录
- ✅ P4-1：面板里直接填密钥（写 DSH 凭据库，write-only），保存后立即探测并挂载模型
- ✅ P4-2：「当前选中模型不在新分组」提示（只提示，不自动改选）
- ✅ 双档案：Aimy-艾米（地址隐藏的预设）+ 兼容模式（自填 URL/协议，适配 new-api / sub2api）
- ✅ 模型能力声明：逐模型解析真实容量（站点声明 → 官方目录 → 兜底 1M/128K），面板可开关图片
- ✅ 余额桥：装 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 时，宠物的「查看余额」直接读本站额度
- ✅ 分组信息缓存（TTL 5 分钟 + stale-while-revalidate），面板热路径 1–8ms
- ✅ 已发布 npm：`dsh-aimy`
- ✅ 0.8.0 起适配 DSH 0.3.x：客户端跑 React 19.3、官方容量快照升到 pi-ai 1.9.0（1808 条）
- ✅ 0.9.0 起不再随 DSH 版本手工适配：`engines.dsh` 放宽到 `<1.0.0-0`，
  `npm run check:host` 直接对着运行中的安装面验证插件依赖的每个 API 面，
  `npm run gen:capacity` 直接读宿主内 pi-ai 目录生成快照

## 安装

### 一条命令（npm，推荐）

```bash
dsh plugin --profile desktop add dsh-aimy
```

发到 npm 的是**预构建包**（`lib/` 已在包内），安装时不跑构建脚本，**不会**停在
`ERR_PNPM_IGNORED_BUILDS` / `allowBuilds` 授权那一步。

### 一条命令（GitHub 源码）

```bash
dsh plugin --profile desktop add github:Sheep1x/dsh-aimy
```

- `--profile` **不能省**：DSH 的 `plugin` 子命令要求显式指定 profile（省略会报 `--profile <name> is required`）。
- 这条命令把参数原样转发给 profile 目录下的 pnpm，装完仍需把 `dsh-aimy` 加进 `dsh.profile.bundles`（见下）。
- 仓库提交了 `lib/`，安装即得可加载的包。但 **GitHub 来源仍可能触发 pnpm 的构建授权检查**，
  若停在 `ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED`，把提示的键名加进该 profile 的
  `pnpm-workspace.yaml` 的 `allowBuilds` 后重试；改用上面的 npm 命令可完全避开这一步。

### 方式一：pnpm 从 GitHub 安装（无需走 registry）

```bash
cd ~/.dsh/profiles/desktop
pnpm add github:Sheep1x/dsh-aimy      # 或 npm i github:Sheep1x/dsh-aimy
```

然后在 profile 的 `package.json` 里把 `dsh-aimy` 加进 `dsh.profile.bundles`。

> **前置条件**：本机要有 `git`（pnpm 的 `github:` 依赖靠它取包），且能访问 GitHub。
>
> 仓库**提交了构建产物 `lib/`**，所以源码安装（`dsh plugin add` / `pnpm add github:…` / `file:`）拿到的就是可直接加载的包，
> 不依赖 `prepare` 在装机时构建（`file:` 与 `dsh plugin add` 都不会跑 `prepare`）。
> 改完源码请 `node build.mjs` 并**一起提交 `lib/`**，否则用户装到的是旧代码。
>
> 想锁定版本可以用 `github:Sheep1x/dsh-aimy#<commit-sha>`。

### 方式二：本地路径

先把源码构建出 `lib/`，再装：

```bash
pnpm add file:D:/openwork/dsh-aimy
```

```bash
git clone https://github.com/Sheep1x/dsh-aimy.git
cd dsh-aimy
npm install        # 装 esbuild 等构建依赖
npm run build      # 产出 lib/index.js 与 lib/client.js
npm test           # 203 项测试（host + capacity + group-cache + balance + client）
```

然后在 DSH profile 里装本地目录，并把 `dsh-aimy` 加进 `dsh.profile.bundles`（`~/.dsh/profiles/<profile>/package.json`）。

```bash
cd ~/.dsh/profiles/desktop
pnpm add link:D:/openwork/dsh-aimy      # 软链：build 完重启即生效
# 或 pnpm add file:D:/openwork/dsh-aimy  # 快照：改完要 pnpm install --force
```

> `link:` 只在 `node_modules/dsh-aimy` 建一条软链；`file:` 会按 `files` 字段打快照，源码变动 pnpm 未必自动刷新。
> 两种方式下 peer（`@deepseek-ai/*`）都由 DSH 的 profile 解析器按包名路由，不依赖本目录的 `node_modules`。

## 安装（本地开发）

```bash
cd dsh-aimy
"C:/Program Files/nodejs/node.exe" build.mjs      # 构建 lib/index.js + lib/client.js
```

然后在 DSH profile（`~/.dsh/profiles/<profile>/package.json`）里加依赖并加入 bundles：

```bash
cd ~/.dsh/profiles/desktop
pnpm add file:D:/openwork/one-hub/dsh-aimy
```

```json
{
  "dsh": { "profile": { "bundles": [ "...", "dsh-aimy" ] } }
}
```

重启 DSH 后，首页左侧栏出现「Aimy-艾米」图标，点开是整页面板。

## 两个 Tab / 两个档案

| Tab | 地址 | 密钥引用 | 路由名 | 显示名 | 能力 |
|---|---|---|---|---|---|
| **Aimy-艾米**（默认） | 内置 `https://aimy.silistep.com`，**界面只读展示、不可编辑** | `ONEHUB_API_KEY` | `onehub` | Aimy-艾米 | 读模型 + 真实切分组 |
| **兼容模式** | 用户自填（写入 `$DSH_HOME/dsh-aimy/profiles.json`） | `ONEHUB_COMPAT_API_KEY` | `onehub-compat` | 兼容模式 | 读模型 + 调用；分组接口缺失时自动只读 |

- 两个档案**互相独立**：各自挂各自的 pi-ai 路由，模型选择器里按显示名区分，切 Tab 只是切配置页。
- 兼容模式适配 new-api / sub2api / 任意 OpenAI 兼容网关，可选 `anthropic-messages` 协议。
- **分组接口是可选能力**：`/v1/token/group` 返回 404 时只把 `supportsSwitch` 置 false，模型照常拉取与调用。

## 配置

插件配置在 profile 的 `cordis.patch.yml`（bundle 自带默认值，按需覆盖）：

```yaml
- id: dsh-aimy
  name: dsh-aimy
  config:
    baseURL: https://aimy.silistep.com   # 中转站根地址（不要带 /v1）
    apiKeyRef: ONEHUB_API_KEY           # 凭据引用名
    group: ''                            # 期望分组（空 = 跟随令牌）
    probeModels: false                   # 刷新目录后探测可达性（见下）
    balanceBar:                          # 余额胶囊（见「余额胶囊」一节）
      enabled: true
      refreshSeconds: 300
      template: null                     # 内置探测链认不出的站点才需要配
```

### 模型可达性探测（默认关闭）

中转站偶尔会「目录里有、调用报 model not found」。开启 `probeModels` 后，每次刷新目录会为
每个模型发一条最小生成请求（`max_tokens: 1`），把结果写进状态里的 `reachability`。

**探测端点跟随该档案的线路协议**，与真实调用同一套口径：`openai-responses` → `POST /v1/responses`
（`{ input, max_output_tokens }`）、`openai-completions` → `POST /v1/chat/completions`
（`{ messages, max_tokens }`）、`anthropic-messages` → `POST /v1/messages`
（`{ messages, max_tokens }` + `anthropic-version` 头）。早先的实现固定打 chat/completions，
在 responses 线路下会把只支持 Responses 的中转站误判成模型不可用。

| 判定 | 触发条件 | 含义 |
| --- | --- | --- |
| `ok` | 请求成功 | 上游认这个 id |
| `unavailable` | 404 / `Model is unavailable` / `invalid model` | 上游明确否定，选择器里不该出现 |
| `unknown` | 401、403、429、5xx、超时、断网 | **对链路的状态描述，不是对模型的否定** |

`unknown` 单独记账是关键：把 5xx 或限流也算成「不可用」，会让用户在一场网络抖动后
丢掉整个模型目录。面板上两者分开显示（「N 个不可用」「N 个未确认」），悬停可看说明。

**探测不裁剪目录**——`models` 始终是完整列表，判死只是标注。是否真的移除模型交给
DSH 的选择器策略，本插件不代替用户做这个决定。

代价：N 个模型 = N 条请求（默认并发 4）。站点模型多或配额紧时保持关闭。


密钥**不写进配置文件**：优先级是

1. 面板「API Key → 保存」写入的凭据库值（`ctx.credentials.set(apiKeyRef, …)`，write-only）
2. DSH 凭据库里已有的同名值
3. 同名环境变量

保存后插件会立刻用它探测一次中转站，成功即挂载模型路由。点「清除」会 `unset` 该引用，
环境变量兜底重新生效。

## 兼容范围（重要）

**DSH 版本**：`engines.dsh = ">=0.2.1-rc.2 <1.0.0-0"`。DSH 的插件兼容闸门先读 `engines.dsh`，
没有它才去读 `@deepseek-ai/*` 的 peerDependencies（见 `dsh-app-boot` 的 `plugin-compatibility.ts`）。

上界写成 `<1.0.0-0` 而不是 `0.x` 是有意的：**DSH 在 1.0 之前，版本号跳动不代表插件接口会跟着变。**
原来钉 `<0.4.0-0` 的结果是，宿主一升到 0.3.0-rc.4，插件明明能跑，却因为声明过时被闸门挡住 ——
每次都要人工读一遍 upgrade-guide 才知道其实不用改。

现在改成两条判断，都不需要读文档：

```bash
npm run check:host     # 对着本机正在运行的安装面，逐个验插件依赖的服务/方法/插槽是否还在
npm run gen:capacity   # 直接读宿主内 pi-ai 的模型目录，重新生成容量快照
```

- `check:host` 全绿 → 只是声明过时，改 `engines.dsh` 就行，不动代码。
- `check:host` 打红 → 它会把**具体是哪个服务、哪个方法、哪个插槽不见了**列出来，
  这时才需要按 `docs/upgrade-guide/` 里对应版本目录改代码。

两个脚本都直接读安装面（桌面版是 `resources/app.asar`，可用 `--host` 指定），
不依赖仓库里的 devDependency —— 因为只有宿主内那一份才是运行时真正生效的。

客户端侧：0.2.3 起宿主提供 React 19.3 运行时，本插件不打包自带 React 副本，
`react`/`react-dom`/`react/jsx-runtime` 在浏览器构建里保持 external，
`peerDependencies.react` 写成 `^18.2.0 || ^19.3.1` —— 两种宿主都能加载，不需要跟着宿主改。

| 站点能力 | 支持情况 |
|---|---|
| `GET /v1/models`（标准 OpenAI 格式） | ✅ 必需。**绝大多数中转站都有**，new-api / sub2api / one-hub 均满足 |
| 调用模型 | ✅ 四种协议任选（Responses / Chat Completions / Anthropic / Gemini） |
| `GET/PUT /v1/token/group`（分组切换） | ⚠️ **可选能力**。有则支持就地切组；没有则自动降级为只读 |

**分组接口是可选扩展，不是所有站点都有。** new-api / sub2api 属于通用 OpenAI 兼容网关，
该接口是各站点自行加的，多数部署并没有实现。插件对此的处理是**降级而非报错**：

- 接口返回 404、返回 `200` 但 `data` 里既无 `group` 也无 `groups`、或返回 `success:false`
  → 一律视为「该站点不支持切换分组」，`supportsSwitch` 置 `false`；
- **模型目录与模型调用完全不受影响**，照常可用；
- 界面不会显示一个点了没反应的「切换分组」按钮。

因此：**在任何 OpenAI 兼容中转站上都能拉到模型并用**；**只有提供该接口的站点才能就地切组**。
本站（one-hub 系）实测 `GET /v1/token/group` 正常返回 `group` / `groups` / `ratio`。

## 前置条件（仅切换分组需要）

以下三条只在你想用**分组切换**时才需要；只拉模型用则无需满足：

1. 站点已升级到包含 `/v1/token/group` 的版本。
2. 给 DSH 单独建一个令牌，并勾选 **允许客户端切换分组**。
3. 该令牌的分组必须是「公开分组」或你自己账号所在的分组。

> 切组是令牌级状态：同一把 key 上其它客户端也会跟着换组，所以建议专用令牌。

## 路由

host 半侧在 `/dsh-aimy-relay` 前缀下暴露（仅供本插件的浏览器半侧调用）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/state` | 当前分组、倍率、可选分组、模型目录（分组 5 分钟内直读缓存，模型目录命中缓存时不打网络） |
| GET | `/diagnostics` | 排障用的注册表/凭据/设置通道自检；面板后台拉取，不参与 `/state` 渲染 |
| GET | `/balance` | 余额胶囊读数：`?profile=aimy\|compat`（不传按当前默认模型选）、`?refresh=1` 绕过缓存 |
| POST | `/refresh` | 强制重新拉取分组与模型目录 |
| POST | `/switch` | `{ "group": "vip" }` 真实切组，随后刷新目录 |
| POST | `/credentials` | `{ "apiKey": "sk-…" }` 写入凭据库并立即探测/挂载 |
| DELETE | `/credentials` | 清除凭据库中的密钥 |

**为什么分组信息要缓存**：`/v1/token/group` 的长尾很差（实测 12 次里最高 2158ms，中位数约 38ms），
而它只影响「切换分组」那块 UI，与模型目录、密钥状态、挂载状态都无关。不缓存的话，面板每次
打开都要为它排一次队。策略是 **TTL 5 分钟 + stale-while-revalidate**：新鲜期内零网络；
过期后先返回旧值、后台异步刷新；用户点「刷新」时仍等真实网络。实测 `/state` 热路径
从 34–285ms 降到 1–8ms。

## 余额桥（可选，配合 dsh-pet）

装了 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 时，宠物右键菜单的「查看余额」与本插件联动：
本插件把自己挂的两条路由（`onehub` / `onehub-compat`）登记进 dsh-pet 的余额注册表
（`ctx.provide('petApi7340').balance.register`），于是宠物读的就是**本站额度**，而不是「当前服务商暂不支持余额查询」。

为什么放在本插件而不是 dsh-pet：余额按「provider id」寻址，id 是挂路由的人起的；
中转站的地址与密钥也只在本插件手里（dsh-pet 的第三方契约刻意不给 key）。

**探测链**（兼容模式可能填任何 OpenAI 兼容网关，所以按顺序试，第一个成功即返回）：

| 顺序 | 端点 | 适用站点 | 说明 |
|---|---|---|---|
| ① | `GET /v1/usage` | one-hub（本站）、sub2api | **同名不同构**：one-hub 是扁平 `{is_active, remaining, unit}`；sub2api 是 `{mode, remaining, quota?, subscription?, rate_limits?}` |
| ② | `GET /v1/dashboard/billing/subscription` + `/usage` | one-hub、new-api | `hard_limit_usd`（总额）− `total_usage`（美分）/100 = 剩余 |
| ③ | `GET /api/usage/token/` | new-api | 令牌级明细 `total_granted / total_used / total_available` |

三档全失败就报「该站点未提供可用的余额接口」并附每一档的原因 —— **绝不伪造 0 余额**。

展示形态按拿到的数据决定：

- `windows`：sub2api 订阅模式给了日/周/月三窗 → 宠物播档位 + 「X额度已用 N%」；
- `money`：拿到 USD 金额 + 总额基准 → 「余额（峰/谷）$x.xx」+ 档位动画；
- `points`：站点关掉「以货币显示」（`unit: 'quota'`）→ 原样显示数字，不套货币符号。

若 `fullBalance` 拿不到（站点没有 billing 接口），气泡只显示金额、不播档位动画 —— 不替站点猜一个基准。

没装 dsh-pet 时这一段静默跳过，插件其余功能不受影响。

## 余额胶囊

输入框下方那一行统计栏（`143 tok/s · 缓存命中 96% · 7%`）的最右侧，多两颗胶囊：

```text
  ⌁ 143 tok/s    ⛁ 缓存命中 96%    ◔ 7%    ▤ 分组：DeepSeek-自部署 ▾    ▭ Aimy余额：$93.45
```

**分组胶囊**（左）：`分组：<当前分组名>`。站点开了 `allow_group_switch` 且确实有多项分组时，
右侧带 `▾`，点一下在**分组胶囊正上方**弹出分组菜单（名称 + 倍率，绝对定位相对胶囊，不跟视口坐标走），点一项就调 `POST /switch`，成功后余额跟着重查；
不可切换时没有箭头、点不动。分组名可能很长（真实站点有「Claude-MAX（原1.8x 限时特价1.3x）」这种），
所以标签 `maxWidth:180` + 省略号，完整名称、倍率与提示都在 tooltip 里。没取到时显示 `分组：…`，
站点不报分组显示 `分组：—`，有接口但当前为空显示 `分组：未设置`。

**余额胶囊**（右）：正文是「站名余额：金额」（`Aimy-艾米` 取第一段 → `Aimy余额：$93.45`）；
额度 / 剩余百分比 / 更新时间都在 hover 的 tooltip 里 —— 那一行跟原生统计项共排，
撑宽了会把整行挤歪。点一下立即刷新（绕过缓存）；页面不可见（切到别的标签页）时不轮询。

**放在哪**：`dsh-client-ui-chat` 注册的 `conversation.composer.dock`（`kind:'list'`，
`scope:'session'`，`.dock{display:flex;align-items:center;justify-content:center;gap:12px}`）。
该行已有 chat 自己的 `activity`（order 0，吞吐）与 `usage`（order 1，缓存命中），
我们用 `order: 10` 排在它们右侧，样式照 `StatsPills.module.css` 的 `.pill`：
`padding:1px 8px`、tertiary 文字色、字号比正文小 1px、`tabular-nums`、14px 图标。
因为是 list 槽，其他插件也能往同一行加东西，不会互相顶掉；关掉开关时组件返回 `null`，
那行不留空位。两颗胶囊包在一个 `display:inline-flex; gap:12px` 的包裹 span 里，
`order: 10` 只占一个槽位，所以它们不会被别的插件插到中间。

> 只在有会话的界面出现（dock 属于 session 作用域）。欢迎页（hero）上没有输入框统计栏，
> 也就没有这颗胶囊。

### 取值链

与余额桥共用同一套探测逻辑，只是多了一层自定义模板：

| 顺序 | 来源 | 说明 |
|---|---|---|
| ① | `balanceBar.template` | 你显式配的查询模板（见下）；配了就先试它 |
| ② | `GET /v1/usage` | one-hub / sub2api |
| ③ | `GET /v1/dashboard/billing/subscription` + `/usage` | one-hub / new-api |
| ④ | `GET /api/usage/token/` | new-api |

模板失败会回落到 ②③④；全失败就把每一层的原因都显示出来（hover 看 title），
**不伪造 0 余额**。查询失败时如果有上一次成功的读数，底部条继续显示旧数字并标注「（旧值）」。

### 自定义查询模板

给「内置三档都认不出」的站点用，与 CCswitch 的「用量查询通用模板」同构：

```yaml
balanceBar:
  template:
    url: /api/user/self            # 相对路径自动拼站点根；支持 {baseURL} 与 {apiKey} 占位
    method: GET
    headers: {}                    # 没写 Authorization 时自动补 Bearer；写了就以你的为准（头名大小写不敏感）
    path: data.balance             # 取值方式一：点号路径（支持 a.b[0].c）
    currency: USD
```

取值方式二（二选一，都写时 `script` 优先）—— 需要换算时用它：

```yaml
    script: |
      return { balance: data.quota / 500000, currency: 'USD' };
```

`script` 的形参是 `(data, helpers)`，可用 `helpers.num(v)` 与 `helpers.pick(data, 'a.b')`；
返回值可以是数字，或 `{ balance, currency }`（也认 `amount` / `remaining` 字段名）。

`script` 用 `new Function` 执行：它只能看到 `data` 与两个纯函数，不注入 `fetch`/`require`，
但**它和你本地的其它配置是同一信任级别**（CCswitch 的模板也是直接在页面里 eval），
不要从不可信来源抄模板。

### 刷新与缓存

- 客户端：进页面拉一次，之后按 `refreshSeconds`（默认 300 秒）轮询；`document.hidden` 时跳过，切回来补一次。
- 分组信息跟着 `/balance` 一起回来，宿主读它走 `resolveTokenGroup(deps, false)`：有缓存就零网络，
  没缓存才等一次 `/v1/token/group`（约 170ms），之后 5 分钟走「分组信息缓存」。
- `/balance` 没带 `group` 时（宿主版本落后、或站点没接分组接口），客户端拿 `/state` 里的 `token` 兜一次，
  胶囊不会一直停在 `分组：…`。
- 宿主：60 秒缓存（`BALANCE_CACHE_TTL_MS`），过期后 **stale-while-revalidate** —— 先给旧值、后台补新的。
  多个标签页 / 反复切面板不会把站点当探针打。
- 关掉整条：`balanceBar.enabled: false`（组件返回 `null`，不留空白行）。

## 测试

```bash
"C:/Program Files/nodejs/node.exe" --test test/*.test.mjs
```


- `test/host.test.mjs`：host 路由与挂载（假中转站 + 假 cordis ctx）
- `test/capacity.test.mjs`：容量取值链（站点声明 → 官方目录 → 兜底）、压缩 headroom 夹取、幂等
- `test/group-cache.test.mjs`：分组缓存（TTL / stale-while-revalidate / 刷新去重 / 404 记住 / 抖动不缓存）
- `test/balance.test.mjs`：余额桥（三站真实报文形状 + 探测链 + 三种 wire 形状 + 注册幂等）
- `test/balance-view.test.mjs`：底部条的读数层（模板 path/script 取值、模板优先与回落、密钥打码、缓存保留旧值）
- `test/client.test.mjs`：client 半侧（走 `window.__ModuleLoader__` 契约，假 hooks 渲染真 React 元素树）、分组/余额胶囊
  - 三处注册齐全、侧栏 id 必须等于 `main` 的 key
  - 侧栏图标是 svg（主体 + 蓝色斜环两条 path）且跟随 `size`/`active`
  - 面板展示默认地址并标注「预设地址（不可修改）」
  - 点地址 → 写剪贴板 → 提示「已复制」
  - 协议下拉四选项齐全、暗色适配、切换会 POST 保存
  - 图片输入开关默认勾选、取消后只提交 `{imageInput}`

host 覆盖（57 项）：正常读取 / 真实切组 / 模型路由挂载 / 切组后重挂载 / 同分组不重挂载 / 中转站报错透传 /
空分组拦截 / 旧版站点降级 / 未配置密钥 / 保存密钥后自动挂载 / 空密钥拒绝 / 清除密钥 /
模型失效判定（在目录内 / 切走后失效 / 切回恢复 / 指向别的路由不误报）/
模型能力声明（1M 上下文 + 文本/图片模态 + cost + 思考档位）/ 关掉图片开关后只声明 text 并落盘 /
探测端点跟随线路协议（responses / completions / anthropic 三条回归）/
余额桥（两条路由都登记、fetch 返回 wire 形状、没装 dsh-pet 时静默缺席）。

## 结构

```text
src/
  shared/types.ts     两侧共用类型
  shared/capacity-table.ts  官方容量快照（自动生成，npm run gen:capacity）
  host/relay.ts       中转站 HTTP 客户端（错误归一）
  host/capacity.ts    逐模型容量解析（站点声明 → 官方目录 → 兜底，含压缩 headroom 夹取）
  host/state.ts       模型目录缓存（state.json）+ 分组信息缓存（内存，TTL 5 分钟）
  host/routes.ts      /dsh-aimy-relay/* 的纯函数编排
  host/balance-view.ts  余额读数：自定义模板 + 内置探测链 + 缓存（底部条用）
  host/index.ts       Cordis 插件入口（name / inject / apply）
  client/index.ts     __ModuleLoader__ 外壳
  client/app.ts       装配层：注册 sidebar.panellist / main / composer.dock
  client/section.ts   「中转站」设置分区 UI
  client/balance-bar.ts  分组胶囊 + 余额胶囊（注册进 conversation.composer.dock）
```

## 协议（四种，与 pi-ai 的 supportedProtocols() 一致）

`openai-responses`（默认）· `openai-completions` · `anthropic-messages` · `google-generative-ai`

**协议在界面上是下拉框，两个 Tab 都能改**：面板状态卡片里的「协议」一行，选中即保存
（`POST /config?profile=aimy|compat`，只传 `api`），改完服务端会按新协议重新挂载模型路由。
预设档案只开放协议这一项，地址仍固化在配置里、只读展示；兼容模式则地址与协议都可改，
只改协议时会保留已填地址。

协议变化必须触发重挂载：同一个模型集合在 completions / responses 下是两套线路，
`sameModels()` 只看模型会误判成「没变化」，所以 `forceRemount()` 会先丢掉旧路由
再重建（`ProviderMount.api` 记录当前线路用于比较）。

取值必须与 `@deepseek-ai/dsh-llm-pi-ai` 的 `supportedProtocols()` 完全一致，否则 pi-ai 的
Config 校验会报 *names api …, which this build cannot serve*。面板的协议下拉从
`shared/types.ts` 的 `API_OPTIONS` 生成，新增协议只需改那一处。

`normalizeApi()` 还接受常见别名（`responses` / `completions` / `anthropic` / `messages` /
`claude` / `gemini` / `google` …），未识别时回退到默认的 Responses。

**Gemini（`google-generative-ai`）与另外三种有一处关键差异**：pi-ai 的 GoogleGenAI 客户端
在拿到 `baseUrl` 后会把 `apiVersion` 置成空串（`@google/genai` 里 `apiVersion !== ''` 才拼版本段），
也就是说**版本段必须由 baseURL 自带**。所以选了这个协议，地址会被归整成以 `/v1beta` 结尾，
否则请求会打到 `{host}/models/xxx:generateContent` 上直接 404。
它的模型目录也走原生形状 `GET /v1beta/models`（`{models:[{name:'models/gemini-2.5-flash',
inputTokenLimit, outputTokenLimit}]}`），插件优先读它、拿不到再回落 `/v1/models`；
探测请求打 `POST /v1beta/models/{id}:generateContent`，鉴权同时发 `Authorization: Bearer`
与 `x-goog-api-key`（两者中转站都收，实测不带则 401）。

## 地址怎么填（版本段可填可不填）

OpenAI 系与 Anthropic 的 SDK 拼路径口径相反，所以插件按协议归整：

| 协议 | SDK 自动拼的路径 | 归整结果 |
|---|---|---|
| `openai-responses`（默认） | `…/responses` | baseURL **必须**以 `/v1` 结尾 → 没填自动补，已填不重复 |
| `openai-completions` | `…/chat/completions` | 同上 |
| `anthropic-messages` | `…/v1/messages` | baseURL **不能**带 `/v1` → 填了自动剥掉 |
| `google-generative-ai` | `…/models/{id}:generateContent` | baseURL **必须**以 `/v1beta` 结尾 → 没填补 `/v1beta`，误填 `/v1` 也改成 `/v1beta` |

容错（四种协议都适用）：用户若整段粘贴了端点路径（`…/v1/chat/completions`、`…/v1/messages`、
`…/v1beta/models/gemini-2.5-flash:generateContent`），
会先被剥回根地址；我们自己的模型/分组拉取也会用 `apiRoot()` 做同样归整，
所以不会出现 `/v1/v1/models`。

因此面板里填 `https://gateway.example.com`、`https://gateway.example.com/v1`、
`https://gateway.example.com/v1beta` 都能用，插件按协议自己补版本段。

## 切组后模型失效怎么处理

切组会改变可用模型集合。若当前默认模型（`ctx.agentDefaultModel.currentSelection()`）指向本插件的路由、
但已不在新分组的目录里，插件会：

- 状态里置 `staleModel: true`，并附一条 warning：「当前选中的模型 xxx 不在新分组里，请重新选择模型」
- 面板显示红色提示行

**绝不自动改选模型**——静默替换会让用户在不知情的情况下换了计费对象。

若选择指向其它路由（不是本插件的 `routeName`），不算失效。

## 模型怎么进入 DSH 的模型选择器

挂载 = 把官方 `@deepseek-ai/dsh-llm-pi-ai` 作为**子插件**注册进本插件 fiber，它会调用 `ctx.llm`
把 `{ routeName, displayName, models }` 声明成一个 provider 路由；模型选择器读的就是这份声明。

两个关键点（都踩过坑）：

1. **挂的是模块命名空间，不是 `PiAiAdapter` 类。**
   真包导出 `export { Config, PiAiAdapter, apply, inject, name, … }`，其中 `PiAiAdapter`
   是 `class extends LlmAdapter` 的**适配器实现类**，没有 `apply`。把它传给 `ctx.plugin()`
   不会报错，但什么 provider 都不会注册 → 面板一切正常、模型选择器里一个模型都没有。
   `pickPlugin()` 因此优先挑「带 `apply` 的对象/函数插件」，只给类时直接抛错。

2. **启动就要挂，不能等面板被打开。**
   之前只有 `/state`、`/refresh` 里才 `syncProvider`，所以模型要等用户点开「中转站」面板才出现。
   现在 `apply()` 结束时用 `$DSH_HOME/dsh-aimy/state.json` 里缓存的目录做一次 `warmStart()`：
   冷启动立刻挂上（分组信息要联网才知道，预热用最近一次目录即可，面板刷新后按真实分组重挂）。
   缓存命中的 `/state` 分支也会补一次 `syncProvider`，避免「进程起来了但路由没挂」。

## 模型路由怎么挂上的

插件把官方 `@deepseek-ai/dsh-llm-pi-ai` 挂进自己的 fiber：

```ts
ctx.plugin(PiAiAdapter, {
  providers: {
    onehub: {
      api: 'openai-responses',
      baseURL: 'https://你的站点/v1',
      apiKeyEnv: 'ONEHUB_API_KEY',
      defaultContextWindow: 1000000,
      defaultMaxTokens: 128000,
      models: [{ id: 'deepseek-v4.1-flash', contextWindow: 1000000, maxTokens: 384000, input: ['text', 'image'] }, ...],   // 来自 GET /v1/models
    },
  },
})
```

**为什么每个模型都要写明 `contextWindow`、`maxTokens` 与 `input`**：pi-ai 的解析顺序是
`entry.contextWindow ?? 目录值 ?? provider.defaultContextWindow`，`input` 则是
`declaredInput(entry.input) ?? provider.defaultInput`（`declaredInput` 对**缺省和空数组**都返回
undefined）。所以只写 provider 级默认值时，模型在选择器里会显示成默认的小窗口、模态退化成纯文本。
本插件逐模型声明三者，provider 级再兜一层 `defaultInput`。注意这不只是标签：`dsh-compaction-basic`
的压缩阈值、溢出判定、用量压力百分比都是拿 `contextWindow` 算的。

图片模态由面板上的「图片输入」开关控制（默认开），关掉后模型只声明 `text`，
贴图会在附件阶段就被拒绝，而不是等上游在整轮中途报错。

### 上下文窗口与输出上限怎么定（三层取值链）

**`maxTokens` 必须逐模型写，改 provider 级默认值没用。** pi-ai 只把 entry 级的 `maxTokens`
上报成 `info.defaultMaxTokens`；provider 级的 `defaultMaxTokens` 只是它自己的解析 fallback，
不会上报。DSH 的 `resolveCallWithInfo()` 用它填请求的默认 `config.maxTokens`，
`dsh-compaction-basic` 的 `reservedCompletionTokens()` 也读它——所以只改默认值等于没改。

每个模型的容量按以下顺序取，先到先得：

| 顺序 | 来源 | 说明 |
|---|---|---|
| 1 | 站点 `/v1/models` 声明的字段 | 认 `context_length` / `max_input_tokens` / `context_window` / `limit.context` 与 `max_output_tokens` / `max_completion_tokens` / `max_tokens` / `top_provider.max_completion_tokens`；字符串数字也收。网关对自己能力的声明最可信 |
| 2 | pi-ai 官方目录快照 | `src/shared/capacity-table.ts`（自动生成，见下） |
| 3 | 插件兜底 | 上下文 **1M**、输出 **128K** |

**两边都比、都照用：** 官方值更大就用官方的（`deepseek-v4.1-flash` 输出 384K，不会被压成 128K）；
官方值更小也用官方的（`hy4-preview` 输出 64K，按 128K 下发会被上游 400）。

**输出上限会被再夹一次：** `dsh-compaction-basic` 要求
`contextWindow > maxTokens + headroomTokens`（headroom 默认 65536），否则
`resolveCompactSpec()` 直接抛 `TargetPressureConfigError`，那一轮对话就废了。
所以声明值超过 `窗口 - 65536` 时会压到那个上限（例如 128K/128K 的模型条目会被压成 128K 窗口 + 62464 输出）。

面板「容量声明来源」一行会写清本次目录里各来源的模型数，避免把猜出来的窗口当成上游承诺。

**刷新官方快照**（升级 DSH / pi-ai 之后）：

```bash
npm run gen:capacity    # 从已安装的 pi-ai 目录重新生成 src/shared/capacity-table.ts
npm run build           # 重新打包 lib/
```

生成规则：同 id 在多个官方 provider 下有不同值时取**众数，票数相同取较小**
（宁可早压缩，也不要撞墙）。中转站给的 id 通常不带厂商前缀，所以官方目录里只以
`tencent/hy4-preview` 这种带前缀形式存在的模型，会**额外补一条扁平别名**（`hy4-preview`），
否则「官方更大就用官方」在裸 id 上直接失效、退回兜底值。别名按同一套收敛规则合并所有
同扁平名的带前缀条目。为什么快照而不是运行时读：插件跑在 DSH 宿主里，
profile 的 `node_modules` 顶层没有 `@earendil-works/pi-ai`（它是 `dsh-llm-pi-ai` 的依赖），
动态 import 会解析失败并整体退化成兜底值；直接打包又是 5.5MB。

**为什么切组要重挂载**：pi-ai 的 `providers` 是 schemastery 的 volatile 字段，但
`createVolatile()` 返回的是**冻结快照**，写入通道是内部 symbol（只有 Loader 能提交），
插件侧无法原地修改。所以目录变化时 dispose 旧 fiber、用新配置再挂一次；
模型集合未变时短路跳过（避免无意义抖动）。

## 发布

手动发布，不再依赖脚本。按顺序执行，任一步失败就停下。

```bash
cd dsh-aimy

# 1) 工作区必须干净：lib/ 是提交进仓库的构建产物，忘了提交就会发出旧代码
git status --porcelain          # 应无输出
node build.mjs                  # 重新构建
git status --porcelain -- lib/  # 应无输出；有输出说明 lib/ 与源码不同步，先提交

# 2) 测试
npm test                        # 应全绿

# 3) 升版本（同一个版本号 npm 不允许覆盖）
npm view dsh-aimy@<版本> version # 报 404 才是没发布过
npm version <版本> --no-git-tag-version
node build.mjs && git add -A
git commit -m "chore: 版本号升到 <版本>"
git push origin main

# 4) 打包预检（prepack 会自动重跑 build.mjs）
npm pack --dry-run              # 确认 lib/index.js、lib/client.js、cordis.patch.yml、screenshots.json 都在

# 5) 登录并发布
npm login                       # token 失效时会 401，重登即可
npm publish --access public     # 有 2FA：npm publish --access public --otp 123456

# 6) 复核
npm view dsh-aimy version       # 应等于刚发布的版本
npm view dsh-aimy dist-tags     # latest 应指向它
```

**版本号规则**：改默认行为（如默认输出上限、容量取值）用次要版本 `0.x.0`；
纯修复或纯性能优化用补丁版本 `0.x.y`。

**发布失败常见两种**：

- `EOTP` —— 需要一次性密码，按提示在浏览器授权，或从验证器取 6 位码加 `--otp`。
- `E403` —— 账号 2FA 策略与 token 权限不匹配。到 npm 网站创建一个
  **Automation** 类型的 token（可绕过 OTP），写进 `~/.npmrc` 的
  `//registry.npmjs.org/:_authToken=...` 后再发布。

**装回本机**（profile 里装的不会自动更新）：

```bash
cd ~/.dsh/profiles/desktop
pnpm add dsh-aimy@<版本>
```

若 pnpm 的 `minimumReleaseAge` 拦住刚发布的版本，把它加进该 profile
`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude`。

## License

[MIT](LICENSE) © Sheep1x

> 注意区分用词：本文档里的「协议」若出现在「四种协议 / 线路协议 / OpenAI Responses」
> 语境下，指的是**模型线路协议**（wire protocol）；**开源许可**一律写作「License」。

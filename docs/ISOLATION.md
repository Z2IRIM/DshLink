# 工作区隔离部署（gateway / runtime 模式）

DshLink 现在支持把“用户登录和管理”与“用户实际操控的 DSH 实例”拆开：

- **gateway 模式**：运行在管理员 DSH Host 中。负责用户登录、用户管理、工作区/分配关系和反向代理，不再直接调用宿主的 `sessionController` 处理远程用户请求。
- **runtime 模式**：运行在每个用户自己的 DSH 实例中。只接受 gateway 令牌，只暴露 `allowedRoot` 下的工作区和会话。
- **shared 模式**：旧行为，所有用户共用一个 DSH Host，仅用于兼容和单用户场景。该模式下 `admin` 账号直接使用这个 Host；不能阻止普通用户通过模型访问其他目录，应尽快迁移到 gateway 模式。

真正的隔离依赖每个用户的 runtime 只挂载分配给他的目录。gateway 和 runtime 的代码检查是第二道防线，不能替代容器/独立账户提供的文件系统和网络边界。

## 1. 网关配置

也可以在插件设置卡片的“远程用户”页底部“工作区隔离”面板中把隔离模式从 `shared` 切换为 `gateway`，或切换回来。切换会写回 `lan-remote.json` 并提示需要重启 DSH；重启前当前进程仍按旧模式运行。切换为 `gateway` 前请先准备每用户 runtime，否则普通用户的远程数据请求会返回 503，管理员仍可使用 gateway 所在主机。

“工作区隔离”板块标记为**实验性功能**。打开其中的“允许修改实验性设置”开关后，隔离模式、工作区、沙箱、分配和 runtime 控件才可编辑；开关关闭时只读查看。重新加载页面后开关默认关闭。

管理员 DSH 的 `$DSH_HOME/lan-remote.json` 增加：

```json
{
  "host": "127.0.0.1",
  "port": 8799,
  "allowCidrs": ["127.0.0.0/8"],
  "tls": { "pfxFile": "C:\\DshLink\\cert.pfx", "passphrase": "..." },
  "isolation": {
    "mode": "gateway",
    "managedRoot": "D:\\DshLink\\workspaces"
  }
}
```

`managedRoot` 可省略，默认是 `$DSH_HOME/workspaces`。gateway 仍保留原来的 8799 局域网/公网入口、用户登录、设备授权和设置卡片。

## 2. 创建用户、工作区和分配关系

下列接口沿用现有 `/m/admin/api` 的 owner 认证（DSH owner 会话，不是远程用户的登录 cookie）。示例中的 `http://127.0.0.1:8799` 是网关的 owner 入口，实际部署时替换为管理员访问 DSH 设置页的地址。设置卡片“远程用户”页底部也提供了同一组操作的工作区隔离面板。

```text
GET    /m/admin/api/isolation
POST   /m/admin/api/isolation/workspaces
DELETE /m/admin/api/isolation/workspaces/:workspaceId
PUT    /m/admin/api/isolation/assignments
DELETE /m/admin/api/isolation/assignments/:userId/:workspaceId
PUT    /m/admin/api/isolation/runtimes/:userId
DELETE /m/admin/api/isolation/runtimes/:userId
```

创建工作区：

```json
POST /m/admin/api/isolation/workspaces
{ "name": "project-a", "path": "D:\\DshLink\\workspaces\\w_a" }
```

`path` 省略时会在 `managedRoot` 下创建目录；`path` 存在时必须已经存在、是目录，并且不能与已有工作区相同、互为父子目录。后一条很重要：如果把父目录挂给一个用户，子工作区也会一起暴露。

分配用户：

```json
PUT /m/admin/api/isolation/assignments
{ "userId": "u_xxx", "workspaceId": "w_xxx", "role": "editor" }
```

`role` 可以是 `viewer` 或 `editor`。`viewer` 应配合容器只读挂载；gateway 只按用户的全局 `viewer` 角色拒绝写请求，工作区级别的只读最终由挂载权限保证。

注册 runtime：

```json
PUT /m/admin/api/isolation/runtimes/u_xxx
{ "url": "http://127.0.0.1:18081" }
```

省略 `token` 时，首次注册会生成新令牌；已有 runtime 则沿用原令牌。响应会返回令牌（设置卡片也会显示），把它写进该 runtime 的 `lan-remote.json`。保存分配关系会递增该用户的 revision，旧 runtime 会立即被 gateway 拒绝（HTTP 409），直到用新挂载重新部署并重新注册 runtime。

## 3. Runtime 配置

每个用户的 DSH 实例需要有独立的 `DSH_HOME` 和自己的一份 `lan-remote.json`：

```json
{
  "host": "127.0.0.1",
  "port": 3080,
  "allowCidrs": ["127.0.0.0/8"],
  "allowInsecureHttp": true,
  "isolation": {
    "mode": "runtime",
    "runtimeToken": "<gateway 返回的令牌>",
    "allowedRoot": "/workspaces",
    "readOnly": false
  }
}
```

runtime 模式不会启动 DshLink 的 TLS/局域网入口，也不提供登录、设备授权、管理 API 或 cloudflared。它只把 `/m/api/*` 注册在 DSH 自己的 webServer 上，并校验：

```text
X-DshLink-Runtime-Token: <runtimeToken>
```

`/workspaces` 下每个一级子目录会在启动时自动登记为 DSH 工作区。目录必须来自容器挂载，而不是由用户通过管理接口添加。

## 4. 用容器部署 runtime

仓库自带 Linux 运行镜像文件 [deploy/runtime.Dockerfile](../deploy/runtime.Dockerfile) 和入口脚本 [deploy/runtime-entrypoint.sh](../deploy/runtime-entrypoint.sh)。在插件根目录构建：

```bash
docker build -f deploy/runtime.Dockerfile -t dshlink-runtime .
```

入口脚本会根据 `DSHLINK_RUNTIME_TOKEN`、`DSHLINK_ALLOWED_ROOT` 和 `DSHLINK_READ_ONLY` 生成 runtime 专用的 `lan-remote.json`，然后启动 DSH web profile。镜像版本由 `DSH_VERSION` 构建参数指定。

启动一个用户 runtime（示例把两个工作区分别挂到独立子目录）：

```bash
docker volume create dshlink-home-alice
docker run -d --name dshlink-rt-alice \
  --network dshlink-rt-alice-net \
  --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges:true \
  --pids-limit 256 --memory 2g --cpus 2 \
  -v dshlink-home-alice:/home/dsh/.dsh \
  -v "D:/DshLink/workspaces/w_a:/workspaces/w_a:rw" \
  -v "D:/DshLink/workspaces/w_shared:/workspaces/w_shared:ro" \
  -e DSHLINK_RUNTIME_TOKEN='<token>' \
  -e TZ=Asia/Shanghai \
  dshlink-runtime
```

只把工作区目录本身挂进容器，**不要挂载 `managedRoot`、宿主盘根、`/var/run/docker.sock`、宿主 `DSH_HOME` 或 SSH 密钥**。只读工作区用 `:ro`，这比在界面里隐藏按钮可靠。

gateway 和 runtime 的连接方式二选一：

- gateway 也在容器网络中：把 gateway 容器和该 runtime 放进同一个仅包含它们的 Docker 网络，runtime 地址使用容器名，例如 `http://dshlink-rt-alice:3080`。
- gateway 运行在宿主机（例如 DSH Desktop 插件）：只把端口发布到宿主回环地址，`-p 127.0.0.1:18081:3080`，gateway 填 `http://127.0.0.1:18081`。

不要给 runtime 使用 `--network host`、`--privileged`，也不要让它加入共享的、能访问其他 runtime 的桥接网络。每个 runtime 应使用独立网络；如果 runtime 需要访问模型 API，单独的出口网络或出口代理只放行模型服务，禁止访问宿主机管理端口、其他 runtime 和局域网管理服务。

## 5. 工作区分配变更流程

1. 修改 `/m/admin/api/isolation/assignments`。
2. 停止旧 runtime 容器。
3. 按新的分配重新挂载工作区，启动新容器。只读工作区用 `:ro`。
4. 重新调用 `PUT /m/admin/api/isolation/runtimes/:userId` 注册该 runtime（token 可沿用）。

在第 4 步完成前，gateway 对该用户的数据 API 返回 409，不会使用旧容器。删除工作区或删除用户时，旧 runtime 也必须停止；gateway 只负责拒绝访问，不能替你终止容器。

## 6. 工作区权限与沙箱设置

### 每个工作区独立权限

分配关系是 `(userId, workspaceId, role)` 三元组，不同工作区可以给同一个用户不同权限：

```json
POST /m/admin/api/users
{
  "username": "alice",
  "password": "initial-password",
  "role": "operator",
  "workspaceAssignments": [
    { "workspaceId": "w_a", "role": "editor" },
    { "workspaceId": "w_b", "role": "viewer" }
  ]
}
```

批量替换已有用户的工作区权限：

```json
PUT /m/admin/api/isolation/assignments/bulk
{
  "userId": "u_xxx",
  "assignments": [
    { "workspaceId": "w_a", "role": "editor" },
    { "workspaceId": "w_b", "role": "viewer" }
  ]
}
```

旧的 `workspaceIds` + `workspaceRole` 形式仍然支持，等价于把同一个角色应用到所有选中的工作区。设置页中每个工作区勾选框旁边都有单独的可读写/只读选择。

### 工作区沙箱设置

每个工作区记录包含：

```json
"sandbox": {
  "enabled": true,
  "readOnly": false,
  "network": "model-only"
}
```

- `enabled`：是否应用该工作区的额外沙箱策略（`readOnly` / `network`）。gateway 模式下普通用户始终运行在独立 runtime 中，跨用户隔离不依赖这个开关。
- `readOnly`：整个工作区强制只读；即使分配为 `editor`，runtime 挂载仍应为只读。
- `network`：runtime 容器网络策略，`disabled`、`model-only`、`unrestricted` 三选一。

修改：

```text
PATCH /m/admin/api/isolation/workspaces/:workspaceId
{ "sandbox": { "enabled": true, "readOnly": true, "network": "disabled" } }
```

修改沙箱设置会让分配了该工作区的所有用户 revision 递增，旧 runtime 失效，需要用新的挂载/网络策略重建并重新登记。

### 给部署器读取的运行时规格

```text
GET /m/admin/api/isolation/runtime-spec/:userId
```

返回每个工作区的：

- `containerPath`：建议容器内挂载路径 `/workspaces/<workspaceId>`；
- `mount`：`ro` 或 `rw`（`viewer` 或 `sandbox.readOnly` 时为 `ro`）；
- `network`：该工作区的网络策略；
- `sandbox`：原始沙箱设置；
- `hostPath`、`role` 等。

响应还包含 `runtimeNetwork`：一个用户 runtime 只有一个网络策略，因此取该用户所有已分配工作区中最严格的策略（`disabled` 比 `model-only` 严格，`model-only` 比 `unrestricted` 严格）。每个工作区的 `network` 仍单独返回，但容器网络应按 `runtimeNetwork` 执行。

部署脚本应使用该接口的结果生成容器挂载和网络规则。插件本身不调用 Docker API；真正阻止 agent 越界的仍是容器挂载命名空间和网络策略。

## 7. 用户角色、每日 Token 限额与模型权限

### 角色

- `admin`（设置页显示“全局（管理员）”）：可访问 `/m/admin/api`，不受工作区分配、每日 Token 限额和模型权限限制。在 gateway 模式下，其数据 API 直接使用 gateway 所在的管理员 DSH Host，不代理到普通用户 runtime，因此可操作主机上的全部工作区。
- `operator`：可读写分配给自己的工作区，受限额和模型权限约束。
- `viewer`：只读账号；gateway 会拒绝写请求，工作区本身仍应使用只读挂载。

创建账号的 `POST /m/admin/api/users` 支持：

```json
{
  "username": "alice",
  "password": "initial-password",
  "role": "operator",
  "workspaceIds": ["w_xxx", "w_yyy"],
  "workspaceRole": "editor",
  "dailyTokenLimit": 1,
  "allowedModels": ["deepseek/deepseek-chat", "deepseek/deepseek-reasoner"]
}
```

- `workspaceIds` 可多选；`workspaceRole` 是该账号在这些工作区上的统一权限（`editor` / `viewer`）。
- `dailyTokenLimit` 是**每日**限额，单位固定为 **100M（100,000,000）tokens**；`0` 或留空表示不限制。例如 `1` 表示每天 100,000,000 tokens，`2` 表示每天 200,000,000 tokens。
- `allowedModels` 为空表示全部模型；也可以使用 `provider/*` 放行某个提供方的全部模型。
- 在设置页创建账号时也可以用“新建并分配工作区”一栏直接创建新工作区并一起分配。

修改已有账号：

```text
PATCH /m/admin/api/users/:userId
{ "role": "operator", "dailyTokenLimit": 2, "allowedModels": ["deepseek/deepseek-chat"] }
```

批量替换用户的工作区集合：

```text
PUT /m/admin/api/isolation/assignments/bulk
{ "userId": "u_xxx", "workspaceIds": ["w_a", "w_b"], "role": "editor" }
```

### 强制方式

- gateway 在每次代理请求时把该账号的 `allowedModels` 和 `dailyTokenLimit` 通过受信任的内部请求头传给 runtime；客户端无法伪造这些头，gateway 会剥离客户端传入的所有 `x-dshlink-*`。
- runtime 的 `GET /m/api/models` 只返回允许的模型；`POST /m/api/sessions/:id/model` 拒绝越权模型；创建会话时如果 DSH 默认模型不在允许范围内，会自动选择第一个允许的模型。
- 每次 `prompt` 之前会检查会话当前模型；模型不在允许范围时返回 403。
- 每日用量由 runtime 从会话事件日志中按自然日重建：读取 `assistant/message` 和 `assistant/attempt` 事件里的用量，处理重试替换，只累计今天（runtime 本地时区 00:00 起）的用量。用量总量为输入 + 输出 + 缓存读取 + 缓存写入。
- 每次 `prompt` 之前比较“今日已用 tokens”与 `dailyTokenLimit × 100,000,000`；达到限额返回 429，错误码 `token/quota-exceeded`。跨天后今日用量归零，无需管理员手动重置。
- `GET /m/admin/api/users/:userId/usage` 查询今日用量，返回 `used`（tokens）、`usedUnits`（100M 单位）、`limitUnits`、`limit`（tokens）、`remaining` 和 `resetAt`；`GET /m/admin/api/models` 供设置页列出可选模型。
- 设置页“远程用户”列表里可以直接修改角色、工作区、每日 Token 限额、模型权限，并查看今日用量。

### 边界

- 限额在每轮 `prompt` 开始前检查，正在运行的一轮可能超过剩余额度后才结束；下一轮会被拒绝。这是“轮次级”限额，不是逐 token 的硬停。
- 每日 Token 限额依赖隔离模式（每个用户独立 runtime）才能按用户归属；`shared` 模式没有可靠的用户级使用量归属，不强制执行限额。
- 每日重置使用 runtime 进程的本地时区自然日。容器默认可能是 UTC，如需按北京时间重置，请在容器设置 `TZ=Asia/Shanghai`。
- 每日用量依赖会话事件日志中的 `usage`/`assistant/attempt` stream；如果 provider 没有上报 usage，这部分不会被计入。
- 如果用户被允许在自己的 runtime 内执行 shell，他理论上能读取/修改本容器的配置和本地会话；应用层策略头不是对抗同容器 root/用户进程的硬安全边界。需要严格计费或防止篡改时，把模型凭证放到 runtime 之外的模型代理，由代理按用户预算强制。不要把全局模型密钥直接暴露给用户 runtime。

## 8. 已验证的行为

`npm test` 新增两组回归测试：

- `test/isolation-gateway.mjs`：用户只路由到自己的 runtime；gateway cookie 不转发；runtime 的 `Set-Cookie` 被剥离；viewer 写请求在网关被拒；分配变更后旧 runtime 返回 409；没有 runtime 返回 503；客户端不能通过 query 选择其他 runtime；全局管理员可通过远程会话访问管理 API；创建账号时分配工作区并写入每日 Token/模型策略；每个工作区独立保存 viewer/editor 权限；工作区沙箱设置可修改并让受影响 runtime 失效；runtime-spec 输出容器路径、ro/rw 挂载和网络策略；策略变更随下一请求下发；用量查询返回 100M 单位和今日用量。
- `test/isolation-runtime.mjs`：没有令牌/错误令牌 401；只列出 `allowedRoot` 内的会话和工作区；越界 session ID 返回 404；越界 `cwd` 或 `workspaceId` 创建会话返回 403；越界创建工作区返回 403；runtime 没有登录和管理 API；模型目录按策略过滤；越权模型选择和提示被拒绝；每日 Token 限额按 100M 单位计算并返回 429；用量接口按今日、100M 单位报告；新会话自动选择允许的模型。

## 9. 边界

- gateway 模式中，远程用户请求只走代理路径；管理员仍使用宿主自己的 DSH，这是受信任的 owner 行为。
- worker 容器必须由外部部署工具启动和重建；当前代码不负责调用 Docker API。
- `viewer` 用户的工作区只读必须由 `:ro` 挂载保证；全局 `viewer` 角色会在 gateway 再拦截一次写请求。
- 同一用户被分配多个工作区时，该用户的 runtime 会同时挂载这些工作区，所以这些工作区对它的 agent 都可见。如果要求“一次会话只能看一个工作区”，为每个 `(用户, 工作区)` 部署独立 runtime，并让 gateway 按当前工作区选择 runtime。

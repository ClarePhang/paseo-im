# Telegram 5 分钟快速上手

![Telegram 接入演示](./assets/quickstart-telegram-zh.gif)

从安装插件到在 Telegram 里收到 Paseo agent 回复的最短路径。

## 开始前

- Paseo **0.16.0 或更新**（插件运行时加载宿主自带的 `@getpaseo/client`；`paseo-plugin.json` 声明 `requirements.paseo: ">=0.16.0"`）。
- 一个 Telegram 账号。
- 一个用来承接对话的 Paseo 工作区、提供方与模型。

## 1. 安装插件

```sh
paseo plugin add clarephang/im
```

从本地目录安装：先在该目录执行 `npm ci --omit=dev --ignore-scripts`（目录源原地构建，不会自动执行清单里的 build），再：

```sh
paseo plugin add /absolute/path/to/paseo-im
```

安装后 Paseo 侧栏出现 **IM** 入口。若没有出现，到 **Paseo 设置 → 插件 → paseo-im** 看状态与日志（`paseo plugin logs paseo-im`）。

## 2. 创建 Telegram 机器人

1. 在 Telegram 里打开 [@BotFather](https://t.me/BotFather)，发送 `/newbot`。
2. 设置显示名称和一个以 `bot` 结尾的用户名。
3. 复制 BotFather 返回的 token（插件唯一需要的凭据）。把它当作机密：插件将其存到 `$PASEO_HOME/plugin-data/paseo-im/secrets/<id>.json`（权限 `0600`）；连接配置不含机密。

## 3. 在 Paseo 中接入

1. 打开 Paseo 侧栏的 **IM**。
2. 选择 **Telegram**。
3. 在 **连接 Telegram** 区域，**连接名称** 可留空（默认 `Telegram 连接`），把 token 粘贴到 **Bot Token**，点击 **连接**。
4. 插件会调用 Telegram `getMe` 校验 token。成功后进入连接详情页，状态为 **就绪**。

token 被拒时，连接行显示 **需要关注** 并给出原因；重新从 BotFather 复制完整 token 再试。

## 4. 选择消息去向

在连接详情页打开 **消息去向**：

- **去向类型 → 工作区（每会话新建聊天）**：选择 **工作区**、**提供方**、**模型**（模式、思考等级、系统提示词可选）。每个 IM 会话会在该工作区创建独立聊天与历史。首次接入推荐这一项，不需要预先存在聊天。
- **去向类型 → 已有 Paseo 聊天**：选择已在 Paseo 中打开的聊天。未在列表中的聊天可先在 Paseo 打开，再回来选择。只有多个 IM 会话需要写入同一历史时才开启 **多会话共享此聊天历史**。
- 留在 **未设置（不响应）** 时消息会被忽略。

点击 **保存设置**。连接状态变为 **就绪**，且不再提示「待选择去向」。

## 5. 发一条消息

在 Telegram 里给机器人发任意文本。

- **私聊**：直接响应（**私聊权限** 默认 **所有人**）。进度通过原地编辑同一条消息展示，并伴随 typing 指示。
- **群聊**：被 @ 或回复时响应（**群聊触发** 默认 **被 @ 或回复时**）。默认 **群聊请求权限** 为 **仅名单用户**、**群接入方式** 为 **接入需审批**：先在 **访问策略 → 用户名单** 加入你的 Telegram 用户 ID，在群里发一条消息，再到连接详情页的 **待审批群组** 里批准该群。

连接详情页的 **测试连接** 可随时验证凭据。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| `Bot Token` 缺失或格式错误 | 从 BotFather 复制完整 token；格式为「数字:字母数字」。 |
| 连接一直 **需要关注** | 重新从 BotFather 复制 token（可能被 `/revoke` 撤销）；查看 `paseo plugin logs paseo-im`。 |
| Telegram 里提示「尚未配置消息去向」 | 设置 **消息去向** 并点击 **保存设置**。 |
| 「所选的 Paseo 聊天当前不可用」 | 换一个聊天，或改用 **工作区** 去向。 |
| 「所选工作区不可用」 | 工作区已归档；换一个工作区。 |
| 「已存在同渠道同名的启用连接」 | 给当前连接改名，或停用另一条 Telegram 连接。 |
| 群里消息没有回复 | 需要 @ 或回复机器人；在 **访问策略 → 用户名单** 加入自己的用户 ID；在 **待审批群组** 批准该群。 |
| 「当前账号未被授权使用此机器人」 | 把你的 Telegram 用户 ID 加入 **访问策略 → 用户名单**（或放宽策略）。 |
| 安装后侧栏没有入口 | 确认 Paseo 为 0.16.0+；查看 **Paseo 设置 → 插件 → paseo-im** 状态与 `paseo plugin logs paseo-im`。 |

## 下一步

- 12 个渠道的凭据与实机验证状态：[README.zh-CN.md](../README.zh-CN.md) · [docs/status.md](./status.md) §1。
- 路由、访问策略与安全模型：[README.zh-CN.md](../README.zh-CN.md)。
- 插件安装、授权与发布细节：[publisher-guide.md](./publisher-guide.md)。
- 按错误文案查通用排障：[troubleshooting.md](./troubleshooting.md)。

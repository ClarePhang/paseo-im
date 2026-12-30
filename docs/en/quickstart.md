# Telegram quickstart (5 minutes)

![Telegram setup walkthrough](../assets/quickstart-telegram-en.gif)

The shortest path from installing the plugin to a reply from your Paseo agent in Telegram.

## Before you start

- Paseo **0.16.0 or newer** (the plugin loads the host's own `@getpaseo/client` at runtime; `paseo-plugin.json` declares `requirements.paseo: ">=0.16.0"`).
- A Telegram account.
- A Paseo workspace, provider, and model to point the conversation at.

## 1. Install the plugin

```sh
paseo plugin add clarephang/im
```

For a local checkout, run `npm ci --omit=dev --ignore-scripts` inside it first (a directory source is built in place and does not run the manifest `build`), then:

```sh
paseo plugin add /absolute/path/to/paseo-im
```

After install, an **IM** entry appears in the Paseo sidebar. If it does not, check **Settings → Plugins → paseo-im** for status and logs (`paseo plugin logs paseo-im`).

## 2. Create a Telegram bot

1. In Telegram, open [@BotFather](https://t.me/BotFather) and send `/newbot`.
2. Pick a display name and a username ending in `bot`.
3. Copy the token BotFather returns (the only credential the plugin needs). Treat it as a secret: the plugin stores it at `$PASEO_HOME/plugin-data/paseo-im/secrets/<id>.json` with mode `0600`; connection config contains no secrets.

## 3. Connect the bot in Paseo

1. Open **IM** in the Paseo sidebar.
2. Pick **Telegram**.
3. Under **Connect Telegram**, optionally set **Connection name** (defaults to `Telegram connection`), paste the token into **Bot Token**, and click **Connect**.
4. The plugin verifies the token against Telegram (`getMe`). On success you land on the connection page with status **Ready**.

If the token is rejected, the connection row shows **Needs attention** with the reason; paste the full token again from BotFather.

## 4. Pick a message destination

On the connection page, open **Message destination**:

- **Destination type** — **Workspace (new chat per conversation)**: choose **Workspace**, **Provider**, and **Model** (mode, thinking level, and system prompt are optional). Each IM conversation creates its own Paseo chat and history in that workspace. This is the easiest first setup because it needs no pre-existing chat.
- **Destination type** — **Existing Paseo chat**: choose a chat that is already open in Paseo. Chats not in the list can be opened in Paseo first, then selected here. Enable **Share chat history across conversations** only if several IM conversations should write to the same history.
- Leave **Destination type** on **Not set (do not respond)** and messages are ignored.

Click **Save settings**. The connection status turns **Ready** with no "Destination not set" warning.

## 5. Send a message

Send any text to your bot in Telegram.

- **Direct message** — replies immediately (default **Direct messages** policy is **Everyone**). Progress is shown by editing the same message in place, plus a typing indicator.
- **Group** — the bot answers when mentioned or replied to (default **Group trigger**). By default **Who may request in groups** is **Listed users only** and **Group admission** is **Approve first**: add your Telegram user ID to **Access policy → User list**, send a message in the group, then approve the group under **Pending groups** on the connection page.

You can confirm the credential at any time with **Test connection** on the connection page.

## Troubleshooting

| What you see | Fix |
| --- | --- |
| `Bot Token` missing or format error | Copy the full token from BotFather; the format is digits, a colon, then letters/digits. |
| Connection stays **Needs attention** | Re-copy the token from BotFather (it may have been revoked with `/revoke`); check `paseo plugin logs paseo-im`. |
| `No message destination configured` in Telegram | Set **Message destination** and click **Save settings**. |
| `The selected Paseo chat is currently unavailable` | Pick another chat or use the **Workspace** destination. |
| `The selected workspace is unavailable` | The workspace was archived; pick another one. |
| `An enabled connection with the same channel and name already exists` | Rename this connection or disable the other Telegram connection. |
| Group messages get no reply | Mention or reply to the bot, add your user ID under **Access policy → User list**, and approve the group under **Pending groups**. |
| `当前账号未被授权使用此机器人` (account not authorized) | Add your Telegram user ID to **Access policy → User list** (or relax the policy). |
| Nothing in the sidebar after install | Verify Paseo is 0.16.0+; check **Settings → Plugins → paseo-im** status and `paseo plugin logs paseo-im`. |

## Next steps

- All 12 channels, credentials, and live-verification status: [README](../../README.md) · [docs/status.md](../status.md) §1.
- Routing, access policy, and security model: [README](../../README.md).
- Plugin install, authorization, and publishing details: [publisher-guide.md](./publisher-guide.md).
- General troubleshooting by exact error string: [troubleshooting.md](./troubleshooting.md).

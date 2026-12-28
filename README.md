# dsh-plugin-enter-newline

A DeepSeek Harness plugin that puts a **Press enter for new line** checkbox in
the chat composer toolbar.

- **Checked** — Enter inserts a new line in the chat input; send with
  Ctrl+Enter (Cmd+Enter on macOS).
- **Unchecked** (default) — Enter sends, as usual.

The setting persists in the browser and applies to all sessions in the
profile. IME composition, Shift+Enter, and other Enter consumers are untouched.

## Install

In DSH: **Plugins → Add plugin → local directory**, and point at this folder
(or install it with the `plugin_manager` tool: `install_bundle` with this
directory as `target`). Open a new session afterwards to see the checkbox.

## Test

```sh
npm test   # node test/client.test.mjs — no dependencies
```

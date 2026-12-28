/**
 * Host half of dsh-plugin-enter-newline.
 *
 * There is intentionally nothing here: swapping the composer's Enter gesture
 * is a pure browser-side concern (one checkbox in the composer tool row plus
 * one capture-phase keydown listener), so the plugin ships no routes, no
 * listeners, and no host-side state. The cordis patch row exists only so the
 * harness installs this package as a plugin and the client module host pairs
 * it with the package's `dsh.client` browser bundle (`lib/client.js`), where
 * the feature lives.
 *
 * @module dsh-plugin-enter-newline
 */

/** Plugin name used for the cordis row and log lines. */
export const name = 'dsh-plugin-enter-newline'

/** No service dependencies. */
export const inject = []

/**
 * Mount the plugin. A no-op: every behaviour is in the browser half.
 * @param {import('@deepseek-ai/cordis').Context} _ctx
 */
export function apply(_ctx) {
  // Client-only plugin; nothing to do on the host.
}

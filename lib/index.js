/**
 * dsh-history — host half.
 *
 * The whole feature lives in the browser (lib/client.js): history recording
 * rides the session conversation snapshot, and ↑/↓ navigation hooks the
 * composer input through the `conversation.input.dock` slot. This host half
 * exists only so the loader has a resolvable module for the entry that the
 * client-modules scanner picks up (`dsh.client` declaration in package.json).
 */

export const name = 'dsh-history'

export function apply(ctx) {
  console.log('[dsh-history] plugin loaded (host)')
}

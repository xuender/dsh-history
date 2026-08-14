/**
 * dsh-history client bundle smoke test (Node).
 *
 * Loads lib/client.js with a stubbed browser environment, verifies:
 *   1. the bundle registers a factory with the id derived from its served URL;
 *   2. the factory materializes to the expected plugin module shape;
 *   3. apply() registers the locale namespace and the input-dock slot entry;
 *   4. the history helpers behave (recording, dedupe, cap, command lines).
 *
 * Run: node scripts/smoke-test.mjs
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// `react` is provided by the DSH host at runtime; this package declares no
// dependency on it. The factory's `require('react')` only needs to resolve to
// *something* here — the dock component is never rendered in this test — so we
// prefer a real React when one is resolvable (project or upward node_modules)
// and fall back to a minimal stub otherwise. This keeps the test portable
// instead of hard-coding a host-specific npx cache path.
const requireFromHere = createRequire(import.meta.url)
let react
try {
  react = requireFromHere('react')
  console.log(`  info — using react from ${requireFromHere.resolve('react')}`)
} catch {
  react = { version: 'stub' }
  console.log('  warn — react not resolvable; using a stub (the dock component is not rendered here)')
}

let assertCount = 0
function assert(cond, label) {
  if (!cond) throw new Error(`ASSERT FAILED: ${label}`)
  assertCount += 1
  console.log(`  ok — ${label}`)
}

// ── stub browser environment ────────────────────────────────────────────────
const registrations = []
const fakeScript = { src: 'http://127.0.0.1:3080/plugins/dsh-history/client.js?rev=abc123' }
globalThis.window = {
  __ModuleLoader__: {
    load: (handoff) => registrations.push(handoff)
  }
}
globalThis.document = { currentScript: fakeScript }
globalThis.HTMLElement = class HTMLElement {}
globalThis.URL = URL
globalThis.decodeURIComponent = decodeURIComponent

const bundle = readFileSync(join(root, 'lib', 'client.js'), 'utf8')

// 1. registration under the derived id
new Function('window', 'document', 'HTMLElement', 'URL', 'decodeURIComponent', bundle)(
  globalThis.window, globalThis.document, globalThis.HTMLElement, globalThis.URL, globalThis.decodeURIComponent
)
assert(registrations.length === 1, 'exactly one factory registered')
assert(registrations[0].id === 'dsh-history', `derived id "dsh-history" (got "${registrations[0].id}")`)

// 2. materialize the factory, seeding `require('react')`
const factory = registrations[0].factory
const mod = factory((spec) => {
  if (spec === 'react') return react
  throw new Error(`unexpected require: ${spec}`)
})
assert(mod.name === 'dsh-history', 'module name')
assert(Array.isArray(mod.inject) && mod.inject.includes('slots') && mod.inject.includes('locale'), 'module inject = [slots, locale]')
assert(typeof mod.apply === 'function', 'module apply is a function')

// 3. apply() registers locale + dock slot
const localeRegs = []
const seenRegisterOptions = []
const fakeCtx = {
  effect: (fn) => fn(),
  locale: { register: (ns, dicts) => { localeRegs.push([ns, dicts]); return () => {} } },
  slots: {
    // real contract: inject(name, cb) waits for the slot and calls cb(), which
    // returns the disposer produced by register(options, component)
    inject: (name, cb) => cb(),
    register: (options, component) => { seenRegisterOptions.push({ options, component }); return () => {} }
  }
}
mod.apply(fakeCtx)
assert(localeRegs.length === 1 && localeRegs[0][0] === 'dsh-history', 'locale namespace registered')
assert(typeof localeRegs[0][1].zh.position === 'string' && typeof localeRegs[0][1].en.position === 'string', 'zh/en dictionaries present')
assert(seenRegisterOptions.length === 1, 'one slot registration')
const reg = seenRegisterOptions[0].options
assert(reg.name === 'conversation.input.dock', `dock slot name (got "${reg.name}")`)
assert(reg.id === 'dsh-history' && reg.order === 30 && reg.locale === 'dsh-history', 'dock id/order/locale')
assert(typeof seenRegisterOptions[0].component === 'function', 'dock component is a function')

// 4. history helpers
const h = mod._history
assert(h.MAX_ENTRIES === 100, 'MAX_ENTRIES = 100')

const rec = h.recordOf('session-a')
h.scanNodes(rec, [
  { kind: 'user', seq: 1, content: [{ type: 'text', text: 'hello world' }] },
  { kind: 'command', seq: 2, name: 'goal', args: ' fix the tests' },
  { kind: 'user', seq: 3, content: [{ type: 'text', text: 'hello world' }] },
  { kind: 'steering', seq: 4, content: [{ type: 'text', text: 'steer' }] },
  { kind: 'user', seq: 5, content: [{ type: 'text', text: '' }, { type: 'image', attachment: {} }] }
])
// non-adjacent repeats are kept (running the same command twice is legitimate);
// steering messages and image-only messages are skipped
assert(rec.entries.length === 3, `steering/image skipped, non-adjacent repeats kept (entries=${JSON.stringify(rec.entries)})`)
assert(rec.entries[0] === 'hello world' && rec.entries[1] === '/goal fix the tests' && rec.entries[2] === 'hello world', 'user text + command line recorded')
assert(rec.lastSeq === 5, 'lastSeq advanced to 5')

// consecutive duplicates collapse
h.pushEntry(rec, 'hello world')
assert(rec.entries.length === 3, 'consecutive duplicate collapsed')

// incremental: only new nodes after lastSeq are picked up
h.scanNodes(rec, [
  { kind: 'user', seq: 5, content: [{ type: 'text', text: 'image-only-again' }] },
  { kind: 'user', seq: 6, content: [{ type: 'text', text: 'second send' }] }
])
assert(rec.entries.length === 4 && rec.entries[3] === 'second send', 'incremental scan records only newer seqs')

// cap: exceeding MAX_ENTRIES drops the oldest
const capRec = h.recordOf('session-cap')
for (let i = 0; i < h.MAX_ENTRIES + 5; i++) {
  h.pushEntry(capRec, `cmd-${i}`)
}
assert(capRec.entries.length === h.MAX_ENTRIES, 'entries capped')
assert(capRec.entries[0] === 'cmd-5' && capRec.entries[capRec.entries.length - 1] === `cmd-${h.MAX_ENTRIES + 4}`, 'oldest dropped, newest kept')

// command line reconstruction
assert(h.commandLineOf({ name: 'goal', args: ' x' }) === '/goal x', 'command line keeps one leading space')
assert(h.commandLineOf({ name: 'goal', args: 'x' }) === '/goal x', 'command line adds a space when args lacks one')
assert(h.commandLineOf({ name: 'goal', args: '  a  b  ' }) === '/goal a  b', 'command line trims edges, keeps inner spacing')
assert(h.commandLineOf({ name: null, args: null }) === '', 'null command name yields empty')
assert(h.textOfContent([{ type: 'text', text: 'a' }, { type: 'tool-call', id: '1' }]) === 'a', 'textOfContent extracts text blocks')

// defensive: missing/empty inputs must not throw
assert(h.textOfContent(undefined) === '', 'textOfContent tolerates undefined')
assert(h.textOfContent(null) === '', 'textOfContent tolerates null')
const emptyRec = h.recordOf('session-empty-scan')
h.scanNodes(emptyRec, undefined)
h.scanNodes(emptyRec, null)
assert(emptyRec.entries.length === 0 && emptyRec.lastSeq === -1, 'scanNodes tolerates missing nodes')

// per-session isolation
assert(h.recordOf('session-b').entries.length === 0, 'session history isolated')

console.log(`\n${assertCount} assertions passed`)

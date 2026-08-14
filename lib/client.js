/**
 * dsh-history — browser half.
 *
 * Recalls the current session's command history in the composer:
 *   - ↑  steps back through previously sent messages/commands,
 *   - ↓  steps forward again (and returns to the draft you were editing),
 *   - the recalled line lands in the composer draft, so you can edit it and
 *     press Enter to re-run it.
 *
 * History is recorded from the conversation snapshot (the `user` and
 * `command` nodes in the session log), keyed per session, and re-seeded from
 * the session log on every mount — so it survives page reloads without any
 * extra storage.
 *
 * This file is a hand-authored DSH client bundle: a classic script that
 * registers its factory through `window.__ModuleLoader__.load({ id, factory })`
 * (the same contract the shipped client-ui bundles are built to). The `id`
 * must equal the loader entry name — the URL it is served under
 * (`/plugins/<id>/client.js`) — so it is derived from `document.currentScript`
 * instead of being baked in, which keeps the package relocatable.
 */
(function () {
  'use strict'

  var PLUGIN_ID = (function () {
    try {
      var script = document.currentScript
      if (script && typeof script.src === 'string') {
        var pathname = new URL(script.src).pathname
        var match = pathname.match(/^\/plugins\/(.+)\/client\.js$/)
        if (match) return decodeURIComponent(match[1])
      }
    } catch (error) {
      /* fall through to the fallback id */
    }
    return 'dsh-history'
  })()

  window.__ModuleLoader__.load({
    id: PLUGIN_ID,
    factory: function (require) {
      var module = { exports: {} }
      var exports = module.exports
      Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

      var React = require('react')

      var NS = 'dsh-history'
      var MAX_ENTRIES = 100

      // Per-session history, kept at module scope so it survives session
      // switches and component remounts within the page lifetime.
      // rec = { entries: string[], cursor: number, staging: string, lastSeq: number }
      //   cursor === -1  → the live position (the draft is whatever the user typed)
      //   cursor >= 0    → browsing; entries[cursor] is shown in the draft
      //   staging        → the draft saved when the user first pressed ↑
      //   lastSeq        → highest conversation node seq already recorded
      var HISTORY = new Map()

      function recordOf(sessionId) {
        var key = sessionId === undefined ? '' : sessionId
        var rec = HISTORY.get(key)
        if (rec === undefined) {
          rec = { entries: [], cursor: -1, staging: '', lastSeq: -1 }
          HISTORY.set(key, rec)
        }
        return rec
      }

      function pushEntry(rec, text) {
        if (text === '') return
        var last = rec.entries[rec.entries.length - 1]
        if (last === text) return // consecutive duplicates collapse
        rec.entries.push(text)
        if (rec.entries.length > MAX_ENTRIES) rec.entries.shift()
        // A fresh submission ends any in-progress browse and clears staging.
        rec.cursor = -1
        rec.staging = ''
      }

      function textOfContent(content) {
        if (!Array.isArray(content)) return ''
        var parts = []
        for (var i = 0; i < content.length; i++) {
          var block = content[i]
          if (block && block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
            parts.push(block.text)
          }
        }
        return parts.join('\n').trim()
      }

      function commandLineOf(node) {
        var name = typeof node.name === 'string' ? node.name : ''
        if (name === '') return ''
        var args = typeof node.args === 'string' ? node.args.trim() : ''
        return '/' + name + (args === '' ? '' : ' ' + args)
      }

      // Scan conversation nodes for new user messages and slash commands.
      // The legacy nodes list is sorted by seq, so a single pass advancing
      // lastSeq to the maximum seen seq can never miss an entry.
      function scanNodes(rec, nodes) {
        if (!Array.isArray(nodes)) return
        var maxSeq = rec.lastSeq
        for (var i = 0; i < nodes.length; i++) {
          var node = nodes[i]
          if (node.seq <= rec.lastSeq) continue
          if (node.seq > maxSeq) maxSeq = node.seq
          if (node.kind === 'user') {
            pushEntry(rec, textOfContent(node.content))
          } else if (node.kind === 'command') {
            pushEntry(rec, commandLineOf(node))
          }
        }
        if (maxSeq > rec.lastSeq) rec.lastSeq = maxSeq
      }

      var zh = {
        position: '历史 {n}/{m}'
      }
      var en = {
        position: 'history {n}/{m}'
      }

      /**
       * The dock entry under the composer: records history, owns the ↑/↓
       * keydown interception while the composer is focused, and renders a
       * small position readout while browsing.
       */
      function HistoryDock(props) {
        var sessionId = props.sessionId
        var useSession = props.useSession
        var useInput = props.useInput
        var inputActions = props.inputActions
        var t = props.t

        var recRef = React.useRef(null)
        if (recRef.current === null) {
          recRef.current = recordOf(sessionId)
        }
        var rec = recRef.current

        var nodes = useSession(function (s) { return s.nodes })
        var input = useInput(function (s) { return s })

        // Latest input facts, addressable from the long-lived keydown listener
        // without re-binding it on every keystroke.
        var liveRef = React.useRef({ draft: '', claim: undefined, phase: 'plain', actions: undefined })
        liveRef.current = {
          draft: input === undefined ? '' : input.draft,
          claim: input === undefined ? undefined : input.claim,
          phase: input === undefined ? 'plain' : input.phase,
          actions: inputActions
        }

        // Recording: pick up new user/command nodes from the conversation log.
        React.useEffect(function () {
          if (nodes === undefined) return
          scanNodes(rec, nodes)
        }, [nodes])

        var bump = React.useReducer(function (x) { return x + 1 }, 0)[1]

        // Editing detection: typing after a recall returns to the live
        // position (the edited text becomes the new staging draft).
        var draft = input === undefined ? '' : input.draft
        React.useEffect(function () {
          if (rec.cursor >= 0 && draft !== rec.entries[rec.cursor]) {
            rec.cursor = -1
            rec.staging = draft
            bump()
          }
        }, [draft])

        // ↑/↓ history navigation while the composer is focused.
        React.useEffect(function () {
          function onKeyDown(event) {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
            // IME composition (e.g. Chinese input) must keep its own arrows.
            if (event.isComposing || event.keyCode === 229) return
            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
            var target = event.target
            if (!(target instanceof HTMLElement)) return
            if (target.closest('[data-composer-card]') === null) return

            var live = liveRef.current
            if (live.actions === undefined) return
            // A leading-trigger menu ('/' or '@') is open: leave arrows to it.
            if (live.claim !== undefined) return
            if (live.phase === 'adjudicating' || live.phase === 'submitting') return

            var state = HISTORY.get(sessionId)
            if (state === undefined || state.entries.length === 0) return

            var next = null
            if (event.key === 'ArrowUp') {
              if (state.cursor === -1) {
                state.staging = live.draft
                state.cursor = state.entries.length - 1
                next = state.entries[state.cursor]
              } else if (state.cursor > 0) {
                state.cursor -= 1
                next = state.entries[state.cursor]
              } else {
                return // already at the oldest entry — native behavior
              }
            } else {
              if (state.cursor === -1) return // already at the live draft
              if (state.cursor < state.entries.length - 1) {
                state.cursor += 1
                next = state.entries[state.cursor]
              } else {
                state.cursor = -1
                next = state.staging
              }
            }

            event.preventDefault()
            event.stopPropagation()
            live.actions.setDraft(next === null ? '' : next)
            bump()
          }

          document.addEventListener('keydown', onKeyDown, true)
          return function () {
            document.removeEventListener('keydown', onKeyDown, true)
          }
        }, [sessionId])

        if (rec.cursor >= 0 && rec.entries.length > 0) {
          return React.createElement(
            'div',
            {
              'data-dsh-history': '',
              'aria-live': 'polite',
              style: {
                boxSizing: 'border-box',
                width: '100%',
                maxWidth: 'calc(var(--dsh-composer-card-max-width) - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset))',
                margin: '0 auto',
                padding: '0 var(--dsh-composer-dock-inset)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                height: '28px',
                color: 'var(--dsw-alias-label-tertiary)',
                fontSize: '12px',
                lineHeight: '18px',
                userSelect: 'none'
              }
            },
            React.createElement('span', { key: 'glyph', style: { opacity: 0.75 } }, '\u2191\u2193'),
            React.createElement('span', { key: 'text' }, t('position', {
              n: rec.cursor + 1,
              m: rec.entries.length
            }))
          )
        }
        return null
      }

      function apply(ctx) {
        console.log('[dsh-history] client loaded')
        ctx.effect(function () {
          return ctx.locale.register(NS, { zh: zh, en: en })
        }, 'dsh-history: dictionaries')
        ctx.slots.inject('conversation.input.dock', function () {
          return ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'dsh-history',
            order: 30,
            locale: NS
          }, HistoryDock)
        })
      }

      exports.name = 'dsh-history'
      exports.inject = ['slots', 'locale']
      exports.apply = apply
      exports._history = {
        recordOf: recordOf,
        pushEntry: pushEntry,
        scanNodes: scanNodes,
        textOfContent: textOfContent,
        commandLineOf: commandLineOf,
        MAX_ENTRIES: MAX_ENTRIES
      }

      return module.exports
    }
  })
})()

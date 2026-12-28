/*
 * Browser half of dsh-plugin-enter-newline — a client-only plugin.
 *
 * The host composer submits on a plain Enter and inserts a line break on
 * Shift+Enter (its Lexical KEY_ENTER_COMMAND handler passes Shift+Enter down
 * to the editor's native line break — see ui-conversation input/editor/
 * keymap.ts). This plugin adds one checkbox to the composer tool row (the
 * `conversation.input.left` slot, beside the agent-preset chip) and one
 * capture-phase keydown listener on the document.
 *
 * While the checkbox is checked, a plain Enter pressed inside the composer's
 * editable area has its `shiftKey` (and `getModifierState('Shift')`) reported
 * as true from the capture listener onward. Capture on the document runs
 * before the editor's keydown listener on the contenteditable root, so the
 * host sees exactly the gesture it already implements as "insert a line
 * break": no event is blocked, no keys are re-dispatched, and every other
 * Enter consumer (application shortcuts on the window, focused buttons,
 * IME composition) keeps the original event. Ctrl/Cmd+Enter keeps sending,
 * unmodified, exactly as before.
 *
 * Keys: localStorage 'dsh-plugin-enter-newline' — '1' checked, anything
 * else unchecked. The checkbox mirrors the module-level state so several
 * mounted composers stay in sync.
 */

window.__ModuleLoader__.load({
  id: 'dsh-plugin-enter-newline',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const exports = {}

    const PLUGIN_ID = 'dsh-plugin-enter-newline'
    const STORE_KEY = 'dsh-plugin-enter-newline'

    /** The composer's editable Lexical root; only Enters here are remapped. */
    const COMPOSER_SELECTOR = '[data-composer-input][contenteditable=\"true\"]'

    const LABEL = 'Press enter for new line'
    const HINT = 'While checked, Enter inserts a new line in the chat input. Press Ctrl+Enter (Cmd+Enter on macOS) to send.'

    /* ------------------------------------------------------------- state */

    /** The one live answer, mirrored to localStorage and to every checkbox. */
    let enabled = readStore() === '1'

    /** Mounted checkbox instances, kept in sync on every change. */
    const listeners = new Set()

    function readStore() {
      try {
        return window.localStorage.getItem(STORE_KEY)
      } catch {
        return null
      }
    }

    /** A write is best effort (private mode, disabled storage). */
    function writeStore(value) {
      try {
        window.localStorage.setItem(STORE_KEY, value)
      } catch {
        /* best effort */
      }
    }

    function setEnabled(next) {
      const value = next === true
      if (value === enabled) return
      enabled = value
      writeStore(value ? '1' : '0')
      for (const notify of Array.from(listeners)) {
        try {
          notify(value)
        } catch {
          /* one broken subscriber never blocks the others */
        }
      }
    }

    /* ----------------------------------------------------------- checkbox */

    function EnterNewlineCheckbox() {
      const [checked, setChecked] = React.useState(enabled)
      React.useEffect(() => {
        const notify = (value) => setChecked(value)
        listeners.add(notify)
        // Catch a change made while this instance was mounting.
        setChecked(enabled)
        return () => {
          listeners.delete(notify)
        }
      }, [])
      return h(
        'label',
        {
          title: HINT,
          'aria-label': LABEL,
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '2px 6px',
            margin: 0,
            cursor: 'pointer',
            userSelect: 'none',
            fontSize: '12px',
            lineHeight: '1.4',
            whiteSpace: 'nowrap',
            color: 'var(--dsw-alias-label-secondary, inherit)',
          },
        },
        h('input', {
          type: 'checkbox',
          checked,
          onChange: (event) => setEnabled(event.target.checked),
          style: {
            margin: 0,
            width: '13px',
            height: '13px',
            cursor: 'pointer',
            accentColor: 'var(--dsw-alias-accent, #5b8def)',
          },
        }),
        h('span', null, LABEL),
      )
    }

    /* ------------------------------------------------------ enter remap */

    /**
     * Report this event as Shift+Enter from here onward. The host's Enter
     * handler reads `event.shiftKey` and its native-line-break branch is
     * exactly the gesture we want; `getModifierState` is wrapped too so no
     * consumer sees a self-contradictory event. A frozen event keeps the
     * default behaviour rather than throwing.
     */
    function reportAsShiftEnter(event) {
      try {
        const originalModifierState =
          typeof event.getModifierState === 'function' ? event.getModifierState.bind(event) : null
        Object.defineProperty(event, 'shiftKey', {
          configurable: true,
          get() {
            return true
          },
        })
        Object.defineProperty(event, 'getModifierState', {
          configurable: true,
          value(key) {
            if (String(key).toLowerCase() === 'shift') return true
            return originalModifierState ? originalModifierState(key) : false
          },
        })
      } catch {
        /* non-configurable event: leave the host's default Enter behaviour */
      }
    }

    /** True when this keydown is a plain Enter inside the composer editor. */
    function isPlainEnterInComposer(event) {
      if (event.key !== 'Enter') return false
      if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false
      if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) return false
      // The IME owns Enter while composing: never touch a candidate pick.
      if (event.isComposing === true || event.keyCode === 229) return false
      const target = event.target
      if (target === null || target === undefined) return false
      if (typeof target.closest !== 'function') return false
      return target.closest(COMPOSER_SELECTOR) !== null
    }

    function onKeyDownCapture(event) {
      if (!enabled) return
      if (isPlainEnterInComposer(event)) reportAsShiftEnter(event)
    }

    /* --------------------------------------------------------- lifecycle */

    exports.name = PLUGIN_ID
    // Wait for the conversation UI's slot service, like the sibling composer chips.
    exports.inject = ['slots']
    exports.apply = (ctx) => {
      // Capture on the document fires before the editor root's own keydown
      // listener, and the event keeps propagating untouched otherwise.
      ctx.effect(() => {
        document.addEventListener('keydown', onKeyDownCapture, true)
        return () => document.removeEventListener('keydown', onKeyDownCapture, true)
      }, PLUGIN_ID + ': enter remap')
      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'enter-newline',
        order: 20,
      }, EnterNewlineCheckbox))
    }
    return exports
  },
})

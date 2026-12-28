/* Behavioural test for the browser half, run in a bare vm realm:
 * fake window/document/localStorage, a React stub, and a fake slot service.
 * Fake keydown events mirror real KeyboardEvents: shiftKey and
 * getModifierState live on a shared prototype, so 'the plugin added an own
 * shiftKey override' is observable exactly as it is in a browser. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

/* --- fakes ------------------------------------------------------------- */

function makeEnv(initial = new Map()) {
  const store = initial
  const listeners = new Map() // type -> Set of {fn, capture}
  const document = {
    addEventListener(type, fn, capture) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add({ fn, capture: capture === true })
    },
    removeEventListener(type, fn) {
      for (const entry of listeners.get(type) ?? []) if (entry.fn === fn) listeners.get(type).delete(entry)
    },
  }
  let loaded = null
  const window = {
    __ModuleLoader__: { load(def) { loaded = def } },
    localStorage: {
      getItem(key) { return store.has(key) ? store.get(key) : null },
      setItem(key, value) { store.set(key, String(value)) },
    },
  }
  vm.runInNewContext(source, { window, document })
  return { store, listeners, get loaded() { return loaded }, document }
}

const React = {
  createElement: (tag, props, ...children) => ({ tag, props, children }),
  useState: (initial) => [initial, () => {}],
  useEffect: (fn) => { fn() },
}
const requireStub = (id) => {
  if (id === 'react') return React
  throw new Error('unexpected require: ' + id)
}

/** The shared 'prototype', like KeyboardEvent.prototype. */
const eventProto = {
  get shiftKey() {
    return this.__shift === true
  },
  getModifierState(name) {
    return String(name).toLowerCase() === 'shift' ? this.__shift === true : false
  },
}

const composer = { marker: true }
const COMPOSER_SELECTOR = '[data-composer-input][contenteditable="true"]'
function makeEnter(over = {}) {
  const e = Object.create(eventProto)
  e.key = 'Enter'
  e.ctrlKey = false
  e.metaKey = false
  e.altKey = false
  e.isComposing = false
  e.keyCode = 13
  e.__shift = false
  e.target = { closest: (sel) => (sel === COMPOSER_SELECTOR ? composer : null) }
  for (const key of Object.keys(over)) {
    if (key === 'shiftKey') e.__shift = over[key] === true
    else e[key] = over[key]
  }
  return e
}
/** True when the plugin wrote its own shiftKey override onto the event. */
const touched = (event) => Object.getOwnPropertyDescriptor(event, 'shiftKey') !== undefined

/* --- install ------------------------------------------------------------- */

const env = makeEnv()
assert.ok(env.loaded, 'module registered with the loader')
assert.equal(env.loaded.id, 'dsh-plugin-enter-newline')

const exports_ = env.loaded.factory(requireStub)
assert.equal(exports_.inject.join(','), 'slots')

let registered = null
let injectedSlot = null
const cleanups = []
const ctx = {
  effect(fn) { const cleanup = fn(); cleanups.push(cleanup); return cleanup },
  slots: {
    inject(slot, factory) { injectedSlot = slot; registered = factory() },
    register(options, component) { return { options, component } },
  },
}
exports_.apply(ctx)

assert.equal(injectedSlot, 'conversation.input.left', 'registered into the composer tool row')
assert.equal(registered.options.id, 'enter-newline')
const keyEntries = env.listeners.get('keydown')
assert.ok(keyEntries && keyEntries.size === 1, 'one document keydown listener')
const [entry] = Array.from(keyEntries)
assert.equal(entry.capture, true, 'listener is capture-phase')
const dispatch = (event) => { for (const l of Array.from(env.listeners.get('keydown'))) l.fn(event) }

/* --- the checkbox control ------------------------------------------------ */

function checkboxInput() {
  const label = registered.component()
  assert.equal(label.tag, 'label')
  const input = label.children.find((c) => c && c.tag === 'input')
  assert.ok(input, 'label wraps a checkbox input')
  return input
}
assert.equal(checkboxInput().props.checked, false, 'starts unchecked')
const toggle = (checked) => checkboxInput().props.onChange({ target: { checked } })

/* --- 1. default OFF: a plain Enter passes through untouched -------------- */

let e = makeEnter()
dispatch(e)
assert.equal(touched(e), false, 'off: event untouched')
assert.equal(e.shiftKey, false)

/* --- 2. ON: plain Enter in the composer reads as Shift+Enter downstream -- */

toggle(true)
assert.equal(env.store.get('dsh-plugin-enter-newline'), '1', 'persisted on')
e = makeEnter()
dispatch(e)
assert.equal(touched(e), true, 'override installed')
assert.equal(e.shiftKey, true, 'shiftKey reported as true downstream')
assert.equal(e.getModifierState('Shift'), true, 'modifier state consistent')
assert.equal(e.getModifierState('AltGraph'), false, 'other modifiers untouched')
assert.equal(e.ctrlKey, false, 'ctrlKey not forged')
assert.equal(e.metaKey, false, 'metaKey not forged')

/* --- 3. ON: modified Enters, other keys, IME, elsewhere: untouched ------- */

for (const over of [
  { shiftKey: true },
  { ctrlKey: true },
  { metaKey: true },
  { altKey: true },
  { isComposing: true },
  { keyCode: 229 },
  { key: 'a' },
  { target: { closest: () => null } },
]) {
  e = makeEnter(over)
  dispatch(e)
  assert.equal(touched(e), false, 'left alone: ' + JSON.stringify(over))
}

/* --- 4. toggling OFF restores the default and persists ------------------- */

toggle(false)
assert.equal(env.store.get('dsh-plugin-enter-newline'), '0', 'persisted off')
e = makeEnter()
dispatch(e)
assert.equal(touched(e), false, 'off again: event untouched')

/* --- 5. stored '1' seeds a fresh install --------------------------------- */

const env2 = makeEnv(new Map([['dsh-plugin-enter-newline', '1']]))
const exports2 = env2.loaded.factory(requireStub)
let registered2 = null
exports2.apply({
  effect(fn) { return fn() },
  slots: { inject: (_s, f) => f(), register: (options, component) => { registered2 = { options, component }; return registered2 } },
})
const storedInput = registered2.component().children.find((c) => c && c.tag === 'input')
assert.equal(storedInput.props.checked, true, 'checkbox starts checked from storage')
e = makeEnter()
for (const l of Array.from(env2.listeners.get('keydown'))) l.fn(e)
assert.equal(e.shiftKey, true, 'fresh install honours stored on')

/* --- 6. the effect cleanup removes the listener -------------------------- */

for (const cleanup of cleanups) cleanup()
assert.equal(env.listeners.get('keydown').size, 0, 'cleanup leaves no listener')
e = makeEnter()
dispatch(e)
assert.equal(touched(e), false, 'after cleanup: event untouched')

console.log('client.test.mjs: all assertions passed')

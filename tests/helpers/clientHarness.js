/**
 * Mount a real client component and use it: type, click, read the page.
 *
 * The component is bundled with the client's own esbuild and run in a jsdom
 * window, so effects, state and event handlers all run. The network is the
 * test's own function; nothing leaves the process. Needs client/node_modules
 * and the root devDependency jsdom.
 */
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { JSDOM, VirtualConsole } from 'jsdom'

const CLIENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client')
const esbuild = createRequire(path.join(CLIENT, 'package.json'))('esbuild')
const bundles = new Map()

async function bundle(component) {
  if (!bundles.has(component)) {
    const out = await esbuild.build({
      stdin: {
        contents: `
          import { createElement } from 'react'
          import { createRoot } from 'react-dom/client'
          import Component from './${component}'
          window.__mount = (props) => {
            const root = createRoot(document.getElementById('root'))
            root.render(createElement(Component, props))
            return root
          }
        `,
        resolveDir: path.join(CLIENT, 'src'),
        loader: 'js',
      },
      write: false, bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic',
      loader: { '.css': 'empty', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.webp': 'dataurl' },
      define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, logLevel: 'silent',
    })
    bundles.set(component, out.outputFiles[0].text)
  }
  return bundles.get(component)
}

const show = (el) => (el?.textContent || '').replace(/\s+/g, ' ')

/**
 * @param {string} component  path under client/src
 * @param {object} props
 * @param {(call: {method: string, path: string, body: any}) => any} server
 *   answers each request: a value (200), { status, body }, or a throw (the
 *   connection fails). undefined answers {} with 200.
 * @param {{ confirm?: boolean, prompt?: string|null, stored?: object }} [answers]
 *   stored: what the browser's localStorage already holds
 */
export async function mountClient(component, props, server, answers = {}) {
  const code = await bundle(component)
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: 'http://localhost:5173/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
  })
  const { window } = dom
  const calls = []
  window.fetch = async (url, init = {}) => {
    const call = { method: init.method || 'GET', path: String(url), body: init.body ? JSON.parse(init.body) : undefined }
    calls.push(call)
    const r = await server(call)
    const { status, body } = r && typeof r === 'object' && Number.isInteger(r.status) ? r : { status: 200, body: r }
    return { ok: status < 400, status, json: async () => JSON.parse(JSON.stringify(body ?? {})) }
  }
  window.EventSource = class { addEventListener() {} close() {} }
  window.Element.prototype.scrollIntoView = () => {}
  window.Element.prototype.scrollTo = () => {}
  window.confirm = () => answers.confirm ?? true
  window.prompt = () => answers.prompt ?? null
  window.alert = () => {}
  for (const [k, v] of Object.entries(answers.stored || {})) window.localStorage.setItem(k, v)
  window.matchMedia ||= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.eval(code)
  const root = window.__mount(props)
  const { document } = window

  const app = {
    window, document, calls,
    text: () => show(document.body),
    $: (selector) => document.querySelector(selector),
    /** Wait until `fn` is truthy; returns its value, or false after three seconds. */
    async until(fn) {
      for (const end = Date.now() + 3000; Date.now() < end;) {
        const v = fn()
        if (v) return v
        await new Promise((r) => setTimeout(r, 10))
      }
      return false
    },
    sees: (words) => app.until(() => app.text().includes(words)),
    button: (label) => [...document.querySelectorAll('button')].find((b) => show(b).replace(/^[^\w+]+/, '').startsWith(label)),
    async click(label) {
      const b = await app.until(() => app.button(label))
      if (!b) throw new Error(`no button "${label}" on the page: ${app.text().slice(0, 400)}`)
      b.click()
      return b
    },
    type(selector, value) {
      const el = typeof selector === 'string' ? document.querySelector(selector) : selector
      if (!el) throw new Error(`nothing at ${selector}`)
      const proto = { TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[el.tagName] || window.HTMLInputElement
      Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value)
      el.dispatchEvent(new window.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    },
    sent: (method, part) => calls.filter((c) => c.method === method && c.path.includes(part)),
    close() { root.unmount(); window.close() },
  }
  return app
}

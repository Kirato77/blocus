// Runs the packaged app for smoke.mjs and update-test.mjs, and drives its window through the DevTools protocol.
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'

export const wait = ms => new Promise(done => setTimeout(done, ms))
// Waits for something to become true, and returns it.
export async function until(check, seconds = 30, every = 500) {
  for (const end = Date.now() + seconds * 1000; ;) {
    const value = await check()
    if (value || Date.now() > end) return value
    await wait(every)
  }
}

// A port that nothing uses, chosen by the system.
export const freePort = () => new Promise((done, fail) => {
  const server = createServer().once('error', fail).listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})

// `impatient`: reloads the page while it is still loading for the first time, as an early Ctrl+R does.
export async function startApp(command, env, args = [], impatient = false) {
  const [port, debugPort] = await Promise.all([freePort(), freePort()])
  const base = `http://127.0.0.1:${port}`
  const app = spawn(command, [...args, `--remote-debugging-port=${debugPort}`], { env: { ...process.env, BLOCUS_PORT: String(port), ...env }, stdio: ['ignore', 'inherit', 'inherit'] })
  const exited = new Promise(done => app.once('exit', done))
  const kill = () => app.exitCode === null && app.kill()
  try {
    const who = await until(() => fetch(`${base}/api/qui`).then(response => response.json(), () => null), 60, impatient ? 5 : 500)
    assert.equal(who?.app, 'blocus', 'the app did not start its server')
    const targets = () => fetch(`http://127.0.0.1:${debugPort}/json/list`).then(response => response.json(), () => [])
    const target = await until(async () => (await targets()).find(item => item.type === 'page' && item.url.startsWith(base)), 30, impatient ? 5 : 500)
    assert.ok(target, 'no window shows the app')
    const socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
    let id = 0
    const pending = new Map()
    socket.onmessage = event => {
      const message = JSON.parse(event.data)
      pending.get(message.id)?.(message.result)
    }
    const cdp = (method, params = {}) => Promise.race([
      new Promise(done => { pending.set(++id, done); socket.send(JSON.stringify({ id, method, params })) }),
      new Promise((_, fail) => setTimeout(fail, 60_000, new Error(`the app stopped answering (${method})`)).unref()),
    ])
    if (impatient) await cdp('Page.reload')
    // undefined while the page is (re)loading
    const evaluate = async expression => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }))?.result?.value
    // Loaded to the end first: up to 0.6.1, a reload before that stopped the app.
    const token = await until(() => evaluate(`document.readyState === 'complete' && window.token`))
    assert.match(token || '', /^[0-9a-f]{32}$/, 'the page carries no session token')
    const request = (method, path, body, headers = {}) => fetch(base + path, { method, headers: { 'x-blocus': token, 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
    const api = async (method, path, body, headers) => {
      const response = await request(method, path, body, headers)
      const text = await response.text()
      assert.ok(response.ok, `${method} ${path}: ${response.status} ${text}`)
      return text ? JSON.parse(text) : null
    }
    return {
      version: who.version, base, debugPort, targets, cdp, evaluate, request, api, kill,
      // Reloads the page and waits until it shows `text`.
      async reload(text) {
        await cdp('Page.reload')
        assert.ok(await until(async () => (await evaluate('document.body.innerText'))?.includes(text)), `the page never showed « ${text} »`)
      },
      // Types a new title in the settings, too late for the usual delayed save: quitting must write it.
      typeTitle: title => evaluate(`location.hash = '#/reglages'; new Promise(done => setTimeout(done, 800)).then(() => {
        const input = [...document.querySelectorAll('label')].find(label => label.firstChild?.textContent === 'Titre').querySelector('input')
        input.value = ${JSON.stringify(title)}
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })`),
      async quit(how = () => api('POST', '/api/quitter', {})) {
        await how()
        // Without holding the test back once the app has gone.
        const code = await Promise.race([exited, new Promise(done => setTimeout(done, 60_000, 'timeout').unref())])
        // Still there: what its page says tells a refused save from a stuck app.
        const left = code === 'timeout' && await Promise.race([evaluate(`document.querySelector('#save-state').textContent + ' | ' + document.querySelector('#status').textContent`), wait(3000).then(() => 'the page does not answer')])
        socket.close()
        assert.equal(code, 0, `the app did not quit (${left})`)
      },
    }
  } catch (error) {
    kill()
    throw error
  }
}

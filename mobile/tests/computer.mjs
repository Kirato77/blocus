// A student's computer, for the tests of the phone app: pairs with the Blocus that answers on this machine (an emulator's port
// brought here, or the simulator, which shares this Mac's network), then exchanges a planner, a picture and a file with it.
//   node tests/computer.mjs [task to wait for]
// The phone shows its pairing window; its test says yes when the number is the one printed here.
import assert from 'node:assert/strict'
import { callDevice } from '../../app/server.mjs'
import { device } from '../../scripts/page.mjs'

const picture = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"><rect width="2" height="1"/></svg>')
const lesson = Buffer.alloc(3_500_000, 'Un cours assez long. ')
const pc = await device({
  planner: { version: 2, settings: { title: 'Blocus' }, courses: [{ code: 'DUPC', title: 'Cours du PC', tasks: [{ text: 'Du PC', date: '', done: false }],
    academy: { concepts: [{ id: 'du-pc', chapter: 'Un', title: 'Fiche du PC', summary: 'Texte.\n\n![Un schéma](.images/schema.svg)' }], exercises: [] } }] },
  files: { 'DUPC/.images/schema.svg': picture, 'DUPC/Cours 1/leçon.txt': lesson },
  call: (address, question) => callDevice(address, Buffer.from(question)).then(answer => new Response(answer), error => new Response(error.message, { status: error.status ?? 500 })),
})
const giveUp = Date.now() + 90_000
const link = await pc.page.pairWith({ typed: () => '127.0.0.1', open: () => Date.now() < giveUp, say() {}, same: async number => { console.log(`number ${number}`); return true }, pause: () => new Promise(done => setTimeout(done, 1000)) })
assert.ok(link, 'the phone was not paired')
const agree = async () => { await pc.page.syncOnce(); return pc.page.state.startsWith('à jour') }
for (const end = Date.now() + 30_000; !await agree();) {
  assert.ok(Date.now() < end, pc.page.state)
  await new Promise(done => setTimeout(done, 1000))
}
const theirs = pc.page.data.courses.filter(course => course.code !== 'DUPC').map(course => course.code)
assert.ok(theirs.length, 'nothing came from the phone')
const start = Date.now()
await pc.page.copyFiles()
assert.match(pc.page.state, /copié|des deux côtés/, 'the files were not copied')
console.log(`Synchronised with ${pc.page.link.name}: ${theirs.join()} came, ${pc.page.state} in ${Date.now() - start} ms`)
// What the student does there next comes here by itself.
if (process.argv[2]) {
  for (const end = Date.now() + 60_000; !pc.page.data.courses.some(course => course.tasks.some(task => task.text === process.argv[2]));) {
    assert.ok(Date.now() < end, `« ${process.argv[2]} » never came`)
    await new Promise(done => setTimeout(done, 1000))
    // The phone's test can end, and its app close, as soon as this computer has it all.
    await pc.page.syncOnce().catch(() => {})
  }
  console.log(`« ${process.argv[2]} » came`)
}
process.exit(0)

// A computer and a tablet kept the same (« The student's computer and tablet » in app/index.html): two pages, with a network
// between them that can be read, changed and played again. Run by npm test.
import assert from 'node:assert/strict'
import { device } from './page.mjs'

const sheet = (id, more) => ({ id, chapter: 'A', title: `Fiche ${id}`, summary: 'Texte.', ...more })
const start = () => ({ version: 2, settings: { title: 'Blocus' }, courses: [{ code: 'UN', title: 'Un', exams: [{ date: '2030-01-10' }], tasks: [{ text: 'Relire', date: '', done: false }],
  academy: { concepts: [sheet('a', { summary: 'Voici.\n\n![Un arbre](Images/arbre.png)' }), sheet('b')], exercises: [] } }] })

// What is on the network, for the last test.
const wire = []
let tamper = null
const picture = Buffer.from('une image')
const course = item => item.page.findCourse('UN')
const titles = item => course(item).academy.concepts.map(entry => entry.title).join()

let tablet = null
const network = async (address, question) => {
  if (address !== '10.0.0.9' || !tablet) return new Response('L’autre appareil ne répond pas.', { status: 504 })
  wire.push(question)
  const answer = await tablet.window.blocusCall(tamper ? tamper(question) : new Uint8Array(question))
  return answer ? new Response(answer) : new Response('L’autre appareil a refusé.', { status: 502 })
}
const phone = { listen: async () => ({ name: 'Tablette', addresses: ['10.0.0.9'] }), silent() {}, received: async () => ({ text: '', files: [], error: '' }) }

const pc = await device({ planner: start(), files: { 'UN/Images/arbre.png': picture, 'UN/cours.pdf': Buffer.alloc(4_000_000, 'cours') }, call: network })
// Never used before: it gets everything from the computer.
tablet = await device({ mobile: phone })

// The code on the tablet, typed on the computer in small letters, with its spaces.
tablet.page.showCode()
// Pressed twice: still one window, with the code that works.
await tablet.page.showCode()
for (let n = 0; n < 200 && !tablet.code; n++) await new Promise(done => setTimeout(done, 10))
await new Promise(done => setTimeout(done, 50))
assert.match(tablet.code, /^([A-HJ-NP-Z2-9]{4} ){2}[A-HJ-NP-Z2-9]{4}$/)
await assert.rejects(pc.page.pairWith('ABCD EFGH JKLM', ''), /bon code/)
assert.equal(pc.page.link, null, 'paired with a wrong code')
await assert.rejects(pc.page.pairWith('ABCD', ''), /12 lettres/)
await pc.page.pairWith(tablet.code.toLowerCase(), '')
assert.deepEqual([pc.page.link.name, pc.page.link.address], ['Tablette', '10.0.0.9'])
assert.ok(tablet.page.link, 'the tablet did not keep the key')

const agree = async () => { await pc.page.syncOnce(); assert.equal(await pc.page.planPrint(), await tablet.page.planPrint(), `the two devices differ (${pc.page.state})`) }
await agree()
assert.equal(titles(tablet), 'Fiche a,Fiche b')
assert.deepEqual(tablet.disk.files.get('UN/Images/arbre.png'), picture, 'the picture of a sheet did not follow')
assert.equal(tablet.disk.files.has('UN/cours.pdf'), false, 'a large file was copied without asking')
assert.match(pc.page.state, /^à jour/)
assert.deepEqual([pc.disk.replaced, tablet.disk.replaced], [undefined, 1], 'the planner of each device must be copied before the first merge that changes it, and only then')

// Work on each side: both have it all.
course(tablet).academyState.a = { status: 'compris', interval: 2, first: '2029-12-01', seen: '2029-12-01', next: '2029-12-03' }
tablet.page.save()
course(pc).tasks.push({ text: 'Du PC', date: '', done: false })
course(pc).academy.concepts.splice(1, 1)
pc.page.save()
await agree()
for (const item of [pc, tablet]) {
  assert.equal(course(item).academyState.a.status, 'compris')
  assert.ok(course(item).tasks.some(task => task.text === 'Du PC'))
  assert.equal(titles(item), 'Fiche a')
}
await tablet.page.flush()
assert.ok(JSON.stringify(tablet.disk.planner).includes('Du PC'), 'what came in was not saved')

// Nothing new: the planner does not travel, and what the page holds is still the same object.
const before = [wire.length, course(pc), course(tablet)]
await pc.page.syncOnce()
assert.deepEqual([wire.length - before[0], course(pc) === before[1], course(tablet) === before[2]], [1, true, true])

// The same sheet corrected on both devices the same day: both corrections stay.
for (const [item, text] of [[pc, 'Signe oublié.'], [tablet, 'Hypothèse oubliée.']]) {
  course(item).errors.push({ sheet: 'a', date: '2029-12-05', text })
  item.page.save()
}
await agree()
assert.match(course(pc).errors[0].text, /Hypothèse oubliée[^]*Signe oublié/)

// The files of the courses, when they are asked for, both ways, in pieces.
const notes = Buffer.alloc(1_600_000, 'mes notes')
tablet.disk.files.set('UN/.notes/à relire.pdf', notes)
tablet.disk.files.set('UN/cours-2.pdf', Buffer.from('petit'))
await pc.page.copyFiles()
assert.deepEqual(tablet.disk.files.get('UN/cours.pdf'), pc.disk.files.get('UN/cours.pdf'))
assert.equal(String(pc.disk.files.get('UN/cours-2.pdf')), 'petit')
assert.deepEqual(pc.disk.files.get('UN/.notes/à relire.pdf'), notes)

// Blocus started again on the tablet: it still knows the computer.
await tablet.page.flush()
tablet = await device({ planner: tablet.disk.planner, files: Object.fromEntries(tablet.disk.files), mobile: phone, storage: tablet.storage })
await agree()

// On the network: nothing can be read, sent again, changed, or answered by somebody else.
assert.ok(!wire.some(message => /Fiche|Blocus|planning|bonjour/.test(Buffer.from(message).toString('latin1'))), 'something can be read on the network')
const { key } = pc.page.link
const old = wire.at(-1)
const again = await pc.page.unseal(key, `réponse ${Buffer.from(old.subarray(0, 12)).toString('hex')}`, await tablet.window.blocusCall(old))
assert.deepEqual(Object.keys(again.head).sort(), ['count', 'session'], 'a question that is sent again was answered')
tamper = question => { const changed = new Uint8Array(question); changed[changed.length - 20] ^= 1; return changed }
await assert.rejects(pc.page.syncOnce(), /refusé/)
tamper = null
assert.equal(await tablet.window.blocusCall(await pc.page.seal('00'.repeat(32), 'question', { what: 'planning', session: '', count: 9 })), null, 'another key was obeyed')
await assert.rejects(pc.page.unseal(key, 'question', await pc.page.seal(key, 'réponse 00', {})), 'an answer passed for a question')

// Out of reach: said, and nothing breaks.
const away = tablet
tablet = null
await assert.rejects(pc.page.syncOnce(), /répond pas/)
course(pc).notes = 'Écrit pendant ce temps.'
pc.page.save()
course(away).tasks[0].done = true
away.page.save()
tablet = away
await agree()
assert.deepEqual([course(tablet).notes, course(pc).tasks[0].done], ['Écrit pendant ce temps.', true])

console.log('Sync tests OK')

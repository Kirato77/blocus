// A computer and a tablet kept the same (« The student's computer and tablet » in app/index.html): two pages, with a network
// between them that can be read, changed and played again. Run by npm test.
import assert from 'node:assert/strict'
import { device, plain } from './page.mjs'

const sheet = (id, more) => ({ id, chapter: 'A', title: `Fiche ${id}`, summary: 'Texte.', ...more })
const start = () => ({ version: 2, settings: { title: 'Blocus' }, courses: [{ code: 'UN', title: 'Un', exams: [{ date: '2030-01-10' }], tasks: [{ text: 'Relire', date: '', done: false }],
  academy: { concepts: [sheet('a', { summary: 'Voici.\n\n![Un arbre](Images/arbre.png)' }), sheet('b')], exercises: [] } }] })

// What is on the network, for the last test.
const wire = []
let tamper = null
const picture = Buffer.from('une image')
const course = item => item.page.findCourse('UN')
const titles = item => course(item).academy.concepts.map(entry => entry.title).join()

// Who is where on the network.
const near = ['10.0.0.9']
const places = new Map()
const network = async (address, question) => {
  const there = places.get(address)
  if (!there) return new Response('L’autre appareil ne répond pas.', { status: 504 })
  wire.push(question)
  const answer = await there.window.blocusCall(tamper ? tamper(question) : new Uint8Array(question))
  return answer ? new Response(answer) : new Response('L’autre appareil a refusé.', { status: 502 })
}
const adapter = name => ({ listen: async () => ({ name, addresses: ['10.0.0.9'] }), silent() {}, received: async () => ({ text: '', files: [], error: '' }) })

let pc = await device({ planner: start(), files: { 'UN/Images/arbre.png': picture, 'UN/cours.pdf': Buffer.alloc(4_000_000, 'cours') }, call: network, near })
// Never used before: it gets everything from the computer.
let tablet = await device({ mobile: adapter('Tablette') })
places.set('10.0.0.9', tablet)

// Both windows are open, and the student says yes on both when the number is the same.
const pause = () => new Promise(done => setTimeout(done, 5))
async function pair(other, { yes = true, sameHere = number => number === other.page.pairing.number, typed = null } = {}) {
  let open = true
  other.page.pairHere()
  // Pressed twice: still one window.
  await other.page.pairHere()
  await new Promise(done => setTimeout(done, 20))
  const said = []
  const timer = setTimeout(() => { open = false }, yes ? 4000 : 300)
  try {
    const link = await pc.page.pairWith({ typed: () => typed, open: () => open, say: text => said.push(text), pause, same: async number => {
      assert.match(number, /^\d{3} \d{3}$/)
      if (yes) other.page.pairing.yes()
      return sameHere(number)
    } })
    return { link, said }
  } finally { clearTimeout(timer) }
}
// The window is not open on the tablet: nothing is paired, and the computer says so.
let looking = 2
const waited = []
assert.equal(await pc.page.pairWith({ typed: () => null, open: () => looking-- > 0, say: text => waited.push(text), pause, same: () => assert.fail('paired with nobody') }), null)
assert.match(waited[0], /n’attend pas/)
// Said on the computer only: the tablet keeps nothing, and neither does the computer.
assert.equal((await pair(tablet, { yes: false })).link, null)
assert.deepEqual([pc.page.links.length, tablet.page.links.length], [0, 0], 'paired without a yes on both')
// Its window closed, then open again: the first number is not used twice.
tablet = await device({ mobile: adapter('Tablette') })
places.set('10.0.0.9', tablet)
await assert.rejects(pair(tablet, { yes: false, sameHere: () => false }), /différents/)
tablet = await device({ mobile: adapter('Tablette') })
places.set('10.0.0.9', tablet)

// Somebody in the middle, who answers each one with their own keys: the two numbers differ.
{
  const middle = await device({ mobile: adapter('Intrus') })
  middle.page.pairHere()
  tablet.page.pairHere()
  await new Promise(done => setTimeout(done, 20))
  places.set('10.0.0.9', middle)
  const intruder = await device({ planner: start(), call: async (address, question) => new Response(await tablet.window.blocusCall(new Uint8Array(question))) })
  let [seen, open] = ['', true]
  await intruder.page.pairWith({ typed: () => null, open: () => open, say() {}, pause, same: async () => { open = false; return true } })
  await assert.rejects(pc.page.pairWith({ typed: () => null, open: () => true, say() {}, pause, same: async number => { seen = number; return number === tablet.page.pairing.number } }), /différents/)
  assert.ok(seen && tablet.page.pairing.number && seen !== tablet.page.pairing.number)
  // One who changes the tablet's random part after the computer's is known is found out.
  const cheat = await device({ mobile: adapter('Tricheur') })
  cheat.page.pairHere()
  await new Promise(done => setTimeout(done, 20))
  places.set('10.0.0.9', { window: { blocusCall: async message => {
    const answer = JSON.parse(Buffer.from(await cheat.window.blocusCall(message)).toString())
    return Buffer.from(JSON.stringify(answer.nonce ? { nonce: '0'.repeat(32) } : answer))
  } } })
  await assert.rejects(pc.page.pairWith({ typed: () => null, open: () => true, say() {}, pause, same: () => assert.fail('a changed answer was shown') }), /comme il faut/)
  tablet = await device({ mobile: adapter('Tablette') })
  places.set('10.0.0.9', tablet)
}
await pair(tablet)
assert.deepEqual([pc.page.links.length, pc.page.link.name, pc.page.link.address], [1, 'Tablette', '10.0.0.9'])
assert.ok(tablet.page.link, 'the tablet did not keep the key')
assert.equal(tablet.page.link.key, pc.page.link.key)
assert.equal(tablet.page.pairing, null)
// A link of 0.10.0 does not say whose it is: learned at the next exchange.
const { id } = pc.page.link
delete pc.page.link.id
await pc.page.syncOnce()
assert.ok(id && pc.page.link.id === id)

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
tablet = await device({ planner: tablet.disk.planner, files: Object.fromEntries(tablet.disk.files), mobile: adapter('Tablette'), storage: tablet.storage })
places.set('10.0.0.9', tablet)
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
places.clear()
await assert.rejects(pc.page.syncOnce(), /répond pas/)
course(pc).notes = 'Écrit pendant ce temps.'
pc.page.save()
course(tablet).tasks[0].done = true
tablet.page.save()
// Back at another address: found by its key, and its link follows.
places.set('10.0.0.23', tablet)
near.splice(0, 1, '10.0.0.23')
await pc.page.findDevice(pc.page.link)
assert.equal(pc.page.link.address, '10.0.0.23')
await agree()
assert.deepEqual([course(tablet).notes, course(pc).tasks[0].done], ['Écrit pendant ce temps.', true])

// A phone too. Each device only ever meets the computer.
let phone = await device({ mobile: adapter('Téléphone') })
places.set('10.0.0.31', phone)
near.push('10.0.0.31')
await pair(phone, { typed: '10.0.0.31' })
assert.deepEqual(plain(pc.page.links.map(link => link.name)), ['Tablette', 'Téléphone'])
const everyone = [pc, tablet, phone]
// Never in the same millisecond as what came before: the times count.
const meet = async (...names) => { await pause(); for (const link of pc.page.links) if (names.includes(link.name)) await pc.page.syncOnce(link); await pause() }
async function allAgree() {
  for (let round = 0; round < 2; round++) await meet('Tablette', 'Téléphone')
  const prints = await Promise.all(everyone.map(item => item.page.planPrint()))
  assert.ok(prints.every(print => print === prints[0]), 'the three devices differ')
  // Nothing goes round for ever: another round changes nothing, and no planner travels.
  const [sent, objects] = [wire.length, everyone.map(course)]
  await meet('Tablette', 'Téléphone')
  assert.equal(wire.length - sent, 2, 'a planner travels again although all is the same')
  assert.ok(everyone.every((item, index) => course(item) === objects[index]))
}
await allAgree()
assert.equal(pc.page.shown, 'Synchronisé')

// Saved at once, as a page does by itself: this is when a change gets its time.
// The phone is away. What the tablet does reaches the computer, which says that one device is missing.
course(tablet).notes = 'De la tablette.'
tablet.page.save(); await tablet.page.flush()
places.delete('10.0.0.31')
await meet('Tablette')
await assert.rejects(pc.page.syncOnce(pc.page.links[1]), /répond pas/)
assert.equal(pc.page.shown, 'Synchronisé : 1 appareil sur 2')
// Meanwhile the phone changes the same notes, before or after the tablet: neither text is lost, whoever meets first.
course(phone).notes = 'Du téléphone.'
course(phone).tasks.find(task => task.text === 'Du PC').done = true
phone.page.save(); await phone.page.flush()
await pause()
course(tablet).tasks = course(tablet).tasks.filter(task => task.text !== 'Relire')
course(tablet).academyState.a = { ...course(tablet).academyState.a, seen: '2029-12-04', reviews: ['2029-12-04'] }
tablet.page.save(); await tablet.page.flush()
await meet('Tablette')
places.set('10.0.0.31', phone)
await allAgree()
for (const item of everyone) {
  assert.match(course(item).notes, /De la tablette\.[^]*Du téléphone\./, 'notes were lost between three devices')
  assert.deepEqual(plain(course(item).tasks.map(task => [task.text, task.done])), [['Du PC', true]], 'a task that was removed came back, or one that was done is lost')
  assert.deepEqual(plain(course(item).academyState.a.reviews), ['2029-12-04'])
}
// The same with the phone first, and one of them on a text that the others have left behind.
const long = course(pc).notes
for (const [item, text] of [[phone, 'Repris au téléphone.'], [tablet, `${long} Suite.`]]) { course(item).notes = text; item.page.save(); await item.page.flush(); await pause() }
await meet('Téléphone')
await meet('Tablette')
await allAgree()
assert.match(course(phone).notes, /Repris au téléphone\./)
assert.match(course(phone).notes, /Suite\./)
// Changed on one only: replaced everywhere, and not joined to the old text.
course(phone).notes = 'Propre.'
phone.page.save(); await phone.page.flush()
await allAgree()
assert.deepEqual(everyone.map(item => course(item).notes), ['Propre.', 'Propre.', 'Propre.'])
course(tablet).notes = ''
tablet.page.save(); await tablet.page.flush()
await allAgree()
assert.deepEqual(everyone.map(item => course(item).notes), ['', '', ''])

// Both exchanges at the same time: what one brings while the other is on its way is not taken for settled.
for (let turn = 0; turn < 5; turn++) {
  for (const item of [tablet, phone]) { course(item).tasks.push({ text: `${item.page.link.mine} ${turn}`, date: '', done: false }); item.page.save(); await item.page.flush() }
  await pause()
  await Promise.all(pc.page.links.map(link => pc.page.syncOnce(link)))
  await allAgree()
  assert.equal(course(phone).tasks.length, 3 + 2 * turn)
}

// Started again, the computer still knows both. The same tablet paired again takes its own place.
await pc.page.flush()
pc = await device({ planner: pc.disk.planner, files: Object.fromEntries(pc.disk.files), call: network, near, storage: pc.storage })
everyone[0] = pc
await allAgree()
await pair(tablet, { typed: '10.0.0.23' })
assert.deepEqual(plain(pc.page.links.map(link => link.name).sort()), ['Tablette', 'Téléphone'])
await allAgree()
// Unpaired: the other one goes on alone.
pc.page.forgetLinks(pc.page.links.filter(link => link.name === 'Téléphone'))
assert.deepEqual(plain(pc.page.links.map(link => link.name)), ['Tablette'])
await meet('Tablette')
assert.equal(pc.page.shown, 'Synchronisé')

// Of 0.10.0, which does not say who it is and can lose notes between three devices: kept with one device, refused with two.
{
  const old = await device({ mobile: adapter('Ancienne') })
  const key = '11'.repeat(32)
  old.storage.set('blocus-appareil', JSON.stringify({ key, name: 'ton ordinateur', mine: 'Ancienne' }))
  const last = await device({ mobile: adapter('Ancienne'), storage: old.storage })
  const silent = async (address, question) => {
    const answer = await last.window.blocusCall(new Uint8Array(question))
    const about = `réponse ${Buffer.from(question.subarray(0, 12)).toString('hex')}`
    const { head, body } = await last.page.unseal(key, about, answer)
    delete head.id
    return new Response(await last.page.seal(key, about, head, body))
  }
  const link = { key, address: '10.0.0.40', name: 'Ancienne', met: true }
  const one = await device({ planner: start(), call: silent, storage: new Map([['blocus-appareil', JSON.stringify(link)]]) })
  assert.equal(await one.page.syncOnce(), true)
  const two = await device({ planner: start(), call: silent, storage: new Map([['blocus-appareil', JSON.stringify([link, { ...link, key: '22'.repeat(32), name: 'Autre' }])]]) })
  course(two).notes = 'Pas pour elle.'
  await assert.rejects(two.page.syncOnce(), /mets Blocus à jour/)
  assert.notEqual(course(last).notes, 'Pas pour elle.')
}

// A link of 0.10.0: one object, without a list.
const former = new Map([['blocus-appareil', JSON.stringify({ key: '11'.repeat(32), address: '10.0.0.9', name: 'Ancienne', met: true })]])
assert.deepEqual(plain((await device({ planner: start(), call: network, storage: former })).page.links.map(link => link.name)), ['Ancienne'])

console.log('Sync tests OK')

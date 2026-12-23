// Two copies of a planner made one (« Two copies of the planner » in app/index.html): whatever happened on each device, both
// end up the same and nothing is lost. Run by npm test.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'

// The page's own code, without a page.
const nothing = () => new Proxy(function () {}, { get: (_, name) => name === Symbol.toPrimitive ? () => '' : name === Symbol.iterator ? [][Symbol.iterator].bind([]) : name === 'then' ? undefined : nothing(), apply: () => nothing(), construct: () => nothing(), set: () => true })
const html = readFileSync(join(import.meta.dirname, '..', 'app', 'index.html'), 'utf8')
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code).sort((a, b) => b.length - a.length)[0]
const page = vm.runInNewContext(`${script}\n;({ normalize, mergePlanners, stampChanges, textsOf, describeChanges, isProgram, splitFiles })`, {
  window: { addEventListener() {} }, document: nothing(), localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null }, location: { hash: '' }, history: nothing(),
  navigator: { userAgent: '' }, CSS: { supports: () => false }, NodeFilter: {}, structuredClone, setTimeout() {}, setInterval() {}, clearTimeout() {}, console, URL, TextEncoder, matchMedia: nothing() })
const { normalize, mergePlanners, stampChanges, textsOf, describeChanges, isProgram, splitFiles } = page
const plain = value => JSON.parse(JSON.stringify(value))

const sheet = (id, more) => ({ id, chapter: 'A', title: `Fiche ${id}`, summary: 'Texte.', ...more })
const start = () => normalize({ settings: { title: 'Blocus', sites: ['https://a.example'] }, courses: [
  { code: 'UN', title: 'Un', notes: 'Notes.', exams: [{ date: '2030-01-10' }], files: [{ path: 'a.pdf' }], tasks: [{ text: 'Relire', date: '', done: false }], academy: { concepts: [sheet('a'), sheet('b')], exercises: [sheet('x')] },
    academyState: { a: { status: 'compris', interval: 2, first: '2029-12-01', seen: '2029-12-01', next: '2029-12-03' } } },
  { code: 'DEUX', title: 'Deux', academy: { concepts: [sheet('a')], exercises: [] } }] })
// A device: change(edit) is what the page does when something changes, then saves.
let clock = 1_900_000_000_000
const device = planner => ({ planner: plain(planner), known: textsOf(plain(planner)), change(edit) { edit(this.planner); this.known = stampChanges(this.planner, this.known, clock += 1000); return this },
  take(other) { this.planner = plain(mergePlanners(this.planner, plain(other), { now: clock += 1000 })); this.known = textsOf(this.planner); return this } })
const course = (item, code = 'UN') => item.planner.courses.find(entry => entry.code === code)
const studied = (day, status = 'compris') => ({ status, interval: 2, first: day, seen: day, next: '2030-01-09' })

// Each does its own work, before stamps exist: nothing goes away, and both agree.
{
  const [pc, tablet] = [device(start()), device(start())]
  Object.assign(course(pc).academyState, { b: studied('2029-12-05') })
  course(pc).notes = 'Notes du PC.'
  Object.assign(course(tablet).academyState, { a: { ...studied('2029-12-06', 'revoir'), first: '2029-12-01' }, x: studied('2029-12-04') })
  course(tablet).tasks[0].done = true
  course(tablet).notes = 'Notes de la tablette.'
  const [one, two] = [plain(mergePlanners(pc.planner, tablet.planner, { now: 5 })), plain(mergePlanners(tablet.planner, pc.planner, { now: 5 }))]
  assert.deepEqual(one, two, 'the two devices do not get the same planner')
  const [first] = one.courses
  assert.deepEqual(Object.keys(first.academyState).sort(), ['a', 'b', 'x'], 'progress was lost')
  assert.equal(first.academyState.a.status, 'revoir', 'the older review won')
  assert.deepEqual([first.academyState.a.first, first.academyState.a.reviews], ['2029-12-01', ['2029-12-06']])
  assert.equal(first.tasks[0].done, true)
  assert.ok(first.notes.includes('Notes du PC.') && first.notes.includes('Notes de la tablette.'), 'one of two texts was lost')
}

// Back and forth, with additions, deletions and changes on both sides.
{
  const [pc, tablet] = [device(start()), device(start())]
  pc.change(planner => { planner.courses[0].tasks.push({ text: 'PC', date: '', done: false }); planner.courses[0].academy.concepts.splice(1, 1); planner.settings.title = 'Mon blocus' })
  tablet.change(planner => { planner.courses[0].academy.concepts.push(sheet('c')); planner.courses[0].academyState.c = studied('2029-12-07'); planner.settings.aiTool = 'web' })
  tablet.take(pc.planner)
  pc.take(tablet.planner)
  assert.deepEqual([course(pc).academy.concepts, course(pc).tasks], [course(tablet).academy.concepts, course(tablet).tasks])
  assert.deepEqual(course(pc).academy.concepts.map(item => item.id), ['a', 'c'], 'a deleted sheet came back, or a new one is missing')
  assert.equal(tablet.planner.settings.title, 'Mon blocus')
  assert.deepEqual([pc.planner.settings.aiTool, tablet.planner.settings.aiTool], [undefined, 'web'], 'each device keeps its own AI')
  // An old copy, taken in again, brings nothing back.
  const old = start()
  assert.deepEqual(plain(mergePlanners(pc.planner, old, { now: 9 }).courses), pc.planner.courses, 'an old copy undoes later changes')
  // A course deleted here goes there; studied there since, it stays.
  pc.change(planner => { planner.courses.splice(1, 1) })
  tablet.take(pc.planner)
  assert.equal(tablet.planner.courses.length, 1)
  tablet.change(planner => planner.courses.push(plain(start().courses[1])))
  pc.take(tablet.planner)
  assert.equal(pc.planner.courses.length, 2, 'a course added again is not taken')
  pc.change(planner => { planner.courses.splice(1, 1) })
  tablet.change(planner => { planner.courses[1].academyState.a = studied('2029-12-08') })
  assert.equal(plain(mergePlanners(pc.planner, tablet.planner)).courses.length, 2, 'studied since: the course must stay')
  // Notes: changed on one side only, the new text replaces the old one; on both, they are kept together.
  pc.change(planner => { planner.courses[0].notes = 'Tout autre chose.' })
  tablet.take(pc.planner)
  pc.take(tablet.planner)
  assert.equal(course(tablet).notes, 'Tout autre chose.')
  tablet.change(planner => { planner.courses[0].notes = 'Écrit ensuite.' })
  pc.take(tablet.planner)
  assert.equal(course(pc).notes, 'Écrit ensuite.')
}

// One clock is an hour ahead: what is done later on the other device still wins.
{
  const [pc, tablet] = [device(start()), device(start())]
  tablet.planner.settings.title = 'Tablette en avance'
  tablet.known = stampChanges(tablet.planner, tablet.known, clock + 3600_000)
  pc.take(tablet.planner)
  pc.change(planner => { planner.settings.title = 'PC ensuite' })
  tablet.take(pc.planner)
  assert.equal(tablet.planner.settings.title, 'PC ensuite')
}

// Two different sheets with the same id, made before 0.8.0: both stay, each with its progress.
{
  const [pc, tablet] = [start(), start()].map(plain)
  Object.assign(pc.courses[0].academy.concepts[1], { title: 'Graphes' })
  Object.assign(tablet.courses[0].academy.concepts[1], { title: 'Automates finis' })
  tablet.courses[0].academyState.b = studied('2029-12-04')
  const one = plain(mergePlanners(pc, tablet, { now: 5 }))
  assert.deepEqual(one, plain(mergePlanners(tablet, pc, { now: 5 })))
  assert.equal(one.courses[0].academy.concepts.length, 3)
  const kept = one.courses[0].academy.concepts.find(item => item.title === 'Automates finis')
  assert.equal(one.courses[0].academyState[kept.id].seen, '2029-12-04')
}

// A friend's programme adds its courses and changes nothing else.
{
  const mine = start()
  const friend = normalize({ settings: { title: 'Blocus de quelqu’un d’autre' }, courses: [{ code: 'UN', title: 'Un titre beaucoup plus long', files: [{ path: 'b.pdf' }], tasks: [{ text: 'Relire' }] }, { code: 'TROIS' }] })
  assert.ok(isProgram(friend) && !isProgram(mine))
  const result = plain(mergePlanners(mine, friend, { mine: true }))
  assert.deepEqual([result.settings.title, result.courses[0].title, result.courses[0].notes], ['Blocus', 'Un', 'Notes.'])
  assert.deepEqual(result.courses[0].files.map(file => file.path), ['a.pdf', 'b.pdf'])
  assert.equal(result.courses.length, 3)
  assert.match(describeChanges(textsOf(mine), textsOf(result)), /1 cours/)
}

// Thousands of random changes on two devices that meet now and then.
let seed = 7
const random = count => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % count }
for (let run = 0; run < 60; run++) {
  const devices = [device(start()), device(start())]
  for (let turn = 0; turn < 40; turn++) {
    const item = devices[random(2)]
    const day = `2029-12-${String(1 + random(28)).padStart(2, '0')}`
    item.change(planner => {
      const target = planner.courses[random(planner.courses.length)]
      if (!target) return
      const [concepts, id] = [target.academy.concepts, 'abcdef'[random(6)]]
      const actions = [
        () => { target.academyState[id] = studied(day, random(2) ? 'compris' : 'revoir') }, () => { if (!concepts.some(entry => entry.id === id)) concepts.splice(random(concepts.length + 1), 0, sheet(id)) },
        () => { concepts.splice(random(concepts.length + 1), 1) }, () => { target.notes = `Texte ${turn}` }, () => { target.tasks.push({ text: `T${random(4)}`, date: '', done: Boolean(random(2)) }) },
        () => { target.tasks.splice(0, 1) }, () => { target.files.push({ path: `${random(9)}.pdf` }) }, () => { delete target.academyState[id] }, () => { target.planned[day] = random(9) }, () => { planner.settings.maxHours = 1 + random(16) }]
      actions[random(actions.length)]()
    })
    if (random(6)) continue
    const [one, two] = devices.map(entry => plain(entry.planner))
    const both = plain(mergePlanners(one, two, { now: clock += 1000 }))
    assert.deepEqual(both, plain(mergePlanners(two, one, { now: clock })), 'the order of the two copies changes the result')
    assert.deepEqual(plain(mergePlanners(both, two, { now: clock })), both, 'merging again changes something')
    assert.deepEqual(plain(mergePlanners(both, one, { now: clock })), both, 'merging again changes something')
    assert.deepEqual(plain(normalize(both)), both, 'the result is not a clean planner')
    // Nothing goes away that was not deleted.
    for (const copy of [one, two]) for (const from of copy.courses) {
      const to = both.courses.find(entry => entry.code === from.code)
      const other = (copy === one ? two : one).courses.find(entry => entry.code === from.code)
      for (const id of Object.keys(from.academyState)) assert.ok(to.academyState[id] || other.stamps[`etat/${id}`], `the progress of ${id} was lost`)
      for (const entry of from.academy.concepts) assert.ok(to.academy.concepts.some(({ id }) => id === entry.id) || other.stamps[`notion/${entry.id}`], `the sheet ${entry.id} was lost`)
    }
    for (const entry of devices) { entry.planner = plain(both); entry.known = textsOf(entry.planner) }
  }
}
// Files too long for the AI, cut in parts: every page once, in order, and no part over the limit.
{
  const files = [{ path: 'a.pdf', sizes: [30, 30, 0, 30] }, { path: 'b.pdf', sizes: Array(10).fill(25) }, { path: 'c.txt', sizes: [500] }, { path: 'd.pdf', sizes: [10] }]
  const parts = plain(splitFiles(files, 100))
  const size = part => part.reduce((sum, { path, from, to }) => sum + files.find(file => file.path === path).sizes.slice(from - 1, to).reduce((a, b) => a + b, 0), 0)
  assert.ok(parts.every(part => size(part) <= 100 || (part.length === 1 && part[0].path === 'c.txt')), JSON.stringify(parts))
  for (const { path, sizes } of files) assert.deepEqual(parts.flat().filter(piece => piece.path === path).flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, index) => from + index)), sizes.map((_, index) => index + 1))
  assert.equal(plain(splitFiles([{ path: 'a.pdf', sizes: [40] }, { path: 'b.pdf', sizes: [40] }], 100)).length, 1)
  assert.equal(plain(splitFiles([{ path: 'a.pdf', sizes: [40, 30] }, { path: 'b.pdf', sizes: [40, 30] }], 100)).length, 2, 'a file that fits is not cut')
}
console.log('Merge tests OK')

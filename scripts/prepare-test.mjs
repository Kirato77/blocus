// The sheets of a whole course, written by an AI (« The sheets of a whole course » in app/index.html): every page is read,
// what is written stays whatever happens next, and nothing is read twice for nothing. Run by npm test.
import assert from 'node:assert/strict'
import { device, plain } from './page.mjs'

const files = ['cours1.pdf', 'cours2.pdf', 'scan.pdf', 'long.pdf']
const sizes = { 'UN/cours1.pdf': [20, 500, 500, 500, 500, 500, 500, 500], 'UN/cours2.pdf': [500, 500], 'UN/scan.pdf': [0, 3], 'UN/bref.pdf': [53, 3, 53], 'UN/long.pdf': Array(9).fill(30_000) }
const list = files.map(path => ({ path, size: 1 }))
const pagesOf = sources => sources.flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, index) => from + index))
const answer = text => new Response(`${JSON.stringify({ text })}\n`)
const sheets = (path, pages, more) => answer(`Voici.\n\`\`\`json\n${JSON.stringify({ concepts: pages.map(page => ({ id: `n${page}`, title: `${path} ${page}`, summary: 'Un bloc :\n```\ncode\n```', sources: [{ path, page }] })), exercises: [], ...more })}\n\`\`\``)

const asked = []
let reply = null
const start = () => ({ version: 2, settings: {}, courses: [{ code: 'UN', title: 'Un' }] })
const open = planner => device({ planner, sizes, ai: async request => {
  const [{ path }] = request.sources
  asked.push({ path, pages: pagesOf(request.sources), rest: request.prompt.includes('seulement les fiches qui manquent'), prompt: request.prompt })
  return await reply(path, pagesOf(request.sources), asked.at(-1)) ?? sheets(path, pagesOf(request.sources))
} })
const { page, disk } = await open(start())
const course = () => page.findCourse('UN')
const run = (paths, chapter = '') => { asked.length = 0; return page.prepare('UN', list.filter(file => paths.includes(file.path)), chapter).then(() => page.preparing.UN) }
const left = path => plain(page.pagesLeft(course(), path, sizes[`UN/${path}`]))

// One file: the pages forgotten are read again, and only once more. A page beside a cited one is covered.
reply = (path, pages, { rest }) => rest ? sheets(path, []) : sheets(path, [2], { consignes: [{ text: 'Les preuves sont à connaître.', path, page: 2 }, { text: 'Page qui n’existe pas.', path: `Dossier/${path}`, page: 99 }] })
let job = await run(['cours1.pdf'])
assert.deepEqual(asked.map(({ pages, rest }) => [pages, rest]), [[[1, 2, 3, 4, 5, 6, 7, 8], false], [[4, 5, 6, 7, 8], true]], 'a short page (a single theorem) must be read too')
assert.match(asked[1].prompt, /Lis p\. 4–8 et/)
assert.deepEqual([job.added.length, job.error, left('cours1.pdf')], [1, '', []])
assert.deepEqual(plain(course().quotes), [{ text: 'Les preuves sont à connaître.', path: 'cours1.pdf', page: 2 }, { text: 'Page qui n’existe pas.', path: 'Dossier/cours1.pdf', page: 99 }])
assert.equal(course().rules, '', 'a sentence of a file became an instruction by itself')
assert.match(course().academy.concepts[0].summary, /code/, 'a sheet with a code block was not read')
await page.flush()
assert.equal(disk.planner.courses[0].academy.concepts.length, 1, 'the sheets were not saved')

// Short pages only: a file like any other, not a scan.
reply = () => null
asked.length = 0
await page.prepare('UN', [{ path: 'bref.pdf', size: 1 }], '')
assert.deepEqual([asked.map(({ pages }) => pages), plain(page.preparing.UN.refused)], [[[1, 2, 3]], []])

// A long file is cut in parts. An answer that is no sheets (cut short) is asked again, by halves.
let broken = 1
reply = (path, pages) => broken-- > 0 ? answer('```json\n{"concepts": [{"title": "Cou') : null
job = await run(['long.pdf'])
assert.deepEqual(asked.map(({ pages }) => pages), [[1, 2, 3], [1, 2], [3], [4, 5, 6], [7, 8, 9]])
assert.equal(job.added.length, 9)

// A scan and a file that the AI cannot answer are told, and the others are done.
reply = path => path === 'cours2.pdf' ? answer('Je ne peux pas.') : null
job = await run(['scan.pdf', 'cours2.pdf'])
assert.deepEqual([job.refused.length, job.error, job.running], [2, '', false])
assert.ok(asked.length <= 4, 'a file that cannot be read is asked for ever')

// The AI stops in the middle (its limit is reached): what is written stays, and the next time goes on from there. Meanwhile the
// planner is read again, as when the tablet sends its own.
const second = await open(start())
const other = () => second.page.findCourse('UN')
let count = 0
reply = (path, pages) => {
  second.page.replace(plain(second.page.data))
  return ++count === 2 ? new Response(`${JSON.stringify({ error: 'usage limit reached' })}\n`) : null
}
asked.length = 0
await second.page.prepare('UN', list.filter(({ path }) => ['cours1.pdf', 'long.pdf'].includes(path)), '')
const stopped = second.page.preparing.UN
assert.match(stopped.error, /limite/)
assert.deepEqual([other().academy.concepts.length, stopped.at], [8, 1], 'what was written before the stop is lost')
await second.page.prepare('UN', list.filter(({ path }) => path === 'long.pdf'), '')
assert.equal(plain(second.page.pagesLeft(other(), 'long.pdf', sizes['UN/long.pdf'])).length, 0)
assert.equal(new Set(other().academy.concepts.map(({ title }) => title)).size, 17)
// Asked for again by the student, a file that is done is read once, to complete it.
reply = path => sheets(path, [])
asked.length = 0
await second.page.prepare('UN', [list[0]], '')
assert.deepEqual(asked.map(({ rest }) => rest), [true])

// Without a tool, one file at a time by the student's own AI app: each answer pasted goes forward, even an empty one.
{
  const storage = new Map()
  const phone = await device({ planner: start(), sizes, storage, files: { 'UN/cours1.pdf': 'a', 'UN/cours2.pdf': 'b' } })
  const mine = () => phone.page.findCourse('UN')
  const paste = (concepts, more) => phone.page.addSheets(mine(), JSON.stringify({ concepts, exercises: [], ...more }))
  const give = path => storage.set('blocus-fichiers-demandes', JSON.stringify({ code: 'UN', files: [{ path, size: 1 }] }))
  const missing = path => plain(phone.page.pagesLeft(mine(), path, sizes[`UN/${path}`]))
  await assert.rejects(paste([]), /Aucune fiche/)
  give('cours1.pdf')
  // The answer can come before the pages are counted, and while the computer sends its own planner: nothing is lost.
  const pasting = paste([{ id: 'a', title: 'A', sources: [{ path: 'cours1.pdf', page: 3 }] }])
  phone.page.replace(plain(phone.page.data))
  await pasting
  assert.equal(mine().academy.concepts.length, 1, 'the pasted sheets went to a planner that is no longer there')
  assert.deepEqual(plain(phone.page.item), { kind: 'create' }, 'the next file is not proposed')
  assert.deepEqual(missing('cours1.pdf'), [5, 6, 7, 8])
  give('cours1.pdf')
  // Sheets of another file are not the answer that was waited for.
  await paste([{ id: 'b', title: 'B', sources: [{ path: 'cours2.pdf', page: 1 }] }])
  assert.deepEqual(missing('cours1.pdf'), [5, 6, 7, 8])
  await paste([])
  assert.deepEqual(missing('cours1.pdf'), [], 'the same pages are asked for ever')
  assert.equal(storage.has('blocus-fichiers-demandes'), false)
}

// Pages in parts: every page once, in order, none over the limit, at most 40 ranges at once.
const scattered = Array.from({ length: 100 }, (_, index) => 2 * index + 1)
const parts = plain(page.splitPages('a.pdf', Array(200).fill(10), scattered, 300))
assert.deepEqual(parts.flatMap(pagesOf), scattered)
assert.ok(parts.every(part => part.length <= 30))
assert.ok(plain(page.splitPages('a.pdf', Array(200).fill(1), scattered)).every(part => part.length <= 40))
console.log('Preparation tests OK')

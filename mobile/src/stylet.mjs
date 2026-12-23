// The statement of an exercise as a picture, for the student's handwriting app: cut out of the course's PDF, or drawn
// from the sheet. Also a PDF of several statements with room to write. `pdf` is a PDF.js document. A frame is
// { page, x, y, w, h }, in fractions of its page.

// ---------- Where a statement is on its page ----------

const word = '(?:exercices?|exercises?|ex|questions?|q|problemes?|problems?|oefening|vraag|opgave|aufgabe|ejercicio|esercizio)'
const plain = text => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
// What announces the answer. Whatever follows must never be on the picture.
const answer = /^(?:Solution|Correction|Corrige|Reponse|Resolution|Answer|Proof|Preuve|Demonstration|Dem|Oplossing|Antwoord|Losung|Solucion|Soluzione)s?(?: type)?(?: ?[.:)\]–—-]| [A-Z0-9(]|$)/
const deeper = (a, b) => { // 2.10 comes after 2.9
  const [left, right] = [a, b].map(number => number.split('.').map(Number))
  for (let i = 0; i < Math.max(left.length, right.length); i++) if ((left[i] ?? 0) !== (right[i] ?? 0)) return (left[i] ?? 0) - (right[i] ?? 0)
  return 0
}

// « TP 1 · Ex. 1, 3 » → 1 and 3; « Q1-Q3 » → 1, 2 and 3; « Ex. 2.5.3 » → 2.5.3. A title without such a number gives nothing.
export function numbersOf(title) {
  const found = plain(title).toLowerCase().match(new RegExp(`\\b${word}[ .:n°]*(\\d+(?:\\.\\d+)*(?: ?(?:,|-|–|/|&|\\bet\\b|\\band\\b|\\ba\\b) ?(?:${word}[ .]*)?\\d+(?:\\.\\d+)*)*)`))
  if (!found) return []
  const numbers = []
  for (const [, link, number] of found[1].matchAll(/([,\-–/&]|\bet\b|\band\b|\ba\b)?[^\d,\-–/&]*(\d+(?:\.\d+)*)/g)) {
    const last = Number(numbers.at(-1))
    if (['-', '–', 'a'].includes(link) && Number.isInteger(last) && Number(number) - last < 10) for (let n = last + 1; n < Number(number); n++) numbers.push(String(n))
    numbers.push(number)
  }
  return [...new Set(numbers)]
}

// The lines of a page, from top to bottom, with their place in fractions of the page.
async function linesOf(pdf, number) {
  if (number < 1 || number > pdf.numPages) return []
  const page = await pdf.getPage(number)
  const view = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const lines = []
  const sizes = new Map()
  for (const item of items) {
    if (!item.str?.trim()) continue
    const size = Math.hypot(item.transform[2], item.transform[3]) || item.height
    sizes.set(Math.round(size), (sizes.get(Math.round(size)) ?? 0) + item.str.length)
    const [x, base] = view.convertToViewportPoint(item.transform[4], item.transform[5])
    const piece = { x, base, size, text: item.str, right: x + item.width }
    // On the same line: indices and exponents too, whose base is a little lower or higher.
    const line = lines.findLast(({ base: other, size: height }) => Math.abs(other - base) < 0.45 * Math.max(height, size))
    if (line) { line.pieces.push(piece); if (size > line.size) Object.assign(line, { size, base }) } else lines.push({ base, size, pieces: [piece] })
  }
  // Print has a usual size. Handwriting that an app has read has as many sizes as words, and is no statement.
  const letters = [...sizes.values()].reduce((sum, count) => sum + count, 0)
  const [usual, count] = [...sizes].sort((a, b) => b[1] - a[1])[0] ?? []
  if (!count || count < letters * 0.35) return []
  return lines.sort((a, b) => a.base - b.base).map(({ base, size, pieces }) => {
    pieces.sort((a, b) => a.x - b.x)
    const text = pieces.map((piece, i) => (i && piece.x - pieces[i - 1].right > size * 0.15 ? ' ' : '') + piece.text).join('')
    // The size of most of its letters: one word of code or one big sign does not make a title.
    const main = [...new Set(pieces.map(piece => piece.size))].map(each => [each, pieces.reduce((sum, piece) => sum + (piece.size === each ? piece.text.length : 0), 0)]).sort((a, b) => b[1] - a[1])[0][0]
    return { page: number, text: plain(text), main, x: pieces[0].x / view.width, right: pieces.at(-1).right / view.width, top: (base - size) / view.height, bottom: (base + size * 0.35) / view.height, size, usual }
  })
}

// Headers, footers and page numbers: the same line at about the same height on the page before or after.
function withoutRunning(lines, ...neighbours) {
  const shape = line => line.text.replace(/\d+/g, '#')
  return lines.filter(line => (line.top > 0.15 && line.bottom < 0.85) || headingOf(line)?.named
    || !neighbours.some(others => others.some(other => Math.abs(other.top - line.top) < 0.03 && shape(other) === shape(line))))
}

function headingOf(line) {
  const text = line.text.toLowerCase()
  const named = text.match(new RegExp(`^${word}[ .:n°]*(\\d+(?:\\.\\d+)*)(?![\\d])`))
  if (named) return { number: named[1], named: true }
  const bare = text.match(/^(\d+)([.)]?)(?: |$)/)
  return bare && { number: bare[1], named: false, mark: bare[2] }
}

// The frames of the exercises a title names, looked for on the pages its sheet cites. Null when nothing is certain.
export async function findStatement(pdf, title, pages) {
  const wanted = numbersOf(title)
  if (!wanted.length) return null
  const cache = new Map()
  const raw = number => cache.get(number) ?? cache.set(number, linesOf(pdf, number)).get(number)
  const linesAt = async number => withoutRunning(await raw(number), await raw(number - 1), await raw(number + 1))
  const cited = [...new Set(pages)].filter(page => page >= 1 && page <= pdf.numPages)

  // « 2.5.3 » can be the third point of exercise 2.5.
  const find = async number => {
    for (let name = number; name; name = name.includes('.') ? name.replace(/\.\d+$/, '') : '') {
      for (const page of cited) {
        const lines = await linesAt(page)
        const headings = lines.map(headingOf)
        let index = headings.findIndex(heading => heading?.named && heading.number === name)
        // A number alone starts an exercise only at the very left, on a page without « Exercice 1 ».
        if (index < 0 && !headings.some(heading => heading?.named)) {
          const left = Math.min(...lines.filter((_, i) => headings[i]).map(line => line.x))
          index = lines.findIndex((line, i) => headings[i]?.number === name && line.x < left + 0.012)
        }
        if (index >= 0) return { lines, index, heading: headings[index] }
      }
    }
    return null
  }
  const frames = []
  // `lines`: the sentences inside, whose colour fitFrame looks at.
  const add = (page, top, bottom, closed, all) => {
    const last = frames.at(-1)
    const lines = all.filter(line => line.top >= top && line.top < bottom && line.text.length > 15 && !headingOf(line)?.named)
    if (last?.page === page && Math.abs(last.y + last.h - top) < 0.003) Object.assign(last, { h: bottom - last.y, closed, lines: [...last.lines, ...lines] })
    else frames.push({ page, x: 0, y: top, w: 1, h: bottom - top, closed, lines })
  }
  const starts = new Set()
  for (const number of wanted) {
    const start = await find(number)
    if (!start) return null
    const { lines, index, heading } = start
    const first = lines[index]
    if (starts.has(first)) continue
    starts.add(first)
    const ends = line => {
      const other = headingOf(line)
      if (answer.test(line.text)) return true
      // The title of a new part.
      if (line.main > Math.max(first.main, line.usual) * 1.15 && /[a-z]{3}/i.test(line.text)) return true
      if (!other || other.named !== heading.named || Math.abs(line.x - first.x) > 0.03) return false
      // Without a word, only the very next number, in the same place and size: not a line of code or of a list.
      return heading.named ? deeper(other.number, heading.number) > 0
        : Number(other.number) === Number(heading.number) + 1 && other.mark === heading.mark && Math.abs(line.x - first.x) < 0.012 && line.main > first.main * 0.9
    }
    const solved = list => list.some(line => answer.test(line.text))
    const stop = lines.slice(index + 1).find(ends)
    const next = stop ? [] : await linesAt(first.page + 1)
    const end = next.findIndex(ends)
    // A page with solutions, but no word that announces this one: it could be on the picture. The sheet's text is safe.
    const last = stop ?? next[end]
    if (!(last && answer.test(last.text)) && (solved(lines) || (end > 0 && solved(next)))) return null
    if (stop) { add(first.page, first.top, stop.top, true, lines); continue }
    // Nothing printed says where it ends: not below the last line, where a solution can be handwritten.
    add(first.page, first.top, lines.at(-1).bottom, false, lines)
    if (end > 0) add(first.page + 1, next[0].top, next[end].top, true, next)
  }
  return frames
}

// ---------- Pictures ----------

const newCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) })

// Draws a part of a page, `scale` pixels for a point.
async function drawFrame(pdf, { page: number, x, y, w, h }, scale) {
  const page = await pdf.getPage(number)
  const { width, height } = page.getViewport({ scale: 1 })
  const canvas = newCanvas(w * width * scale, h * height * scale)
  await page.render({ canvas, viewport: page.getViewport({ scale, offsetX: -x * width * scale, offsetY: -y * height * scale }) }).promise
  return canvas
}

// Fits a frame made of whole lines to what is drawn on the page, so that no line, box or figure is cut in two. Null when a
// paragraph in colour follows black text: many teachers write their solutions so.
export async function fitFrame(pdf, { page: number, y, h, closed, lines }) {
  const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 })
  const scale = 900 / width
  const reach = 0.035
  const from = Math.max(0, y - reach)
  const strip = await drawFrame(pdf, { page: number, x: 0, y: from, w: 1, h: Math.min(1, y + h + reach) - from }, scale)
  const { data } = strip.getContext('2d').getImageData(0, 0, strip.width, strip.height)
  const row = strip.width * 4
  const ink = (line, column) => { const i = line * row + column * 4; return Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 60 }
  const empty = line => { for (let column = 0; column < strip.width; column++) if (ink(line, column)) return false; return true }
  const line = place => Math.min(strip.height - 1, Math.max(0, Math.round((place - from) * height * scale)))
  const [start, end] = [line(y), line(y + h)]
  let top = start
  while (top > 0 && !empty(top)) top--
  if (!empty(top)) top = start
  let bottom = end
  // The next statement starts here: back to the space above it. Otherwise, down to the end of the last line.
  if (closed) { while (bottom > start && !empty(bottom)) bottom--; if (bottom === start) bottom = end } else { while (bottom < strip.height - 1 && !empty(bottom)) bottom++; if (!empty(bottom)) bottom = end }
  while (bottom > top + 1 && empty(bottom - 1)) bottom--
  while (top < bottom - 1 && empty(top)) top++
  let [left, right] = [strip.width, 0]
  for (let i = top; i < bottom; i++) for (let column = 0; column < strip.width; column++) if (ink(i, column)) { left = Math.min(left, column); right = Math.max(right, column) }
  if (left > right) [left, right] = [0, strip.width - 1]
  let dark = false
  let coloured = 0
  for (const text of lines) {
    let [inked, colour] = [0, 0]
    for (let i = line(text.top); i < line(text.bottom); i++) for (let column = Math.floor(text.x * strip.width); column < text.right * strip.width; column++) if (ink(i, column)) {
      const at = i * row + column * 4
      inked++
      // Also true of the pale edge of a coloured letter, never of a grey one.
      const low = Math.min(data[at], data[at + 1], data[at + 2])
      if (Math.max(data[at], data[at + 1], data[at + 2]) - low > 0.3 * (255 - low)) colour++
    }
    if (colour < inked * 0.7) dark = true
    else if (dark && ++coloured > 1) return null
  }
  const [x, r] = [Math.max(0, left / strip.width - 0.012), Math.min(1, (right + 1) / strip.width + 0.012)]
  const t = Math.max(0, from + top / scale / height - 0.004)
  return { page: number, x, y: t, w: r - x, h: Math.min(1, from + bottom / scale / height + 0.004) - t }
}

// One picture out of several frames, under each other, at the same size. `frames` carry their document.
export async function drawFrames(frames, wide = 1800) {
  const points = await Promise.all(frames.map(async ({ pdf, page, x, y, w, h }) => { const { width, height } = (await pdf.getPage(page)).getViewport({ scale: 1 }); return { x: x * width, w: w * width, h: h * height, width } }))
  // Pieces of same-sized pages keep their margin with respect to each other.
  const same = points.every(point => Math.abs(point.width - points[0].width) < 1)
  const left = same ? Math.min(...points.map(point => point.x)) : 0
  const across = Math.max(...points.map(point => (same ? point.x - left : 0) + point.w))
  const gap = 10
  const down = points.reduce((sum, point) => sum + point.h + gap, -gap)
  // Limit: 14 million pixels, what an iPad draws at once.
  const scale = Math.min(wide / across, 4, Math.sqrt(14e6 / (across * down)))
  const result = newCanvas(across * scale, down * scale)
  const context = result.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, result.width, result.height)
  let top = 0
  for (const [i, frame] of frames.entries()) {
    const part = await drawFrame(frame.pdf, frame, scale)
    context.drawImage(part, Math.round((same ? points[i].x - left : 0) * scale), Math.round(top * scale))
    part.width = 0
    top += points[i].h + gap
  }
  return { canvas: result, scale }
}

// Draws elements already on the page (the text of a sheet) as the browser has laid them out: words, list marks, pictures.
export function drawElement(root) {
  const box = root.getBoundingClientRect()
  const scale = Math.min(2.5, Math.sqrt(14e6 / (box.width * box.height)))
  const canvas = newCanvas(box.width * scale, box.height * scale)
  const context = canvas.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.scale(scale, scale)
  context.fillStyle = '#111'
  const write = (text, style, x, top) => {
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    context.fillText(text, x - box.left, top - box.top + context.measureText(text).fontBoundingBoxAscent)
  }
  const range = document.createRange()
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  while (walk.nextNode()) {
    const node = walk.currentNode
    if (node.nodeName === 'IMG' && node.naturalWidth) {
      const place = node.getBoundingClientRect()
      context.drawImage(node, place.left - box.left, place.top - box.top, place.width, place.height)
    } else if (node.nodeName === 'LI') {
      const style = getComputedStyle(node)
      const list = node.parentNode
      const mark = list.nodeName === 'OL' ? `${(list.start || 1) + [...list.children].indexOf(node)}.` : '•'
      range.selectNodeContents(node)
      const [first] = range.getClientRects()
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      if (first) write(mark, style, node.getBoundingClientRect().left - context.measureText(mark).width - 7, first.top)
    } else if (node.nodeType === Node.TEXT_NODE) {
      const style = getComputedStyle(node.parentNode)
      for (const { 0: text, index } of node.data.matchAll(/\S+/g)) {
        // A long word can be cut over two lines: then letter by letter.
        range.setStart(node, index)
        range.setEnd(node, index + text.length)
        const places = range.getClientRects()
        if (places.length === 1) { write(text, style, places[0].left, places[0].top); continue }
        let at = index
        for (const letter of text) {
          range.setStart(node, at)
          range.setEnd(node, at += letter.length)
          const place = range.getBoundingClientRect()
          write(letter, style, place.left, place.top)
        }
      }
    }
  }
  return { canvas, scale }
}

// ---------- A PDF to write in ----------

const paper = { width: 595.28, height: 841.89, margin: 30 }
const rulings = {
  blanc: () => '',
  ligne: (top, bottom) => { let lines = ''; for (let y = top - 26; y > bottom; y -= 26) lines += `${paper.margin} ${y.toFixed(1)} m ${paper.width - paper.margin} ${y.toFixed(1)} l `; return lines },
  quadrille: (top, bottom) => {
    const step = 14.17
    let lines = ''
    const low = top - Math.floor((top - bottom) / step) * step
    for (let y = top; y >= low - 0.1; y -= step) lines += `${paper.margin} ${y.toFixed(1)} m ${paper.width - paper.margin} ${y.toFixed(1)} l `
    const across = Math.floor((paper.width - 2 * paper.margin) / step)
    for (let i = 0; i <= across; i++) { const x = paper.margin + i * (paper.width - 2 * paper.margin) / across; lines += `${x.toFixed(1)} ${top.toFixed(1)} m ${x.toFixed(1)} ${low.toFixed(1)} l ` }
    return lines
  },
}

// The lowest row without ink between two heights: where a long statement can be cut without cutting a line.
function blankRow(canvas, from, to) {
  const { data } = canvas.getContext('2d').getImageData(0, from, canvas.width, to - from)
  const row = canvas.width * 4
  for (let y = to - from - 1; y >= 0; y--) if (data.subarray(y * row, (y + 1) * row).every(value => value > 235)) return from + y
  return null
}

// Starts a PDF: add(canvas, scale, title) puts a statement on a page of its own, with room under it; finish() gives the file.
export function startWorksheet({ ruling = 'quadrille', extra = 0 } = {}) {
  const encoder = new TextEncoder()
  const parts = []
  const offsets = []
  let size = 0
  const push = data => { const bytes = typeof data === 'string' ? encoder.encode(data) : data; parts.push(bytes); size += bytes.length }
  const object = (id, ...content) => { offsets[id] = size; push(`${id} 0 obj\n`); content.forEach(push); push('\nendobj\n') }
  push('%PDF-1.4\n%\u00e2\u00e3\n')
  const pages = []
  let last = 2
  const addPage = (image, top) => {
    const [page, content] = [++last, ++last]
    // A strip too thin to write in stays white.
    const lines = top - paper.margin > 60 ? rulings[ruling](top, paper.margin) : ''
    const drawing = `${image ? `q ${image.width.toFixed(2)} 0 0 ${image.height.toFixed(2)} ${paper.margin} ${(paper.height - paper.margin - image.height).toFixed(2)} cm /I Do Q\n` : ''}${lines && `0.5 w 0.8 0.84 0.88 RG ${lines}S`}`
    object(content, `<</Length ${encoder.encode(drawing).length}>>\nstream\n`, drawing, '\nendstream')
    object(page, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${paper.width} ${paper.height}]/Resources<<${image ? `/XObject<</I ${image.id} 0 R>>` : ''}>>/Contents ${content} 0 R>>`)
    pages.push(page)
  }
  return {
    get pages() { return pages.length },
    async add(picture, scale, title = '') {
      let canvas = picture
      if (title) {
        canvas = newCanvas(Math.max(picture.width, 300 * scale), picture.height + 24 * scale)
        const context = canvas.getContext('2d')
        context.fillStyle = '#fff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(picture, 0, 24 * scale)
        context.fillStyle = '#667'
        context.font = `${9 * scale}px sans-serif`
        let text = title
        while (text.length > 1 && context.measureText(text).width > canvas.width) text = `${text.slice(0, -2)}…`
        context.fillText(text, 0, 11 * scale)
      }
      const [room, tall] = [paper.width - 2 * paper.margin, paper.height - 2 * paper.margin]
      // As big as in the course, a little more when it is narrow, a little less when that saves a second page.
      let point = Math.min(room / canvas.width, 1.2 / scale)
      if (canvas.height * point > tall && canvas.height * point < tall * 1.3) point = tall / canvas.height
      const most = Math.floor(tall / point + 0.01)
      let left = 0
      for (let top = 0, end; top < canvas.height; top = end) {
        end = Math.min(canvas.height, top + most)
        if (end < canvas.height) end = blankRow(canvas, end - Math.floor(most / 4), end) ?? end
        const slice = newCanvas(canvas.width, end - top)
        slice.getContext('2d').drawImage(canvas, 0, -top)
        const jpeg = new Uint8Array(await (await new Promise(done => slice.toBlob(done, 'image/jpeg', 0.92))).arrayBuffer())
        const id = ++last
        object(id, `<</Type/XObject/Subtype/Image/Width ${slice.width}/Height ${slice.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>\nstream\n`, jpeg, '\nendstream')
        const height = slice.height * point
        slice.width = 0
        left = tall - height - 14
        addPage({ id, width: canvas.width * point, height }, paper.margin + left)
      }
      if (canvas !== picture) canvas.width = 0
      for (let i = 0; i < extra + (left < tall / 2 ? 1 : 0); i++) addPage(null, paper.height - paper.margin)
    },
    finish() {
      object(1, '<</Type/Catalog/Pages 2 0 R>>')
      object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map(id => `${id} 0 R`).join(' ')}]>>`)
      const start = size
      push(`xref\n0 ${last + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${last + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`)
      return new Blob(parts, { type: 'application/pdf' })
    },
  }
}

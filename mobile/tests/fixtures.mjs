// Invented material for the tests: a small slide deck, and the export a computer would make.

// Three pages of plain text, so that « p. 2 » can be found again.
export function slides() {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[4 0 R 6 0 R 8 0 R]/Count 3>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  for (const page of [1, 2, 3]) {
    const text = `BT /F1 20 Tf 30 150 Td (Diapositive ${page}) Tj 0 -40 Td /F1 12 Tf (Un arbre de ${page + 4} sommets possede ${page + 3} aretes.) Tj ET`
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 225]/Resources<</Font<</F1 3 0 R>>>>/Contents ${objects.length + 2} 0 R>>`, `<</Length ${text.length}>>stream\n${text}\nendstream`)
  }
  let file = '%PDF-1.4\n'
  const offsets = objects.map((content, index) => { const at = file.length; file += `${index + 1} 0 obj${content}endobj\n`; return at })
  const start = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`
  return Buffer.from(file, 'latin1')
}

const tree = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180"><g stroke="#2d5a47" stroke-width="3"><path d="M160 30L80 90M160 30L240 90M80 90L40 150M80 90L120 150"/></g><g fill="#2d5a47"><circle cx="160" cy="30" r="12"/><circle cx="80" cy="90" r="12"/><circle cx="240" cy="90" r="12"/><circle cx="40" cy="150" r="12"/><circle cx="120" cy="150" r="12"/></g></svg>`

export const desktopExport = () => JSON.stringify({
  app: 'blocus', version: 2,
  data: {
    version: 2, rev: 41, settings: { title: 'Blocus de janvier', subtitle: '', aiTool: 'claude', aiModel: 'sonnet' },
    courses: [{
      code: 'ESSAI1', title: 'Cours d’essai', hue: 150, exams: [{ date: '2099-01-15', time: '09:00', kind: 'Écrit', place: 'Salle A' }], skip: false,
      material: '', rules: '', method: '', notes: 'Relire les arbres.', links: [], pages: ['https://moodle.example.org/course/view.php?id=1'], files: [{ title: 'Diapositives', path: 'Chapitre 1/arbres.pdf', url: '', source: '' }], ignored: [],
      tasks: [{ text: 'Refaire l’exercice 2', date: '', done: false }],
      academy: {
        concepts: [{ id: 'arbre', chapter: 'Chapitre 1 · Graphes', title: 'Arbre', summary: 'Un **arbre** est un graphe connexe sans cycle.\n\n![Un arbre à cinq sommets](.schemas/arbre.svg)', intuition: 'Une seule route entre deux villes.', formal: 'Un arbre de `n` sommets possède `n − 1` arêtes.', example: '', pitfalls: '- Oublier la connexité.',
          questions: [{ q: 'Combien d’arêtes pour 6 sommets ?', a: '5' }], sources: [{ path: 'Chapitre 1/arbres.pdf', page: 2, label: 'Diapositives' }] }],
        exercises: [{ id: 'ex', chapter: 'Chapitre 1 · Graphes', title: 'Compter les arêtes', kind: 'exercice', statement: 'Compte les arêtes de l’arbre.', steps: [{ title: 'Compter', text: 'Il y en a 4.' }], concepts: ['arbre'], sources: [] }],
      },
      academyState: { arbre: { status: 'compris', interval: 4, next: '2099-01-02', seen: '2026-01-02', first: '2026-01-01' } },
    }],
  },
  images: { ESSAI1: { '.schemas/arbre.svg': Buffer.from(tree).toString('base64') } },
})

// Runs inside the simulator's copy of the app, put there by tests/ios.sh, never in the app a student gets.
// A Mac gives no way to drive a WKWebView from outside: the page plays the student itself, one part per launch, and
// leaves files in Library/essai that the shell script waits for (a result, or a request for a screenshot).
(() => {
  const { registerPlugin } = window.capacitorExports
  const Filesystem = registerPlugin('Filesystem')
  const fixtures = window.FIXTURES
  const wait = ms => new Promise(done => setTimeout(done, ms))
  const note = (name, data = '') => Filesystem.writeFile({ path: `essai/${name}`, directory: 'LIBRARY', data, encoding: 'utf8', recursive: true })
  const until = async (check, message, seconds = 15) => {
    for (const end = Date.now() + seconds * 1000; ;) {
      const value = await check()
      if (value) return value
      if (Date.now() > end) throw new Error(message)
      await wait(200)
    }
  }
  const shot = async name => {
    await wait(500)
    await note(`${name}.ecran`)
    await until(() => Filesystem.stat({ path: `essai/${name}.ecran`, directory: 'LIBRARY' }).then(() => false, () => true), `no screenshot of ${name}`, 60)
  }
  const shows = wanted => document.body.innerText.toLowerCase().includes(wanted.toLowerCase())
  const sees = (wanted, seconds) => until(() => shows(wanted), `« ${wanted} » is not on the screen`, seconds)
  const click = (label, within = document) => {
    const all = [...within.querySelectorAll('button, a, summary')].filter(item => item.checkVisibility())
    const found = all.find(item => item.textContent.trim() === label) ?? all.find(item => item.textContent.includes(label))
    if (!found) throw new Error(`no button « ${label} »`)
    found.scrollIntoView({ block: 'center' })
    found.click()
  }
  const fill = (selector, value) => {
    const field = document.querySelector(selector)
    field.focus()
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const give = (selector, file) => {
    const files = new DataTransfer()
    files.items.add(file)
    const input = document.querySelector(selector)
    input.files = files.files
    input.dispatchEvent(new Event('change'))
  }
  // The simulator's network can stay without an answer for a minute. Blocus says so after 45 s, and the student asks again.
  const ask = async (label, wanted) => {
    for (let tries = 3; tries; tries--) {
      click(label)
      await wait(500)
      await until(() => shows(wanted) || shows('site inaccessible'), `neither « ${wanted} » nor an explanation is on the screen`, 100)
      if (shows(wanted)) return
    }
    throw new Error(`« ${wanted} »: the site never answered`)
  }
  const goTo = async (hash, wanted) => { location.hash = hash; await sees(wanted) }
  const same = (value, wanted, message) => { if (value !== wanted) throw new Error(`${message}: ${JSON.stringify(value)}`) }

  // Part 3 only: a stand-in for the service, called as the real one, answering in pieces.
  const network = window.fetch
  let asked = null
  let pretend = false
  window.fetch = async (input, options) => {
    if (!pretend || !String(input).startsWith('https://api.anthropic.com/')) return network(input, options)
    asked = { headers: options.headers, body: JSON.parse(options.body) }
    const event = value => new TextEncoder().encode(`event: ${value.type}\ndata: ${JSON.stringify(value)}\n\n`)
    return new Response(new ReadableStream({ async start(output) {
      for (const text of ['Un arbre de ', '6 sommets possède **5 arêtes** ', '[p. 2].']) { output.enqueue(event({ type: 'content_block_delta', delta: { type: 'text_delta', text } })); await wait(200) }
      output.enqueue(event({ type: 'message_stop' }))
      output.close()
    } }), { headers: { 'content-type': 'text/event-stream' } })
  }

  const parts = {
    async 1() {
      await sees('Bienvenue dans Blocus')
      await shot('01-accueil')
      click('Commencer avec un planning vide')
      await sees('Général')
      click('Cours', document.querySelector('#views'))
      click('+ Ajouter un cours')
      fill('[data-key="edit-code"]', 'TEST101')
      click('Terminé')
      await goTo('#/academy/TEST101/ajouter', 'À la main')
      click('+ Une notion')
      await sees('Modifier la notion')
      fill('.picture-field textarea', 'Une phrase.')
      const canvas = Object.assign(document.createElement('canvas'), { width: 3200, height: 1800 })
      const context = canvas.getContext('2d')
      context.fillStyle = '#fff'; context.fillRect(0, 0, 3200, 1800)
      context.strokeStyle = '#a3392a'; context.lineWidth = 24; context.strokeRect(300, 300, 2600, 1200)
      give('.picture-field input[type=file]', new File([await new Promise(done => canvas.toBlob(done))], 'IMG (1).png', { type: 'image/png' }))
      await until(() => document.querySelector('dialog img')?.naturalWidth === 2400, 'the picture was not prepared')
      document.querySelector('dialog input').value = 'Un rectangle'
      await shot('02-ajout-image')
      click('Ajouter', document.querySelector('dialog'))
      await until(() => /^Une phrase\.\n\n!\[Un rectangle\]\(Images\/IMG 1 [0-9a-f]{6}\.png\)$/.test(document.querySelector('.picture-field textarea').value), 'the picture is not in the text')
      // The app is killed right after: only the usual delayed save writes this.
      fill('[data-key="sheet-title"]', 'Notion gardée')
      await until(() => document.querySelector('#save-state').textContent === 'Enregistré', 'nothing says that it is saved')
      await wait(1000)
    },
    async 2() {
      await goTo('#/cours/TEST101', 'TEST101')
      click('Fiches · ')
      await sees('Notion gardée')
      click('Commencer')
      await until(() => document.querySelector('figure img')?.naturalWidth === 2400, 'the picture is not shown after a restart')
      await shot('03-fiche')
      click('Réglages', document.querySelector('#views'))
      give('#import-file', new File([fixtures.desktop], 'blocus.json'))
      await sees('Que faire de ce fichier ?')
      click('Tout remplacer', document.querySelector('dialog'))
      await sees('Prochain examen : ESSAI1')
      await shot('04-aujourdhui')
      await goTo('#/academy/ESSAI1/notion/arbre', 'Un arbre à cinq sommets')
      await until(() => document.querySelector('figure img')?.naturalWidth > 0, 'the imported picture is not shown')
      const fonts = await Promise.all(['STIX Two Math', 'Blocus petites lettres', 'Blocus indices'].map(name => document.fonts.load(`16px "${name}"`)))
      if (!fonts.every(([face]) => face?.status === 'loaded')) throw new Error('a font of the formulas is missing')
      await shot('05-import')
      for (const [hash, wanted] of [['#/calendrier', 'Lun.'], ['#/cours/ESSAI1', 'Tout télécharger'], ['#/reglages', 'Général']]) {
        await goTo(hash, wanted)
        if (document.documentElement.scrollWidth > innerWidth) throw new Error(`${hash} is wider than the screen`)
        if (hash !== '#/reglages') await shot(`05-${hash.split('/')[1]}`)
      }
      await goTo('#/cours/ESSAI1', 'Ajouter un fichier')
      give('.section-head input[type=file]', new File([Uint8Array.from(atob(fixtures.slides), letter => letter.charCodeAt(0))], 'arbres.pdf'))
      await until(() => window.blocusMobile.present('ESSAI1', 'Chapitre 1/arbres.pdf'), 'the file did not go where the sheet cites it')
      await goTo('#/academy/ESSAI1/notion/arbre', 'Dans le cours')
      document.querySelector('.sources a').click()
      await until(() => document.querySelector('.viewer .page[data-page="2"][data-drawn]'), 'page 2 is not drawn')
      await sees('2 / 3')
      await shot('06-pdf')
      click('Fermer')
      await wait(300)
      // An exercise for the handwriting app, then all of them in one PDF.
      await goTo('#/cours/ESSAI1', 'Ajouter un fichier')
      give('.section-head input[type=file]', new File([Uint8Array.from(atob(fixtures.exercises), letter => letter.charCodeAt(0))], 'exercices.pdf'))
      await until(() => window.blocusMobile.present('ESSAI1', 'Chapitre 1/exercices.pdf'), 'the exercises did not go where the sheet cites them')
      await goTo('#/academy/ESSAI1/exo/tp', 'Faire au stylet')
      click('Faire au stylet')
      await sees('Ajuster le cadre')
      await shot('06-stylet')
      click('Copier l’image')
      await sees('Énoncé copié')
      click('Ajuster le cadre')
      await until(() => document.querySelector('.cut-frame.current')?.offsetWidth > 0, 'no frame on the page')
      same(document.activeElement.textContent, 'Valider', 'a list opens by itself over the page')
      await shot('06-stylet-cadre')
      click('Valider')
      await until(() => data.courses[0].academy.exercises.find(item => item.id === 'tp').cuts?.length === 1, 'the frame was not kept')
      document.querySelector('dialog').close()
      await goTo('#/academy/ESSAI1', 'Exercices au stylet')
      click('Exercices au stylet')
      const list = document.querySelector('dialog select')
      list.value = [...list.options].find(option => option.text.startsWith('Tous les')).value
      list.dispatchEvent(new Event('change'))
      click('Créer le PDF')
      await sees('PDF prêt : 2 énoncés, 2 pages. 1 avec le texte de la fiche.', 30)
      await shot('06-stylet-serie')
      document.querySelector('dialog').close()
      await goTo('#/reglages', 'Intelligence artificielle')
      document.querySelectorAll('h2')[1].scrollIntoView()
      if (document.body.innerText.includes('ne peut pas être lue')) throw new Error('no key yet, but an error about it')
      await shot('07-reglages')
      const key = `sk-ant-essai-${'0'.repeat(32)}`
      fill('input[type="password"]', key)
      click('Enregistrer la clé')
      await sees('Clé enregistrée sur cet appareil.')
      await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')
      // The real service, which must refuse this key.
      // Its network, not the app, may fail for a moment: the reason goes to the log, and the question is asked again.
      for (let attempt = 1; ; attempt++) {
        click('Expliquer avec l’IA')
        await until(() => document.querySelector('.ai-msg.error'), 'no answer about the key', 40)
        if (document.querySelector('.ai-msg.error').textContent.includes('Clé API refusée')) break
        const reason = await network('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': 'essai', 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }, body: '{}' }).then(response => `then answered ${response.status}`, error => `${error}`)
        // Fails too when the simulator has no network; answers when only the page is refused.
        const link = await network('https://api.anthropic.com/v1/messages', { mode: 'no-cors' }).then(() => 'the network works', () => 'no network')
        await note(`essai-${attempt}.reseau`, `${document.querySelector('.ai-msg.error').textContent} (${reason}, ${link})\n`)
        if (attempt === 4) throw new Error(`the service never answered: ${reason}, ${link}`)
        document.querySelector('[aria-label="Fermer la réponse"]').click()
        await wait(5000)
      }
    },
    async 3() {
      pretend = true
      await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')
      click('Expliquer avec l’IA')
      await until(() => document.querySelector('.ai-msg.answer:not(.pending) a.cite'), 'the answer has no link to the page')
      document.querySelector('.ai-panel').scrollIntoView()
      await shot('08-reponse')
      same(asked.headers['x-api-key'], `sk-ant-essai-${'0'.repeat(32)}`, 'the key was not kept over a restart')
      if (!/\[page 2\][\s\S]*6 sommets/.test(asked.body.messages[0].content)) throw new Error('the slides’ text did not go along')
      await goTo('#/reglages', 'Supprimer la clé')
      click('Supprimer la clé')
      await sees('Enregistrer la clé')
      if (document.documentElement.scrollWidth > innerWidth) throw new Error('the page is wider than the screen')
      await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')
      click('Expliquer avec l’IA')
      await sees('Envoyer à mon IA')
      await shot('09-ia-sans-cle')
      click('Envoyer à mon IA')
      await wait(2500)
      await shot('10-partage')
    },
    // The made-up sites of scripts/fake-sites.mjs, where this phone is already logged in.
    async 4() {
      const exam = `Examen janvier ${new Date().getFullYear() - 1}`
      await goTo('#/reglages', 'Anciens examens et documents partagés')
      click('+ Ajouter une adresse')
      fill('input[placeholder="https://…"]', 'https://localhost:8444')
      await until(() => document.querySelector('#save-state').textContent === 'Enregistré', 'nothing says that it is saved')
      await goTo('#/cours/ESSAI1', 'Tout télécharger')
      await ask('Tout télécharger', '1 nouveau fichier trouvé en ligne')
      await sees(exam)
      await shot('11-examens')
      click('Ajouter la sélection et télécharger')
      await until(() => window.blocusMobile.present('ESSAI1', `Anciens examens/${exam}.pdf`), 'the exam was not downloaded', 90)
      const Natif = registerPlugin('Natif')
      const closed = Natif.showSite({ host: 'localhost' })
      await wait(1500)
      await shot('12-connexion')
      await Natif.closeSite()
      await closed
      await goTo('#/reglages', 'Importer mes cours depuis Moodle')
      fill('input[name="platform"]', 'https://localhost:8444')
      await ask('Lister mes cours', 'Arbres & graphes')
    },
    // tests/computer.mjs plays the computer: the shell script starts it, and compares the two numbers.
    async 5() {
      await goTo('#/reglages', 'Associer à mon ordinateur')
      click('Associer à mon ordinateur')
      await sees('J’attends ton ordinateur')
      await note('attend', 'OK')
      await sees('Est-ce le même nombre')
      await shot('13-nombre')
      await note('nombre', document.querySelector('.pair-code').textContent)
      click('Oui, le même')
      await until(() => window.blocusMobile.present('DUPC', 'Cours 1/leçon.txt'), 'the computer’s file did not come', 90)
      await goTo('#/academy/DUPC/notion/du-pc', 'Fiche du PC')
      await until(() => document.querySelector('figure img')?.naturalWidth > 0, 'the picture of the computer’s sheet is not shown')
      await goTo('#/cours/DUPC', 'Du PC')
      fill('input[aria-label="Nouvelle tâche"]', 'Du téléphone')
      document.querySelector('input[aria-label="Nouvelle tâche"]').closest('form').requestSubmit()
      // Until the save starts, the page still says it of what was there before.
      await until(() => !dirty() && document.querySelector('#save-state').textContent === 'Synchronisé', 'nothing says that the computer has it all', 60)
      await shot('14-synchronise')
    },
  }

  window.addEventListener('load', async () => {
    const part = Number(localStorage.getItem('essai') ?? 0) + 1
    if (!parts[part]) return
    localStorage.setItem('essai', part)
    try {
      await until(() => document.querySelector('#view').childElementCount, 'the page stayed empty')
      await parts[part]()
      await note(`${part}.fini`, 'OK')
    } catch (error) {
      await shot('echec').catch(() => {})
      await note(`${part}.fini`, `${error.stack}\n${error.message}\n${document.body.innerText}`)
    }
  })
})()

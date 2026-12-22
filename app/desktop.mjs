// Blocus desktop app: the local server (server.mjs) behind a window of its own.
import { app, BrowserWindow, dialog, Menu, nativeTheme, Notification, screen, session, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { readFile, writeFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { releaseKey, signedBy } from './update.mjs'

// Settings and window storage in their own folder: Electron would pick « Blocus », and older copies of the planner use
// « blocus ». BLOCUS_CONFIG_DIR, when set (tests), moves all of it elsewhere.
process.env.BLOCUS_CONFIG_DIR ??= join(app.getPath('appData'), 'blocus-app')
app.setPath('userData', process.env.BLOCUS_CONFIG_DIR)
app.setAppUserModelId('io.github.kirato77.blocus')
// The page is in French: date fields, spell check and menus follow (jj/mm/aaaa, not the system's mm/dd/yyyy).
app.commandLine.appendSwitch('lang', 'fr')

// The AppImage launcher adds its own folders and variables; claude, codex, pdftotext and the browser started from Blocus must not inherit them.
// APPIMAGE stays: the updater replaces that file.
const appDir = process.env.APPDIR
if (appDir) {
  for (const name of ['LD_LIBRARY_PATH', 'PATH', 'XDG_DATA_DIRS', 'GSETTINGS_SCHEMA_DIR', 'QT_PLUGIN_PATH', 'PERLLIB', 'PYTHONPATH']) {
    if (process.env[name] === undefined) continue
    const kept = process.env[name].split(delimiter).filter(entry => entry && !entry.startsWith(appDir))
    if (kept.length) process.env[name] = kept.join(delimiter)
    else delete process.env[name]
  }
  for (const name of ['APPDIR', 'ARGV0', 'OWD']) delete process.env[name]
}

// No spellchecker: on Linux it downloads its dictionaries from Google as soon as a session starts (the updater's too).
const noSpellchecker = target => {
  target.setSpellCheckerEnabled(false)
  target.setSpellCheckerLanguages([])
}
app.on('session-created', noSpellchecker)

// No top-level await on app.whenReady() here: Electron fires « ready » only once this module has finished loading.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.whenReady().then(start).catch(error => {
    dialog.showErrorBox('Blocus ne peut pas démarrer', String(error?.stack ?? error))
    app.exit(1)
  })
}

async function start() {
  // Done first, before the download begins.
  noSpellchecker(session.defaultSession)
  const server = await import('./server.mjs')
  const icon = join(import.meta.dirname, 'icon.png')
  const local = url => url.startsWith(server.pageUrl)
  const web = url => /^https?:\/\//i.test(url)
  let window = null
  let closing = false
  let asking = false
  const showWindow = () => {
    if (!window || window.isDestroyed()) return
    if (window.isMinimized()) window.restore()
    window.focus()
  }

  app.on('second-instance', showWindow)
  // macOS: a click on the Dock icon.
  app.on('activate', showWindow)
  app.on('window-all-closed', () => app.quit())
  // An AI answer still running when the app closes must not leave claude or codex behind.
  app.on('will-quit', () => server.stopAI())

  // Hidden on Windows and Linux (Alt shows it) but keeps the usual shortcuts: copy and paste, zoom, reload, Ctrl+W to
  // close a PDF window.
  // Spelled out because role menus are labelled in English.
  const editItems = [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' },
    { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { type: 'separator' },
    { role: 'selectAll', label: 'Tout sélectionner' }]
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    // macOS takes the first menu for the app itself.
    ...(process.platform === 'darwin' ? [{ label: 'Blocus', submenu: [{ role: 'about', label: 'À propos de Blocus' }, { type: 'separator' },
      { role: 'services', label: 'Services' }, { type: 'separator' }, { role: 'hide', label: 'Masquer Blocus' }, { role: 'hideOthers', label: 'Masquer les autres' },
      { role: 'unhide', label: 'Tout afficher' }, { type: 'separator' }, { role: 'quit', label: 'Quitter Blocus' }] }] : []),
    { label: 'Édition', submenu: editItems },
    { label: 'Affichage', submenu: [{ role: 'reload', label: 'Actualiser' }, { type: 'separator' }, { role: 'resetZoom', label: 'Taille réelle' },
      { role: 'zoomIn', label: 'Zoom avant' }, { role: 'zoomOut', label: 'Zoom arrière' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Plein écran' }] },
    { label: 'Fenêtre', submenu: [{ role: 'minimize', label: 'Réduire' }, { role: 'close', label: 'Fermer' }] },
  ]))

  if (!await server.listen()) {
    dialog.showErrorBox('Blocus ne peut pas démarrer', await server.blocusRunning()
      ? `Blocus tourne déjà dans ton navigateur (version sans fenêtre) sur le port ${server.port}. Arrête-la, puis relance l’app.`
      : `Le port ${server.port} est pris par un autre programme. Ferme-le, ou lance Blocus avec la variable BLOCUS_PORT=un-autre-port.`)
    app.exit(1)
  } else {
    server.desktop.chooseFolder = async start => {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: 'Choisis ton dossier Blocus', message: 'Choisis ton dossier Blocus', defaultPath: start, properties: ['openDirectory', 'createDirectory'] })
      return canceled ? '' : filePaths[0]
    }
    server.desktop.quit = () => app.quit()
    // Any program or user of this computer can reach the local server: only this window gets the page and its token.
    server.desktop.private = true
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [server.pageUrl] }, ({ requestHeaders }, done) =>
      done({ requestHeaders: { ...requestHeaders, 'x-blocus': server.token } }))

    const secure = { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
    // A PDF, picture or text file opens in a window of the app (at the cited page); Word, PowerPoint, zip… in the
    // program the system uses for them.
    const openCourseFile = url => {
      if (server.viewable(url)) {
        return { action: 'allow', overrideBrowserWindowOptions: { width: 1000, height: 860, icon, autoHideMenuBar: true, webPreferences: { ...secure, plugins: true } } }
      }
      server.localFile(url).then(async path => {
        const failure = await shell.openPath(path)
        if (failure) dialog.showErrorBox('Impossible d’ouvrir ce fichier', failure)
      }, () => {})
      return { action: 'deny' }
    }
    // Course PDFs open in a window of their own, at the cited page; everything else on the web, including links inside
    // a PDF, opens in the default browser. Applies to every window, the PDF ones too.
    app.on('web-contents-created', (_, contents) => {
      if (contents.getType() !== 'window') return
      contents.setWindowOpenHandler(({ url }) => {
        if (local(url) && new URL(url).pathname === '/api/fichier') return openCourseFile(new URL(url))
        if (web(url)) shell.openExternal(url)
        return { action: 'deny' }
      })
      contents.on('will-navigate', (event, url) => {
        if (local(url)) return
        event.preventDefault()
        if (web(url)) shell.openExternal(url)
      })
      // Right click: cut, copy and paste in fields, copy on selected text (Electron has no menu of its own).
      contents.on('context-menu', (_, params) => {
        const { canUndo, canRedo, canCut, canCopy, canPaste, canSelectAll } = params.editFlags
        const enabled = { undo: canUndo, redo: canRedo, cut: canCut, copy: canCopy, paste: canPaste, selectAll: canSelectAll }
        const items = params.isEditable ? editItems.map(item => item.role ? { ...item, enabled: enabled[item.role] } : item)
          : params.selectionText.trim() ? [{ role: 'copy', label: 'Copier' }] : []
        if (items.length) Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(contents) })
      })
    })

    // Size and place from the last session, unless that spot is no longer on any screen.
    const stateFile = join(app.getPath('userData'), 'fenetre.json')
    // Written while the app closes: a file cut short must not keep Blocus from starting.
    const last = await readFile(stateFile, 'utf8').then(JSON.parse).catch(() => null) ?? {}
    const onScreen = ({ x, y, width, height } = {}) => screen.getAllDisplays().some(({ workArea: area }) =>
      x < area.x + area.width && x + width > area.x && y < area.y + area.height && y + height > area.y)
    window = new BrowserWindow({
      ...(onScreen(last.bounds) ? last.bounds : { width: 1280, height: 860 }), minWidth: 400, minHeight: 480, show: false, title: 'Blocus', icon,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#121212' : '#f6f6f4', autoHideMenuBar: true,
      webPreferences: secure,
    })
    window.once('ready-to-show', () => {
      if (last.maximized) window.maximize()
      window.show()
    })

    // Closing waits for the last save; if it failed, the student decides.
    window.on('close', async event => {
      if (closing) return
      event.preventDefault()
      if (asking) return
      asking = true
      const saved = await Promise.race([
        window.webContents.executeJavaScript('window.blocusBeforeQuit ? window.blocusBeforeQuit() : true').catch(() => true),
        new Promise(done => setTimeout(() => done(true), 15_000)),
      ])
      if (!saved) {
        const { response } = await dialog.showMessageBox(window, {
          type: 'warning', buttons: ['Rester', 'Quitter quand même'], defaultId: 0, cancelId: 0,
          message: 'Tes derniers changements ne sont pas enregistrés.',
          detail: 'Blocus n’a pas pu les écrire dans ton dossier. Reste pour voir le message dans la page, ou quitte sans les enregistrer.',
        })
        if (response === 0) { asking = false; return }
      }
      await writeFile(stateFile, JSON.stringify({ bounds: window.getNormalBounds(), maximized: window.isMaximized() })).catch(() => {})
      closing = true
      window.close()
    })

    // Course windows left open close too: without this one, Blocus could no longer be reached.
    window.on('closed', () => app.quit())

    await window.loadURL(server.pageUrl)
    watchUpdates(window)
  }
}

// Checks GitHub at start and every 6 hours. A new version, once its signature holds, downloads in the background and
// installs when Blocus closes (never while Windows shuts down). On macOS, updates only install into apps signed with an
// Apple certificate, which Blocus does not have: the page says that a new version is out instead.
// BLOCUS_UPDATE_URL and BLOCUS_UPDATE_KEY point the tests at their own release; BLOCUS_UPDATE_URL= (empty) turns updates off.
function watchUpdates(window) {
  const feed = process.env.BLOCUS_UPDATE_URL
  if (!app.isPackaged || feed === '') return
  const { autoUpdater } = electronUpdater
  if (feed) autoUpdater.setFeedURL({ provider: 'generic', url: feed })
  autoUpdater.autoDownload = false
  // The updater would send an id unique to this copy with every request: the same value for everyone instead.
  autoUpdater.requestHeaders = { 'x-user-staging-id': 'blocus' }
  // Differential download would fetch the previous release's block map, which « latest/download » no longer serves.
  autoUpdater.disableDifferentialDownload = true
  autoUpdater.on('error', error => console.error('Mise à jour :', error.message))
  window.on('session-end', () => { autoUpdater.autoInstallOnAppQuit = false })
  const key = process.env.BLOCUS_UPDATE_KEY ?? releaseKey
  let downloaded = false
  let announced = null
  const announce = () => announced && window.webContents.executeJavaScript(`window.blocusUpdate(${JSON.stringify(announced)})`).catch(() => {})
  window.webContents.on('did-finish-load', announce)
  const check = async () => {
    if (downloaded) return
    try {
      const result = await autoUpdater.checkForUpdates()
      if (!result?.isUpdateAvailable) return
      if (!signedBy(result.updateInfo, key)) throw new Error(`la version ${result.updateInfo.version} n’est pas signée par Blocus : ignorée`)
      if (process.platform === 'darwin') {
        if (announced !== result.updateInfo.version) { announced = result.updateInfo.version; announce() }
        return
      }
      await autoUpdater.downloadUpdate()
      downloaded = true
      new Notification({ title: `Blocus ${result.updateInfo.version} est prêt`, body: 'La mise à jour s’installera quand tu fermeras Blocus.', icon: join(import.meta.dirname, 'icon.png') }).show()
    } catch (error) {
      console.error('Mise à jour :', error.message)
    }
  }
  check()
  setInterval(check, 6 * 3600_000)
}

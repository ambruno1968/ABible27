/**
 * ABible27 Main Application
 * PWA optimized for ChromeOS Tablet (full study workspace) and Android Phone (Bible + Notes only)
 */
(() => {
  const APP_VERSION = '1.5.12';
  const PUBLIC_PWA_URL = 'https://ambruno1968.github.io/ABible27/';
  const BUILT_IN_VERSIONS = [
    { name: 'NR 2006', url: './data/default_bible.json' },
    { name: 'Nuova Diodati', url: './data/nuova_diodati.json' },
    { name: 'Riveduta 2020', url: './data/riveduta_2020.json' }
  ];

  // --- STATE ---
  let books = [];
  let bookByCode66 = new Map();
  let bookById = new Map();
  let bookByName = new Map();
  let xrefCache = new Map(); // bookId -> { "ch:vs": [ [[b,c,v],...], ... ] }

  let availableVersions = [];
  let currentVersion = localStorage.getItem(AB27Storage.KEYS.ACTIVE_VERSION) || '';
  let currentVerses = [];

  let currentBook = localStorage.getItem(AB27Storage.KEYS.ACTIVE_BOOK) || 'Genesi';
  let currentChapter = parseInt(localStorage.getItem(AB27Storage.KEYS.ACTIVE_CHAPTER), 10) || 1;
  let activeVerse = 1;
  let autoHookNotes = localStorage.getItem(AB27Storage.KEYS.AUTO_HOOK) !== 'false';

  let currentTheme = localStorage.getItem(AB27Storage.KEYS.THEME) || 'dark';
  let currentFontSize = parseFloat(localStorage.getItem(AB27Storage.KEYS.FONT_SIZE)) || 1.12;

  const RELIGIOUS_SYMBOLS = [
    { id: 'cross', char: '✝️', label: 'Croce / Redenzione' },
    { id: 'dove', char: '🕊️', label: 'Spirito Santo' },
    { id: 'fire', char: '🔥', label: 'Fuoco / Pentecoste' },
    { id: 'wind', char: '💨', label: 'Vento / Soffio' },
    { id: 'tongues', char: '🗣️', label: 'Lingue / Annuncio' },
    { id: 'pray', char: '🙏', label: 'Preghiera' },
    { id: 'hands', char: '🙌', label: 'Lode / Adorazione' },
    { id: 'heart', char: '❤️', label: 'Amore / Grazia' },
    { id: 'bible', char: '📖', label: 'Parola di Dio' },
    { id: 'oil', char: '🫗', label: 'Unzione' },
    { id: 'crown', char: '👑', label: 'Re dei re' },
    { id: 'lamb', char: '🐑', label: 'Agnello di Dio' },
    { id: 'lion', char: '🦁', label: 'Leone di Giuda' },
    { id: 'fish', char: '🐟', label: 'Ichthys' },
    { id: 'star', char: '⭐', label: 'Promessa' },
    { id: 'light', char: '✨', label: 'Gloria / Luce' },
    { id: 'candle', char: '🕯️', label: 'Testimonianza' },
    { id: 'anchor', char: '⚓', label: 'Speranza' },
    { id: 'shield', char: '🛡️', label: 'Scudo della fede' },
    { id: 'sword', char: '⚔️', label: 'Spada dello Spirito' },
    { id: 'bread', char: '🍞', label: 'Pane / Santa Cena' },
    { id: 'cup', char: '🍷', label: 'Calice / Patto' },
    { id: 'water', char: '🌊', label: 'Battesimo / Acqua' },
    { id: 'rainbow', char: '🌈', label: 'Alleanza' },
    { id: 'olive', char: '🌿', label: 'Pace / Benedizione' },
    { id: 'wheat', char: '🌾', label: 'Messe / Raccolto' },
    { id: 'trumpet', char: '🎺', label: 'Ritorno / Risveglio' },
    { id: 'music', char: '🎵', label: 'Cantico / Lode' },
    { id: 'steps', char: '👣', label: 'Cammino di fede' },
    { id: 'warning', char: '⚠️', label: 'Ravvedimento' },
    // 54 simboli evangelici aggiuntivi senza nome (personalizzabili con ✏️)
    { id: 'sym_cloud', char: '☁️', label: '' },
    { id: 'sym_sun', char: '☀️', label: '' },
    { id: 'sym_sunrise', char: '🌅', label: '' },
    { id: 'sym_suncloud', char: '🌤️', label: '' },
    { id: 'sym_rain', char: '🌧️', label: '' },
    { id: 'sym_droplet', char: '💧', label: '' },
    { id: 'sym_lightning', char: '⚡', label: '' },
    { id: 'sym_tree', char: '🌳', label: '' },
    { id: 'sym_seedling', char: '🌱', label: '' },
    { id: 'sym_palm', char: '🌴', label: '' },
    { id: 'sym_blossom', char: '🌼', label: '' },
    { id: 'sym_grapes', char: '🍇', label: '' },
    { id: 'sym_honey', char: '🍯', label: '' },
    { id: 'sym_salt', char: '🧂', label: '' },
    { id: 'sym_lamp', char: '🪔', label: '' },
    { id: 'sym_flashlight', char: '🔦', label: '' },
    { id: 'sym_scroll', char: '📜', label: '' },
    { id: 'sym_pen', char: '✍️', label: '' },
    { id: 'sym_key', char: '🔑', label: '' },
    { id: 'sym_door', char: '🚪', label: '' },
    { id: 'sym_lock', char: '🔒', label: '' },
    { id: 'sym_unlock', char: '🔓', label: '' },
    { id: 'sym_chain', char: '⛓️', label: '' },
    { id: 'sym_compass', char: '🧭', label: '' },
    { id: 'sym_map', char: '🗺️', label: '' },
    { id: 'sym_mountain', char: '⛰️', label: '' },
    { id: 'sym_rock', char: '🪨', label: '' },
    { id: 'sym_tent', char: '⛺', label: '' },
    { id: 'sym_church', char: '⛪', label: '' },
    { id: 'sym_house', char: '🏠', label: '' },
    { id: 'sym_family', char: '👨‍👩‍👧‍👦', label: '' },
    { id: 'sym_handshake', char: '🤝', label: '' },
    { id: 'sym_gift', char: '🎁', label: '' },
    { id: 'sym_gem', char: '💎', label: '' },
    { id: 'sym_trophy', char: '🏆', label: '' },
    { id: 'sym_medal', char: '🥇', label: '' },
    { id: 'sym_target', char: '🎯', label: '' },
    { id: 'sym_megaphone', char: '📣', label: '' },
    { id: 'sym_bell', char: '🔔', label: '' },
    { id: 'sym_harp', char: '🎶', label: '' },
    { id: 'sym_mic', char: '🎤', label: '' },
    { id: 'sym_ear', char: '👂', label: '' },
    { id: 'sym_eye', char: '👁️', label: '' },
    { id: 'sym_brain', char: '🧠', label: '' },
    { id: 'sym_hourglass', char: '⏳', label: '' },
    { id: 'sym_clock', char: '⏰', label: '' },
    { id: 'sym_calendar', char: '📅', label: '' },
    { id: 'sym_scale', char: '⚖️', label: '' },
    { id: 'sym_hammer', char: '🔨', label: '' },
    { id: 'sym_brick', char: '🧱', label: '' },
    { id: 'sym_boat', char: '⛵', label: '' },
    { id: 'sym_eagle', char: '🦅', label: '' },
    { id: 'sym_butterfly', char: '🦋', label: '' },
    { id: 'sym_sparkleheart', char: '💖', label: '' }
  ];
  const SYMBOL_BY_ID = new Map(RELIGIOUS_SYMBOLS.map((s) => [s.id, s]));

  let myNotes = AB27Storage.getJSON(AB27Storage.KEYS.MY_NOTES, {});
  let highlights = AB27Storage.getJSON(AB27Storage.KEYS.HIGHLIGHTS, {});
  let bookmarks = AB27Storage.getJSON(AB27Storage.KEYS.BOOKMARKS, []);
  let verseSymbols = AB27Storage.getJSON(AB27Storage.KEYS.VERSE_SYMBOLS, {});
  let symbolLabels = AB27Storage.getJSON(AB27Storage.KEYS.SYMBOL_LABELS, {});
  let symbolOrder = AB27Storage.getJSON(AB27Storage.KEYS.SYMBOL_ORDER, []);

  let commentaryCache = new Map(); // bookId -> entries[]
  let customCommentary = null;     // { name, entries }
  let bibDictEntries = null;       // default Enciclopedia biblica entries[]
  let customBibDict = null;        // { name, entries }
  let savedSelectionRange = null;
  let noteSaveTimer = null;
  let activeNoteKey = null;
  let notesScope = 'chapter'; // 'chapter' | 'all'
  let notesSearchQuery = '';
  let highlightsScope = 'all'; // 'all' | 'chapter'
  let highlightsSearchQuery = '';
  let symbolPickerTarget = null; // { book, chapter, verse }
  let symbolsFilterId = 'all';
  let symbolsSearchQuery = '';
  let symbolsAllExpanded = true;
  let deferredInstallPrompt = null;
  const MAX_NAV_HISTORY = 50;
  let navHistory = loadNavHistory();

  // --- HELPERS ---
  const isMobilePhone = () => window.innerWidth < 768;

  function noteKey(book, chapter, verse) {
    return `${book}|${chapter}|${verse}`;
  }

  function createNoteKey(book, chapter, verse) {
    const base = noteKey(book, chapter, verse);
    if (!myNotes[base]) return base;
    let candidate = '';
    do {
      candidate = `${base}#${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    } while (myNotes[candidate]);
    return candidate;
  }

  function highlightKey(version, book, chapter) {
    return `${version}|${book}|${chapter}`;
  }

  function parseBibleReference(rawInput, defaultBook = currentBook, defaultChapter = currentChapter) {
    const raw = String(rawInput || '').trim();
    if (!raw) return null;

    // Only verse number: e.g. "5"
    if (/^\d+$/.test(raw)) {
      const verse = parseInt(raw, 10);
      if (verse < 1) return null;
      return { book: defaultBook, chapter: Number(defaultChapter) || 1, verse };
    }

    // Chapter:verse in current book: e.g. "3:16" or "3,16"
    const cvMatch = raw.match(/^(\d+)\s*[:.,]\s*(\d+)$/);
    if (cvMatch) {
      const chapter = parseInt(cvMatch[1], 10);
      const verse = parseInt(cvMatch[2], 10);
      if (chapter < 1 || verse < 1) return null;
      return { book: defaultBook, chapter, verse };
    }

    // Full reference: e.g. "Giovanni 3:16", "Gv 3:16", "2 Samuele 24:1", "1Cor 13:4"
    const fullMatch = raw.match(/^(.+?)\s+(\d+)\s*[:.,]\s*(\d+)$/);
    if (!fullMatch) return null;
    const rawBook = fullMatch[1].trim().toLowerCase().replace(/\./g, '');
    const rawBookCompact = rawBook.replace(/\s+/g, '');
    const chapter = parseInt(fullMatch[2], 10);
    const verse = parseInt(fullMatch[3], 10);
    if (chapter < 1 || verse < 1) return null;

    let meta = bookByName.get(rawBook) || bookByName.get(rawBookCompact);
    if (!meta) {
      meta = books.find((b) => {
        const nm = b.name.toLowerCase();
        const ab = b.abbreviation.toLowerCase();
        const nmCompact = nm.replace(/\s+/g, '');
        const abCompact = ab.replace(/\s+/g, '');
        return nm.startsWith(rawBook) || nmCompact.startsWith(rawBookCompact) || abCompact === rawBookCompact;
      });
    }
    if (!meta) return null;
    return { book: meta.name, chapter, verse };
  }

  function moveSymbolToVerse(fromBook, fromChapter, fromVerse, symbolId) {
    const sym = SYMBOL_BY_ID.get(symbolId);
    if (!sym) return false;
    const currentRef = `${fromBook} ${fromChapter}:${fromVerse}`;
    const label = getSymbolLabel(sym) || 'Senza nome';
    const input = prompt(
      `Sposta ${sym.char} ${label} da ${currentRef} a un altro verso\n(es. "5", "3:16" oppure "Giovanni 3:16"):`,
      currentRef
    );
    if (input === null) return false;
    const dest = parseBibleReference(input, fromBook, fromChapter);
    if (!dest) {
      alert('Riferimento non valido. Usa formati come: "5", "3:16" oppure "Giovanni 3:16".');
      return false;
    }
    if (dest.book === fromBook && dest.chapter === Number(fromChapter) && dest.verse === Number(fromVerse)) {
      return false;
    }

    // Remove from source
    const fromKey = noteKey(fromBook, fromChapter, fromVerse);
    const fromArr = getSymbolsForVerse(fromBook, fromChapter, fromVerse).filter((id) => id !== symbolId);
    if (fromArr.length > 0) verseSymbols[fromKey] = fromArr;
    else delete verseSymbols[fromKey];

    // Add to destination (avoid duplicates)
    const toKey = noteKey(dest.book, dest.chapter, dest.verse);
    const toArr = getSymbolsForVerse(dest.book, dest.chapter, dest.verse);
    if (!toArr.includes(symbolId)) toArr.push(symbolId);
    verseSymbols[toKey] = toArr;

    AB27Storage.setJSON(AB27Storage.KEYS.VERSE_SYMBOLS, verseSymbols);
    updateSymbolsCountBadge();
    refreshVerseSymbolsInDOM(fromBook, fromChapter, fromVerse);
    refreshVerseSymbolsInDOM(dest.book, dest.chapter, dest.verse);
    AB27DriveSync.notifyLocalChange();
    return true;
  }

  function moveActiveNoteToVerse() {
    const editor = document.getElementById('my-note-editor');
    if (!editor) return;
    flushPendingNoteSave();

    const fromBook = editor.dataset.book || currentBook;
    const fromChapter = Number(editor.dataset.chapter) || currentChapter;
    const fromVerse = Number(editor.dataset.verse) || activeVerse;
    const oldKey = activeNoteKey || noteKey(fromBook, fromChapter, fromVerse);
    const existing = myNotes[oldKey];
    if (!hasNoteContent(existing)) {
      alert('Scrivi o seleziona prima una nota salvata da spostare.');
      return;
    }

    const currentRef = `${fromBook} ${fromChapter}:${fromVerse}`;
    const input = prompt(
      `Sposta questa nota da ${currentRef} a un altro verso\n(es. "5", "3:16" oppure "Giovanni 3:16"):`,
      currentRef
    );
    if (input === null) return;
    const dest = parseBibleReference(input, fromBook, fromChapter);
    if (!dest) {
      alert('Riferimento non valido. Usa formati come: "5", "3:16" oppure "Giovanni 3:16".');
      return;
    }
    if (dest.book === fromBook && dest.chapter === fromChapter && dest.verse === fromVerse) {
      return;
    }

    const newKey = createNoteKey(dest.book, dest.chapter, dest.verse);
    myNotes[newKey] = {
      ...existing,
      id: newKey,
      book: dest.book,
      chapter: dest.chapter,
      verse: dest.verse,
      updatedAt: new Date().toISOString()
    };
    delete myNotes[oldKey];

    AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, myNotes);
    AB27DriveSync.notifyLocalChange();
    updateVerseNoteBadge(fromBook, fromChapter, fromVerse);
    updateVerseNoteBadge(dest.book, dest.chapter, dest.verse);

    if (dest.book !== currentBook || dest.chapter !== currentChapter) {
      navigateTo(dest.book, dest.chapter, dest.verse);
    } else {
      setActiveVerse(dest.verse, false);
      document.getElementById(`verse-${dest.verse}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    loadNoteIntoEditor(dest.book, dest.chapter, dest.verse, newKey);
    renderNotesList();
    const statusEl = document.getElementById('note-save-status');
    if (statusEl) statusEl.textContent = `✓ Spostata a ${dest.book} ${dest.chapter}:${dest.verse}`;
  }

  function resolveBookMeta(bookNameOrCode) {
    if (typeof bookNameOrCode === 'number') {
      return bookByCode66.get(bookNameOrCode) || null;
    }
    if (typeof bookNameOrCode === 'string') {
      return bookByName.get(bookNameOrCode.toLowerCase()) || null;
    }
    return null;
  }

  function normalizeBibleRows(rawRows, fallbackVersionName = 'Importata') {
    if (!Array.isArray(rawRows)) return { versionName: fallbackVersionName, verses: [] };
    let detectedVersion = fallbackVersionName;
    const verses = [];

    for (const r of rawRows) {
      if (!r || typeof r !== 'object') continue;
      if (r.version && detectedVersion === fallbackVersionName) {
        detectedVersion = String(r.version).trim();
      }
      let bookName = r.book_name || r.bookName || '';
      let bookCode = Number(r.book);
      if (!bookName && Number.isInteger(bookCode)) {
        const meta = bookByCode66.get(bookCode);
        bookName = meta ? meta.name : `Libro ${bookCode}`;
      } else if (bookName && !Number.isInteger(bookCode)) {
        const meta = resolveBookMeta(bookName);
        if (meta) {
          bookCode = meta.code66;
          bookName = meta.name;
        }
      }
      const chapter = Number(r.chapter);
      const verse = Number(r.verse);
      const text = String(r.text || '').trim();
      if (!bookName || !chapter || !verse || !text) continue;

      verses.push({
        book: bookCode || 0,
        book_name: bookName,
        chapter,
        verse,
        text
      });
    }
    return { versionName: detectedVersion, verses };
  }

  // --- THEME & FONT ---
  function applyTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(AB27Storage.KEYS.THEME, theme);
    const icon = theme === 'dark' ? '☀️' : '🌙';
    const btn = document.getElementById('btn-theme');
    if (btn) btn.textContent = icon;
    const mBtn = document.getElementById('m-btn-theme');
    if (mBtn) mBtn.textContent = icon;
  }

  function applyFontSize(size) {
    currentFontSize = Math.min(1.8, Math.max(0.85, size));
    document.documentElement.style.setProperty('--reader-font-size', `${currentFontSize}rem`);
    localStorage.setItem(AB27Storage.KEYS.FONT_SIZE, String(currentFontSize));
  }

  // --- INITIALIZATION ---
  async function init() {
    document.title = `ABible27 v${APP_VERSION}`;
    applyTheme(currentTheme);
    applyFontSize(currentFontSize);
    bindUIEvents();
    AB27DriveSync.init(onCloudDataApplied);
    registerServiceWorker();

    try {
      // Load books.json
      const booksRes = await fetch('./data/books.json');
      books = await booksRes.json();
      books.forEach((b) => {
        bookByCode66.set(b.code66, b);
        bookById.set(b.id, b);
        bookByName.set(b.name.toLowerCase(), b);
        bookByName.set(b.abbreviation.toLowerCase(), b);
      });

      // Load custom commentary & biblical dictionary if any
      try {
        customCommentary = await AB27Storage.getCustomCommentary();
      } catch (_) {}
      updateCommentaryStatusUI();

      try {
        customBibDict = await AB27Storage.getCustomBibDict();
      } catch (_) {}
      updateBibDictStatusUI();

      // Load Bible versions from IndexedDB or seed built-in versions
      await loadAvailableVersions();

      // Render initial state
      populateBookSelector();
      populateChapterSelector();
      renderChapter(currentChapter);
      ensureInitialHistoryEntry();
      updateHistoryButtonsUI();
      renderBookmarks();
      updateHighlightsCountBadge();
      updateSymbolsCountBadge();
    } catch (err) {
      console.error('Errore inizializzazione ABible27:', err);
      setReaderLoading(`Errore di avvio: ${escapeHtml(err.message)}. Prova a ricaricare la pagina (Ctrl+F5).`);
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          reg.update().catch(() => {});
        }
      });
    }).catch(() => {});
  }

  async function loadAvailableVersions() {
    let storedNames = await AB27Storage.listBibleVersions();
    const missing = BUILT_IN_VERSIONS.filter((v) => !storedNames.includes(v.name));

    if (missing.length > 0) {
      setReaderLoading(`Caricamento versioni bibliche (${missing.map((m) => m.name).join(', ')})...`);
      for (const item of missing) {
        try {
          const res = await fetch(item.url);
          if (!res.ok) continue;
          const raw = await res.json();
          const { verses } = normalizeBibleRows(raw, item.name);
          await AB27Storage.saveBibleVersion(item.name, verses);
        } catch (err) {
          console.warn(`Errore caricamento ${item.name}:`, err);
        }
      }
      if (storedNames.includes('NR 1994') && storedNames.length === 1) {
        await AB27Storage.deleteBibleVersion('NR 1994');
      }
      storedNames = await AB27Storage.listBibleVersions();
    }

    availableVersions = storedNames;
    if (!currentVersion || !availableVersions.includes(currentVersion)) {
      currentVersion = availableVersions.includes('NR 2006') ? 'NR 2006' : availableVersions[0];
    }
    await switchVersion(currentVersion, false);
    renderVersionSelectors();
  }

  async function switchVersion(versionName, rerender = true) {
    const record = await AB27Storage.getBibleVersion(versionName);
    if (!record) return;
    currentVersion = versionName;
    currentVerses = record.verses || [];
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_VERSION, currentVersion);
    renderVersionSelectors();
    if (rerender) {
      populateBookSelector();
      populateChapterSelector();
      renderChapter(currentChapter);
    }
  }

  function renderVersionSelectors() {
    const ids = ['version-select', 'mobile-version-select'];
    ids.forEach((id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = '';
      availableVersions.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        if (v === currentVersion) opt.selected = true;
        sel.appendChild(opt);
      });
    });
    const tag = document.getElementById('version-tag');
    if (tag) tag.textContent = currentVersion;
  }

  function setReaderLoading(msg) {
    const reader = document.getElementById('reader');
    if (reader) reader.innerHTML = `<div class="empty-state">${msg}</div>`;
  }

  // --- NAVIGATION ---
  function populateBookSelector() {
    const sel = document.getElementById('book-select');
    if (!sel) return;
    const bookNamesInBible = [];
    const seen = new Set();
    for (const v of currentVerses) {
      if (!seen.has(v.book_name)) {
        seen.add(v.book_name);
        bookNamesInBible.push(v.book_name);
      }
    }
    sel.innerHTML = '';
    bookNamesInBible.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === currentBook) opt.selected = true;
      sel.appendChild(opt);
    });
    if (!seen.has(currentBook) && bookNamesInBible.length > 0) {
      currentBook = bookNamesInBible[0];
      sel.value = currentBook;
    }
  }

  function getChaptersForCurrentBook() {
    const set = new Set();
    for (const v of currentVerses) {
      if (v.book_name === currentBook) set.add(v.chapter);
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  function populateChapterSelector() {
    const sel = document.getElementById('chapter-select');
    if (!sel) return;
    const chapters = getChaptersForCurrentBook();
    sel.innerHTML = '';
    chapters.forEach((ch) => {
      const opt = document.createElement('option');
      opt.value = ch;
      opt.textContent = `Cap. ${ch}`;
      if (ch === currentChapter) opt.selected = true;
      sel.appendChild(opt);
    });
    if (!chapters.includes(currentChapter) && chapters.length > 0) {
      currentChapter = chapters[0];
      sel.value = currentChapter;
    }
  }

  // --- NAVIGATION HISTORY (LOCAL) ---
  function loadNavHistory() {
    const saved = AB27Storage.getJSON(AB27Storage.KEYS.NAV_HISTORY, null);
    if (saved && Array.isArray(saved.entries) && Number.isInteger(saved.index)) {
      const clampedIdx = Math.max(-1, Math.min(saved.entries.length - 1, saved.index));
      return { entries: saved.entries.slice(-MAX_NAV_HISTORY), index: Math.min(clampedIdx, saved.entries.slice(-MAX_NAV_HISTORY).length - 1) };
    }
    return { entries: [], index: -1 };
  }

  function saveNavHistory() {
    AB27Storage.setJSON(AB27Storage.KEYS.NAV_HISTORY, navHistory);
  }

  function ensureInitialHistoryEntry() {
    if (navHistory.entries.length === 0) {
      navHistory.entries = [{ book: currentBook, chapter: currentChapter, verse: activeVerse || 1 }];
      navHistory.index = 0;
      saveNavHistory();
    }
  }

  function pushNavHistory(bookName, chapter, verse = 1) {
    const ch = Number(chapter) || 1;
    const vs = Number(verse) || 1;
    const curr = navHistory.entries[navHistory.index];
    if (curr && curr.book === bookName && Number(curr.chapter) === ch) {
      curr.verse = vs;
      saveNavHistory();
      updateHistoryButtonsUI();
      return;
    }
    if (navHistory.index < navHistory.entries.length - 1) {
      navHistory.entries = navHistory.entries.slice(0, navHistory.index + 1);
    }
    navHistory.entries.push({ book: bookName, chapter: ch, verse: vs });
    if (navHistory.entries.length > MAX_NAV_HISTORY) {
      const overflow = navHistory.entries.length - MAX_NAV_HISTORY;
      navHistory.entries = navHistory.entries.slice(overflow);
    }
    navHistory.index = navHistory.entries.length - 1;
    saveNavHistory();
    updateHistoryButtonsUI();
  }

  function updateHistoryButtonsUI() {
    const backBtn = document.getElementById('btn-history-back');
    const fwdBtn = document.getElementById('btn-history-forward');
    if (backBtn) {
      const canBack = navHistory.index > 0;
      backBtn.disabled = !canBack;
      const target = canBack ? navHistory.entries[navHistory.index - 1] : null;
      backBtn.title = target
        ? `Indietro nella cronologia: ${target.book} ${target.chapter}`
        : 'Nessuna pagina precedente nella cronologia';
    }
    if (fwdBtn) {
      const canFwd = navHistory.index >= 0 && navHistory.index < navHistory.entries.length - 1;
      fwdBtn.disabled = !canFwd;
      const target = canFwd ? navHistory.entries[navHistory.index + 1] : null;
      fwdBtn.title = target
        ? `Avanti nella cronologia: ${target.book} ${target.chapter}`
        : 'Nessuna pagina successiva nella cronologia';
    }
  }

  function navigateHistoryBack() {
    if (navHistory.index <= 0) return;
    navHistory.index -= 1;
    const target = navHistory.entries[navHistory.index];
    saveNavHistory();
    updateHistoryButtonsUI();
    if (target) {
      navigateTo(target.book, target.chapter, target.verse || 1, { recordHistory: false });
    }
  }

  function navigateHistoryForward() {
    if (navHistory.index >= navHistory.entries.length - 1) return;
    navHistory.index += 1;
    const target = navHistory.entries[navHistory.index];
    saveNavHistory();
    updateHistoryButtonsUI();
    if (target) {
      navigateTo(target.book, target.chapter, target.verse || 1, { recordHistory: false });
    }
  }

  function navigateTo(bookName, chapter, verse = 1, { recordHistory = true } = {}) {
    currentBook = bookName;
    currentChapter = Number(chapter) || 1;
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_BOOK, currentBook);
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_CHAPTER, String(currentChapter));

    const bookSel = document.getElementById('book-select');
    if (bookSel) bookSel.value = currentBook;
    populateChapterSelector();
    renderChapter(currentChapter, verse);
    if (recordHistory) {
      pushNavHistory(currentBook, currentChapter, verse);
    } else {
      updateHistoryButtonsUI();
    }
  }

  function navigatePrevChapter() {
    const chapters = getChaptersForCurrentBook();
    const idx = chapters.indexOf(currentChapter);
    if (idx > 0) {
      navigateTo(currentBook, chapters[idx - 1], 1);
    } else {
      const bookSel = document.getElementById('book-select');
      if (bookSel && bookSel.selectedIndex > 0) {
        const prevBook = bookSel.options[bookSel.selectedIndex - 1].value;
        currentBook = prevBook;
        const prevChapters = getChaptersForCurrentBook();
        navigateTo(prevBook, prevChapters[prevChapters.length - 1] || 1, 1);
      }
    }
  }

  function navigateNextChapter() {
    const chapters = getChaptersForCurrentBook();
    const idx = chapters.indexOf(currentChapter);
    if (idx >= 0 && idx < chapters.length - 1) {
      navigateTo(currentBook, chapters[idx + 1], 1);
    } else {
      const bookSel = document.getElementById('book-select');
      if (bookSel && bookSel.selectedIndex < bookSel.options.length - 1) {
        const nextBook = bookSel.options[bookSel.selectedIndex + 1].value;
        navigateTo(nextBook, 1, 1);
      }
    }
  }

  // --- RENDER CHAPTER ---
  function renderChapter(chap, targetVerse = 1, { scroll = true } = {}) {
    currentChapter = Number(chap);
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_BOOK, currentBook);
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_CHAPTER, String(currentChapter));

    const reader = document.getElementById('reader');
    const prevScrollTop = reader ? reader.scrollTop : 0;
    reader.innerHTML = '';

    const titleEl = document.getElementById('current-title');
    if (titleEl) titleEl.textContent = `${currentBook} ${currentChapter}`;

    const verses = currentVerses.filter(
      (v) => v.book_name === currentBook && v.chapter === currentChapter
    );

    if (verses.length === 0) {
      reader.innerHTML = '<div class="empty-state">Nessun testo disponibile per questo capitolo.</div>';
      return;
    }

    const chapterHighlights = highlights[highlightKey(currentVersion, currentBook, currentChapter)] || {};

    verses.forEach((v) => {
      const vDiv = document.createElement('div');
      vDiv.className = 'verse';
      vDiv.id = `verse-${v.verse}`;
      vDiv.dataset.verse = String(v.verse);

      const verseNotes = getNotesForVerse(currentBook, currentChapter, v.verse);

      // Symbol at the start of the verse (visible only when verse has notes; 0px otherwise)
      const badge = document.createElement('button');
      badge.type = 'button';
      applyVerseNoteBadgeState(badge, verseNotes.length);
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        hideVerseQuickBar();
        setActiveVerse(v.verse, true);
        if (isMobilePhone()) {
          openMobileNotesDrawer();
        } else {
          document.getElementById('my-note-editor')?.focus();
        }
      });

      const numSpan = document.createElement('span');
      numSpan.className = 'verse-number';
      numSpan.textContent = String(v.verse);

      const xrefDot = document.createElement('button');
      xrefDot.type = 'button';
      xrefDot.className = 'verse-xref-dot';
      xrefDot.style.display = 'none';
      xrefDot.title = 'Apri riferimenti incrociati';
      xrefDot.addEventListener('click', (e) => {
        e.stopPropagation();
        hideVerseQuickBar();
        setActiveVerse(v.verse);
        openXrefTab();
      });

      const textSpan = document.createElement('span');
      textSpan.className = 'verse-text';
      textSpan.dataset.verse = String(v.verse);

      // Restore ABible26-style underlines if saved for this verse
      if (chapterHighlights[v.verse]) {
        textSpan.innerHTML = chapterHighlights[v.verse];
      } else {
        textSpan.textContent = v.text;
      }

      // Render religious symbols assigned to this verse
      const assignedIds = getSymbolsForVerse(currentBook, currentChapter, v.verse);
      const symWrap = renderVerseSymbolsWrap(currentBook, currentChapter, v.verse, assignedIds);
      if (symWrap) {
        textSpan.prepend(symWrap);
      }
      vDiv.classList.toggle('has-theme-symbol', assignedIds.length > 0);

      vDiv.appendChild(badge);
      vDiv.appendChild(numSpan);
      vDiv.appendChild(xrefDot);
      vDiv.appendChild(textSpan);

      vDiv.addEventListener('click', (e) => {
        // If user clicked an existing underline, allow removing it
        if (e.target.classList?.contains('highlighted')) {
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed) {
            if (confirm(`Rimuovere la sottolineatura da "${e.target.textContent}"?`)) {
              unwrapHighlightSpan(e.target);
            }
          }
          return;
        }
        setActiveVerse(v.verse);
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.toString().trim()) {
          showVerseQuickBar(v.verse, e.clientX, e.clientY);
        }
      });

      reader.appendChild(vDiv);
    });

    // Bottom chapter nav
    const bottomNav = document.createElement('div');
    bottomNav.className = 'bottom-nav';
    bottomNav.innerHTML = `
      <button type="button" class="btn-secondary" id="btn-prev-chap-bottom">◄ Capitolo Prec.</button>
      <button type="button" class="btn-secondary" id="btn-next-chap-bottom">Capitolo Succ. ►</button>
    `;
    reader.appendChild(bottomNav);
    document.getElementById('btn-prev-chap-bottom').onclick = () => {
      navigatePrevChapter();
      reader.scrollTop = 0;
    };
    document.getElementById('btn-next-chap-bottom').onclick = () => {
      navigateNextChapter();
      reader.scrollTop = 0;
    };

    setActiveVerse(targetVerse, false);
    if (scroll) {
      if (targetVerse > 1) {
        document.getElementById(`verse-${targetVerse}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        reader.scrollTop = 0;
      }
    } else {
      reader.scrollTop = prevScrollTop;
    }
    renderNotesList();
    applyXrefDotsForCurrentChapter();
  }

  function openXrefTab() {
    const panel = document.getElementById('study-panel');
    panel?.classList.remove('panel-collapsed');
    document.querySelectorAll('.study-tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.study-tab-pane').forEach((p) => p.classList.remove('active'));
    document.querySelector('.study-tab-btn[data-tab="xref"]')?.classList.add('active');
    document.getElementById('tab-xref')?.classList.add('active');
    if (isMobilePhone()) {
      openMobileNotesDrawer();
    }
    updateXrefForVerse(currentBook, currentChapter, activeVerse);
  }

  async function ensureXrefLoaded(bookId) {
    if (!bookId) return {};
    if (xrefCache.has(bookId)) return xrefCache.get(bookId);
    try {
      const res = await fetch(`./data/xref/xr_${bookId}.json`);
      if (res.ok) {
        const data = await res.json();
        xrefCache.set(bookId, data || {});
        return data || {};
      }
    } catch (_) {}
    xrefCache.set(bookId, {});
    return {};
  }

  async function applyXrefDotsForCurrentChapter() {
    const meta = resolveBookMeta(currentBook);
    if (!meta) return;
    const bookAtStart = currentBook;
    const chapterAtStart = currentChapter;
    const xrefData = await ensureXrefLoaded(meta.id);
    if (currentBook !== bookAtStart || currentChapter !== chapterAtStart) return;
    document.querySelectorAll('#reader .verse').forEach((vDiv) => {
      const vNum = vDiv.dataset.verse;
      const dot = vDiv.querySelector('.verse-xref-dot');
      if (!dot) return;
      const groups = xrefData[`${chapterAtStart}:${vNum}`];
      if (Array.isArray(groups) && groups.length > 0) {
        const count = groups.reduce((sum, g) => sum + (Array.isArray(g) ? g.length : 0), 0);
        dot.style.display = 'inline-block';
        dot.title = `${count} riferiment${count === 1 ? 'o' : 'i'} incrociat${count === 1 ? 'o' : 'i'} — clicca per aprire`;
      } else {
        dot.style.display = 'none';
      }
    });
  }

  function formatXrefTuple(t) {
    if (!Array.isArray(t) || t.length < 3) return null;
    const meta1 = bookById.get(t[0]);
    if (!meta1) return null;
    const c1 = t[1];
    const v1 = t[2];
    if (t.length >= 6) {
      const c2 = t[4];
      const v2 = t[5];
      if (t[0] === t[3]) {
        if (c1 === c2) {
          return { book: meta1.name, chapter: c1, verse: v1, label: `${meta1.name} ${c1}:${v1}-${v2}` };
        }
        return { book: meta1.name, chapter: c1, verse: v1, label: `${meta1.name} ${c1}:${v1} – ${c2}:${v2}` };
      }
      const meta2 = bookById.get(t[3]);
      return {
        book: meta1.name,
        chapter: c1,
        verse: v1,
        label: meta2 ? `${meta1.name} ${c1}:${v1} – ${meta2.name} ${c2}:${v2}` : `${meta1.name} ${c1}:${v1}`
      };
    }
    return { book: meta1.name, chapter: c1, verse: v1, label: `${meta1.name} ${c1}:${v1}` };
  }

  async function updateXrefForVerse(bookName, chapter, verse) {
    const refEl = document.getElementById('xref-ref');
    const sumEl = document.getElementById('xref-summary');
    const bodyEl = document.getElementById('xref-body');
    if (!refEl || !bodyEl) return;

    refEl.textContent = `${bookName} ${chapter}:${verse}`;
    const meta = resolveBookMeta(bookName);
    if (!meta) {
      if (sumEl) sumEl.textContent = '';
      bodyEl.innerHTML = '<div class="empty-state">Libro non trovato.</div>';
      return;
    }

    const xrefData = await ensureXrefLoaded(meta.id);
    if (currentBook !== bookName || Number(currentChapter) !== Number(chapter) || Number(activeVerse) !== Number(verse)) {
      return;
    }

    const groups = xrefData[`${chapter}:${verse}`];
    if (!Array.isArray(groups) || groups.length === 0) {
      if (sumEl) sumEl.textContent = 'Nessun riferimento incrociato';
      bodyEl.innerHTML = '<div class="empty-state">Nessun riferimento incrociato disponibile per questo versetto.</div>';
      return;
    }

    const totalRefs = groups.reduce((sum, g) => sum + (Array.isArray(g) ? g.length : 0), 0);
    if (sumEl) {
      sumEl.textContent = `${totalRefs} riferiment${totalRefs === 1 ? 'o' : 'i'} in ${groups.length} grupp${groups.length === 1 ? 'o' : 'i'}`;
    }

    bodyEl.innerHTML = '';
    const multiGroup = groups.length > 1;
    groups.forEach((group, gIdx) => {
      if (!Array.isArray(group) || group.length === 0) return;
      const card = document.createElement('details');
      card.className = 'xref-group-card';
      if (!multiGroup || gIdx === 0) {
        card.open = true;
      }
      const groupTitle = multiGroup
        ? `Gruppo ${gIdx + 1} · ${gIdx + 1}ª parte`
        : 'Riferimenti';
      card.innerHTML = `
        <summary>
          <span style="display:inline-flex;align-items:center;"><span class="xref-group-chevron">▸</span><span>${groupTitle}</span></span>
          <span style="font-size:0.73rem;color:var(--text-muted);font-weight:600;">${group.length} ${group.length === 1 ? 'verso' : 'versi'}</span>
        </summary>
        <div class="xref-group-list"></div>
      `;
      const list = card.querySelector('.xref-group-list');

      group.forEach((tuple) => {
        const info = formatXrefTuple(tuple);
        if (!info) return;
        const vObj = currentVerses.find((v) => v.book_name === info.book && v.chapter === info.chapter && v.verse === info.verse);
        const snippet = vObj ? vObj.text.slice(0, 125) + (vObj.text.length > 125 ? '…' : '') : '';
        const item = document.createElement('div');
        item.className = 'xref-item';
        item.innerHTML = `
          <div class="xref-item-ref">🔗 ${escapeHtml(info.label)}</div>
          ${snippet ? `<div class="xref-item-preview">${escapeHtml(snippet)}</div>` : ''}
        `;
        item.addEventListener('click', () => {
          navigateTo(info.book, info.chapter, info.verse);
          if (isMobilePhone()) {
            closeMobileDrawers();
          }
        });
        list.appendChild(item);
      });

      bodyEl.appendChild(card);
    });
  }

  function setActiveVerse(verseNum, forceHook = false) {
    activeVerse = Number(verseNum) || 1;
    document.querySelectorAll('.verse.active-verse').forEach((el) => el.classList.remove('active-verse'));
    const activeEl = document.getElementById(`verse-${activeVerse}`);
    if (activeEl) activeEl.classList.add('active-verse');

    if (autoHookNotes || forceHook) {
      loadNoteIntoEditor(currentBook, currentChapter, activeVerse);
    }

    updateCommentaryForVerse(currentBook, currentChapter, activeVerse);
    updateXrefForVerse(currentBook, currentChapter, activeVerse);
    showVerseQuickBar(activeVerse);
  }

  // --- UNDERLINING (STESSE CARATTERISTICHE DI ABIBLE26) ---
  function applyHighlightToSelection() {
    const selection = window.getSelection();
    const range = savedSelectionRange || (selection.rangeCount > 0 ? selection.getRangeAt(0) : null);
    if (!range || range.collapsed) {
      alert('Seleziona prima una parola o frase da sottolineare.');
      return;
    }

    const common = range.commonAncestorContainer;
    const verseTextEl = (common.nodeType === 1 ? common : common.parentElement)?.closest('.verse-text');
    if (!verseTextEl) {
      alert('Seleziona del testo all\'interno di un singolo versetto.');
      return;
    }

    const span = document.createElement('span');
    span.className = 'highlighted';
    try {
      range.surroundContents(span);
    } catch {
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    }

    selection.removeAllRanges();
    savedSelectionRange = null;
    hideSelectionActions();
    saveVerseHighlight(verseTextEl);
  }

  function unwrapHighlightSpan(span) {
    const verseTextEl = span.closest('.verse-text');
    const textNode = document.createTextNode(span.textContent);
    span.parentNode.replaceChild(textNode, span);
    if (verseTextEl) {
      verseTextEl.normalize();
      saveVerseHighlight(verseTextEl);
    }
  }

  function saveVerseHighlight(verseTextEl) {
    const vNum = Number(verseTextEl.dataset.verse);
    const key = highlightKey(currentVersion, currentBook, currentChapter);
    if (!highlights[key]) highlights[key] = {};

    const clone = verseTextEl.cloneNode(true);
    clone.querySelectorAll('.verse-symbols-wrap').forEach((el) => el.remove());

    if (clone.querySelector('.highlighted')) {
      highlights[key][vNum] = clone.innerHTML;
    } else {
      delete highlights[key][vNum];
      if (Object.keys(highlights[key]).length === 0) delete highlights[key];
    }
    AB27Storage.setJSON(AB27Storage.KEYS.HIGHLIGHTS, highlights);
    updateHighlightsCountBadge();
    AB27DriveSync.notifyLocalChange();
  }

  async function shareBibleText(text, book, chapter, verse, version = currentVersion) {
    const clean = String(text || '').trim();
    if (!clean) {
      alert('Seleziona prima del testo da condividere.');
      return;
    }
    const ref = `${book} ${chapter}:${verse} (${version})`;
    const sharePayload = `«${clean}»\n— ${ref}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: ref, text: sharePayload });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(sharePayload);
      alert('Testo copiato negli appunti, pronto per essere condiviso!');
    } catch {
      prompt('Copia questo testo per condividerlo:', sharePayload);
    }
  }

  // --- HIGHLIGHTS INDEX POPUP ---
  function getAllHighlightEntries() {
    const list = [];
    Object.entries(highlights || {}).forEach(([key, verseMap]) => {
      if (!verseMap || typeof verseMap !== 'object') return;
      const parts = key.split('|');
      if (parts.length < 3) return;
      const version = parts[0];
      const book = parts[1];
      const chapter = Number(parts[2]) || 1;

      Object.entries(verseMap).forEach(([verseStr, rawHtml]) => {
        const verse = Number(verseStr) || 1;
        const temp = document.createElement('div');
        temp.innerHTML = String(rawHtml || '');
        const spans = Array.from(temp.querySelectorAll('.highlighted'));
        if (spans.length === 0) return;

        const highlightedTexts = spans.map((s) => s.textContent.trim()).filter(Boolean);
        if (highlightedTexts.length === 0) return;

        list.push({
          key,
          version,
          book,
          chapter,
          verse,
          rawHtml: String(rawHtml || ''),
          highlightedTexts,
          plainText: temp.textContent.trim()
        });
      });
    });

    list.sort((a, b) => {
      const ma = resolveBookMeta(a.book)?.code66 || 999;
      const mb = resolveBookMeta(b.book)?.code66 || 999;
      if (ma !== mb) return ma - mb;
      if (a.chapter !== b.chapter) return a.chapter - b.chapter;
      if (a.verse !== b.verse) return a.verse - b.verse;
      return a.version.localeCompare(b.version);
    });
    return list;
  }

  function updateHighlightsCountBadge() {
    const el = document.getElementById('highlights-count-badge');
    if (el) el.textContent = String(getAllHighlightEntries().length);
  }

  function openHighlightsModal() {
    renderHighlightsIndex();
    document.getElementById('highlights-modal')?.classList.add('open');
  }

  function renderHighlightsIndex() {
    const listEl = document.getElementById('highlights-index-list');
    if (!listEl) return;

    const q = highlightsSearchQuery.trim().toLowerCase();
    const entries = getAllHighlightEntries().filter((item) => {
      if (highlightsScope === 'chapter') {
        if (item.book !== currentBook || item.chapter !== currentChapter) return false;
      }
      if (q) {
        const ref = `${item.book} ${item.chapter}:${item.verse}`.toLowerCase();
        return ref.includes(q) ||
          item.version.toLowerCase().includes(q) ||
          item.plainText.toLowerCase().includes(q);
      }
      return true;
    });

    if (entries.length === 0) {
      listEl.innerHTML = `<div class="empty-note-list">${
        highlightsScope === 'chapter'
          ? 'Nessuna sottolineatura in questo capitolo.'
          : 'Nessuna sottolineatura salvata.'
      }</div>`;
      return;
    }

    listEl.innerHTML = '';
    entries.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'highlight-index-card';

      const temp = document.createElement('div');
      temp.innerHTML = item.rawHtml;
      temp.querySelectorAll('.highlighted').forEach((span) => {
        const mark = document.createElement('mark');
        mark.textContent = span.textContent;
        span.replaceWith(mark);
      });

      card.innerHTML = `
        <div class="highlight-index-head">
          <span>🎨 ${escapeHtml(item.book)} ${item.chapter}:${item.verse} <span style="color:var(--text-muted);font-weight:400;">(${escapeHtml(item.version)})</span></span>
          <div style="display:flex;gap:0.15rem;flex-shrink:0;">
            <button type="button" class="btn-icon-sm btn-share-hl-entry" title="Condividi sottolineatura">📤</button>
            <button type="button" class="btn-icon-sm btn-remove-hl-entry" title="Rimuovi sottolineature da questo verso">✕</button>
          </div>
        </div>
        <div class="highlight-index-snippet">${temp.innerHTML}</div>
      `;

      card.querySelector('.btn-share-hl-entry').addEventListener('click', (e) => {
        e.stopPropagation();
        const snippetToShare = item.highlightedTexts.join(' … ');
        shareBibleText(snippetToShare, item.book, item.chapter, item.verse, item.version);
      });

      card.querySelector('.btn-remove-hl-entry').addEventListener('click', (e) => {
        e.stopPropagation();
        if (!confirm(`Rimuovere le sottolineature da ${item.book} ${item.chapter}:${item.verse} (${item.version})?`)) return;
        if (highlights[item.key]) {
          delete highlights[item.key][item.verse];
          if (Object.keys(highlights[item.key]).length === 0) delete highlights[item.key];
        }
        AB27Storage.setJSON(AB27Storage.KEYS.HIGHLIGHTS, highlights);
        updateHighlightsCountBadge();
        AB27DriveSync.notifyLocalChange();
        if (item.version === currentVersion && item.book === currentBook && item.chapter === currentChapter) {
          renderChapter(currentChapter, activeVerse, { scroll: false });
        }
        renderHighlightsIndex();
      });

      card.addEventListener('click', async () => {
        document.getElementById('highlights-modal')?.classList.remove('open');
        if (isMobilePhone()) closeSidebar();
        if (item.version !== currentVersion && availableVersions.includes(item.version)) {
          await switchVersion(item.version, false);
        }
        navigateTo(item.book, item.chapter, item.verse);
      });

      listEl.appendChild(card);
    });
  }

  // --- RELIGIOUS SYMBOLS (30 SIMBOLI + RAGGRUPPAMENTO IN POPUP) ---
  function getSymbolLabel(sym) {
    if (!sym) return '';
    const custom = symbolLabels?.[sym.id];
    return (typeof custom === 'string' && custom.trim()) ? custom.trim() : sym.label;
  }

  function promptRenameSymbol(sym) {
    if (!sym) return false;
    const currentLabel = getSymbolLabel(sym);
    const hint = sym.label
      ? `lascia vuoto per ripristinare "${sym.label}"`
      : 'lascia vuoto per lasciare senza nome';
    const input = prompt(
      `Modifica nome per ${sym.char} (${hint}):`,
      currentLabel
    );
    if (input === null) return false;
    const next = input.trim();
    if (!next || next === sym.label) {
      delete symbolLabels[sym.id];
    } else {
      symbolLabels[sym.id] = next;
    }
    AB27Storage.setJSON(AB27Storage.KEYS.SYMBOL_LABELS, symbolLabels);
    AB27DriveSync.notifyLocalChange();
    renderChapter(currentChapter, activeVerse, { scroll: false });
    return true;
  }

  function getSymbolsForVerse(book, chapter, verse) {
    const key = noteKey(book, chapter, verse);
    const arr = verseSymbols[key];
    return Array.isArray(arr) ? arr.filter((id) => SYMBOL_BY_ID.has(id)) : [];
  }

  function renderVerseSymbolsWrap(book, chapter, verse, symbolIds) {
    if (!symbolIds || symbolIds.length === 0) return null;
    const wrap = document.createElement('span');
    wrap.className = 'verse-symbols-wrap';
    symbolIds.forEach((id) => {
      const sym = SYMBOL_BY_ID.get(id);
      if (!sym) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'verse-symbol-badge';
      const symLabel = getSymbolLabel(sym);
      btn.textContent = sym.char;
      btn.title = symLabel
        ? `${symLabel} — clicca per gestire simboli`
        : `${sym.char} — clicca per nominare o gestire`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setActiveVerse(verse);
        openSymbolPicker(book, chapter, verse);
      });
      wrap.appendChild(btn);
    });
    return wrap;
  }

  function refreshVerseSymbolsInDOM(book, chapter, verse) {
    if (book !== currentBook || Number(chapter) !== currentChapter) return;
    const vDiv = document.getElementById(`verse-${verse}`);
    const textSpan = vDiv?.querySelector('.verse-text');
    if (!textSpan) return;
    textSpan.querySelectorAll('.verse-symbols-wrap').forEach((el) => el.remove());
    const ids = getSymbolsForVerse(book, chapter, verse);
    const wrap = renderVerseSymbolsWrap(book, chapter, verse, ids);
    if (wrap) textSpan.prepend(wrap);
    vDiv.classList.toggle('has-theme-symbol', ids.length > 0);
  }

  function toggleSymbolOnVerse(book, chapter, verse, symbolId) {
    const key = noteKey(book, chapter, verse);
    const current = getSymbolsForVerse(book, chapter, verse);
    const idx = current.indexOf(symbolId);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(symbolId);
    }
    if (current.length > 0) {
      verseSymbols[key] = current;
    } else {
      delete verseSymbols[key];
    }
    AB27Storage.setJSON(AB27Storage.KEYS.VERSE_SYMBOLS, verseSymbols);
    updateSymbolsCountBadge();
    refreshVerseSymbolsInDOM(book, chapter, verse);
    AB27DriveSync.notifyLocalChange();
  }

  function countAllSymbolAssignments() {
    let total = 0;
    Object.values(verseSymbols || {}).forEach((arr) => {
      if (Array.isArray(arr)) total += arr.filter((id) => SYMBOL_BY_ID.has(id)).length;
    });
    return total;
  }

  function updateSymbolsCountBadge() {
    const el = document.getElementById('symbols-count-badge');
    if (el) el.textContent = String(countAllSymbolAssignments());
  }

  function openSymbolPicker(book = currentBook, chapter = currentChapter, verse = activeVerse) {
    symbolPickerTarget = { book, chapter: Number(chapter), verse: Number(verse) };
    const refEl = document.getElementById('symbol-picker-ref');
    if (refEl) refEl.textContent = `${symbolPickerTarget.book} ${symbolPickerTarget.chapter}:${symbolPickerTarget.verse}`;
    renderSymbolPickerGrid();
    document.getElementById('symbol-picker-modal')?.classList.add('open');
  }

  function getOrderedSymbols() {
    const order = Array.isArray(symbolOrder) ? symbolOrder : [];
    const seen = new Set();
    const out = [];
    order.forEach((id) => {
      const sym = SYMBOL_BY_ID.get(id);
      if (sym && !seen.has(id)) {
        seen.add(id);
        out.push(sym);
      }
    });
    RELIGIOUS_SYMBOLS.forEach((sym) => {
      if (!seen.has(sym.id)) out.push(sym);
    });
    return out;
  }

  function moveSymbolOrder(draggedId, targetId) {
    if (!draggedId || !targetId || draggedId === targetId) return;
    const ids = getOrderedSymbols().map((s) => s.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedId);
    symbolOrder = ids;
    AB27Storage.setJSON(AB27Storage.KEYS.SYMBOL_ORDER, symbolOrder);
    AB27DriveSync.notifyLocalChange();
  }

  let symbolDragCleanup = null;
  function renderSymbolPickerGrid() {
    const grid = document.getElementById('symbol-picker-grid');
    const clearBtn = document.getElementById('btn-clear-verse-symbols');
    if (!grid || !symbolPickerTarget) return;
    if (symbolDragCleanup) {
      symbolDragCleanup();
      symbolDragCleanup = null;
    }

    const assigned = new Set(getSymbolsForVerse(symbolPickerTarget.book, symbolPickerTarget.chapter, symbolPickerTarget.verse));
    if (clearBtn) {
      clearBtn.style.display = assigned.size > 0 ? 'inline-flex' : 'none';
      clearBtn.textContent = assigned.size > 1 ? `🗑️ Rimuovi tutti (${assigned.size})` : '🗑️ Rimuovi';
    }

    let draggingId = null;
    let dragOverId = null;
    let suppressNextClick = false;
    let holdTimer = null;
    let startX = 0;
    let startY = 0;
    let activePointerId = null;
    let pendingId = null;
    let activeSourceBtn = null;

    const clearHighlights = () => {
      grid.querySelectorAll('.symbol-chip.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
      grid.querySelectorAll('.symbol-chip.drag-over').forEach((el) => el.classList.remove('drag-over'));
    };

    const startDragging = (symId, btn, isTouch = false) => {
      draggingId = symId;
      btn.classList.add('is-dragging');
      grid.style.touchAction = 'none';
      if (isTouch && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(20); } catch (_) {}
      }
    };

    const updateDragTarget = (clientX, clientY) => {
      // .is-dragging has pointer-events:none so elementFromPoint hits the target chip underneath
      const hit = document.elementFromPoint(clientX, clientY)?.closest?.('.symbol-chip');
      const nextTargetId = hit && grid.contains(hit) ? hit.dataset.symId : null;
      if (nextTargetId && nextTargetId !== draggingId && nextTargetId !== dragOverId) {
        grid.querySelectorAll('.symbol-chip.drag-over').forEach((el) => el.classList.remove('drag-over'));
        dragOverId = nextTargetId;
        hit.classList.add('drag-over');
      }
    };

    const finishDrag = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      grid.style.touchAction = '';
      if (draggingId) {
        const droppedFrom = draggingId;
        const droppedOn = dragOverId;
        draggingId = null;
        dragOverId = null;
        clearHighlights();
        suppressNextClick = true;
        setTimeout(() => { suppressNextClick = false; }, 160);
        if (droppedOn && droppedOn !== droppedFrom) {
          moveSymbolOrder(droppedFrom, droppedOn);
          renderSymbolPickerGrid();
        }
      }
      pendingId = null;
      activeSourceBtn = null;
      activePointerId = null;
    };

    // Mouse drag (Windows / Mac / Desktop ChromeOS)
    const onPointerMove = (e) => {
      if (e.pointerType !== 'mouse' || activePointerId !== e.pointerId) return;
      if (!draggingId && pendingId && activeSourceBtn) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4) {
          startDragging(pendingId, activeSourceBtn, false);
        }
      }
      if (!draggingId) return;
      e.preventDefault();
      updateDragTarget(e.clientX, e.clientY);
    };

    const onPointerEnd = (e) => {
      if (e.pointerType !== 'mouse' || activePointerId !== e.pointerId) return;
      finishDrag();
    };

    // Native touch drag (Android / iOS) — passive:false cancels page scroll once drag activates
    const onTouchMove = (e) => {
      const touch = e.touches[0];
      if (!touch) return;
      if (!draggingId) {
        if (pendingId && Math.hypot(touch.clientX - startX, touch.clientY - startY) > 12) {
          // User wants to scroll the grid vertically
          if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
          }
          pendingId = null;
          activeSourceBtn = null;
        }
        return;
      }
      e.preventDefault();
      updateDragTarget(touch.clientX, touch.clientY);
    };

    const onTouchEnd = () => {
      if (pendingId || draggingId) {
        finishDrag();
      }
    };

    document.addEventListener('pointermove', onPointerMove, { passive: false });
    document.addEventListener('pointerup', onPointerEnd);
    document.addEventListener('pointercancel', onPointerEnd);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('touchcancel', onTouchEnd);
    symbolDragCleanup = () => {
      if (holdTimer) clearTimeout(holdTimer);
      grid.style.touchAction = '';
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerEnd);
      document.removeEventListener('pointercancel', onPointerEnd);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
    };

    grid.innerHTML = '';
    getOrderedSymbols().forEach((sym) => {
      const label = getSymbolLabel(sym);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.draggable = false;
      btn.dataset.symId = sym.id;
      btn.className = `symbol-chip${assigned.has(sym.id) ? ' selected' : ''}`;
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      btn.innerHTML = label
        ? `<span class="sym-glyph">${sym.char}</span><span>${escapeHtml(label)}</span>`
        : `<span class="sym-glyph">${sym.char}</span><span style="color:var(--text-muted);font-size:0.66rem;font-style:italic;">+ nome</span>`;

      const editBtn = document.createElement('span');
      editBtn.className = 'symbol-edit-btn';
      editBtn.role = 'button';
      editBtn.tabIndex = 0;
      editBtn.textContent = '✏️';
      editBtn.title = label ? `Rinomina "${label}"` : `Assegna un nome a ${sym.char}`;
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (promptRenameSymbol(sym)) {
          renderSymbolPickerGrid();
          if (document.getElementById('symbols-index-modal')?.classList.contains('open')) {
            renderSymbolsGroupedIndex();
          }
        }
      });
      btn.appendChild(editBtn);

      btn.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.symbol-edit-btn')) return;
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        activePointerId = e.pointerId;
        pendingId = sym.id;
        activeSourceBtn = btn;
        startX = e.clientX;
        startY = e.clientY;
      });

      btn.addEventListener('touchstart', (e) => {
        if (e.target.closest('.symbol-edit-btn')) return;
        const touch = e.touches[0];
        if (!touch) return;
        pendingId = sym.id;
        activeSourceBtn = btn;
        startX = touch.clientX;
        startY = touch.clientY;
        if (holdTimer) clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          holdTimer = null;
          if (pendingId === sym.id) startDragging(sym.id, btn, true);
        }, 150);
      }, { passive: true });

      btn.addEventListener('click', () => {
        if (suppressNextClick) return;
        toggleSymbolOnVerse(symbolPickerTarget.book, symbolPickerTarget.chapter, symbolPickerTarget.verse, sym.id);
        renderSymbolPickerGrid();
      });
      grid.appendChild(btn);
    });
  }

  function clearSymbolsOnVerse(book, chapter, verse) {
    const key = noteKey(book, chapter, verse);
    if (!verseSymbols[key]) return;
    delete verseSymbols[key];
    AB27Storage.setJSON(AB27Storage.KEYS.VERSE_SYMBOLS, verseSymbols);
    updateSymbolsCountBadge();
    refreshVerseSymbolsInDOM(book, chapter, verse);
    AB27DriveSync.notifyLocalChange();
  }

  function openSymbolsIndexModal() {
    renderSymbolsGroupedIndex();
    document.getElementById('symbols-index-modal')?.classList.add('open');
  }

  function renderSymbolsGroupedIndex() {
    const filterSel = document.getElementById('symbols-filter-select');
    const listEl = document.getElementById('symbols-index-list');
    if (!filterSel || !listEl) return;

    const groups = new Map();
    Object.entries(verseSymbols || {}).forEach(([key, ids]) => {
      if (!Array.isArray(ids) || ids.length === 0) return;
      const parts = key.split('|');
      if (parts.length < 3) return;
      const book = parts[0];
      const chapter = Number(parts[1]) || 1;
      const verse = Number(parts[2]) || 1;
      ids.forEach((id) => {
        if (!SYMBOL_BY_ID.has(id)) return;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push({ book, chapter, verse });
      });
    });

    groups.forEach((arr) => {
      arr.sort((a, b) => {
        const ma = resolveBookMeta(a.book)?.code66 || 999;
        const mb = resolveBookMeta(b.book)?.code66 || 999;
        if (ma !== mb) return ma - mb;
        if (a.chapter !== b.chapter) return a.chapter - b.chapter;
        return a.verse - b.verse;
      });
    });

    const totalAssignments = countAllSymbolAssignments();
    const sortedActiveSymbols = RELIGIOUS_SYMBOLS
      .filter((sym) => (groups.get(sym.id)?.length || 0) > 0)
      .sort((a, b) => {
        const la = (getSymbolLabel(a) || 'Senza nome').toLowerCase();
        const lb = (getSymbolLabel(b) || 'Senza nome').toLowerCase();
        return la.localeCompare(lb, 'it');
      });

    if (symbolsFilterId !== 'all' && !groups.has(symbolsFilterId)) {
      symbolsFilterId = 'all';
    }

    filterSel.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = `Tutti (${totalAssignments})`;
    allOpt.selected = symbolsFilterId === 'all';
    filterSel.appendChild(allOpt);

    sortedActiveSymbols.forEach((sym) => {
      const items = groups.get(sym.id);
      const opt = document.createElement('option');
      opt.value = sym.id;
      const optLabel = getSymbolLabel(sym) || 'Senza nome';
      opt.textContent = `${sym.char} ${optLabel} (${items.length})`;
      opt.selected = symbolsFilterId === sym.id;
      filterSel.appendChild(opt);
    });

    if (totalAssignments === 0) {
      listEl.innerHTML = '<div class="empty-note-list">Nessun tema assegnato. Tocca un versetto e premi ✝️ per inserire un simbolo.</div>';
      return;
    }

    const q = symbolsSearchQuery.trim().toLowerCase();
    listEl.innerHTML = '';
    let renderedCount = 0;

    sortedActiveSymbols.forEach((sym) => {
      if (symbolsFilterId !== 'all' && symbolsFilterId !== sym.id) return;
      const rawItems = groups.get(sym.id) || [];
      const label = getSymbolLabel(sym) || 'Senza nome';
      const themeMatchesQuery = !q || label.toLowerCase().includes(q);

      const enrichedItems = rawItems
        .map((ref) => {
          const verseObj = currentVerses.find((v) => v.book_name === ref.book && v.chapter === ref.chapter && v.verse === ref.verse);
          const text = verseObj ? verseObj.text : '';
          return { ref, text };
        })
        .filter(({ ref, text }) => {
          if (themeMatchesQuery) return true;
          const refStr = `${ref.book} ${ref.chapter}:${ref.verse}`.toLowerCase();
          return refStr.includes(q) || text.toLowerCase().includes(q);
        });

      if (enrichedItems.length === 0) return;
      renderedCount += 1;

      const card = document.createElement('details');
      card.className = 'symbol-group-card';
      if (symbolsFilterId !== 'all' || q || symbolsAllExpanded) {
        card.open = true;
      }

      const summary = document.createElement('summary');
      summary.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:0.3rem;min-width:0;">
          <span class="symbol-group-chevron">▸</span>
          <span>${sym.char} ${escapeHtml(label)}</span>
          <button type="button" class="btn-icon-sm btn-rename-sym-theme" title="Rinomina tema">✏️</button>
        </span>
        <span style="font-size:0.75rem;color:var(--text-muted);flex-shrink:0;">${enrichedItems.length} ${enrichedItems.length === 1 ? 'verso' : 'versi'}</span>
      `;
      summary.querySelector('.btn-rename-sym-theme')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (promptRenameSymbol(sym)) {
          renderSymbolsGroupedIndex();
        }
      });

      const itemsContainer = document.createElement('div');
      itemsContainer.className = 'symbol-group-items';

      enrichedItems.forEach(({ ref, text }) => {
        const row = document.createElement('div');
        row.className = 'symbol-verse-row';
        const snippet = text ? text.slice(0, 140) + (text.length > 140 ? '…' : '') : '';
        row.innerHTML = `
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.82rem;font-weight:700;color:var(--accent);">${escapeHtml(ref.book)} ${ref.chapter}:${ref.verse}</div>
            ${snippet ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.15rem;line-height:1.4;">${escapeHtml(snippet)}</div>` : ''}
          </div>
          <div style="display:flex;gap:0.15rem;flex-shrink:0;">
            <button type="button" class="btn-icon-sm btn-move-sym-ref" title="Sposta questo simbolo su un altro verso">✏️</button>
            <button type="button" class="btn-icon-sm btn-remove-sym-ref" title="Rimuovi simbolo da questo verso">✕</button>
          </div>
        `;
        row.querySelector('.btn-move-sym-ref').addEventListener('click', (e) => {
          e.stopPropagation();
          if (moveSymbolToVerse(ref.book, ref.chapter, ref.verse, sym.id)) {
            renderSymbolsGroupedIndex();
          }
        });
        row.querySelector('.btn-remove-sym-ref').addEventListener('click', (e) => {
          e.stopPropagation();
          toggleSymbolOnVerse(ref.book, ref.chapter, ref.verse, sym.id);
          renderSymbolsGroupedIndex();
        });
        row.addEventListener('click', () => {
          document.getElementById('symbols-index-modal')?.classList.remove('open');
          if (isMobilePhone()) closeSidebar();
          navigateTo(ref.book, ref.chapter, ref.verse);
        });
        itemsContainer.appendChild(row);
      });

      card.appendChild(summary);
      card.appendChild(itemsContainer);
      listEl.appendChild(card);
    });

    if (renderedCount === 0) {
      listEl.innerHTML = '<div class="empty-note-list">Nessun tema o versetto trovato per questa ricerca.</div>';
    }
  }

  // --- PARALLEL "LE MIE NOTE" WINDOW ---
  const ALLOWED_NOTE_TAGS = new Set([
    'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL',
    'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'DIV'
  ]);

  function sanitizeNoteHtml(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return '';
    const temp = document.createElement('div');
    temp.innerHTML = rawHtml;

    function cleanNode(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return document.createTextNode(node.textContent || '');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return null;

      const tag = node.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE') return null;

      const fragOrEl = ALLOWED_NOTE_TAGS.has(tag)
        ? document.createElement(tag === 'DIV' ? 'p' : tag.toLowerCase())
        : document.createDocumentFragment();

      Array.from(node.childNodes).forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) fragOrEl.appendChild(cleaned);
      });
      return fragOrEl;
    }

    const out = document.createElement('div');
    Array.from(temp.childNodes).forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) out.appendChild(cleaned);
    });

    const html = out.innerHTML.trim();
    return htmlToPlainText(html).trim() ? html : '';
  }

  function htmlToPlainText(html) {
    if (!html) return '';
    const temp = document.createElement('div');
    temp.innerHTML = html;
    const blocks = [];
    const blockTags = new Set(['P', 'DIV', 'H3', 'H4', 'LI', 'BLOCKQUOTE']);

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        blocks.push(node.textContent || '');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.tagName.toUpperCase();
      if (tag === 'BR') {
        blocks.push('\n');
        return;
      }
      const isBlock = blockTags.has(tag);
      if (isBlock && blocks.length > 0 && !blocks[blocks.length - 1].endsWith('\n')) {
        blocks.push('\n');
      }
      Array.from(node.childNodes).forEach(walk);
      if (isBlock && blocks.length > 0 && !blocks[blocks.length - 1].endsWith('\n')) {
        blocks.push('\n');
      }
    }

    Array.from(temp.childNodes).forEach(walk);
    return blocks.join('').replace(/\n{3,}/g, '\n\n').trim();
  }

  function plainTextToHtml(text) {
    if (!text || typeof text !== 'string') return '';
    return text
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p><br></p>'))
      .join('');
  }

  function hasNoteContent(n) {
    if (!n || typeof n !== 'object') return false;
    if (n.title && n.title.trim()) return true;
    if (n.text && n.text.trim()) return true;
    if (n.html && htmlToPlainText(n.html).trim()) return true;
    return false;
  }

  function getNotesForVerse(book, chapter, verse) {
    const ch = Number(chapter);
    const vs = Number(verse);
    return Object.entries(myNotes)
      .filter(([, n]) => n && n.book === book && Number(n.chapter) === ch && Number(n.verse) === vs && hasNoteContent(n))
      .map(([key, n]) => ({ key, ...n }))
      .sort((a, b) => {
        const aIsBase = !a.key.includes('#');
        const bIsBase = !b.key.includes('#');
        if (aIsBase !== bIsBase) return aIsBase ? -1 : 1;
        return new Date(a.createdAt || a.updatedAt || 0) - new Date(b.createdAt || b.updatedAt || 0);
      });
  }

  function flushPendingNoteSave() {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
      saveCurrentEditorNote();
    }
  }

  function applyVerseNoteBadgeState(badge, count) {
    if (!badge) return;
    if (count > 0) {
      badge.className = 'verse-note-badge has-user-note';
      badge.innerHTML = count > 1 ? `📝<span class="note-count-sup">${count}</span>` : '📝';
      badge.title = count > 1 ? `${count} note su questo verso` : 'Apri nota del verso';
    } else {
      badge.className = 'verse-note-badge';
      badge.innerHTML = '';
      badge.title = 'Aggiungi nota a questo verso';
    }
  }

  function updateVerseNoteBadge(book, chapter, verse) {
    if (book !== currentBook || Number(chapter) !== currentChapter) return;
    const vDiv = document.getElementById(`verse-${verse}`);
    const badge = vDiv?.querySelector('.verse-note-badge');
    if (!badge) return;
    const count = getNotesForVerse(book, chapter, verse).length;
    applyVerseNoteBadgeState(badge, count);
  }

  function renderVerseNotesBar(book, chapter, verse, verseNotes) {
    const bar = document.getElementById('verse-notes-bar');
    if (!bar) return;
    bar.innerHTML = '';

    verseNotes.forEach((n, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `verse-note-tab${n.key === activeNoteKey ? ' active' : ''}`;
      btn.textContent = n.title?.trim() || `Nota ${idx + 1}`;
      btn.title = btn.textContent;
      btn.addEventListener('click', () => {
        if (n.key === activeNoteKey) return;
        flushPendingNoteSave();
        loadNoteIntoEditor(book, chapter, verse, n.key);
      });
      bar.appendChild(btn);
    });

    const isEditingUnsavedNew = activeNoteKey && !verseNotes.some((n) => n.key === activeNoteKey);
    if (verseNotes.length > 0 && isEditingUnsavedNew) {
      const draftBtn = document.createElement('button');
      draftBtn.type = 'button';
      draftBtn.className = 'verse-note-tab active';
      draftBtn.textContent = `Nota ${verseNotes.length + 1}`;
      bar.appendChild(draftBtn);
    }

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn-new-verse-note';
    addBtn.textContent = '+ Nuova nota';
    addBtn.title = 'Aggiungi un\'altra nota su questo stesso verso';
    addBtn.addEventListener('click', () => {
      startNewNoteForCurrentVerse();
    });
    bar.appendChild(addBtn);
  }

  function startNewNoteForCurrentVerse() {
    const editor = document.getElementById('my-note-editor');
    if (!editor) return;
    flushPendingNoteSave();
    const book = editor.dataset.book || currentBook;
    const chapter = Number(editor.dataset.chapter) || currentChapter;
    const verse = Number(editor.dataset.verse) || activeVerse;
    const newKey = createNoteKey(book, chapter, verse);
    loadNoteIntoEditor(book, chapter, verse, newKey);
    editor.focus();
  }

  function loadNoteIntoEditor(book, chapter, verse, preferredKey = null) {
    const refBadge = document.getElementById('note-target-ref');
    const titleInput = document.getElementById('my-note-title');
    const editor = document.getElementById('my-note-editor');
    const deleteBtn = document.getElementById('btn-delete-note');
    const statusEl = document.getElementById('note-save-status');
    if (!refBadge || !editor) return;

    refBadge.textContent = `${book} ${chapter}:${verse}`;
    editor.dataset.book = book;
    editor.dataset.chapter = String(chapter);
    editor.dataset.verse = String(verse);

    const verseNotes = getNotesForVerse(book, chapter, verse);
    if (preferredKey) {
      activeNoteKey = preferredKey;
    } else if (verseNotes.length > 0) {
      activeNoteKey = verseNotes[0].key;
    } else {
      activeNoteKey = noteKey(book, chapter, verse);
    }

    const existing = myNotes[activeNoteKey];
    if (titleInput) {
      titleInput.value = existing?.title || '';
      titleInput.classList.remove('title-required-error');
    }

    if (existing?.html) {
      editor.innerHTML = sanitizeNoteHtml(existing.html);
    } else if (existing?.text) {
      editor.innerHTML = plainTextToHtml(existing.text);
    } else {
      editor.innerHTML = '';
    }

    const hasContent = hasNoteContent(existing);
    if (deleteBtn) deleteBtn.style.display = hasContent ? 'inline-flex' : 'none';
    if (statusEl) statusEl.textContent = existing?.updatedAt ? 'Salvata' : 'Nessuna nota';

    renderNoteAttachments(existing);
    updateAttachButtonState();
    renderVerseNotesBar(book, chapter, verse, verseNotes);
    updateNoteToolbarState();
  }

  function formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function updateAttachButtonState() {
    const attachBtn = document.getElementById('btn-attach-note-file');
    const editor = document.getElementById('my-note-editor');
    const titleInput = document.getElementById('my-note-title');
    if (!attachBtn || !editor) return;
    const title = titleInput?.value.trim() || '';
    const text = htmlToPlainText(sanitizeNoteHtml(editor.innerHTML)).trim();
    const canAttach = Boolean(title && text);
    attachBtn.disabled = !canAttach;
    attachBtn.title = canAttach
      ? 'Allega file in Google Drive/ABible27/DOCUMENTI'
      : 'Inserisci titolo e testo della nota prima di allegare un file';
  }

  function renderNoteAttachments(noteObj) {
    const wrap = document.getElementById('note-attachments-list');
    if (!wrap) return;
    const list = Array.isArray(noteObj?.attachments) ? noteObj.attachments : [];
    if (list.length === 0) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = '';
    list.forEach((att, idx) => {
      const chip = document.createElement('div');
      chip.className = 'note-attachment-chip';
      const safeUrl = att.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(att.id || '')}/view`;
      chip.innerHTML = `
        <a class="note-attachment-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener" title="${escapeHtml(att.name || 'Documento')}">📎 ${escapeHtml(att.name || 'Documento')}</a>
        <span class="note-attachment-size">${formatFileSize(att.size)}</span>
        <button type="button" class="btn-icon-sm btn-remove-attachment" title="Rimuovi allegato">✕</button>
      `;
      chip.querySelector('.btn-remove-attachment')?.addEventListener('click', async () => {
        if (!confirm(`Rimuovere l'allegato "${att.name}" dalla nota (e da Drive/ABible27/DOCUMENTI)?`)) return;
        const key = activeNoteKey;
        const curr = key ? myNotes[key] : null;
        if (!curr || !Array.isArray(curr.attachments)) return;
        curr.attachments.splice(idx, 1);
        if (curr.attachments.length === 0) delete curr.attachments;
        curr.updatedAt = new Date().toISOString();
        AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, myNotes);
        AB27DriveSync.notifyLocalChange();
        renderNoteAttachments(curr);
        renderNotesList();
        if (att.id) {
          await AB27DriveSync.deleteAttachment(att.id);
        }
      });
      wrap.appendChild(chip);
    });
  }

  async function handleNoteAttachmentSelected(file) {
    if (!file) return;
    const editor = document.getElementById('my-note-editor');
    const titleInput = document.getElementById('my-note-title');
    const statusEl = document.getElementById('note-save-status');
    const attachBtn = document.getElementById('btn-attach-note-file');
    if (!editor) return;

    const title = titleInput?.value.trim() || '';
    const text = htmlToPlainText(sanitizeNoteHtml(editor.innerHTML)).trim();
    if (!title || !text) {
      if (titleInput && !title) {
        titleInput.classList.add('title-required-error');
        titleInput.focus();
      }
      alert('Per allegare un file deve esistere una nota con titolo e testo.');
      return;
    }

    // Ensure the note itself is saved first
    saveCurrentEditorNote({ explicit: true });
    const key = activeNoteKey;
    if (!key || !myNotes[key]) return;

    if (!AB27DriveSync.isConnected()) {
      alert('Accedi prima al Cloud Google Drive per salvare gli allegati in ABible27/DOCUMENTI.');
      document.getElementById('sync-modal')?.classList.add('open');
      return;
    }

    if (attachBtn) attachBtn.disabled = true;
    if (statusEl) statusEl.textContent = 'Caricamento allegato su Drive...';

    try {
      const meta = await AB27DriveSync.uploadAttachment(file);
      if (!Array.isArray(myNotes[key].attachments)) {
        myNotes[key].attachments = [];
      }
      myNotes[key].attachments.push(meta);
      myNotes[key].updatedAt = new Date().toISOString();
      AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, myNotes);
      AB27DriveSync.notifyLocalChange();
      renderNoteAttachments(myNotes[key]);
      renderNotesList();
      if (statusEl) statusEl.textContent = `✓ Allegato caricato in ABible27/DOCUMENTI`;
    } catch (err) {
      if (statusEl) statusEl.textContent = '⚠️ Errore upload allegato';
      alert(`Impossibile caricare l'allegato: ${err.message}`);
    } finally {
      updateAttachButtonState();
    }
  }

  function saveCurrentEditorNote({ explicit = false } = {}) {
    const editor = document.getElementById('my-note-editor');
    const titleInput = document.getElementById('my-note-title');
    const statusEl = document.getElementById('note-save-status');
    if (!editor) return;
    const book = editor.dataset.book || currentBook;
    const chapter = Number(editor.dataset.chapter) || currentChapter;
    const verse = Number(editor.dataset.verse) || activeVerse;
    const key = activeNoteKey || noteKey(book, chapter, verse);
    activeNoteKey = key;

    const title = titleInput?.value.trim() || '';
    const html = sanitizeNoteHtml(editor.innerHTML);
    const text = htmlToPlainText(html);
    const hasContent = Boolean(text || title);

    // Titolo obbligatorio quando la nota ha testo
    if (text && !title) {
      if (titleInput) {
        titleInput.classList.add('title-required-error');
        if (explicit) titleInput.focus();
      }
      if (statusEl) statusEl.textContent = '⚠️ Titolo obbligatorio per salvare';
      updateAttachButtonState();
      return;
    }

    if (titleInput) titleInput.classList.remove('title-required-error');

    if (hasContent) {
      const prev = myNotes[key];
      const nextNote = {
        id: key,
        book,
        chapter,
        verse,
        title,
        html,
        text,
        createdAt: prev?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      if (Array.isArray(prev?.attachments) && prev.attachments.length > 0) {
        nextNote.attachments = prev.attachments;
      }
      myNotes[key] = nextNote;
    } else {
      delete myNotes[key];
      if (document.activeElement !== editor && editor.innerHTML !== '') {
        editor.innerHTML = '';
      }
    }

    AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, myNotes);
    AB27DriveSync.notifyLocalChange();
    updateVerseNoteBadge(book, chapter, verse);
    renderNoteAttachments(myNotes[key]);
    updateAttachButtonState();
    renderVerseNotesBar(book, chapter, verse, getNotesForVerse(book, chapter, verse));
    renderNotesList();

    const deleteBtn = document.getElementById('btn-delete-note');
    if (deleteBtn) deleteBtn.style.display = hasContent ? 'inline-flex' : 'none';
    if (statusEl) statusEl.textContent = hasContent ? '✓ Salvata' : 'Nota rimossa';
  }

  function updateNoteToolbarState() {
    const toolbar = document.getElementById('note-format-toolbar');
    const editor = document.getElementById('my-note-editor');
    if (!toolbar || !editor) return;
    const sel = window.getSelection();
    const insideEditor = sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode);

    toolbar.querySelectorAll('.note-fmt-btn[data-cmd]').forEach((btn) => {
      const cmd = btn.dataset.cmd;
      if (!insideEditor || cmd === 'removeFormat') {
        btn.classList.remove('active');
        return;
      }
      try {
        btn.classList.toggle('active', document.queryCommandState(cmd));
      } catch {
        btn.classList.remove('active');
      }
    });

    let activeBlock = '';
    if (insideEditor) {
      try {
        activeBlock = String(document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, '');
      } catch {
        activeBlock = '';
      }
    }
    toolbar.querySelectorAll('.note-fmt-btn[data-block]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.block === activeBlock);
    });
  }

  function renderNotesList() {
    const list = document.getElementById('notes-list');
    if (!list) return;

    const q = notesSearchQuery.trim().toLowerCase();
    const entries = Object.entries(myNotes)
      .filter(([, n]) => {
        if (!hasNoteContent(n)) return false;
        if (q) {
          const ref = `${n.book} ${n.chapter}:${n.verse}`.toLowerCase();
          const title = (n.title || '').toLowerCase();
          const text = (n.text || '').toLowerCase();
          return text.includes(q) || title.includes(q) || ref.includes(q);
        }
        if (notesScope === 'chapter') {
          return n.book === currentBook && Number(n.chapter) === currentChapter;
        }
        return true;
      })
      .map(([key, n]) => ({ key, ...n }));

    // Count notes per verse to show index label when multiple notes share a verse
    const verseCountMap = new Map();
    const verseIndexMap = new Map();
    Object.entries(myNotes).forEach(([k, n]) => {
      if (!hasNoteContent(n)) return;
      const vKey = noteKey(n.book, n.chapter, n.verse);
      verseCountMap.set(vKey, (verseCountMap.get(vKey) || 0) + 1);
    });

    entries.sort((a, b) => {
      const ma = resolveBookMeta(a.book)?.code66 || 999;
      const mb = resolveBookMeta(b.book)?.code66 || 999;
      if (ma !== mb) return ma - mb;
      if (a.book !== b.book) return String(a.book).localeCompare(String(b.book), 'it');
      if (Number(a.chapter) !== Number(b.chapter)) return Number(a.chapter) - Number(b.chapter);
      if (Number(a.verse) !== Number(b.verse)) return Number(a.verse) - Number(b.verse);
      return new Date(a.createdAt || a.updatedAt || 0) - new Date(b.createdAt || b.updatedAt || 0);
    });

    if (entries.length === 0) {
      list.innerHTML = `<div class="empty-note-list">${
        notesScope === 'chapter'
          ? 'Nessuna nota in questo capitolo. Seleziona un verso e scrivi qui sopra.'
          : 'Nessuna nota salvata.'
      }</div>`;
      return;
    }

    list.innerHTML = '';
    entries.forEach((n) => {
      const vKey = noteKey(n.book, n.chapter, n.verse);
      const nextIdx = (verseIndexMap.get(vKey) || 0) + 1;
      verseIndexMap.set(vKey, nextIdx);
      const totalForVerse = verseCountMap.get(vKey) || 1;

      const card = document.createElement('div');
      card.className = `note-card${n.key === activeNoteKey ? ' active-note-card' : ''}`;
      const previewHtml = n.html ? sanitizeNoteHtml(n.html) : plainTextToHtml(n.text || '');
      const multiTag = totalForVerse > 1 ? `<span>Nota ${nextIdx}/${totalForVerse}</span>` : '';
      const attCount = Array.isArray(n.attachments) ? n.attachments.length : 0;
      const attTag = attCount > 0 ? `<span title="${attCount} allegat${attCount === 1 ? 'o' : 'i'}">📎 ${attCount}</span>` : '';
      const titleHtml = n.title?.trim() ? `<div class="note-card-title">${escapeHtml(n.title.trim())}</div>` : '';

      card.innerHTML = `
        <div class="note-card-ref"><span>📝 ${escapeHtml(n.book)} ${n.chapter}:${n.verse}</span><span style="display:inline-flex;gap:0.35rem;">${attTag}${multiTag}</span></div>
        ${titleHtml}
        <div class="note-card-preview">${previewHtml}</div>
      `;
      card.addEventListener('click', () => {
        flushPendingNoteSave();
        if (n.book !== currentBook || Number(n.chapter) !== currentChapter) {
          navigateTo(n.book, n.chapter, n.verse).then(() => {
            loadNoteIntoEditor(n.book, n.chapter, n.verse, n.key);
          });
        } else {
          setActiveVerse(n.verse, false);
          loadNoteIntoEditor(n.book, n.chapter, n.verse, n.key);
          document.getElementById(`verse-${n.verse}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      list.appendChild(card);
    });
  }

  // --- ONLINE DICTIONARY (RICERCA PAROLA / FRASE) ---
  async function searchOnlineDictionary(rawQuery) {
    const query = (rawQuery || '').trim();
    const resultsEl = document.getElementById('dict-results');
    const inputEl = document.getElementById('dict-search-input');
    if (inputEl && inputEl.value !== query) inputEl.value = query;
    if (!resultsEl) return;

    if (!query) {
      resultsEl.innerHTML = '<div class="empty-state">Inserisci una parola o frase per cercare online.</div>';
      return;
    }

    if (!navigator.onLine) {
      resultsEl.innerHTML = '<div class="empty-state">Connessione internet assente. Il dizionario richiede accesso online.</div>';
      return;
    }

    resultsEl.innerHTML = '<div class="empty-state">Ricerca online in corso...</div>';

    const encoded = encodeURIComponent(query);
    const treccaniUrl = `https://www.treccani.it/vocabolario/ricerca/${encoded}/`;
    const wiktUrl = `https://it.wiktionary.org/wiki/${encodeURIComponent(query.toLowerCase())}`;

    try {
      // 1. Try Wikipedia IT summary + search
      const searchUrl = `https://it.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&utf8=&format=json&origin=*&srlimit=3`;
      const sRes = await fetch(searchUrl);
      const sData = await sRes.json();
      const hits = sData?.query?.search || [];

      // 2. Also query Wiktionary IT extract for single words
      let wiktExtract = '';
      if (!query.includes(' ')) {
        try {
          const wApi = `https://it.wiktionary.org/w/api.php?action=query&prop=extracts&exintro=true&explaintext=true&titles=${encodeURIComponent(query.toLowerCase())}&format=json&origin=*`;
          const wRes = await fetch(wApi);
          const wData = await wRes.json();
          const pages = wData?.query?.pages || {};
          const firstPage = Object.values(pages)[0];
          if (firstPage && !firstPage.missing && firstPage.extract) {
            wiktExtract = firstPage.extract.slice(0, 600);
          }
        } catch (_) {}
      }

      let html = `
        <div class="dict-links-bar">
          <a href="${treccaniUrl}" target="_blank" rel="noopener" class="dict-ext-link">📖 Treccani</a>
          <a href="${wiktUrl}" target="_blank" rel="noopener" class="dict-ext-link">📚 Wikizionario</a>
        </div>
      `;

      if (wiktExtract) {
        html += `
          <div class="dict-card">
            <div class="dict-card-title">Wikizionario: ${escapeHtml(query)}</div>
            <div class="dict-card-body">${escapeHtml(wiktExtract)}</div>
          </div>
        `;
      }

      if (hits.length > 0) {
        hits.forEach((hit) => {
          const snippet = hit.snippet.replace(/<[^>]+>/g, '');
          const pageUrl = `https://it.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`;
          html += `
            <div class="dict-card">
              <div class="dict-card-title">
                <a href="${pageUrl}" target="_blank" rel="noopener">${escapeHtml(hit.title)}</a>
              </div>
              <div class="dict-card-body">${escapeHtml(snippet)}...</div>
            </div>
          `;
        });
      } else if (!wiktExtract) {
        html += `<div class="empty-state">Nessun risultato diretto su Wikipedia/Wikizionario. Usa il link Treccani qui sopra.</div>`;
      }

      resultsEl.innerHTML = html;
    } catch (err) {
      resultsEl.innerHTML = `
        <div class="dict-links-bar">
          <a href="${treccaniUrl}" target="_blank" rel="noopener" class="dict-ext-link">📖 Cerca su Treccani</a>
        </div>
        <div class="empty-state">Errore di rete durante la ricerca: ${escapeHtml(err.message)}</div>
      `;
    }
  }

  // --- MATTHEW HENRY COMMENTARY + REPLACEMENT ---
  async function updateCommentaryForVerse(bookName, chapter, verse) {
    const refEl = document.getElementById('commentary-ref');
    const bodyEl = document.getElementById('commentary-body');
    if (!refEl || !bodyEl) return;

    refEl.textContent = `${bookName} ${chapter}:${verse}`;
    const meta = resolveBookMeta(bookName);
    if (!meta) {
      bodyEl.textContent = 'Libro non trovato nel commentario.';
      return;
    }

    let entry = null;

    if (customCommentary?.entries) {
      const targetPos = chapter * 1000 + verse;
      entry = customCommentary.entries.find((e) => {
        const sameBook = e.book === meta.id || e.book === meta.code66 ||
          (e.book_name && e.book_name.toLowerCase() === meta.name.toLowerCase());
        if (!sameBook) return false;
        const sc = Number(e.sc ?? e.start_chapter ?? e.chapter);
        const sv = Number(e.sv ?? e.start_verse ?? e.verse ?? 1);
        const ec = Number(e.ec ?? e.end_chapter ?? sc);
        const ev = Number(e.ev ?? e.end_verse ?? e.verse ?? 999);
        return targetPos >= (sc * 1000 + sv) && targetPos <= (ec * 1000 + ev);
      });
    } else {
      if (!commentaryCache.has(meta.id)) {
        try {
          const res = await fetch(`./data/commentary/mh_${meta.id}.json?v=${APP_VERSION}`, { cache: 'no-cache' });
          if (res.ok) {
            commentaryCache.set(meta.id, await res.json());
          } else {
            commentaryCache.set(meta.id, []);
          }
        } catch {
          commentaryCache.set(meta.id, []);
        }
      }
      const entries = commentaryCache.get(meta.id) || [];
      const targetPos = chapter * 1000 + verse;
      entry = entries.find((e) => targetPos >= (e.sc * 1000 + e.sv) && targetPos <= (e.ec * 1000 + e.ev));
    }

    if (!entry) {
      bodyEl.textContent = 'Nessuna sezione di commentario disponibile per questo versetto.';
      return;
    }

    const sc = entry.sc ?? entry.start_chapter ?? entry.chapter;
    const sv = entry.sv ?? entry.start_verse ?? entry.verse;
    const ec = entry.ec ?? entry.end_chapter ?? sc;
    const ev = entry.ev ?? entry.end_verse ?? sv;
    const rangeLabel = (sc === ec && sv === ev) ? `${sc}:${sv}` : `${sc}:${sv} – ${ec}:${ev}`;
    refEl.textContent = `${bookName} ${rangeLabel}`;
    const rawText = String(entry.c ?? entry.content ?? entry.text ?? '');
    bodyEl.textContent = rawText
      .replace(/^\s*Times New Roman;\s*/i, '')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
      .replace(/#\d{12}-\d{12}/g, '')
      .replace(/#(?=[1-3]?[A-Z][a-zàèéìòù])/g, '')
      .trim();
  }

  function updateCommentaryStatusUI() {
    const label = document.getElementById('commentary-source-label');
    const resetBtn = document.getElementById('btn-reset-commentary');
    if (label) {
      label.textContent = customCommentary
        ? `Attivo: ${customCommentary.name}`
        : 'Attivo: Matthew Henry (Default)';
    }
    if (resetBtn) {
      resetBtn.style.display = customCommentary ? 'inline-flex' : 'none';
    }
  }

  // --- DIZIONARIO BIBLICO (ENCICLOPEDIA BIBLICA + SOSTITUTO) ---
  function normalizeTermKey(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  async function ensureBibDictLoaded() {
    if (customBibDict?.entries) return customBibDict.entries;
    if (bibDictEntries) return bibDictEntries;
    const res = await fetch('./data/biblical_dictionary.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    bibDictEntries = await res.json();
    return bibDictEntries;
  }

  async function searchBiblicalDictionary(rawQuery) {
    const cleaned = (rawQuery || '').trim().replace(/^(?:dell|all|nell|sull|dall|l|d|un)['’]/i, '');
    const query = cleaned || (rawQuery || '').trim();
    const resultsEl = document.getElementById('bibdict-results');
    const inputEl = document.getElementById('bibdict-search-input');
    if (inputEl && inputEl.value !== query) inputEl.value = query;
    if (!resultsEl) return;

    if (!query) {
      resultsEl.innerHTML = '<div class="empty-state">Inserisci un termine biblico per cercare nell\'Enciclopedia biblica.</div>';
      return;
    }

    resultsEl.innerHTML = '<div class="empty-state">Ricerca nel Dizionario Biblico...</div>';
    try {
      const entries = await ensureBibDictLoaded();
      const qNorm = normalizeTermKey(query);

      const exact = [];
      const prefix = [];
      const contains = [];

      for (const e of entries) {
        const term = String(e.term || e.title || '');
        const content = String(e.content || e.text || '');
        const tNorm = normalizeTermKey(term);
        if (tNorm === qNorm) {
          exact.push({ term, content });
        } else if (tNorm.startsWith(qNorm)) {
          prefix.push({ term, content });
        } else if (tNorm.includes(qNorm) || normalizeTermKey(content).includes(qNorm)) {
          contains.push({ term, content });
        }
      }

      const matches = [...exact, ...prefix, ...contains].slice(0, 25);
      if (matches.length === 0) {
        resultsEl.innerHTML = `<div class="empty-state">Nessuna voce trovata per "${escapeHtml(query)}" nel Dizionario Biblico.</div>`;
        return;
      }

      resultsEl.innerHTML = '';
      matches.forEach((m) => {
        const card = document.createElement('div');
        card.className = 'dict-card';
        const formattedContent = escapeHtml(m.content).replace(
          /([A-Za-zÀ-ÿ0-9'-]+)\*/g,
          '<a href="#" class="bibdict-xref" data-term="$1" style="color:var(--accent);text-decoration:underline;">$1</a>'
        );
        card.innerHTML = `
          <div class="dict-card-title" style="color:var(--accent);">${escapeHtml(m.term)}</div>
          <div class="dict-card-body">${formattedContent}</div>
        `;
        card.querySelectorAll('.bibdict-xref').forEach((a) => {
          a.addEventListener('click', (ev) => {
            ev.preventDefault();
            searchBiblicalDictionary(a.dataset.term);
          });
        });
        resultsEl.appendChild(card);
      });
    } catch (err) {
      resultsEl.innerHTML = `<div class="empty-state">Errore caricamento Dizionario Biblico: ${escapeHtml(err.message)}</div>`;
    }
  }

  function updateBibDictStatusUI() {
    const label = document.getElementById('bibdict-source-label');
    const resetBtn = document.getElementById('btn-reset-bibdict');
    if (label) {
      label.textContent = customBibDict
        ? `Attivo: ${customBibDict.name}`
        : 'Attivo: Enciclopedia biblica (Default)';
    }
    if (resetBtn) {
      resetBtn.style.display = customBibDict ? 'inline-flex' : 'none';
    }
  }

  // --- BIBLE TEXT SEARCH ---
  function handleBibleSearch(query) {
    const container = document.getElementById('bible-search-results');
    if (!container) return;
    const q = (query || '').trim().toLowerCase();
    if (q.length < 2) {
      container.innerHTML = '';
      return;
    }
    const matches = currentVerses.filter((v) => v.text.toLowerCase().includes(q)).slice(0, 40);
    if (matches.length === 0) {
      container.innerHTML = '<div class="empty-note-list">Nessun risultato.</div>';
      return;
    }
    container.innerHTML = '';
    matches.forEach((m) => {
      const div = document.createElement('div');
      div.className = 'search-item';
      div.innerHTML = `<strong>${m.book_name} ${m.chapter}:${m.verse}</strong><div>${escapeHtml(m.text)}</div>`;
      div.addEventListener('click', () => {
        navigateTo(m.book_name, m.chapter, m.verse);
        if (isMobilePhone()) closeSidebar();
      });
      container.appendChild(div);
    });
  }

  // --- BOOKMARKS (MAX 3 PIÙ RECENTI NEL MENU, IL RESTO IN POPUP) ---
  function getSortedBookmarks() {
    return bookmarks
      .map((b, originalIndex) => ({ b, originalIndex }))
      .sort((a, b) => {
        const ta = new Date(a.b.lastUsedAt || a.b.createdAt || 0).getTime();
        const tb = new Date(b.b.lastUsedAt || b.b.createdAt || 0).getTime();
        if (tb !== ta) return tb - ta;
        return a.originalIndex - b.originalIndex;
      });
  }

  function addBookmark() {
    const now = new Date().toISOString();
    const existing = bookmarks.find(
      (b) => b.book === currentBook && b.chapter === currentChapter && b.verse === activeVerse
    );
    if (existing) {
      existing.lastUsedAt = now;
    } else {
      bookmarks.unshift({
        book: currentBook,
        chapter: currentChapter,
        verse: activeVerse,
        createdAt: now,
        lastUsedAt: now
      });
    }
    AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, bookmarks);
    AB27DriveSync.notifyLocalChange();
    renderBookmarks();
  }

  function createBookmarkRow(b, originalIndex, { inModal = false } = {}) {
    const refText = `${b.book} ${b.chapter}:${b.verse}`;
    const displayLabel = b.label ? b.label : refText;
    const row = document.createElement('div');
    row.className = 'bookmark-item';
    row.innerHTML = `
      <div class="bookmark-link" style="flex:1;min-width:0;overflow:hidden;">
        <div class="bookmark-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;">${escapeHtml(displayLabel)}</div>
        ${b.label ? `<div style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(refText)}</div>` : ''}
      </div>
      <div style="display:flex;gap:0.15rem;flex-shrink:0;">
        <button type="button" class="btn-icon-sm btn-rename-bookmark" title="Rinomina">✏️</button>
        <button type="button" class="btn-icon-sm btn-remove-bookmark" title="Rimuovi">✕</button>
      </div>
    `;
    row.querySelector('.bookmark-link').onclick = () => {
      b.lastUsedAt = new Date().toISOString();
      AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, bookmarks);
      AB27DriveSync.notifyLocalChange();
      renderBookmarks();
      if (inModal) {
        document.getElementById('bookmarks-modal')?.classList.remove('open');
      }
      navigateTo(b.book, b.chapter, b.verse);
      if (isMobilePhone()) closeSidebar();
    };
    row.querySelector('.btn-rename-bookmark').onclick = (e) => {
      e.stopPropagation();
      const linkDiv = row.querySelector('.bookmark-link');
      const input = document.createElement('input');
      input.type = 'text';
      input.value = b.label || refText;
      input.style.cssText = 'width:100%;font-size:0.8rem;padding:0.2rem 0.4rem;';
      linkDiv.innerHTML = '';
      linkDiv.appendChild(input);
      input.focus();
      input.select();

      let committed = false;
      const commitRename = () => {
        if (committed) return;
        committed = true;
        const next = input.value.trim();
        if (next && next !== refText) {
          b.label = next;
        } else {
          delete b.label;
        }
        AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, bookmarks);
        AB27DriveSync.notifyLocalChange();
        renderBookmarks();
        if (inModal) renderBookmarksModal();
      };
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') commitRename();
        if (ev.key === 'Escape') {
          committed = true;
          renderBookmarks();
          if (inModal) renderBookmarksModal();
        }
      });
      input.addEventListener('blur', commitRename);
    };
    row.querySelector('.btn-remove-bookmark').onclick = (e) => {
      e.stopPropagation();
      bookmarks.splice(originalIndex, 1);
      AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, bookmarks);
      AB27DriveSync.notifyLocalChange();
      renderBookmarks();
      if (inModal) renderBookmarksModal();
    };
    return row;
  }

  function renderBookmarks() {
    const list = document.getElementById('bookmarks-list');
    const moreBtn = document.getElementById('btn-open-bookmarks');
    if (!list) return;

    const sorted = getSortedBookmarks();
    if (sorted.length === 0) {
      list.innerHTML = '<div class="empty-note-list">Nessun segnalibro.</div>';
      if (moreBtn) moreBtn.style.display = 'none';
      return;
    }

    list.innerHTML = '';
    sorted.slice(0, 3).forEach(({ b, originalIndex }) => {
      list.appendChild(createBookmarkRow(b, originalIndex, { inModal: false }));
    });

    if (moreBtn) {
      if (sorted.length > 3) {
        moreBtn.style.display = 'block';
        moreBtn.textContent = `📋 Altri segnalibri (${sorted.length - 3})`;
      } else {
        moreBtn.style.display = 'none';
      }
    }
  }

  function renderBookmarksModal() {
    const list = document.getElementById('bookmarks-modal-list');
    if (!list) return;
    const sorted = getSortedBookmarks();
    if (sorted.length === 0) {
      list.innerHTML = '<div class="empty-note-list">Nessun segnalibro.</div>';
      return;
    }
    list.innerHTML = '';
    sorted.forEach(({ b, originalIndex }) => {
      list.appendChild(createBookmarkRow(b, originalIndex, { inModal: true }));
    });
  }

  function openBookmarksModal() {
    renderBookmarksModal();
    document.getElementById('bookmarks-modal')?.classList.add('open');
  }

  // --- SELECTION FLOATING BAR & CONTEXT MENU ---
  function showSelectionActions(x, topY, bottomY = topY) {
    const bar = document.getElementById('selection-bar');
    if (!bar) return;
    bar.style.display = 'flex';

    if (isMobilePhone()) {
      // Anchor above bottom mobile bar so it never overlaps native Android/iOS selection popups
      bar.style.left = '50%';
      bar.style.top = 'auto';
      bar.style.bottom = '62px';
      bar.style.transform = 'translateX(-50%)';
      bar.style.maxWidth = 'calc(100vw - 16px)';
      bar.style.justifyContent = 'center';
      return;
    }

    const barWidth = 430;
    const left = Math.min(window.innerWidth - barWidth - 12, Math.max(12, x - barWidth / 2));
    const top = (topY > 110) ? (topY - 48) : (bottomY + 12);

    bar.style.bottom = 'auto';
    bar.style.transform = 'none';
    bar.style.maxWidth = '';
    bar.style.justifyContent = '';
    bar.style.left = `${left}px`;
    bar.style.top = `${top}px`;
  }

  function hideSelectionActions() {
    const bar = document.getElementById('selection-bar');
    if (bar) bar.style.display = 'none';
  }

  let verseQuickTarget = 1;
  function showVerseQuickBar(verseNum) {
    verseQuickTarget = Number(verseNum) || activeVerse || 1;
    const refEl = document.getElementById('verse-quick-ref');
    if (refEl) refEl.textContent = `v.${verseQuickTarget}`;
  }

  function hideVerseQuickBar() {
    // Barra ora fissa nella testata del capitolo: nessuna sovrapposizione sul testo
  }

  // --- MOBILE DRAWERS ---
  function openMobileNotesDrawer() {
    document.getElementById('study-panel')?.classList.add('mobile-open');
    document.getElementById('mobile-backdrop')?.classList.add('visible');
  }

  function closeMobileDrawers() {
    document.getElementById('study-panel')?.classList.remove('mobile-open');
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('mobile-backdrop')?.classList.remove('visible');
  }

  function closeSidebar() {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('mobile-backdrop')?.classList.remove('visible');
  }

  function onCloudDataApplied() {
    myNotes = AB27Storage.getJSON(AB27Storage.KEYS.MY_NOTES, {});
    highlights = AB27Storage.getJSON(AB27Storage.KEYS.HIGHLIGHTS, {});
    bookmarks = AB27Storage.getJSON(AB27Storage.KEYS.BOOKMARKS, []);
    verseSymbols = AB27Storage.getJSON(AB27Storage.KEYS.VERSE_SYMBOLS, {});
    symbolLabels = AB27Storage.getJSON(AB27Storage.KEYS.SYMBOL_LABELS, {});
    symbolOrder = AB27Storage.getJSON(AB27Storage.KEYS.SYMBOL_ORDER, []);
    // Non focalizzare / scorrere al verso evidenziato ad ogni sincronizzazione
    renderChapter(currentChapter, activeVerse, { scroll: false });
    renderBookmarks();
    updateHighlightsCountBadge();
    updateSymbolsCountBadge();
    if (document.getElementById('highlights-modal')?.classList.contains('open')) {
      renderHighlightsIndex();
    }
    if (document.getElementById('bookmarks-modal')?.classList.contains('open')) {
      renderBookmarksModal();
    }
    if (document.getElementById('symbol-picker-modal')?.classList.contains('open')) {
      renderSymbolPickerGrid();
    }
    if (document.getElementById('symbols-index-modal')?.classList.contains('open')) {
      renderSymbolsGroupedIndex();
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- EVENTS ---
  function bindUIEvents() {
    document.getElementById('book-select')?.addEventListener('change', (e) => {
      navigateTo(e.target.value, 1, 1);
    });
    document.getElementById('chapter-select')?.addEventListener('change', (e) => {
      navigateTo(currentBook, Number(e.target.value), 1);
    });
    document.getElementById('btn-history-back')?.addEventListener('click', navigateHistoryBack);
    document.getElementById('btn-history-forward')?.addEventListener('click', navigateHistoryForward);
    document.getElementById('btn-prev-chap-header')?.addEventListener('click', navigatePrevChapter);
    document.getElementById('btn-next-chap-header')?.addEventListener('click', navigateNextChapter);

    ['version-select', 'mobile-version-select'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', (e) => switchVersion(e.target.value));
    });

    document.getElementById('btn-theme')?.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });
    document.getElementById('m-btn-theme')?.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });
    document.getElementById('m-btn-sync')?.addEventListener('click', () => {
      document.getElementById('btn-open-sync')?.click();
    });
    document.getElementById('m-btn-credits')?.addEventListener('click', () => {
      document.getElementById('btn-open-credits')?.click();
    });
    document.getElementById('m-btn-notes')?.addEventListener('click', () => {
      document.getElementById('btn-mobile-notes')?.click();
    });
    document.getElementById('btn-font-dec')?.addEventListener('click', () => applyFontSize(currentFontSize - 0.08));
    document.getElementById('btn-font-inc')?.addEventListener('click', () => applyFontSize(currentFontSize + 0.08));

    // Sidebar toggle
    document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
      const sb = document.getElementById('sidebar');
      if (isMobilePhone()) {
        sb?.classList.toggle('mobile-open');
        document.getElementById('mobile-backdrop')?.classList.toggle('visible');
      } else {
        sb?.classList.toggle('collapsed');
      }
    });

    // Mobile Notes toggle
    document.getElementById('btn-mobile-notes')?.addEventListener('click', () => {
      const panel = document.getElementById('study-panel');
      if (panel?.classList.contains('mobile-open')) {
        closeMobileDrawers();
      } else {
        openMobileNotesDrawer();
      }
    });

    document.getElementById('btn-close-mobile-notes')?.addEventListener('click', closeMobileDrawers);
    document.getElementById('mobile-backdrop')?.addEventListener('click', closeMobileDrawers);

    // Study panel tabs (Tablet/Desktop) — clicking the active tab deselects & collapses the panel
    document.querySelectorAll('.study-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = document.getElementById('study-panel');
        const target = btn.dataset.tab;
        const isAlreadyActive = btn.classList.contains('active') && !panel?.classList.contains('panel-collapsed');

        if (isAlreadyActive) {
          btn.classList.remove('active');
          document.querySelectorAll('.study-tab-pane').forEach((p) => p.classList.remove('active'));
          if (isMobilePhone()) {
            closeMobileDrawers();
          } else {
            panel?.classList.add('panel-collapsed');
          }
          return;
        }

        panel?.classList.remove('panel-collapsed');
        document.querySelectorAll('.study-tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.study-tab-pane').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`tab-${target}`)?.classList.add('active');
      });
    });

    // Auto-hook checkbox & note editor
    const autoHookEl = document.getElementById('chk-auto-hook');
    if (autoHookEl) {
      autoHookEl.checked = autoHookNotes;
      autoHookEl.addEventListener('change', (e) => {
        autoHookNotes = e.target.checked;
        localStorage.setItem(AB27Storage.KEYS.AUTO_HOOK, String(autoHookNotes));
      });
    }

    const noteEditor = document.getElementById('my-note-editor');
    const noteTitleInput = document.getElementById('my-note-title');
    const scheduleNoteSave = () => {
      const statusEl = document.getElementById('note-save-status');
      if (statusEl) statusEl.textContent = 'Salvataggio...';
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(() => {
        noteSaveTimer = null;
        saveCurrentEditorNote();
      }, 400);
    };

    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {}

    noteEditor?.addEventListener('input', () => {
      if (!htmlToPlainText(noteEditor.innerHTML).trim() && noteEditor.innerHTML === '<br>') {
        noteEditor.innerHTML = '';
      }
      updateAttachButtonState();
      scheduleNoteSave();
      updateNoteToolbarState();
    });

    noteEditor?.addEventListener('paste', (e) => {
      e.preventDefault();
      const htmlData = e.clipboardData?.getData('text/html');
      const textData = e.clipboardData?.getData('text/plain') || '';
      const cleanHtml = htmlData ? sanitizeNoteHtml(htmlData) : plainTextToHtml(textData);
      if (cleanHtml) {
        document.execCommand('insertHTML', false, cleanHtml);
      } else if (textData) {
        document.execCommand('insertText', false, textData);
      }
      scheduleNoteSave();
    });

    noteEditor?.addEventListener('keyup', updateNoteToolbarState);
    noteEditor?.addEventListener('mouseup', updateNoteToolbarState);
    document.addEventListener('selectionchange', updateNoteToolbarState);

    noteTitleInput?.addEventListener('input', () => {
      if (noteTitleInput.value.trim()) {
        noteTitleInput.classList.remove('title-required-error');
      }
      updateAttachButtonState();
      scheduleNoteSave();
    });

    document.getElementById('note-format-toolbar')?.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.note-fmt-btn')) e.preventDefault();
    });
    document.getElementById('note-format-toolbar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.note-fmt-btn');
      if (!btn || !noteEditor) return;
      if (document.activeElement !== noteEditor) noteEditor.focus();

      const cmd = btn.dataset.cmd;
      const block = btn.dataset.block;
      if (cmd) {
        document.execCommand(cmd, false, null);
      } else if (block) {
        let currentBlock = '';
        try {
          currentBlock = String(document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, '');
        } catch {}
        const targetBlock = (currentBlock === block && block !== 'p') ? 'p' : block;
        document.execCommand('formatBlock', false, targetBlock);
      }
      updateNoteToolbarState();
      scheduleNoteSave();
    });

    document.getElementById('btn-move-note')?.addEventListener('click', moveActiveNoteToVerse);
    document.getElementById('btn-attach-note-file')?.addEventListener('click', () => {
      document.getElementById('note-attachment-file-input')?.click();
    });
    document.getElementById('note-attachment-file-input')?.addEventListener('change', (e) => {
      handleNoteAttachmentSelected(e.target.files?.[0]);
      e.target.value = '';
    });
    document.getElementById('btn-save-note')?.addEventListener('click', () => {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
      saveCurrentEditorNote({ explicit: true });
    });
    document.getElementById('btn-delete-note')?.addEventListener('click', () => {
      if (!noteEditor || !confirm('Eliminare questa nota?')) return;
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
      const book = noteEditor.dataset.book || currentBook;
      const chapter = Number(noteEditor.dataset.chapter) || currentChapter;
      const verse = Number(noteEditor.dataset.verse) || activeVerse;
      if (activeNoteKey) delete myNotes[activeNoteKey];
      if (noteTitleInput) noteTitleInput.value = '';
      noteEditor.innerHTML = '';
      AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, myNotes);
      AB27DriveSync.notifyLocalChange();
      updateVerseNoteBadge(book, chapter, verse);
      loadNoteIntoEditor(book, chapter, verse);
      renderNotesList();
    });

    document.querySelectorAll('.notes-scope-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        notesScope = btn.dataset.scope;
        document.querySelectorAll('.notes-scope-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderNotesList();
      });
    });

    // Discreet collapsible notes search bar
    const notesSearchBar = document.getElementById('notes-search-bar');
    const notesSearchInput = document.getElementById('notes-search-input');
    document.getElementById('btn-toggle-notes-search')?.addEventListener('click', () => {
      if (!notesSearchBar) return;
      const isOpen = notesSearchBar.style.display === 'flex';
      if (isOpen) {
        notesSearchBar.style.display = 'none';
        notesSearchQuery = '';
        if (notesSearchInput) notesSearchInput.value = '';
        renderNotesList();
      } else {
        notesSearchBar.style.display = 'flex';
        notesSearchInput?.focus();
      }
    });
    notesSearchInput?.addEventListener('input', (e) => {
      notesSearchQuery = e.target.value || '';
      renderNotesList();
    });
    document.getElementById('btn-clear-notes-search')?.addEventListener('click', () => {
      if (notesSearchBar) notesSearchBar.style.display = 'none';
      notesSearchQuery = '';
      if (notesSearchInput) notesSearchInput.value = '';
      renderNotesList();
    });

    // Text selection -> Floating underline/dictionary bar (desktop + Android/ChromeOS touch)
    const reader = document.getElementById('reader');
    let selChangeTimer = null;

    function syncSelectionFromWindow() {
      if (document.getElementById('study-panel')?.classList.contains('mobile-open') ||
          document.querySelector('.modal-backdrop.open')) {
        hideSelectionActions();
        return;
      }
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0 && reader) {
        const range = sel.getRangeAt(0);
        const common = range.commonAncestorContainer;
        const el = common.nodeType === 1 ? common : common.parentElement;
        if (el && reader.contains(el) && el.closest('.verse-text')) {
          savedSelectionRange = range.cloneRange();
          const rect = savedSelectionRange.getBoundingClientRect();
          hideVerseQuickBar();
          showSelectionActions(rect.left + rect.width / 2, rect.top, rect.bottom);
          return;
        }
      }
      hideSelectionActions();
    }

    function clearTextSelectionAfterAction() {
      clearTimeout(selChangeTimer);
      savedSelectionRange = null;
      try {
        window.getSelection()?.removeAllRanges();
      } catch (_) {}
      hideSelectionActions();
    }

    function openStudyTab(tabName) {
      const panel = document.getElementById('study-panel');
      panel?.classList.remove('panel-collapsed');
      document.querySelectorAll('.study-tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.study-tab-pane').forEach((p) => p.classList.remove('active'));
      document.querySelector(`.study-tab-btn[data-tab="${tabName}"]`)?.classList.add('active');
      document.getElementById(`tab-${tabName}`)?.classList.add('active');
      if (isMobilePhone()) {
        openMobileNotesDrawer();
      }
    }

    reader?.addEventListener('scroll', hideVerseQuickBar, { passive: true });
    document.addEventListener('click', (e) => {
      if (!e.target.closest?.('.verse') && !e.target.closest?.('#verse-quick-bar')) {
        hideVerseQuickBar();
      }
    });
    document.getElementById('btn-vq-note')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const v = verseQuickTarget || activeVerse;
      hideVerseQuickBar();
      setActiveVerse(v, true);
      const panel = document.getElementById('study-panel');
      if (isMobilePhone()) {
        panel?.classList.remove('panel-collapsed');
        document.querySelector('.study-tab-btn[data-tab="notes"]')?.classList.add('active');
        document.getElementById('tab-notes')?.classList.add('active');
        openMobileNotesDrawer();
      } else {
        if (panel?.classList.contains('panel-collapsed') || !document.getElementById('tab-notes')?.classList.contains('active')) {
          panel?.classList.remove('panel-collapsed');
          document.querySelectorAll('.study-tab-btn').forEach((b) => b.classList.remove('active'));
          document.querySelectorAll('.study-tab-pane').forEach((p) => p.classList.remove('active'));
          document.querySelector('.study-tab-btn[data-tab="notes"]')?.classList.add('active');
          document.getElementById('tab-notes')?.classList.add('active');
        }
        document.getElementById('my-note-editor')?.focus();
      }
    });
    document.getElementById('btn-xref-expand-all')?.addEventListener('click', () => {
      document.querySelectorAll('#xref-body .xref-group-card').forEach((el) => { el.open = true; });
    });
    document.getElementById('btn-xref-collapse-all')?.addEventListener('click', () => {
      document.querySelectorAll('#xref-body .xref-group-card').forEach((el) => { el.open = false; });
    });
    document.getElementById('btn-vq-xref')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const v = verseQuickTarget || activeVerse;
      hideVerseQuickBar();
      setActiveVerse(v);
      openXrefTab();
    });
    document.getElementById('btn-vq-symbol')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const v = verseQuickTarget || activeVerse;
      hideVerseQuickBar();
      openSymbolPicker(currentBook, currentChapter, v);
    });
    document.getElementById('btn-vq-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideVerseQuickBar();
    });

    document.addEventListener('selectionchange', () => {
      clearTimeout(selChangeTimer);
      selChangeTimer = setTimeout(syncSelectionFromWindow, 60);
    });

    // Block annoying Android/browser context menus everywhere except text inputs & note editor
    document.addEventListener('contextmenu', (e) => {
      if (e.target.closest?.('input, textarea, #my-note-editor')) return;
      e.preventDefault();
    });

    reader?.addEventListener('mouseup', () => {
      setTimeout(syncSelectionFromWindow, 10);
    });

    reader?.addEventListener('touchend', () => {
      setTimeout(syncSelectionFromWindow, 80);
    });

    const underlineBtn = document.getElementById('btn-sel-underline');
    underlineBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
    });
    underlineBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      applyHighlightToSelection();
    });
    document.getElementById('btn-sel-share')?.addEventListener('pointerdown', (e) => e.preventDefault());
    document.getElementById('btn-sel-share')?.addEventListener('click', () => {
      const range = savedSelectionRange || (window.getSelection()?.rangeCount > 0 ? window.getSelection().getRangeAt(0) : null);
      const text = range?.toString().trim() || window.getSelection()?.toString().trim();
      const common = range?.commonAncestorContainer;
      const vt = (common?.nodeType === 1 ? common : common?.parentElement)?.closest?.('.verse-text');
      const vNum = vt ? Number(vt.dataset.verse) : activeVerse;
      clearTextSelectionAfterAction();
      shareBibleText(text, currentBook, currentChapter, vNum, currentVersion);
    });
    document.getElementById('btn-sel-dict')?.addEventListener('pointerdown', (e) => e.preventDefault());
    document.getElementById('btn-sel-dict')?.addEventListener('click', () => {
      const text = savedSelectionRange?.toString().trim() || window.getSelection()?.toString().trim();
      clearTextSelectionAfterAction();
      if (text) {
        openStudyTab('dictionary');
        searchOnlineDictionary(text);
      }
    });

    document.getElementById('btn-sel-bibdict')?.addEventListener('pointerdown', (e) => e.preventDefault());
    document.getElementById('btn-sel-bibdict')?.addEventListener('click', () => {
      const text = savedSelectionRange?.toString().trim() || window.getSelection()?.toString().trim();
      clearTextSelectionAfterAction();
      if (text) {
        openStudyTab('bibdict');
        searchBiblicalDictionary(text);
      }
    });

    // Online Dictionary search
    document.getElementById('btn-dict-search')?.addEventListener('click', () => {
      searchOnlineDictionary(document.getElementById('dict-search-input')?.value);
    });
    document.getElementById('dict-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') searchOnlineDictionary(e.target.value);
    });

    // Biblical Dictionary search & import
    document.getElementById('btn-bibdict-search')?.addEventListener('click', () => {
      searchBiblicalDictionary(document.getElementById('bibdict-search-input')?.value);
    });
    document.getElementById('bibdict-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') searchBiblicalDictionary(e.target.value);
    });
    document.getElementById('btn-import-bibdict')?.addEventListener('click', () => {
      document.getElementById('import-bibdict-file')?.click();
    });
    document.getElementById('import-bibdict-file')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const readerFr = new FileReader();
      readerFr.onload = async () => {
        try {
          const raw = JSON.parse(readerFr.result);
          if (!Array.isArray(raw) || raw.length === 0) {
            alert('Il dizionario biblico deve essere un array JSON non vuoto.');
            return;
          }
          const name = file.name.replace(/\.json$/i, '');
          await AB27Storage.saveCustomBibDict(name, raw);
          customBibDict = { name, entries: raw };
          updateBibDictStatusUI();
          alert(`Dizionario Biblico "${name}" importato (${raw.length} voci).`);
        } catch (err) {
          alert(`Errore importazione dizionario biblico: ${err.message}`);
        }
      };
      readerFr.readAsText(file);
      e.target.value = '';
    });
    document.getElementById('btn-reset-bibdict')?.addEventListener('click', async () => {
      await AB27Storage.clearCustomBibDict();
      customBibDict = null;
      updateBibDictStatusUI();
    });

    // Bible text search
    document.getElementById('bible-search-input')?.addEventListener('input', (e) => {
      handleBibleSearch(e.target.value);
    });

    // Bookmarks
    document.getElementById('btn-add-bookmark')?.addEventListener('click', addBookmark);
    document.getElementById('btn-open-bookmarks')?.addEventListener('click', openBookmarksModal);
    document.getElementById('btn-close-bookmarks')?.addEventListener('click', () => {
      document.getElementById('bookmarks-modal')?.classList.remove('open');
    });

    // Highlights index popup
    document.getElementById('btn-open-highlights')?.addEventListener('click', openHighlightsModal);
    document.getElementById('btn-close-highlights')?.addEventListener('click', () => {
      document.getElementById('highlights-modal')?.classList.remove('open');
    });
    document.querySelectorAll('.highlights-scope-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        highlightsScope = btn.dataset.scope;
        document.querySelectorAll('.highlights-scope-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderHighlightsIndex();
      });
    });
    document.getElementById('highlights-search-input')?.addEventListener('input', (e) => {
      highlightsSearchQuery = e.target.value || '';
      renderHighlightsIndex();
    });

    // Symbols picker & grouped index popups
    document.getElementById('btn-open-symbol-picker')?.addEventListener('click', () => {
      openSymbolPicker(currentBook, currentChapter, activeVerse);
    });
    document.getElementById('btn-sel-symbol')?.addEventListener('pointerdown', (e) => e.preventDefault());
    document.getElementById('btn-sel-symbol')?.addEventListener('click', () => {
      const range = savedSelectionRange || (window.getSelection()?.rangeCount > 0 ? window.getSelection().getRangeAt(0) : null);
      const common = range?.commonAncestorContainer;
      const vt = (common?.nodeType === 1 ? common : common?.parentElement)?.closest?.('.verse-text');
      const targetVerse = vt ? Number(vt.dataset.verse) : activeVerse;
      clearTextSelectionAfterAction();
      openSymbolPicker(currentBook, currentChapter, targetVerse);
    });
    document.getElementById('btn-close-symbol-picker')?.addEventListener('click', () => {
      document.getElementById('symbol-picker-modal')?.classList.remove('open');
    });
    document.getElementById('btn-clear-verse-symbols')?.addEventListener('click', () => {
      if (!symbolPickerTarget) return;
      clearSymbolsOnVerse(symbolPickerTarget.book, symbolPickerTarget.chapter, symbolPickerTarget.verse);
      renderSymbolPickerGrid();
    });
    document.getElementById('btn-done-symbol-picker')?.addEventListener('click', () => {
      document.getElementById('symbol-picker-modal')?.classList.remove('open');
    });
    document.getElementById('btn-picker-open-index')?.addEventListener('click', () => {
      document.getElementById('symbol-picker-modal')?.classList.remove('open');
      openSymbolsIndexModal();
    });
    document.getElementById('btn-open-symbols-index')?.addEventListener('click', openSymbolsIndexModal);
    document.getElementById('btn-close-symbols-index')?.addEventListener('click', () => {
      document.getElementById('symbols-index-modal')?.classList.remove('open');
    });
    document.getElementById('symbols-search-input')?.addEventListener('input', (e) => {
      symbolsSearchQuery = e.target.value || '';
      renderSymbolsGroupedIndex();
    });
    document.getElementById('symbols-filter-select')?.addEventListener('change', (e) => {
      symbolsFilterId = e.target.value || 'all';
      renderSymbolsGroupedIndex();
    });
    document.getElementById('btn-symbols-expand-all')?.addEventListener('click', () => {
      symbolsAllExpanded = true;
      document.querySelectorAll('#symbols-index-list .symbol-group-card').forEach((el) => { el.open = true; });
    });
    document.getElementById('btn-symbols-collapse-all')?.addEventListener('click', () => {
      symbolsAllExpanded = false;
      document.querySelectorAll('#symbols-index-list .symbol-group-card').forEach((el) => { el.open = false; });
    });

    // Close modals when clicking on backdrop
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('open');
      });
    });

    // Import new Bible version
    document.getElementById('btn-import-version')?.addEventListener('click', () => {
      document.getElementById('import-version-file')?.click();
    });
    document.getElementById('import-version-file')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const readerFr = new FileReader();
      readerFr.onload = async () => {
        try {
          const raw = JSON.parse(readerFr.result);
          const fallbackName = file.name.replace(/\.json$/i, '');
          const { versionName, verses } = normalizeBibleRows(raw, fallbackName);
          if (verses.length === 0) {
            alert('Il file JSON non contiene versetti validi.');
            return;
          }
          await AB27Storage.saveBibleVersion(versionName, verses);
          availableVersions = await AB27Storage.listBibleVersions();
          await switchVersion(versionName, true);
          alert(`Versione "${versionName}" importata (${verses.length} versetti).`);
        } catch (err) {
          alert(`Errore importazione versione: ${err.message}`);
        }
      };
      readerFr.readAsText(file);
      e.target.value = '';
    });

    // Import replacement commentary
    document.getElementById('btn-import-commentary')?.addEventListener('click', () => {
      document.getElementById('import-commentary-file')?.click();
    });
    document.getElementById('import-commentary-file')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const readerFr = new FileReader();
      readerFr.onload = async () => {
        try {
          const raw = JSON.parse(readerFr.result);
          if (!Array.isArray(raw) || raw.length === 0) {
            alert('Il commentario deve essere un array JSON non vuoto.');
            return;
          }
          const name = file.name.replace(/\.json$/i, '');
          await AB27Storage.saveCustomCommentary(name, raw);
          customCommentary = { name, entries: raw };
          updateCommentaryStatusUI();
          updateCommentaryForVerse(currentBook, currentChapter, activeVerse);
          alert(`Commentario "${name}" importato (${raw.length} sezioni).`);
        } catch (err) {
          alert(`Errore importazione commentario: ${err.message}`);
        }
      };
      readerFr.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btn-reset-commentary')?.addEventListener('click', async () => {
      await AB27Storage.clearCustomCommentary();
      customCommentary = null;
      updateCommentaryStatusUI();
      updateCommentaryForVerse(currentBook, currentChapter, activeVerse);
    });

    // Cloud Sync Modal
    document.getElementById('btn-open-sync')?.addEventListener('click', () => {
      document.getElementById('sync-modal')?.classList.add('open');
      AB27DriveSync.refreshUI();
    });
    document.getElementById('btn-close-sync')?.addEventListener('click', () => {
      document.getElementById('sync-modal')?.classList.remove('open');
    });

    // Credits & QR Modal
    document.getElementById('btn-open-credits')?.addEventListener('click', () => {
      openCreditsModal();
    });
    document.getElementById('btn-close-credits')?.addEventListener('click', () => {
      document.getElementById('credits-modal')?.classList.remove('open');
    });

    // PWA Auto-install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const installBtn = document.getElementById('btn-install-pwa');
      if (installBtn) installBtn.style.display = 'inline-flex';
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      const installBtn = document.getElementById('btn-install-pwa');
      if (installBtn) installBtn.style.display = 'none';
    });
    document.getElementById('btn-install-pwa')?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (_) {}
      deferredInstallPrompt = null;
      const installBtn = document.getElementById('btn-install-pwa');
      if (installBtn) installBtn.style.display = 'none';
    });
  }

  function getCleanPwaUrl() {
    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (isLocal) return PUBLIC_PWA_URL;
    let cleanPath = location.pathname.replace(/\/index\.html$/i, '/');
    if (!cleanPath.endsWith('/')) cleanPath += '/';
    return `${location.origin}${cleanPath}`;
  }

  function openCreditsModal() {
    const modal = document.getElementById('credits-modal');
    const verEl = document.getElementById('credits-version-badge');
    const urlEl = document.getElementById('credits-download-url');
    const qrBox = document.getElementById('credits-qr-container');

    const targetUrl = getCleanPwaUrl();

    if (verEl) verEl.textContent = `v${APP_VERSION}`;
    if (urlEl) {
      urlEl.textContent = targetUrl;
      urlEl.href = targetUrl;
    }

    if (qrBox) {
      qrBox.innerHTML = '';
      if (typeof window.qrcode === 'function') {
        const qr = window.qrcode(0, 'M');
        qr.addData(targetUrl);
        qr.make();
        qrBox.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2 });
      } else {
        qrBox.innerHTML = `<div style="color:#0f172a;font-size:0.8rem;padding:0.5rem;">QR disponibile online su:<br><strong>${escapeHtml(targetUrl)}</strong></div>`;
      }
    }

    modal?.classList.add('open');
  }

  document.addEventListener('DOMContentLoaded', init);
})();

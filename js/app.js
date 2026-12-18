/**
 * ABible27 Main Application
 * PWA optimized for ChromeOS Tablet (full study workspace) and Android Phone (Bible + Notes only)
 */
(() => {
  const APP_VERSION = '1.3.6';
  const PUBLIC_PWA_URL = 'https://ambruno1968.github.io/ABible27/';
  const BUILT_IN_VERSIONS = [
    { name: 'NR 2006', url: './data/default_bible.json' },
    { name: 'Nuova Diodati', url: './data/nuova_diodati.json' },
    { name: 'Riveduta 2020', url: './data/riveduta_2020.json' }
  ];

  // --- STATE ---
  let books = [];
  let bookByCode66 = new Map();
  let bookByName = new Map();

  let availableVersions = [];
  let currentVersion = localStorage.getItem(AB27Storage.KEYS.ACTIVE_VERSION) || '';
  let currentVerses = [];

  let currentBook = localStorage.getItem(AB27Storage.KEYS.ACTIVE_BOOK) || 'Genesi';
  let currentChapter = parseInt(localStorage.getItem(AB27Storage.KEYS.ACTIVE_CHAPTER), 10) || 1;
  let activeVerse = 1;
  let autoHookNotes = localStorage.getItem(AB27Storage.KEYS.AUTO_HOOK) !== 'false';

  let currentTheme = localStorage.getItem(AB27Storage.KEYS.THEME) || 'dark';
  let currentFontSize = parseFloat(localStorage.getItem(AB27Storage.KEYS.FONT_SIZE)) || 1.12;

  let myNotes = AB27Storage.getJSON(AB27Storage.KEYS.MY_NOTES, {});
  let highlights = AB27Storage.getJSON(AB27Storage.KEYS.HIGHLIGHTS, {});
  let bookmarks = AB27Storage.getJSON(AB27Storage.KEYS.BOOKMARKS, []);

  let commentaryCache = new Map(); // bookId -> entries[]
  let customCommentary = null;     // { name, entries }
  let bibDictEntries = null;       // default Enciclopedia biblica entries[]
  let customBibDict = null;        // { name, entries }
  let savedSelectionRange = null;
  let noteSaveTimer = null;
  let notesScope = 'chapter'; // 'chapter' | 'all'
  let notesSearchQuery = '';

  // --- HELPERS ---
  const isMobilePhone = () => window.innerWidth < 768;

  function noteKey(book, chapter, verse) {
    return `${book}|${chapter}|${verse}`;
  }

  function highlightKey(version, book, chapter) {
    return `${version}|${book}|${chapter}`;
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
      renderBookmarks();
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

  function navigateTo(bookName, chapter, verse = 1) {
    currentBook = bookName;
    currentChapter = Number(chapter) || 1;
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_BOOK, currentBook);
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_CHAPTER, String(currentChapter));

    const bookSel = document.getElementById('book-select');
    if (bookSel) bookSel.value = currentBook;
    populateChapterSelector();
    renderChapter(currentChapter, verse);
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
  function renderChapter(chap, targetVerse = 1) {
    currentChapter = Number(chap);
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_BOOK, currentBook);
    localStorage.setItem(AB27Storage.KEYS.ACTIVE_CHAPTER, String(currentChapter));

    const reader = document.getElementById('reader');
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

      const hasNote = Boolean(myNotes[noteKey(currentBook, currentChapter, v.verse)]?.text?.trim());

      // Symbol at the start of the verse (NO text highlighting for notes)
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = hasNote ? 'verse-note-badge has-user-note' : 'verse-note-badge';
      badge.title = hasNote ? 'Apri nota del verso' : 'Aggiungi nota a questo verso';
      badge.textContent = hasNote ? '📝' : '';
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        setActiveVerse(v.verse, true);
        if (isMobilePhone()) {
          openMobileNotesDrawer();
        } else {
          document.getElementById('my-note-textarea')?.focus();
        }
      });

      const numSpan = document.createElement('span');
      numSpan.className = 'verse-number';
      numSpan.textContent = String(v.verse);

      const textSpan = document.createElement('span');
      textSpan.className = 'verse-text';
      textSpan.dataset.verse = String(v.verse);

      // Restore ABible26-style underlines if saved for this verse
      if (chapterHighlights[v.verse]) {
        textSpan.innerHTML = chapterHighlights[v.verse];
      } else {
        textSpan.textContent = v.text;
      }

      vDiv.appendChild(badge);
      vDiv.appendChild(numSpan);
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
    if (targetVerse > 1) {
      document.getElementById(`verse-${targetVerse}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      reader.scrollTop = 0;
    }
    renderNotesList();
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

    if (verseTextEl.querySelector('.highlighted')) {
      highlights[key][vNum] = verseTextEl.innerHTML;
    } else {
      delete highlights[key][vNum];
      if (Object.keys(highlights[key]).length === 0) delete highlights[key];
    }
    AB27Storage.setJSON(AB27Storage.KEYS.HIGHLIGHTS, highlights);
    AB27DriveSync.notifyLocalChange();
  }

  // --- PARALLEL "LE MIE NOTE" WINDOW ---
  function loadNoteIntoEditor(book, chapter, verse) {
    const refBadge = document.getElementById('note-target-ref');
    const textarea = document.getElementById('my-note-textarea');
    const deleteBtn = document.getElementById('btn-delete-note');
    const statusEl = document.getElementById('note-save-status');
    if (!refBadge || !textarea) return;

    refBadge.textContent = `${book} ${chapter}:${verse}`;
    textarea.dataset.book = book;
    textarea.dataset.chapter = String(chapter);
    textarea.dataset.verse = String(verse);

    const existing = myNotes[noteKey(book, chapter, verse)];
    textarea.value = existing?.text || '';
    if (deleteBtn) deleteBtn.style.display = existing?.text ? 'inline-flex' : 'none';
    if (statusEl) statusEl.textContent = existing?.updatedAt ? 'Salvata' : 'Nessuna nota';
  }

  function saveCurrentEditorNote() {
    const textarea = document.getElementById('my-note-textarea');
    if (!textarea) return;
    const book = textarea.dataset.book || currentBook;
    const chapter = Number(textarea.dataset.chapter) || currentChapter;
    const verse = Number(textarea.dataset.verse) || activeVerse;
    const text = textarea.value.trim();
    const key = noteKey(book, chapter, verse);

    if (text) {
      myNotes[key] = {
        book,
        chapter,
        verse,
        text,
        updatedAt: new Date().toISOString()
      };
    } else {
      delete myNotes[key];
    }

    AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, myNotes);
    AB27DriveSync.notifyLocalChange();
    updateVerseNoteBadge(book, chapter, verse, Boolean(text));
    renderNotesList();

    const deleteBtn = document.getElementById('btn-delete-note');
    if (deleteBtn) deleteBtn.style.display = text ? 'inline-flex' : 'none';
    const statusEl = document.getElementById('note-save-status');
    if (statusEl) statusEl.textContent = text ? '✓ Salvata' : 'Nota rimossa';
  }

  function updateVerseNoteBadge(book, chapter, verse, hasNote) {
    if (book !== currentBook || chapter !== currentChapter) return;
    const vDiv = document.getElementById(`verse-${verse}`);
    const badge = vDiv?.querySelector('.verse-note-badge');
    if (!badge) return;
    badge.className = hasNote ? 'verse-note-badge has-user-note' : 'verse-note-badge';
    badge.textContent = hasNote ? '📝' : '';
    badge.title = hasNote ? 'Apri nota del verso' : 'Aggiungi nota a questo verso';
  }

  function renderNotesList() {
    const list = document.getElementById('notes-list');
    if (!list) return;

    const q = notesSearchQuery.trim().toLowerCase();
    const entries = Object.values(myNotes).filter((n) => {
      if (!n?.text) return false;
      if (q) {
        const ref = `${n.book} ${n.chapter}:${n.verse}`.toLowerCase();
        return n.text.toLowerCase().includes(q) || ref.includes(q);
      }
      if (notesScope === 'chapter') {
        return n.book === currentBook && Number(n.chapter) === currentChapter;
      }
      return true;
    });

    entries.sort((a, b) => {
      if (a.book === b.book && a.chapter === b.chapter) return a.verse - b.verse;
      return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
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
      const card = document.createElement('div');
      card.className = 'note-card';
      card.innerHTML = `
        <div class="note-card-ref">📝 ${n.book} ${n.chapter}:${n.verse}</div>
        <div class="note-card-preview">${escapeHtml(n.text)}</div>
      `;
      card.addEventListener('click', () => {
        if (n.book !== currentBook || Number(n.chapter) !== currentChapter) {
          navigateTo(n.book, n.chapter, n.verse);
        } else {
          setActiveVerse(n.verse, true);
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
          const res = await fetch(`./data/commentary/mh_${meta.id}.json`);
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
    bodyEl.textContent = entry.c ?? entry.content ?? entry.text ?? '';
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
    const query = (rawQuery || '').trim();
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

  // --- BOOKMARKS ---
  function addBookmark() {
    const exists = bookmarks.some(
      (b) => b.book === currentBook && b.chapter === currentChapter && b.verse === activeVerse
    );
    if (!exists) {
      bookmarks.unshift({
        book: currentBook,
        chapter: currentChapter,
        verse: activeVerse,
        createdAt: new Date().toISOString()
      });
      AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, bookmarks);
      AB27DriveSync.notifyLocalChange();
      renderBookmarks();
    }
  }

  function renderBookmarks() {
    const list = document.getElementById('bookmarks-list');
    if (!list) return;
    if (bookmarks.length === 0) {
      list.innerHTML = '<div class="empty-note-list">Nessun segnalibro.</div>';
      return;
    }
    list.innerHTML = '';
    bookmarks.forEach((b, idx) => {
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
        };
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') commitRename();
          if (ev.key === 'Escape') {
            committed = true;
            renderBookmarks();
          }
        });
        input.addEventListener('blur', commitRename);
      };
      row.querySelector('.btn-remove-bookmark').onclick = () => {
        bookmarks.splice(idx, 1);
        AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, bookmarks);
        AB27DriveSync.notifyLocalChange();
        renderBookmarks();
      };
      list.appendChild(row);
    });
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

    const barWidth = 340;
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
    renderChapter(currentChapter, activeVerse);
    renderBookmarks();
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
    document.getElementById('btn-prev-chap')?.addEventListener('click', navigatePrevChapter);
    document.getElementById('btn-next-chap')?.addEventListener('click', navigateNextChapter);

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

    // Study panel tabs (Tablet/Desktop)
    document.querySelectorAll('.study-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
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

    const noteTextarea = document.getElementById('my-note-textarea');
    noteTextarea?.addEventListener('input', () => {
      const statusEl = document.getElementById('note-save-status');
      if (statusEl) statusEl.textContent = 'Salvataggio...';
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(saveCurrentEditorNote, 400);
    });

    document.getElementById('btn-save-note')?.addEventListener('click', saveCurrentEditorNote);
    document.getElementById('btn-delete-note')?.addEventListener('click', () => {
      if (noteTextarea && confirm('Eliminare la nota di questo verso?')) {
        noteTextarea.value = '';
        saveCurrentEditorNote();
      }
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
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0 && reader) {
        const range = sel.getRangeAt(0);
        const common = range.commonAncestorContainer;
        const el = common.nodeType === 1 ? common : common.parentElement;
        if (el && reader.contains(el) && el.closest('.verse-text')) {
          savedSelectionRange = range.cloneRange();
          const rect = savedSelectionRange.getBoundingClientRect();
          showSelectionActions(rect.left + rect.width / 2, rect.top, rect.bottom);
          return;
        }
      }
      hideSelectionActions();
    }

    document.addEventListener('selectionchange', () => {
      clearTimeout(selChangeTimer);
      selChangeTimer = setTimeout(syncSelectionFromWindow, 60);
    });

    reader?.addEventListener('contextmenu', (e) => {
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
    document.getElementById('btn-sel-dict')?.addEventListener('pointerdown', (e) => e.preventDefault());
    document.getElementById('btn-sel-dict')?.addEventListener('click', () => {
      const text = savedSelectionRange?.toString().trim() || window.getSelection()?.toString().trim();
      hideSelectionActions();
      if (text) {
        if (isMobilePhone()) openMobileNotesDrawer();
        document.querySelector('.study-tab-btn[data-tab="dictionary"]')?.click();
        searchOnlineDictionary(text);
      }
    });

    document.getElementById('btn-sel-bibdict')?.addEventListener('pointerdown', (e) => e.preventDefault());
    document.getElementById('btn-sel-bibdict')?.addEventListener('click', () => {
      const text = savedSelectionRange?.toString().trim() || window.getSelection()?.toString().trim();
      hideSelectionActions();
      if (text) {
        if (isMobilePhone()) openMobileNotesDrawer();
        document.querySelector('.study-tab-btn[data-tab="bibdict"]')?.click();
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
  }

  function openCreditsModal() {
    const modal = document.getElementById('credits-modal');
    const verEl = document.getElementById('credits-version-badge');
    const urlEl = document.getElementById('credits-download-url');
    const qrBox = document.getElementById('credits-qr-container');

    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const targetUrl = isLocal ? PUBLIC_PWA_URL : `${location.origin}${location.pathname}`;

    if (verEl) verEl.textContent = `v${APP_VERSION}`;
    if (urlEl) {
      urlEl.textContent = targetUrl;
      urlEl.href = targetUrl;
    }

    if (qrBox) {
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

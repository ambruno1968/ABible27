/**
 * ABible27 Storage Layer
 * - IndexedDB for large datasets (Bible versions, custom replacement commentary)
 * - localStorage for user notes ("Le mie note"), underlines, bookmarks, and preferences
 */
const AB27Storage = (() => {
  const DB_NAME = 'ABible27_IDB';
  const DB_VERSION = 2;
  const STORE_VERSIONS = 'versions';
  const STORE_COMMENTARY = 'custom_commentary';
  const STORE_BIBDICT = 'custom_bibdict';

  const KEYS = {
    THEME: 'ABible27_theme',
    FONT_SIZE: 'ABible27_fontSize',
    ACTIVE_VERSION: 'ABible27_activeVersion',
    ACTIVE_BOOK: 'ABible27_activeBook',
    ACTIVE_CHAPTER: 'ABible27_activeChapter',
    MY_NOTES: 'ABible27_myNotes',
    HIGHLIGHTS: 'ABible27_highlights',
    BOOKMARKS: 'ABible27_bookmarks',
    VERSE_SYMBOLS: 'ABible27_verseSymbols',
    SYMBOL_LABELS: 'ABible27_symbolLabels',
    SYMBOL_ORDER: 'ABible27_symbolOrder',
    NAV_HISTORY: 'ABible27_navHistory',
    AUTO_HOOK: 'ABible27_autoHookNotes',
    CLIENT_ID: 'ABible27_google_clientId',
    GOOGLE_SESSION: 'ABible27_google_session',
    LAST_SYNC: 'ABible27_last_sync_time'
  };

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_VERSIONS)) {
          db.createObjectStore(STORE_VERSIONS, { keyPath: 'name' });
        }
        if (!db.objectStoreNames.contains(STORE_COMMENTARY)) {
          db.createObjectStore(STORE_COMMENTARY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BIBDICT)) {
          db.createObjectStore(STORE_BIBDICT, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onblocked = () => {
        reject(new Error('Database bloccato da un\'altra scheda aperta. Chiudi le altre schede di ABible27 e ricarica.'));
      };
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function saveBibleVersion(name, verses) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_VERSIONS, 'readwrite');
      tx.objectStore(STORE_VERSIONS).put({ name, verses, addedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getBibleVersion(name) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_VERSIONS, 'readonly');
      const req = tx.objectStore(STORE_VERSIONS).get(name);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function listBibleVersions() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_VERSIONS, 'readonly');
      const req = tx.objectStore(STORE_VERSIONS).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteBibleVersion(name) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_VERSIONS, 'readwrite');
      tx.objectStore(STORE_VERSIONS).delete(name);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function saveCustomCommentary(name, entries) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COMMENTARY, 'readwrite');
      tx.objectStore(STORE_COMMENTARY).put({
        id: 'active',
        name,
        entries,
        importedAt: new Date().toISOString()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getCustomCommentary() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COMMENTARY, 'readonly');
      const req = tx.objectStore(STORE_COMMENTARY).get('active');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function clearCustomCommentary() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COMMENTARY, 'readwrite');
      tx.objectStore(STORE_COMMENTARY).delete('active');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function saveCustomBibDict(name, entries) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BIBDICT, 'readwrite');
      tx.objectStore(STORE_BIBDICT).put({
        id: 'active',
        name,
        entries,
        importedAt: new Date().toISOString()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getCustomBibDict() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BIBDICT, 'readonly');
      const req = tx.objectStore(STORE_BIBDICT).get('active');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function clearCustomBibDict() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BIBDICT, 'readwrite');
      tx.objectStore(STORE_BIBDICT).delete('active');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function getJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function setJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  return {
    KEYS,
    saveBibleVersion,
    getBibleVersion,
    listBibleVersions,
    deleteBibleVersion,
    saveCustomCommentary,
    getCustomCommentary,
    clearCustomCommentary,
    saveCustomBibDict,
    getCustomBibDict,
    clearCustomBibDict,
    getJSON,
    setJSON
  };
})();

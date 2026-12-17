/**
 * ABible27 Google Drive Cloud Sync (PWA via Google Identity Services)
 * Syncs "Le mie note", underlines (highlights), and bookmarks to abible27_notes_sync.json
 */
const AB27DriveSync = (() => {
  const DRIVE_FILE_NAME = 'abible27_notes_sync.json';
  const SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';

  let accessToken = null;
  let tokenExpiresAt = 0;
  let tokenClient = null;
  let currentUser = null;
  let onDataAppliedCallback = null;

  function setStatus(msg, type = 'info') {
    const el = document.getElementById('sync-status-msg');
    if (!el) return;
    el.textContent = msg;
    el.className = `sync-status ${type}`;
    el.style.display = 'block';
  }

  function updateLastSyncUI() {
    const el = document.getElementById('sync-last-time');
    if (!el) return;
    const iso = localStorage.getItem(AB27Storage.KEYS.LAST_SYNC);
    if (!iso) {
      el.textContent = 'Ultima sincronizzazione: Mai';
      return;
    }
    const dt = new Date(iso);
    el.textContent = `Ultima sincronizzazione: ${dt.toLocaleDateString('it-IT')} ${dt.toLocaleTimeString('it-IT')}`;
  }

  function refreshUI() {
    const savedId = localStorage.getItem(AB27Storage.KEYS.CLIENT_ID) || '';
    const input = document.getElementById('sync-client-id-input');
    if (input && !input.value) input.value = savedId;

    const disconnected = document.getElementById('sync-account-disconnected');
    const connected = document.getElementById('sync-account-connected');
    const isAuthed = Boolean(accessToken && Date.now() < tokenExpiresAt);

    if (disconnected && connected) {
      disconnected.style.display = isAuthed ? 'none' : 'block';
      connected.style.display = isAuthed ? 'block' : 'none';
    }

    if (isAuthed && currentUser) {
      const nameEl = document.getElementById('sync-user-name');
      const emailEl = document.getElementById('sync-user-email');
      const avatarEl = document.getElementById('sync-user-avatar');
      if (nameEl) nameEl.textContent = currentUser.name || 'Utente Google';
      if (emailEl) emailEl.textContent = currentUser.email || 'Collegato';
      if (avatarEl && currentUser.picture) {
        avatarEl.src = currentUser.picture;
        avatarEl.style.display = 'block';
      }
    }
    updateLastSyncUI();
  }

  async function fetchUserInfo(token) {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        currentUser = await res.json();
      }
    } catch (_) {}
  }

  function login() {
    const input = document.getElementById('sync-client-id-input');
    const clientId = (input?.value || '').trim() || localStorage.getItem(AB27Storage.KEYS.CLIENT_ID) || '';
    if (!clientId) {
      setStatus('Inserisci il tuo Client ID Google OAuth per attivare la sincronizzazione.', 'error');
      return;
    }
    localStorage.setItem(AB27Storage.KEYS.CLIENT_ID, clientId);

    if (!window.google?.accounts?.oauth2) {
      setStatus('Servizio Google Identity non ancora caricato. Verifica la connessione internet e riprova.', 'error');
      return;
    }

    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: async (resp) => {
        if (resp.error) {
          setStatus(`Errore accesso Google: ${resp.error}`, 'error');
          return;
        }
        accessToken = resp.access_token;
        tokenExpiresAt = Date.now() + ((resp.expires_in || 3600) - 60) * 1000;
        await fetchUserInfo(accessToken);
        refreshUI();
        setStatus('✓ Account Google collegato! Ora puoi sincronizzare "Le mie note".', 'success');
      }
    });

    tokenClient.requestAccessToken({ prompt: 'consent' });
  }

  function logout() {
    if (accessToken && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    }
    accessToken = null;
    tokenExpiresAt = 0;
    currentUser = null;
    refreshUI();
    setStatus('Account Google disconnesso.', 'info');
  }

  function ensureToken() {
    if (!accessToken || Date.now() >= tokenExpiresAt) {
      setStatus('Accedi prima con il tuo account Google.', 'error');
      return false;
    }
    return true;
  }

  function buildPayload() {
    return {
      app: 'ABible27',
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      myNotes: AB27Storage.getJSON(AB27Storage.KEYS.MY_NOTES, {}),
      highlights: AB27Storage.getJSON(AB27Storage.KEYS.HIGHLIGHTS, {}),
      bookmarks: AB27Storage.getJSON(AB27Storage.KEYS.BOOKMARKS, [])
    };
  }

  function applyPayload(data) {
    if (!data || typeof data !== 'object') return;
    if (data.myNotes) AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, data.myNotes);
    if (data.highlights) AB27Storage.setJSON(AB27Storage.KEYS.HIGHLIGHTS, data.highlights);
    if (Array.isArray(data.bookmarks)) AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, data.bookmarks);
    if (onDataAppliedCallback) onDataAppliedCallback();
  }

  function mergePayloads(local, remote) {
    const mergedNotes = { ...(remote.myNotes || {}), ...(local.myNotes || {}) };
    // Keep newer updatedAt if both exist
    for (const key of Object.keys(remote.myNotes || {})) {
      const rNote = remote.myNotes[key];
      const lNote = local.myNotes?.[key];
      if (lNote && rNote && new Date(rNote.updatedAt || 0) > new Date(lNote.updatedAt || 0)) {
        mergedNotes[key] = rNote;
      }
    }

    const mergedHighlights = { ...(remote.highlights || {}), ...(local.highlights || {}) };
    const bookmarkMap = new Map();
    for (const b of [...(remote.bookmarks || []), ...(local.bookmarks || [])]) {
      bookmarkMap.set(`${b.book}|${b.chapter}|${b.verse}`, b);
    }

    return {
      app: 'ABible27',
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      myNotes: mergedNotes,
      highlights: mergedHighlights,
      bookmarks: Array.from(bookmarkMap.values())
    };
  }

  async function findDriveFile() {
    const q = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) throw new Error(`Drive search HTTP ${res.status}`);
    const data = await res.json();
    return data.files?.[0] || null;
  }

  async function downloadDriveFile(fileId) {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) throw new Error(`Drive download HTTP ${res.status}`);
    return res.json();
  }

  async function uploadDriveFile(payload, existingFileId = null) {
    const metadata = { name: DRIVE_FILE_NAME, mimeType: 'application/json' };
    const boundary = 'ab27_boundary_' + Date.now();
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(metadata),
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(payload, null, 2),
      `--${boundary}--`
    ].join('\r\n');

    const url = existingFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

    const res = await fetch(url, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body
    });
    if (!res.ok) throw new Error(`Drive upload HTTP ${res.status}`);
    return res.json();
  }

  async function syncMerge() {
    if (!ensureToken()) return;
    setStatus('Sincronizzazione in corso...', 'info');
    try {
      const existing = await findDriveFile();
      const local = buildPayload();
      let finalPayload = local;
      if (existing) {
        const remote = await downloadDriveFile(existing.id);
        finalPayload = mergePayloads(local, remote);
        applyPayload(finalPayload);
      }
      await uploadDriveFile(finalPayload, existing?.id || null);
      localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
      updateLastSyncUI();
      setStatus('✓ Sincronizzazione (Unisci) completata su Google Drive.', 'success');
    } catch (err) {
      setStatus(`Errore sincronizzazione: ${err.message}`, 'error');
    }
  }

  async function pushToDrive() {
    if (!ensureToken()) return;
    setStatus('Caricamento su Google Drive...', 'info');
    try {
      const existing = await findDriveFile();
      await uploadDriveFile(buildPayload(), existing?.id || null);
      localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
      updateLastSyncUI();
      setStatus('✓ Backup caricato su Google Drive.', 'success');
    } catch (err) {
      setStatus(`Errore caricamento: ${err.message}`, 'error');
    }
  }

  async function pullFromDrive() {
    if (!ensureToken()) return;
    setStatus('Scaricamento da Google Drive...', 'info');
    try {
      const existing = await findDriveFile();
      if (!existing) {
        setStatus('Nessun file di backup trovato su Google Drive.', 'error');
        return;
      }
      const remote = await downloadDriveFile(existing.id);
      applyPayload(remote);
      localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
      updateLastSyncUI();
      setStatus('✓ Note e sottolineature ripristinate da Google Drive.', 'success');
    } catch (err) {
      setStatus(`Errore scaricamento: ${err.message}`, 'error');
    }
  }

  function exportLocalBackup() {
    const payload = buildPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `abible27_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('✓ Backup locale esportato.', 'success');
  }

  function importLocalBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        applyPayload(data);
        setStatus('✓ Backup locale importato con successo.', 'success');
      } catch (err) {
        setStatus(`File backup non valido: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
  }

  function init(onDataApplied) {
    onDataAppliedCallback = onDataApplied;
    document.getElementById('btn-google-login')?.addEventListener('click', login);
    document.getElementById('btn-google-logout')?.addEventListener('click', logout);
    document.getElementById('btn-sync-now')?.addEventListener('click', syncMerge);
    document.getElementById('btn-sync-push')?.addEventListener('click', pushToDrive);
    document.getElementById('btn-sync-pull')?.addEventListener('click', pullFromDrive);
    document.getElementById('btn-export-local')?.addEventListener('click', exportLocalBackup);
    document.getElementById('btn-import-local')?.addEventListener('click', () => {
      document.getElementById('sync-import-file-input')?.click();
    });
    document.getElementById('sync-import-file-input')?.addEventListener('change', (e) => {
      importLocalBackup(e.target.files[0]);
      e.target.value = '';
    });
    refreshUI();
  }

  return { init, refreshUI };
})();

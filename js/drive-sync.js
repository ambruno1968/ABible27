/**
 * ABible27 Google Drive Cloud Sync (PWA via Google Identity Services)
 * Syncs "Le mie note", underlines (highlights), and bookmarks to abible27_notes_sync.json
 */
const AB27DriveSync = (() => {
  const DEFAULT_CLIENT_ID = '1052220339016-73rfh5oqv1076um2h8lh4enlu1dfdihb.apps.googleusercontent.com';
  const DRIVE_FOLDER_NAME = 'ABible27';
  const DRIVE_DOCS_FOLDER_NAME = 'DOCUMENTI';
  const DRIVE_FILE_NAME = 'abible27_notes_sync.json';
  const SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';

  let accessToken = null;
  let tokenExpiresAt = 0;
  let tokenClient = null;
  let currentUser = null;
  let onDataAppliedCallback = null;
  let silentRefreshTimer = null;
  let silentRefreshPromise = null;
  let syncInFlight = false;
  let pendingPushTimer = null;
  let periodicSyncTimer = null;
  let startupSyncDone = false;
  let cachedFolderId = null;
  let cachedDocsFolderId = null;
  let cachedFileId = null;
  let hasPendingLocalChanges = false;
  let pendingFollowUpPush = false;
  let lastSyncVisualState = 'idle'; // 'idle' | 'syncing' | 'ok' | 'error'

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
    const savedId = localStorage.getItem(AB27Storage.KEYS.CLIENT_ID) || DEFAULT_CLIENT_ID;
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

    const rawLabel = currentUser?.given_name || currentUser?.name || currentUser?.email?.split('@')[0] || 'Connesso';
    const shortLabel = rawLabel.length > 16 ? `${rawLabel.slice(0, 15)}…` : rawLabel;
    ['btn-open-sync', 'm-btn-sync'].forEach((id) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.classList.remove('cloud-connected', 'cloud-syncing', 'cloud-error');
      if (isAuthed) {
        if (lastSyncVisualState === 'syncing') {
          btn.classList.add('cloud-syncing');
          btn.textContent = `🔄 ${shortLabel}`;
          btn.title = 'Controllo / sincronizzazione in corso...';
        } else if (lastSyncVisualState === 'error') {
          btn.classList.add('cloud-error');
          btn.textContent = `⚠️ ${shortLabel}`;
          btn.title = 'Errore sincronizzazione Cloud — clicca per dettagli';
        } else {
          btn.classList.add('cloud-connected');
          btn.textContent = `🟢 ${shortLabel}`;
          btn.title = currentUser?.email ? `Connesso e sincronizzato: ${currentUser.email}` : 'Connesso a Google Drive';
        }
      } else {
        btn.textContent = '☁️ Cloud';
        btn.title = 'Cloud Google Drive';
      }
    });
    updateLastSyncUI();
  }

  function setSyncVisualState(state) {
    lastSyncVisualState = state;
    refreshUI();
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

  function clearProactiveRefresh() {
    if (silentRefreshTimer) {
      clearTimeout(silentRefreshTimer);
      silentRefreshTimer = null;
    }
  }

  function scheduleProactiveRefresh() {
    clearProactiveRefresh();
    if (!tokenExpiresAt || !currentUser) return;
    // Refresh 3 minutes before expiry (min 15s delay)
    const delay = Math.max(15000, tokenExpiresAt - Date.now() - 180000);
    silentRefreshTimer = setTimeout(() => {
      if (currentUser && navigator.onLine !== false) {
        requestTokenSilentAsync();
      }
    }, delay);
  }

  function saveSession() {
    if (!accessToken) return;
    AB27Storage.setJSON(AB27Storage.KEYS.GOOGLE_SESSION, {
      accessToken,
      tokenExpiresAt,
      user: currentUser
    });
  }

  function restoreSession() {
    const saved = AB27Storage.getJSON(AB27Storage.KEYS.GOOGLE_SESSION, null);
    if (!saved) return;
    currentUser = saved.user || null;
    if (saved.accessToken && saved.tokenExpiresAt && Date.now() < saved.tokenExpiresAt) {
      accessToken = saved.accessToken;
      tokenExpiresAt = saved.tokenExpiresAt;
      scheduleProactiveRefresh();
    } else if (saved.user) {
      // Token expired: attempt silent refresh once GIS script finishes loading
      scheduleSilentRefresh();
    }
  }

  function scheduleSilentRefresh(retries = 20) {
    if (window.google?.accounts?.oauth2) {
      requestTokenSilentAsync().then((ok) => {
        if (ok && !startupSyncDone) {
          startupSyncDone = true;
          syncCloudPriority({ silent: true });
        }
      });
      return;
    }
    if (retries > 0) {
      setTimeout(() => scheduleSilentRefresh(retries - 1), 500);
    }
  }

  function getClientId() {
    const input = document.getElementById('sync-client-id-input');
    return (input?.value || '').trim() || localStorage.getItem(AB27Storage.KEYS.CLIENT_ID) || DEFAULT_CLIENT_ID;
  }

  function initClient(clientId, onSuccess, onError) {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: async (resp) => {
        if (resp.error) {
          if (onError) onError(resp.error);
          else if (onSuccess) setStatus(`Errore accesso Google: ${resp.error}`, 'error');
          return;
        }
        accessToken = resp.access_token;
        tokenExpiresAt = Date.now() + ((resp.expires_in || 3600) - 60) * 1000;
        await fetchUserInfo(accessToken);
        saveSession();
        scheduleProactiveRefresh();
        refreshUI();
        if (onSuccess) onSuccess();
      },
      error_callback: (err) => {
        if (onError) onError(err?.type || err?.message || 'oauth_error');
      }
    });
    return tokenClient;
  }

  function requestTokenSilentAsync() {
    if (!window.google?.accounts?.oauth2 || !currentUser) return Promise.resolve(false);
    if (silentRefreshPromise) return silentRefreshPromise;

    silentRefreshPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        silentRefreshPromise = null;
        resolve(ok);
      };
      const timeoutId = setTimeout(() => finish(false), 8000);

      const client = initClient(
        getClientId(),
        () => finish(true),
        () => finish(false)
      );
      try {
        client.requestAccessToken({
          prompt: '',
          login_hint: currentUser.email || undefined
        });
      } catch (_) {
        finish(false);
      }
    });

    return silentRefreshPromise;
  }

  function login() {
    const clientId = getClientId();
    localStorage.setItem(AB27Storage.KEYS.CLIENT_ID, clientId);

    if (!window.google?.accounts?.oauth2) {
      setStatus('Servizio Google Identity non ancora caricato. Verifica la connessione internet e riprova.', 'error');
      return;
    }

    initClient(clientId, () => {
      startupSyncDone = true;
      setStatus('✓ Account Google collegato! Sincronizzazione automatica in corso...', 'info');
      if (hasPendingLocalChanges) {
        pushToDrive();
      } else {
        syncCloudPriority();
      }
    });

    tokenClient.requestAccessToken({
      prompt: currentUser ? '' : 'consent',
      login_hint: currentUser?.email || undefined
    });
  }

  function logout() {
    clearProactiveRefresh();
    if (pendingPushTimer) {
      clearTimeout(pendingPushTimer);
      pendingPushTimer = null;
    }
    if (accessToken && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    }
    accessToken = null;
    tokenExpiresAt = 0;
    currentUser = null;
    cachedFolderId = null;
    cachedDocsFolderId = null;
    cachedFileId = null;
    hasPendingLocalChanges = false;
    localStorage.removeItem(AB27Storage.KEYS.GOOGLE_SESSION);
    refreshUI();
    setStatus('Account Google disconnesso.', 'info');
  }

  async function ensureToken(silent = false) {
    if (accessToken && Date.now() < tokenExpiresAt - 15000) {
      return true;
    }
    if (currentUser && window.google?.accounts?.oauth2) {
      if (!silent) setStatus('Rinnovo sessione Google...', 'info');
      const refreshed = await requestTokenSilentAsync();
      if (refreshed && accessToken && Date.now() < tokenExpiresAt) {
        return true;
      }
      refreshUI();
      if (!silent) setStatus('Sessione Google scaduta. Clicca "Accedi con Google" per ricollegarti.', 'error');
      return false;
    }
    if (!silent) setStatus('Accedi prima con il tuo account Google.', 'error');
    return false;
  }

  function buildPayload() {
    return {
      app: 'ABible27',
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      myNotes: AB27Storage.getJSON(AB27Storage.KEYS.MY_NOTES, {}),
      highlights: AB27Storage.getJSON(AB27Storage.KEYS.HIGHLIGHTS, {}),
      bookmarks: AB27Storage.getJSON(AB27Storage.KEYS.BOOKMARKS, []),
      verseSymbols: AB27Storage.getJSON(AB27Storage.KEYS.VERSE_SYMBOLS, {}),
      symbolLabels: AB27Storage.getJSON(AB27Storage.KEYS.SYMBOL_LABELS, {}),
      symbolOrder: AB27Storage.getJSON(AB27Storage.KEYS.SYMBOL_ORDER, [])
    };
  }

  function applyPayload(data) {
    if (!data || typeof data !== 'object') return;
    AB27Storage.setJSON(AB27Storage.KEYS.MY_NOTES, (data.myNotes && typeof data.myNotes === 'object') ? data.myNotes : {});
    AB27Storage.setJSON(AB27Storage.KEYS.HIGHLIGHTS, (data.highlights && typeof data.highlights === 'object') ? data.highlights : {});
    AB27Storage.setJSON(AB27Storage.KEYS.BOOKMARKS, Array.isArray(data.bookmarks) ? data.bookmarks : []);
    if (data.verseSymbols && typeof data.verseSymbols === 'object') {
      AB27Storage.setJSON(AB27Storage.KEYS.VERSE_SYMBOLS, data.verseSymbols);
    }
    if (data.symbolLabels && typeof data.symbolLabels === 'object') {
      AB27Storage.setJSON(AB27Storage.KEYS.SYMBOL_LABELS, data.symbolLabels);
    }
    if (Array.isArray(data.symbolOrder)) {
      AB27Storage.setJSON(AB27Storage.KEYS.SYMBOL_ORDER, data.symbolOrder);
    }
    hasPendingLocalChanges = false;
    if (onDataAppliedCallback) onDataAppliedCallback();
  }

  async function driveFetch(url, options = {}, retryOn401 = true) {
    const headers = {
      ...(options.headers || {}),
      Authorization: `Bearer ${accessToken}`
    };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 && retryOn401 && currentUser && window.google?.accounts?.oauth2) {
      accessToken = null;
      tokenExpiresAt = 0;
      const refreshed = await requestTokenSilentAsync();
      if (refreshed && accessToken) {
        return driveFetch(url, options, false);
      }
      refreshUI();
    }
    return res;
  }

  async function ensureDriveFolder() {
    if (cachedFolderId) return cachedFolderId;
    const q = encodeURIComponent(`name='${DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
    if (!res.ok) throw new Error(`Drive folder search HTTP ${res.status}`);
    const data = await res.json();
    if (data.files?.[0]?.id) {
      cachedFolderId = data.files[0].id;
      return cachedFolderId;
    }

    const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    });
    if (!createRes.ok) throw new Error(`Drive folder create HTTP ${createRes.status}`);
    const created = await createRes.json();
    cachedFolderId = created.id;
    return cachedFolderId;
  }

  async function ensureDriveDocsFolder() {
    if (cachedDocsFolderId) return cachedDocsFolderId;
    const parentId = await ensureDriveFolder();
    const q = encodeURIComponent(
      `name='${DRIVE_DOCS_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`
    );
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
    if (!res.ok) throw new Error(`Drive subfolder search HTTP ${res.status}`);
    const data = await res.json();
    if (data.files?.[0]?.id) {
      cachedDocsFolderId = data.files[0].id;
      return cachedDocsFolderId;
    }

    const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_DOCS_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId]
      })
    });
    if (!createRes.ok) throw new Error(`Drive subfolder create HTTP ${createRes.status}`);
    const created = await createRes.json();
    cachedDocsFolderId = created.id;
    return cachedDocsFolderId;
  }

  function isConnected() {
    return Boolean(currentUser && accessToken && Date.now() < tokenExpiresAt);
  }

  async function uploadAttachment(file) {
    if (!(await ensureToken(false))) {
      throw new Error('Accedi prima al Cloud Google Drive per allegare file.');
    }
    const folderId = await ensureDriveDocsFolder();
    const metadata = {
      name: file.name,
      parents: [folderId]
    };
    const formData = new FormData();
    formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    formData.append('file', file, file.name);

    const res = await driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink',
      { method: 'POST', body: formData }
    );
    if (!res.ok) {
      cachedDocsFolderId = null;
      throw new Error(`Upload allegato fallito (HTTP ${res.status})`);
    }
    const uploaded = await res.json();
    return {
      id: uploaded.id,
      name: uploaded.name || file.name,
      mimeType: uploaded.mimeType || file.type || 'text/plain',
      size: Number(uploaded.size || file.size || 0),
      webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
      uploadedAt: new Date().toISOString()
    };
  }

  async function deleteAttachment(fileId) {
    if (!fileId) return;
    if (!(await ensureToken(true))) return;
    try {
      const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
        method: 'DELETE'
      });
      if (!res.ok && res.status !== 404) {
        console.warn('Drive delete attachment HTTP', res.status);
      }
    } catch (_) {}
  }

  async function findDriveFile(folderId) {
    const q = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and '${folderId}' in parents and trashed=false`);
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)`);
    if (!res.ok) throw new Error(`Drive search HTTP ${res.status}`);
    const data = await res.json();
    const file = data.files?.[0] || null;
    cachedFileId = file?.id || null;
    return file;
  }

  async function downloadDriveFile(fileId) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
    if (!res.ok) throw new Error(`Drive download HTTP ${res.status}`);
    return res.json();
  }

  async function uploadDriveFile(payload, existingFileId = null, folderId = null, { keepalive = false } = {}) {
    const metadata = existingFileId
      ? { name: DRIVE_FILE_NAME, mimeType: 'application/json' }
      : { name: DRIVE_FILE_NAME, mimeType: 'application/json', parents: [folderId] };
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

    const canKeepalive = keepalive && new Blob([body]).size < 60000;
    const res = await driveFetch(url, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body,
      keepalive: canKeepalive
    });
    if (!res.ok) throw new Error(`Drive upload HTTP ${res.status}`);
    const result = await res.json();
    if (result?.id) cachedFileId = result.id;
    return result;
  }

  async function syncCloudPriority({ silent = false } = {}) {
    if (syncInFlight) return;
    if (silent && (!currentUser || navigator.onLine === false || pendingPushTimer)) return;
    if (!(await ensureToken(silent))) return;
    syncInFlight = true;
    setSyncVisualState('syncing');
    if (!silent) setStatus('Sincronizzazione dal Cloud (priorità Cloud)...', 'info');
    try {
      const folderId = await ensureDriveFolder();
      const existing = await findDriveFile(folderId);
      if (existing) {
        const remote = await downloadDriveFile(existing.id);
        applyPayload(remote);
        localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
        setSyncVisualState('ok');
        setStatus(`✓ Sincronizzato dal Cloud (priorità Cloud) in Drive/${DRIVE_FOLDER_NAME}.`, 'success');
      } else {
        await uploadDriveFile(buildPayload(), null, folderId);
        localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
        setSyncVisualState('ok');
        setStatus(`✓ Nessun file sul Cloud: backup iniziale caricato in Drive/${DRIVE_FOLDER_NAME}.`, 'success');
      }
    } catch (err) {
      setSyncVisualState('error');
      setStatus(`Errore sincronizzazione: ${err.message}`, 'error');
    } finally {
      syncInFlight = false;
      if (pendingFollowUpPush) {
        pendingFollowUpPush = false;
        pushToDrive({ silent: true });
      }
    }
  }

  async function pushToDrive({ silent = false, keepalive = false } = {}) {
    if (syncInFlight) {
      pendingFollowUpPush = true;
      return;
    }
    if (silent && (!currentUser || navigator.onLine === false)) {
      if (currentUser && navigator.onLine === false) setSyncVisualState('error');
      return;
    }
    if (!(await ensureToken(silent))) return;
    syncInFlight = true;
    setSyncVisualState('syncing');
    if (!silent) setStatus('Caricamento su Google Drive...', 'info');
    try {
      const folderId = cachedFolderId || (await ensureDriveFolder());
      const fileId = cachedFileId || (await findDriveFile(folderId))?.id || null;
      await uploadDriveFile(buildPayload(), fileId, folderId, { keepalive });
      hasPendingLocalChanges = false;
      localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
      setSyncVisualState('ok');
      setStatus(`✓ Backup caricato in Drive/${DRIVE_FOLDER_NAME}.`, 'success');
    } catch (err) {
      cachedFolderId = null;
      cachedFileId = null;
      setSyncVisualState('error');
      setStatus(`Errore caricamento: ${err.message}`, 'error');
    } finally {
      syncInFlight = false;
      if (pendingFollowUpPush) {
        pendingFollowUpPush = false;
        pushToDrive({ silent: true });
      }
    }
  }

  async function pullFromDrive() {
    if (syncInFlight) return;
    if (!(await ensureToken())) return;
    syncInFlight = true;
    setStatus('Scaricamento da Google Drive...', 'info');
    try {
      const folderId = await ensureDriveFolder();
      const existing = await findDriveFile(folderId);
      if (!existing) {
        setStatus(`Nessun file trovato nella cartella Drive/${DRIVE_FOLDER_NAME}.`, 'error');
        return;
      }
      const remote = await downloadDriveFile(existing.id);
      applyPayload(remote);
      localStorage.setItem(AB27Storage.KEYS.LAST_SYNC, new Date().toISOString());
      updateLastSyncUI();
      setStatus(`✓ Note, sottolineature e segnalibri ripristinati da Drive/${DRIVE_FOLDER_NAME}.`, 'success');
    } catch (err) {
      setStatus(`Errore scaricamento: ${err.message}`, 'error');
    } finally {
      syncInFlight = false;
    }
  }

  function notifyLocalChange() {
    hasPendingLocalChanges = true;
    if (!currentUser) return;
    setSyncVisualState('syncing');
    if (pendingPushTimer) clearTimeout(pendingPushTimer);
    pendingPushTimer = setTimeout(() => {
      pendingPushTimer = null;
      pushToDrive({ silent: true });
    }, 50);
  }

  function flushFinalSync() {
    if (!currentUser || !accessToken || Date.now() >= tokenExpiresAt || navigator.onLine === false) return;
    if (pendingPushTimer) {
      clearTimeout(pendingPushTimer);
      pendingPushTimer = null;
    }
    if (hasPendingLocalChanges) {
      pushToDrive({ silent: true, keepalive: true });
    } else if (!syncInFlight) {
      syncCloudPriority({ silent: true });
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

  function handleResumeRefresh() {
    if (!currentUser || navigator.onLine === false) return;
    if (!accessToken || Date.now() >= tokenExpiresAt - 180000) {
      scheduleSilentRefresh(10);
    }
  }

  function init(onDataApplied) {
    onDataAppliedCallback = onDataApplied;
    restoreSession();
    document.getElementById('btn-google-login')?.addEventListener('click', login);
    document.getElementById('btn-google-logout')?.addEventListener('click', logout);
    document.getElementById('btn-sync-now')?.addEventListener('click', () => syncCloudPriority());
    document.getElementById('btn-sync-push')?.addEventListener('click', () => pushToDrive());
    document.getElementById('btn-sync-pull')?.addEventListener('click', pullFromDrive);
    document.getElementById('btn-export-local')?.addEventListener('click', exportLocalBackup);
    document.getElementById('btn-import-local')?.addEventListener('click', () => {
      document.getElementById('sync-import-file-input')?.click();
    });
    document.getElementById('sync-import-file-input')?.addEventListener('change', (e) => {
      importLocalBackup(e.target.files[0]);
      e.target.value = '';
    });
    window.addEventListener('online', handleResumeRefresh);
    window.addEventListener('pagehide', flushFinalSync);
    window.addEventListener('beforeunload', flushFinalSync);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushFinalSync();
      } else if (document.visibilityState === 'visible') {
        handleResumeRefresh();
      }
    });
    refreshUI();

    // Immediate startup sync if already connected
    if (accessToken && Date.now() < tokenExpiresAt && navigator.onLine !== false) {
      startupSyncDone = true;
      syncCloudPriority({ silent: true });
    }

    // Periodic sync every 60 seconds
    if (periodicSyncTimer) clearInterval(periodicSyncTimer);
    periodicSyncTimer = setInterval(() => {
      if (currentUser && document.visibilityState !== 'hidden' && navigator.onLine !== false && !pendingPushTimer) {
        syncCloudPriority({ silent: true });
      }
    }, 60000);
  }

  return { init, refreshUI, notifyLocalChange, isConnected, uploadAttachment, deleteAttachment };
})();

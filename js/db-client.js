/* Talks to api/index.php (MySQL). Provides the small database + file API the page expects. */
(function () {
  const API = 'api/index.php';
  const call = async (action, body) => {
    const r = await fetch(API + '?action=' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
    });
    let j; try { j = await r.json(); } catch (e) { throw Error('Server not reachable'); }
    if (!r.ok || j.error) throw Error(j.error || 'Request failed');
    return j;
  };
  const snap = (id, data) => ({ id, data: () => data });
  const collection = name => ({
    async add(data) { const j = await call('add', { c: name, data }); return snap(j.id, data); },
    doc: id => ({
      async get() { const j = await call('get', { c: name, id }); return { id, exists: !!j.data, data: () => j.data || undefined }; },
      async set(data) { await call('set', { c: name, id, data }); },
      async update(data) { await call('update', { c: name, id, data }); },
      async delete() { await call('delete', { c: name, id }); }
    }),
    /* live updates by polling, so every device sees new uploads within seconds */
    onSnapshot(ok, fail) {
      let last = null, failing = false;
      const tick = async () => {
        if (document.hidden && last !== null) return;
        try {
          const j = await call('list', { c: name });
          const sig = JSON.stringify(j.docs);
          if (sig !== last) { last = sig; ok({ docs: j.docs.map(d => snap(d.id, d.data)) }); }
          failing = false;
        } catch (e) { if (!failing && last === null) fail && fail(e); failing = true; }
      };
      tick(); setInterval(tick, 5000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
    }
  });
  const assets = {
    async upload(file) {
      const fd = new FormData(); fd.append('file', file);
      const r = await fetch(API + '?action=upload', { method: 'POST', body: fd });
      let j; try { j = await r.json(); } catch (e) { throw Error('Upload failed (file too large for the server?)'); }
      if (!r.ok || j.error) throw Error(j.error || 'Upload failed');
      return { id: j.id };
    },
    async delete(id) { await call('unlink', { id }); }
  };
  window.__wwAssetUrl = id => 'uploads/' + encodeURIComponent(id);
  window.claude = {
    async use(k) {
      if (k === 'db') return { collection };
      if (k === 'assets') return assets;
      return { canEdit: async () => true, can: async () => true }; /* everyone can view, edit, delete */
    }
  };
})();

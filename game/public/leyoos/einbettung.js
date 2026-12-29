// Bruecke leyoOS-Oberflaeche <-> Spiel (eigene Datei des Spiels, nicht von leyoOS; scripts/leyoos-sync.mjs setzt sie
// vor app.js). Die Oberflaeche laeuft unveraendert im <iframe>; ihre Anfragen an /api/* gehen per postMessage an das
// Spiel (game/src/leyoos-adapter.js), das aus dem Simulationskern antwortet. Texte liegen als Datei daneben.
(() => {
  const echt = window.fetch.bind(window);
  // Texte, die es nur im Spiel braucht (Fehlercodes des Adapters game/src/leyoos-adapter.js)
  const SPIEL = {
    de: { 'fehler.imSpiel': '«{ort}» gibt es im Spiel nicht – am echten Gerät schon.', 'fehler.sw.imSpiel': '«{ort}» gibt es im Spiel noch nicht.',
      'fehler.sw.kern': 'Das Gerät lehnt die Änderung ab ({ort}).', 'fehler.sw.anschluss': 'Unbekannter Anschluss: {ort}', 'fehler.sw.keineProbe': 'Keine laufende Probe (schon abgelaufen?).' },
    en: { 'fehler.imSpiel': '“{ort}” is not available in the game – on the real device it is.', 'fehler.sw.imSpiel': '“{ort}” is not available in the game yet.',
      'fehler.sw.kern': 'The device rejects the change ({ort}).', 'fehler.sw.anschluss': 'Unknown port: {ort}', 'fehler.sw.keineProbe': 'No trial running (expired already?).' },
  };
  const offen = new Map();
  let nr = 0;
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== location.origin) return;
    const m = e.data;
    if (m?.typ !== 'leyoos-antwort' || !offen.has(m.id)) return;
    const fertig = offen.get(m.id);
    offen.delete(m.id);
    fertig(new Response(JSON.stringify(m.daten ?? {}), { status: m.status ?? 200, headers: { 'Content-Type': 'application/json' } }));
  });
  window.fetch = (eingabe, init = {}) => {
    const url = new URL(typeof eingabe === 'string' ? eingabe : eingabe.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return echt(eingabe, init);
    if (url.pathname === '/api/texte') {
      const en = url.searchParams.get('sprache') === 'en';
      return echt(`texte-${en ? 'en' : 'de'}.json`).then((r) => r.json()).then((t) => new Response(JSON.stringify({ ...t, ...SPIEL[en ? 'en' : 'de'] }), { headers: { 'Content-Type': 'application/json' } }));
    }
    let koerper = null;
    try { koerper = init.body ? JSON.parse(init.body) : null; } catch { /* kein JSON */ }
    const kopf = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    return new Promise((fertig) => {
      const id = ++nr;
      offen.set(id, fertig);
      window.parent.postMessage({ typ: 'leyoos', id, methode: init.method ?? 'GET', pfad: url.pathname, suche: url.search, kopf, koerper }, location.origin);
    });
  };
  // Downloads (Mitschnitt, Projekt, Quellcode) gibt es im Spiel nicht: Link nicht im Rahmen oeffnen
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href]');
    if (a && /^\/(api\/|quellcode)/.test(a.getAttribute('href') ?? '')) { e.preventDefault(); alert('Im Spiel nicht verfügbar.'); }
  }, true);
})();

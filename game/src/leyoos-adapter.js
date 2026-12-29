// leyoOS im Spiel, Spiel-Seite (User 2026-12-29): beantwortet die Anfragen der unveraenderten leyoOS-Oberflaeche
// (public/leyoos/, Bruecke einbettung.js) so, wie es leyoos/src/server.ts tut - nur aus dem Simulationskern statt aus Linux.
// Kern-Seite: leyoos-kern.js (Aktionen leyoos_*). Anmeldung = Konsolen-Benutzer des Geraets («username … password …»):
// ab Werk keiner, die Oberflaeche sagt dann «Konto auf der Gerätekonsole anlegen» (Uebung, wie auf der echten leyoBOX).
// Probe wie leyoos-netz: Aenderung gilt sofort, ohne Bestaetigung kehrt das Geraet nach der Frist zum bestaetigten Stand zurueck.
const FRIST = { min: 60, standard: 120, max: 600 };
const geraete = new Map(); // Kern-ID -> { bestaetigt, probe: { nummer, bis, wer, timer }, letztes, zeit }
let stand = null;

const zufall = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const antwort = (status, daten = {}) => ({ status, daten });
const IM_SPIEL = (was) => antwort(400, { code: 'imSpiel', ort: was });

async function versionLesen(basis) {
  stand ??= await fetch(`${basis}leyoos/stand.json`).then((r) => r.json()).catch(() => ({ leyoos: '?', kern: {} }));
  return stand;
}

/** Eine Sitzung = ein geoeffnetes Oberflaechen-Fenster (wie ein Browser-Tab mit Cookie). */
export class LeyoosSitzung {
  constructor(kern, device, { basis = '/' } = {}) {
    this.kern = kern;
    this.device = device;
    this.basis = basis;
    this.sitzung = null; // { name, csrf }
    this.fehlversuche = 0;
    this.sperreBis = 0;
  }

  _g() {
    if (!geraete.has(this.device)) geraete.set(this.device, { bestaetigt: null, probe: null, letztes: null, zeit: [] });
    return geraete.get(this.device);
  }

  async _geraet() {
    const r = await this.kern().send({ action: 'leyoos_stand', device: this.device });
    if (r.type !== 'ack') throw Object.assign(new Error(r.reason), { antwort: antwort(503, { code: 'sw.netzWeg' }) });
    return r.geraet;
  }

  /** NetzStand wie leyoos/src/switch.ts */
  async _netzStand(geraet = null) {
    const ge = geraet ?? await this._geraet();
    const g = this._g();
    if (!g.probe) g.bestaetigt = ge.konfig; // auch an der Konsole Geaendertes gilt als bestaetigt
    const sw = ge.konfig.format === 'leyoos-switch';
    return {
      anschluesse: ge.ports.map((p) => p.name),
      aktiv: ge.konfig,
      bestaetigt: g.bestaetigt,
      probe: g.probe ? { nummer: g.probe.nummer, restMs: Math.max(0, g.probe.bis - Date.now()), wer: g.probe.wer } : null,
      letztes: g.letztes,
      stoerung: null,
      stpArt: sw && ge.konfig.stp ? 'stp' : null,
      ports: Object.fromEntries(ge.ports.map((p) => [p.name, p.shutdown || !p.link ? 'disabled' : 'forwarding'])),
      sonde: [],
      router: sw ? null : {
        routen: (ge.konfig.routes ?? []).map((r) => ({ ziel: `${r.network}/${maskBits(r.mask)}`, ueber: r.gateway, anschluss: '', metrik: r.distance ?? 1, ohneVerbindung: false, ospf: false })),
        gesperrt: { aussen: 0, absender: 0 },
        firewall: ge.konfig.firewall ? { treffer: ge.konfig.firewall.rules.map(() => 0), standard: 0 } : null,
        aussen: null, vergeben: [], dns: null, ospf: null,
      },
      zeit: { moeglich: false, jetzt: Date.now(), server: g.zeit, abgleich: null },
    };
  }

  async _setzen(konfig) {
    const r = await this.kern().send({ action: 'leyoos_setzen', device: this.device, konfig });
    if (r.type === 'ack') return null;
    return antwort(400, { code: `sw.${r.leyoos?.code ?? 'kern'}`, ort: r.leyoos?.ort ?? r.reason });
  }

  _zurueckNach(g) {
    clearTimeout(g.probe?.timer);
    if (!g.probe) return;
    g.probe.timer = setTimeout(async () => { // Frist abgelaufen: zurueck zum bestaetigten Stand (gewoehnliche Kern-Aktion)
      if (!g.probe) return;
      g.probe = null;
      g.letztes = 'frist';
      if (g.bestaetigt) await this.kern().send({ action: 'leyoos_setzen', device: this.device, konfig: g.bestaetigt });
    }, Math.max(0, g.probe.bis - Date.now()));
  }

  /** Eine Anfrage der Oberflaeche: { methode, pfad, suche, kopf, koerper } -> { status, daten } */
  async anfrage({ methode, pfad, kopf = {}, koerper = null }) {
    try {
      return await this._anfrage(methode, pfad, kopf, koerper ?? {});
    } catch (e) {
      if (e.antwort) return e.antwort;
      console.warn('[leyoos]', e);
      return antwort(500, { code: 'intern' });
    }
  }

  async _anfrage(methode, pfad, kopf, b) {
    const v = await versionLesen(this.basis);
    if (pfad === '/api/anmelden' && methode === 'POST') {
      if (Date.now() < this.sperreBis) return antwort(429, { code: 'gesperrt' }); // Anmeldebremse wie leyoos/src/konten.ts
      if (typeof b.name !== 'string' || typeof b.passwort !== 'string' || b.passwort.length > 1024) return antwort(400, { code: 'eingabe' });
      const r = await this.kern().send({ action: 'leyoos_anmelden', device: this.device, name: b.name, passwort: b.passwort });
      if (r.type !== 'ack') return antwort(503, { code: 'netz' });
      if (!r.eingerichtet) return antwort(401, { code: 'keinKonto' });
      if (!r.ok) {
        if (++this.fehlversuche >= 5) { this.sperreBis = Date.now() + 30_000; this.fehlversuche = 0; }
        return antwort(401, { code: 'falsch' });
      }
      this.fehlversuche = 0;
      this.sitzung = { name: b.name, csrf: zufall() };
      return antwort(200, { name: b.name, csrf: this.sitzung.csrf });
    }
    if (pfad === '/api/sitzung' && methode === 'GET') {
      if (!this.sitzung) return antwort(401, { code: 'abgemeldet', eingerichtet: (await this._geraet()).eingerichtet });
      return antwort(200, { ...this.sitzung, version: v.leyoos, kern: v.kern });
    }
    if (!this.sitzung) return antwort(401, { code: 'abgemeldet' });
    if (methode === 'POST' && kopf['x-csrf'] !== this.sitzung.csrf) return antwort(403, { code: 'herkunft' });
    if (pfad === '/api/abmelden' && methode === 'POST') { this.sitzung = null; return antwort(200); }

    if (pfad === '/api/schnittstellen' && methode === 'GET') {
      const ge = await this._geraet();
      const liste = ge.ports.map((p) => ({
        name: p.name, mac: p.mac, art: 'ethernet', zustand: p.link && !p.shutdown ? 'up' : 'down', traeger: p.link && !p.shutdown, mtu: 1500,
        geschwindigkeit: p.link && !p.shutdown ? (p.sfp ? 10000 : 1000) : null, duplex: p.link && !p.shutdown ? 'full' : null, physisch: true,
        eingeschaltet: !p.shutdown, intern: false, chip: false, bridge: ge.konfig.format === 'leyoos-switch' ? 'leyobr' : null,
        zaehler: { rxBytes: 0, txBytes: 0, rxPakete: 0, txPakete: 0, rxFehler: 0, txFehler: 0, rxVerworfen: 0, txVerworfen: 0 },
        beschriftung: p.beschriftung, mgmt: false,
      }));
      return antwort(200, { zeit: Date.now(), liste, fehlend: [], nurKonsole: ge.nurKonsole });
    }
    if (pfad === '/api/mitschnitt' && methode === 'GET') {
      return antwort(200, { zustand: { status: 'aus', fehler: '', auftrag: null, schnittstellen: [], ausfaelle: [], gestartetVon: null, beginn: null, ende: null, anzahl: 0, letzte: 0, verworfen: 0 }, rahmen: [] });
    }
    if (pfad.startsWith('/api/mitschnitt/')) return IM_SPIEL('Mitschnitt');
    if (pfad === '/api/messung' && methode === 'GET') return antwort(200, { status: 'aus', fehler: '', auftrag: null, wer: null, richtungen: [] });
    if (pfad.startsWith('/api/messung/')) return IM_SPIEL('Messung');
    if (pfad === '/api/sfp' && methode === 'GET') return antwort(200, { module: [] });
    if (pfad.startsWith('/api/austausch')) return IM_SPIEL('Austausch mit leyoNET');
    if (pfad === '/api/werkszustand') return IM_SPIEL('Werkszustand');
    if (pfad === '/api/switch' && methode === 'GET') return antwort(200, await this._netzStand());

    const g = this._g();
    if (pfad === '/api/switch/probe' && methode === 'POST') {
      if (b.konfig === null || b.konfig?.format === 'leyoos-sonde') return IM_SPIEL(b.konfig === null ? 'Beobachter' : 'Sonde');
      const frist = b.frist ?? FRIST.standard;
      if (!Number.isInteger(frist) || frist < FRIST.min || frist > FRIST.max) return antwort(400, { code: 'sw.frist' });
      const vorher = await this._geraet();
      if (vorher.konfig.format !== b.konfig?.format) return IM_SPIEL(b.konfig?.format === 'leyoos-router' ? 'Router-Rolle auf diesem Gerät' : 'Switch-Rolle auf diesem Gerät');
      if (!g.probe) g.bestaetigt = vorher.konfig;
      const fehler = await this._setzen(b.konfig);
      if (fehler) return fehler;
      clearTimeout(g.probe?.timer);
      g.probe = { nummer: zufall(4), bis: Date.now() + frist * 1000, wer: this.sitzung.name };
      g.letztes = null;
      this._zurueckNach(g);
      return antwort(200, await this._netzStand());
    }
    if ((pfad === '/api/switch/bestaetigen' || pfad === '/api/switch/zuruecksetzen') && methode === 'POST') {
      if (!g.probe || b.nummer !== g.probe.nummer) return antwort(400, { code: 'sw.keineProbe' });
      clearTimeout(g.probe.timer);
      g.probe = null;
      if (pfad.endsWith('bestaetigen')) {
        g.bestaetigt = (await this._geraet()).konfig;
        g.letztes = 'bestaetigt';
      } else {
        const fehler = g.bestaetigt && !gleich(g.bestaetigt, (await this._geraet()).konfig) ? await this._setzen(g.bestaetigt) : null;
        if (fehler) return fehler;
        g.letztes = 'zurueckgesetzt';
      }
      return antwort(200, await this._netzStand());
    }
    if (pfad === '/api/switch/freigeben' && methode === 'POST') return antwort(200, await this._netzStand()); // ohne BPDU Guard nichts gesperrt
    if (pfad === '/api/switch/sonde') return IM_SPIEL('Sonde');
    if (pfad === '/api/switch/zeit' && methode === 'POST') {
      if (!Array.isArray(b.server) || b.server.length > 4 || b.server.some((s) => typeof s !== 'string' || s.length > 253)) return antwort(400, { code: 'eingabe' });
      g.zeit = [...b.server];
      return antwort(200, await this._netzStand());
    }
    return antwort(404, { code: 'unbekannt' });
  }
}

function maskBits(m) {
  return String(m ?? '').split('.').reduce((n, o) => n + ((Number(o) >>> 0).toString(2).match(/1/g)?.length ?? 0), 0);
}

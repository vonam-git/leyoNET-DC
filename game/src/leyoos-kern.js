// leyoOS im Spiel, Kern-Seite (User 2026-12-29): Switch- und Router-Stand im Format der leyoOS-Oberflaeche lesen und
// Aenderungen daraus gepruefst in die leyoNET-Topologie schreiben. Laeuft im EmbeddedKern als gewoehnliche Aktion,
// damit Aenderungen beim Nachspielen auf dem Server genauso entstehen (kein Nebenweg an der Simulation vorbei).
// Feldnamen: leyoOS uebernimmt sie aus dem leyoNET-Modell (leyoos/src/switch.ts, router.ts, austausch.ts).
// Aktionen:
//   leyoos_ziel     { from, url }               -> ack { device, host, hostname, steps }   Browser: wer antwortet dort?
//   leyoos_stand    { device }                  -> ack { geraet }                          Lesen
//   leyoos_anmelden { device, name, passwort }  -> ack { ok, eingerichtet }                Konten = Konsolen-Benutzer (username)
//   leyoos_setzen   { device, konfig }          -> ack | reject { code, ort }               Probe / Zuruecksetzen
import * as core from '../../vendor/leyonet/src/core/index.ts';

export const ROLLEN = { switch: 'switch', l3switch: 'switch', router: 'router', firewall: 'router' };
const pName = (i) => `p${i + 1}`;
const pIndex = (name) => (/^p(\d{1,2})$/.exec(String(name)) ? Number(name.slice(1)) - 1 : -1);
const ohne = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Beschriftung am Gehaeuse wie im Spiel: 01..24 Kupfer, ab 25 SFP; Router 01..04 (WAN/LAN/DMZ/OPT1 an der Firewall) */
function beschriftung(d, i) {
  if (d.type === 'firewall') return ['WAN', 'LAN', 'DMZ', 'OPT1'][i] ?? String(i + 1).padStart(2, '0');
  const n = String(i + 1).padStart(2, '0');
  return (d.type === 'switch' || d.type === 'l3switch') && i >= 24 ? `SFP ${n}` : n;
}

export function switchKonfig(d) {
  const used = new Set(d.interfaces.flatMap((i) => [i.vlan ?? 1, ...(i.allowedVlans ?? []), i.nativeVlan ?? 1]));
  const vlanDb = (d.vlanDb ?? [...used]).filter((v) => v !== 1).sort((a, b) => a - b);
  return {
    format: 'leyoos-switch', version: 1, stp: !!d.stp, stpPriority: d.stpPriority ?? 32768, vlanDb,
    vlanNames: (d.vlanNames ?? []).map(({ vlan, name }) => ({ vlan, name })),
    interfaces: d.interfaces.map((i, n) => ohne({
      name: pName(n), vlan: !i.trunk && (i.vlan ?? 1) !== 1 ? i.vlan : undefined, trunk: i.trunk ? true : undefined,
      allowedVlans: i.trunk && i.allowedVlans ? [...i.allowedVlans] : undefined,
      nativeVlan: i.trunk && (i.nativeVlan ?? 1) !== 1 ? i.nativeVlan : undefined, shutdown: i.shutdown ? true : undefined,
    })),
  };
}

export function routerKonfig(d) {
  const fw = d.firewall;
  return ohne({
    format: 'leyoos-router', version: 1,
    interfaces: d.interfaces.map((i, n) => ohne({ name: pName(n), ip: i.ip, mask: i.ip ? i.mask : undefined, nat: i.nat ? true : undefined })),
    subinterfaces: (d.subinterfaces ?? []).filter((s) => s.ip).map((s) => ({ parent: pName(s.parent), vlan: s.vlan, ip: s.ip, mask: s.mask })),
    routes: (d.routes ?? []).filter((r) => r.gateway).map((r) => ohne({ network: r.network, mask: r.mask, gateway: r.gateway, distance: r.distance })),
    portForwards: (d.portForwards ?? []).map((p) => ({ ...p })),
    dhcpPools: d.dhcpPools?.length ? d.dhcpPools.filter((p) => p.network).map((p) => ohne({ name: p.name, network: p.network, mask: p.mask, gateway: p.gateway, dns: p.dns, leaseTime: p.leaseTime })) : undefined,
    dhcpExcluded: d.dhcpExcluded?.length ? d.dhcpExcluded.map((x) => ohne({ start: x.start, end: x.end })) : undefined,
    firewall: fw ? { rules: fw.rules.map((r) => ohne({ ...r, iface: r.iface === undefined || r.iface < 0 ? undefined : pName(r.iface) })), defaultAction: fw.defaultAction } : undefined,
    ospf: d.ospf ? ohne({ ...d.ospf, networks: d.ospf.networks.map((x) => ({ ...x })), passive: d.ospf.passive?.map(pName) }) : undefined,
  });
}

/** Was leyoOS (noch) nicht zeigt, bleibt am Geraet und gilt weiter: Hinweise fuer die Oberflaeche */
function nurKonsole(d) {
  const f = [];
  if (d.acls?.length || d.interfaces.some((i) => i.aclIn || i.aclOut)) f.push('Zugriffslisten (ACL)');
  if (d.interfaces.some((i) => i.portSecurity)) f.push('Port-Security');
  if (d.dot1x || d.interfaces.some((i) => i.dot1x)) f.push('802.1X');
  if (d.svis?.length) f.push('VLAN-Schnittstellen (interface vlan)');
  if (d.vrrp?.length) f.push('VRRP');
  if (d.vpnServer || d.vpnTunnels?.length || d.vpn) f.push('VPN');
  if (d.interfaces.some((i) => i.ipv6)) f.push('IPv6');
  if (d.interfaces.some((i) => i.voiceVlan)) f.push('Voice-VLAN');
  return f;
}

/** Switch-Konfiguration ueber die geprueften Setter des Kerns anwenden (gleiche Regeln wie die Konsole) */
function switchSetzen(t, id, d, k) {
  if (k?.format !== 'leyoos-switch') return { code: 'format' };
  const schritte = [];
  const s = (f, ...a) => schritte.push([f, a]);
  if (!Array.isArray(k.interfaces) || !Array.isArray(k.vlanDb)) return { code: 'format' };
  for (const p of k.interfaces) {
    const i = pIndex(p.name);
    if (i < 0 || i >= d.interfaces.length) return { code: 'anschluss', ort: String(p.name).slice(0, 15) };
    if (p.bpduGuard) return { code: 'imSpiel', ort: 'BPDU Guard' };
  }
  for (const v of k.vlanDb) if (!(d.vlanDb ?? []).includes(v)) s(core.createVlan, v);
  k.interfaces.forEach((p) => {
    const i = pIndex(p.name), alt = d.interfaces[i];
    if (!!p.trunk !== !!alt.trunk) s(core.setPortTrunk, i, !!p.trunk);
    if (p.trunk) {
      s(core.setTrunkAllowed, i, p.allowedVlans ?? null);
      s(core.setTrunkNative, i, p.nativeVlan ?? 1);
    } else if ((p.vlan ?? 1) !== (alt.vlan ?? 1)) s(core.setPortVlan, i, p.vlan ?? 1);
    if (!!p.shutdown !== !!alt.shutdown) s(core.setInterfaceShutdown, i, !!p.shutdown);
  });
  for (const v of d.vlanDb ?? []) if (!k.vlanDb.includes(v)) s(core.deleteVlan, v);
  for (const n of k.vlanNames ?? []) if ((d.vlanNames ?? []).find((x) => x.vlan === n.vlan)?.name !== n.name) s(core.setVlanName, n.vlan, n.name);
  if (!!k.stp !== !!d.stp) s(core.setStp, !!k.stp);
  if (k.stp && k.stpPriority !== (d.stpPriority ?? 32768)) s(core.setStpPriority, k.stpPriority);
  let next = t;
  for (const [f, a] of schritte) {
    const r = f(next, id, ...a);
    if (!r.ok) return { code: 'kern', ort: String(r.error?.code ?? r.error ?? 'Fehler') };
    next = r.value;
  }
  return { t: next };
}

/** Router/Firewall: Felder ersetzen, die leyoOS kennt; alles andere (ACL, VPN, VRRP ...) bleibt. Pruefung: Projekt einlesen */
function routerSetzen(t, id, d, k) {
  if (k?.format !== 'leyoos-router') return { code: 'format' };
  const idx = (name) => {
    const i = pIndex(name);
    if (i < 0 || i >= d.interfaces.length) throw Object.assign(new Error(), { mangel: { code: 'anschluss', ort: String(name).slice(0, 15) } });
    return i;
  };
  try {
    for (const p of k.interfaces ?? []) {
      idx(p.name);
      if (p.dhcp) return { code: 'imSpiel', ort: 'Adresse aussen per DHCP' };
      if (p.ospfKey !== undefined) return { code: 'imSpiel', ort: 'OSPF-Passwort' };
    }
    if (k.dns && (k.dns.forwarder || k.dns.forwarder2)) return { code: 'imSpiel', ort: 'DNS weiterreichen' };
    if ((k.firewall?.rules ?? []).some((r) => r.iface?.includes?.('.'))) return { code: 'imSpiel', ort: 'Regel mit VLAN als Eingang' };
    const neu = new Map((k.interfaces ?? []).map((p) => [idx(p.name), p]));
    const interfaces = d.interfaces.map((alt, i) => {
      const p = neu.get(i);
      const { ip: _i, mask: _m, nat: _n, ...rest } = alt;
      return ohne({ ...rest, ip: p?.ip, mask: p?.ip ? p.mask : undefined, nat: p?.nat ? true : undefined });
    });
    const subinterfaces = (k.subinterfaces ?? []).map((s) => {
      const parent = idx(s.parent);
      const alt = (d.subinterfaces ?? []).find((x) => x.parent === parent && x.vlan === s.vlan) ?? {};
      return { ...alt, parent, vlan: s.vlan, ip: s.ip, mask: s.mask };
    });
    const next = ohne({
      ...d, interfaces,
      subinterfaces: subinterfaces.length ? subinterfaces : undefined,
      routes: [...(d.routes ?? []).filter((r) => !r.gateway), ...(k.routes ?? []).map((r) => ohne({ network: r.network, mask: r.mask, gateway: r.gateway, distance: r.distance }))],
      portForwards: (k.portForwards ?? []).map((p) => ({ ...p })),
      dhcpPools: k.dhcpPools?.length ? k.dhcpPools.map((p) => ({ ...(d.dhcpPools ?? []).find((x) => x.name === p.name), ...ohne(p) })) : undefined,
      dhcpExcluded: k.dhcpExcluded?.length ? k.dhcpExcluded.map((x) => ohne(x)) : undefined,
      firewall: k.firewall ? ohne({ ...d.firewall, rules: k.firewall.rules.map((r) => ohne({ ...r, iface: r.iface === undefined ? undefined : idx(r.iface) })), defaultAction: k.firewall.defaultAction }) : undefined,
      ospf: k.ospf ? ohne({ ...k.ospf, passive: k.ospf.passive?.map(idx) }) : undefined,
      routingMode: k.ospf ? 'dynamic' : d.routingMode === 'dynamic' ? 'static' : d.routingMode,
    });
    const t2 = { ...t, devices: t.devices.map((x) => (x.id === id ? next : x)) };
    const r = core.parseProject(core.serializeProject(t2));
    if (!r.ok) return { code: 'kern', ort: String(r.error?.code ?? r.error?.message ?? r.error ?? 'Projekt ungültig').slice(0, 80) };
    return { t: r.topology };
  } catch (e) {
    if (e.mangel) return e.mangel;
    throw e;
  }
}

/** Aktion im EmbeddedKern beantworten; null = nicht zustaendig. `k` ist der EmbeddedKern. */
export function leyoosAktion(k, intent, seq) {
  const reject = (code, reason, extra = {}) => ({ type: 'reject', seq, code, reason, ...extra });
  const ack = (x) => ({ type: 'ack', seq, rev: k.rev, ...x });
  if (!String(intent.action).startsWith('leyoos_')) return null;

  if (intent.action === 'leyoos_ziel') { // Browser: antwortet unter dieser Adresse ein Geraet mit leyoOS?
    const from = k._dev(intent.from);
    if (!from) return reject('unknown_port', 'unbekanntes Gerät');
    let host = '';
    try { host = new URL(/^[a-z]+:\/\//i.test(String(intent.url)) ? String(intent.url) : `https://${intent.url}`).hostname; } catch { return ack({ device: null }); }
    const ziel = k.t.devices.find((d) => ROLLEN[d.type] && ((d.svis ?? []).some((v) => v.ip === host) || d.interfaces.some((i) => i.ip === host)
      || (d.subinterfaces ?? []).some((s) => s.ip === host)));
    if (!ziel) return ack({ device: null });
    const kid = [...k.coreId].find(([, c]) => c === ziel.id)?.[0];
    if (!kid || !k.powered.has(kid)) return ack({ device: null });
    const reach = core.evaluateGoal(k._simT(), { id: 'leyoos', text: '', check: { type: 'ping', from: k.scenario?.verbund ? intent.from : from.name, to: host } });
    const steps = [`Verbindung zu ${host}, Port 443 (HTTPS) …`];
    if (!reach.passed) return ack({ device: null, host, steps: [...steps, `${host} antwortet nicht (Ping und Route prüfen).`] });
    return ack({ device: kid, host, hostname: ziel.cli?.hostname ?? ziel.name,
      steps: [...steps, `TLS 1.3: Zertifikat von ${ziel.cli?.hostname ?? ziel.name} ist selbst signiert (ab Werk, wie bei leyoOS).`, 'HTTP 200: leyoOS-Weboberfläche geladen.'] });
  }

  const d = k._dev(intent.device);
  if (!d || !ROLLEN[d.type]) return reject('rule', 'kein Gerät mit leyoOS-Oberfläche');
  if (!k.powered.has(intent.device)) return reject('rule', `${intent.device.toUpperCase()} hat keinen Strom`);
  const rolle = ROLLEN[d.type];

  if (intent.action === 'leyoos_stand') {
    return ack({ geraet: {
      typ: d.type, rolle, name: d.cli?.hostname ?? d.name,
      eingerichtet: (d.cli?.users ?? []).length > 0,
      ports: d.interfaces.map((i, n) => ({ name: pName(n), beschriftung: beschriftung(d, n), mac: i.mac ?? '', shutdown: !!i.shutdown,
        link: core.linkUpAt(k.t, { device: d.id, iface: n }), sfp: (d.type === 'switch' || d.type === 'l3switch') && n >= 24 })),
      konfig: rolle === 'switch' ? switchKonfig(d) : routerKonfig(d),
      nurKonsole: nurKonsole(d),
    } });
  }
  if (intent.action === 'leyoos_anmelden') {
    const users = d.cli?.users ?? [];
    if (!users.length) return ack({ ok: false, eingerichtet: false });
    const u = users.find((x) => x.name === String(intent.name ?? ''));
    return ack({ ok: !!u && u.password === String(intent.passwort ?? ''), eingerichtet: true });
  }
  if (intent.action === 'leyoos_setzen') {
    const r = rolle === 'switch' ? switchSetzen(k.t, d.id, d, intent.konfig) : routerSetzen(k.t, d.id, d, intent.konfig);
    if (!r.t) return reject('rule', `abgelehnt: ${r.code}${r.ort ? ` (${r.ort})` : ''}`, { leyoos: { code: r.code, ort: r.ort } });
    const before = k._leds();
    k.t = r.t;
    k._delta(before, [], []); // LEDs und Ziele neu (wie nach einer Konsolenzeile)
    return ack({});
  }
  return reject('rule', 'unbekannte leyoOS-Aktion');
}

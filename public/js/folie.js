// Darstellung einer Folie (1280 × 720, wird auf die verfügbare Fläche skaliert).
// Gemeinsam genutzt von der Folienansicht, den Miniaturen und der Referentenansicht.
import { esc, ridHtml, store, TYPES } from './ui.js';
import { StateMachineView } from './statemachine.js';
import { SCENARIOS, ID_MUSTER, FOLIEN_STIL, PARAMETER_ALIAS } from './variante.js';
import { useCaseSvg } from './usecase.js';

const B = 1280;
const H = 720;

/** Auszeichnung im Text: **fett**, *kursiv*, `Code`, [Name](https://…); Anforderungs-IDs werden zu Chips,
 *  Namen mit Unterstrich (v_soll, T_CAL) zu Code, die Zustände OFF, STANDBY und ACTIVE zu farbigen Marken
 *  (nicht in „ON/OFF“ oder „STANDBY-…“); beides nur außerhalb von Tags und vorhandenem Code */
function zeile(s) {
  // Links zuerst herausnehmen, damit Adressen nicht als Auszeichnung gelesen werden
  const links = [];
  const ohne = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)]+)/g, (_, name, ziel, blank) => {
    const url = ziel ?? blank;
    links.push(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name ?? url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`);
    return `\u0001${links.length - 1}\u0001`;
  });
  return auszeichnung(ohne).replace(/\u0001(\d+)\u0001/g, (_, i) => links[i]);
}

/** Kurzer Parameterwert hinter dem Namen, z. B. „T_R = 10 ms“ (lange Ausdrücke wie ACTIVATE_ALLOWED nicht) */
function wert(name) {
  const key = PARAMETER_ALIAS?.[name] ?? name;
  const p = (store.req?.parameters ?? []).find((x) => x.key === key);
  if (!p || p.value.length > 14) return '';
  return `<span class="pwert">= ${esc(p.value.replace(/(\d)([a-z])/gi, '$1 $2'))}</span>`;
}

function auszeichnung(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*([^*\s][^*]*)\*/g, '<i>$1</i>')
    .replace(ID_MUSTER, (id) => (store.byId.has(id) ? ridHtml(id) : id))
    .split(/(<code>.*?<\/code>|<[^>]+>)/g)
    .map((t, i) => (i % 2 ? t : t
      .replace(/(?<![\w-])[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+[+−]?(?!\w)/g, (n) => `<code class="var">${n}</code>${wert(n)}`)
      .replace(/(?<![\w/-])(OFF|STANDBY|ACTIVE)(?![\w/-])/g, '<span class="zst $1">$1</span>')))
    .join('');
}

/** Kleines Markdown: „- “ und „1. “ Listen (zwei Leerzeichen = eingerückt), „## “ Überschrift, „> “ Hinweiskasten, | Tabellen |, Absätze */
export function textHtml(src) {
  const out = [];
  let liste = null;
  let tabelle = null;
  const zu = () => {
    if (liste) out.push(`</${liste}>`);
    if (tabelle) {
      const [kopf, ...rest] = tabelle;
      const reihe = (zellen, t) => `<tr>${zellen.map((c) => `<${t}${/^[–-]$/.test(c) ? ' class="leer"' : ''}>${zeile(c)}</${t}>`).join('')}</tr>`;
      out.push(`<table class="f-tabelle"><thead>${reihe(kopf, 'th')}</thead><tbody>${rest.map((r) => reihe(r, 'td')).join('')}</tbody></table>`);
    }
    liste = tabelle = null;
  };
  for (const z of src.split('\n')) {
    if (z.startsWith('|')) {
      if (!tabelle) { zu(); tabelle = []; }
      const zellen = z.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (!zellen.every((c) => /^:?-{3,}:?$/.test(c))) tabelle.push(zellen); // Trennzeile auslassen
      continue;
    }
    if (tabelle) zu();
    const p = z.match(/^(\s*)(?:([-•])|\d+[.)])\s+(.*)$/);
    if (p) {
      const art = p[2] ? 'ul' : 'ol';
      if (liste !== art && !(liste && p[1])) { zu(); out.push(`<${art}>`); liste = art; }
      out.push(`<li${p[1].length >= 2 ? ' class="tief"' : ''}>${zeile(p[3])}</li>`);
      continue;
    }
    zu();
    if (!z.trim()) continue;
    out.push(z.startsWith('## ') ? `<h3>${zeile(z.slice(3))}</h3>` : z.startsWith('> ') ? `<p class="f-hinweis">${zeile(z.slice(2))}</p>` : `<p>${zeile(z)}</p>`);
  }
  zu();
  return out.join('');
}

function inhaltHtml(f) {
  const reqs = store.req.requirements;
  if (f.inhalt.startsWith('req-') || f.inhalt === 'ids') {
    const ids = f.text2.match(ID_MUSTER) ?? [];
    const list = f.inhalt === 'ids' ? ids.map((id) => store.byId.get(id)).filter(Boolean) : reqs.filter((r) => r.type === f.inhalt.slice(4));
    if (!list.length) return '<div class="f-leer">Noch keine gültigen IDs eingetragen</div>';
    return `<div class="f-reqs ${f.layout !== 'gross' ? '' : list.length > 5 ? 'zweispaltig' : 'wenig'}">${list.map((r) => `<div class="f-req ${esc(r.type)}">${ridHtml(r.id)}<span>${zeile(r.text)}</span></div>`).join('')}</div>`;
  }
  switch (f.inhalt) {
    case 'bild': return f.bild ? `<img class="f-bild" src="${esc(f.bild)}" alt="">` : '<div class="f-leer">Noch kein Bild gewählt</div>';
    case 'zustandsautomat': return '<div class="f-sm"></div>';
    case 'usecase': return useCaseSvg();
    case 'arten': return `<div class="f-arten">${Object.entries(TYPES).map(([t, [name, desc]]) =>
      `<div class="lv ${t}"><div class="n">${reqs.filter((r) => r.type === t).length}</div><div class="t">${name}</div><div class="d">${t} · ${desc}</div></div>`).join('')}</div>`;
    case 'parameter': return !store.req.parameters.length ? '<div class="f-leer">Dieses Dokument enthält keine Parameterliste</div>' : `<table class="f-param">${store.req.parameters.filter((p) => p.key !== 'ACTIVATE_ALLOWED').map((p) =>
      `<tr><td><code>${esc(p.key)}</code></td><td>${esc(p.name)}</td><td><b>${esc(p.value)}</b></td></tr>`).join('')}</table>`;
    case 'punkte': return `<ul>${(store.config.offenePunkte ?? []).map((p) => `<li>${zeile(p)}</li>`).join('')}</ul>`;
    case 'abdeckung': {
      const da = new Set([...store.scenarioIds.values()].flatMap((s) => [...s]));
      return `<p>${reqs.filter((r) => da.has(r.id)).length} von ${reqs.length} Anforderungen werden in den ${SCENARIOS.length} Szenarien ausgelöst.</p>
        <div class="covgrid">${reqs.map((r) => ridHtml(r.id).replace('class="rid ', `class="rid ${da.has(r.id) ? 'in ' : ''}`)).join('')}</div>`;
    }
    case 'szenarien': return `<div class="f-szen">${SCENARIOS.map((s, i) =>
      `<button type="button" data-szenario="${s.id}"><b>▶ ${i + 1}. ${esc(s.title)}</b><span>${esc(s.kurz)}</span></button>`).join('')}</div>`;
    case 'vorfuehrung': return `<div class="f-vorf"><button type="button" class="f-vorf-knopf" data-vorfuehrung><span class="f-vorf-play" aria-hidden="true">▶</span><b>Automatische Vorführung starten</b><small>Wechselt in den Reiter „Vorführung“</small></button></div>`;
    default: return textHtml(f.text2);
  }
}

/**
 * Folie in einen Behälter zeichnen.
 * @returns { el, passt } – passt = false, wenn der Inhalt auch verkleinert nicht ganz hineinpasst
 */
export function zeichneFolie(host, f, nr, gesamt) {
  const el = document.createElement('div');
  el.className = `folie ${FOLIEN_STIL} l-${f.layout} v-${f.verhaeltnis} s-${f.schrift}`;
  // Schlichter Stil: „Thema: Frage?“ wird zu kleiner Themenzeile über der Frage
  const teil = FOLIEN_STIL === 'schlicht' && !f.kopf && f.layout !== 'titel' && f.titel.match(/^([^:]{3,60}):\s+(.+)$/);
  const kopf = teil ? teil[1] : f.kopf;
  const titel = teil ? teil[2] : f.titel;
  const textTeil = `<div class="f-teil f-text">${textHtml(f.text)}</div>`;
  const inhaltTeil = `<div class="f-teil f-inhalt i-${f.inhalt}">${['zwei', 'zweiR', 'gross'].includes(f.layout) ? inhaltHtml(f) : ''}</div>`;
  const teile = { titel: textTeil, text: textTeil, zwei: textTeil + inhaltTeil, zweiR: inhaltTeil + textTeil, gross: (f.text.trim() ? textTeil : '') + inhaltTeil }[f.layout];
  // Titelfolie: Namen klein und getrennt von der Beschreibung
  const namen = f.layout === 'titel' ? (f.autoren ?? '').split('\n').map((x) => x.trim()).filter(Boolean) : [];
  const autoren = namen.length ? `<ul class="f-autoren">${namen.map((n) => `<li>${zeile(n)}</li>`).join('')}</ul>` : '';
  el.innerHTML = `<header>${kopf ? `<div class="f-kopf">${zeile(kopf)}</div>` : ''}<h2>${zeile(titel)}</h2></header>
    <div class="f-rumpf">${teile}</div>${autoren}<footer><span>GRA · Praktikum Softwaredesign</span><span>${nr} / ${gesamt}</span></footer>`;
  host.replaceChildren(el);
  const sm = el.querySelector('.f-sm');
  if (sm) new StateMachineView(sm);
  skaliere(host);

  // Zu viel Text: Schrift schrittweise verkleinern, bis alles auf die Folie passt
  const rumpf = el.querySelector('.f-rumpf');
  const zuGross = () => rumpf.scrollHeight > rumpf.clientHeight + 1 ||
    [...rumpf.children].some((t) => t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1);
  let k = 1;
  while (zuGross() && k > 0.5) el.style.setProperty('--k', (k -= 0.05).toFixed(2));
  return { el, passt: !zuGross() };
}

/** Folie auf die Größe des Behälters skalieren */
export function skaliere(host) {
  const el = host.firstElementChild;
  if (!el) return;
  const s = Math.min(host.clientWidth / B, host.clientHeight / H);
  el.style.transform = `translate(${(host.clientWidth - B * s) / 2}px, ${(host.clientHeight - H * s) / 2}px) scale(${s})`;
}

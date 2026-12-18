// Anforderungsansicht: drei Ebenen, Rückverfolgbarkeit per Klick, Szenario-Abdeckung,
// Anzahl der Review-Rückmeldungen je Anforderung.
import { $, $$, esc, ridHtml, store, related } from './ui.js';

const LEVEL_TEXT = {
  HL: ['High Level', 'Kundensicht – was erwartet der Fahrer?'],
  LL: ['Low Level', 'Funktionen – Zustände, Tasten, Freigabe, Regelung'],
  SYS: ['System', 'Technische Vorgaben – Signale, Datentypen, Wertebereiche'],
};

export class RequirementsView {
  constructor({ onPlayScenario, onComment, countFor }) {
    this.onPlayScenario = onPlayScenario;
    this.onComment = onComment;
    this.countFor = countFor;
    this.selected = null;
    this.render();
  }

  render() {
    const req = store.req;
    $('#req-source').innerHTML = `${req.requirements.length} Anforderungen aus <code>${esc(req.source)}</code> · Klick auf eine Anforderung zeigt alle verknüpften Anforderungen.`;
    $('#levels').innerHTML = ['HL', 'LL', 'SYS'].map((lv) => {
      const items = req.requirements.filter((r) => r.level === lv);
      const groups = [...new Set(items.map((r) => r.group))];
      return `<div class="level ${lv}"><h2>${LEVEL_TEXT[lv][0]} <span class="muted">(${items.length})</span></h2><p>${LEVEL_TEXT[lv][1]}</p>
        ${groups.map((g) => `${groups.length > 1 || lv !== 'HL' ? `<h3>${esc(g)}</h3>` : ''}${items.filter((r) => r.group === g).map((r) => this.card(r)).join('')}`).join('')}</div>`;
    }).join('');

    const notes = Object.entries(req.notes);
    const intro = req.levels.find((l) => l.key === 'LL')?.intro ?? [];
    $('#req-notes').innerHTML =
      (intro.length ? `<div class="card"><h2>Zustände</h2>${intro.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : '') +
      notes.map(([title, ps]) => `<div class="card"><h2>${esc(title)}</h2>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`).join('');

    $('#levels').addEventListener('click', (e) => {
      const scen = e.target.closest('.scen');
      if (scen) return this.onPlayScenario(scen.dataset.scen);
      const fb = e.target.closest('.fb');
      if (fb) return this.onComment(fb.closest('.req').dataset.id);
      const card = e.target.closest('.req');
      if (card) this.select(card.dataset.id === this.selected ? null : card.dataset.id);
    });
    $('#req-search').addEventListener('input', (e) => this.filter(e.target.value));
  }

  card(r) {
    const scen = store.scenariosFor.get(r.id) ?? [];
    return `<article class="req" data-id="${r.id}" tabindex="0">
      ${ridHtml(r.id, { full: true })}
      <p>${esc(r.text)}</p>
      <div class="meta">
        ${r.refs.length ? `Bezug: ${r.refs.map((x) => ridHtml(x)).join(' ')}` : ''}
        ${scen.map((s) => `<button class="scen" data-scen="${s}" title="Szenario im Simulator abspielen">▶ ${s}</button>`).join('')}
        <button class="fb" title="Rückmeldung zu dieser Anforderung geben">💬 <span class="fbn">0</span></button>
      </div></article>`;
  }

  select(id) {
    this.selected = id;
    const rel = id ? related(id) : new Set();
    $('#levels').classList.toggle('selecting', !!id);
    for (const el of $$('#levels .req')) {
      el.classList.toggle('sel', el.dataset.id === id);
      el.classList.toggle('rel', rel.has(el.dataset.id));
    }
  }

  filter(q) {
    const s = q.trim().toLowerCase();
    for (const el of $$('#levels .req')) {
      const r = store.byId.get(el.dataset.id);
      el.classList.toggle('hidden', !!s && !`${r.id} ${r.text}`.toLowerCase().includes(s));
    }
  }

  /** Rückmeldungs-Zähler aktualisieren */
  updateCounts() {
    for (const el of $$('#levels .req')) {
      const n = this.countFor(el.dataset.id);
      const fb = el.querySelector('.fb');
      fb.classList.toggle('has', n > 0);
      fb.querySelector('.fbn').textContent = n;
    }
  }
}

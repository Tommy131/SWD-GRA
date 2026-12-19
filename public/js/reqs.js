// Anforderungsansicht: System-Level und vier Arten von High-Level-Anforderungen, Rückverfolgbarkeit per Klick, Szenario-Abdeckung,
// Anzahl der Review-Rückmeldungen je Anforderung.
import { $, $$, esc, ridHtml, store, related, TYPES } from './ui.js';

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
    $('#req-source').innerHTML = `${req.requirements.length} Anforderungen aus <code>${esc(req.source)}</code>. Klick auf eine Anforderung zeigt verknüpfte Anforderungen. Die Verknüpfungen sind eine Zuordnung dieser Präsentation, das Dokument selbst enthält keine.`;
    $('#levels').innerHTML = Object.entries(TYPES).map(([type, [name, desc]]) => {
      const items = req.requirements.filter((r) => r.type === type);
      return `<div class="level ${type}"><h2>${name} <span class="muted">(${items.length})</span></h2><p>${type} · ${desc}</p>
        <div class="level-items">${items.map((r) => this.card(r)).join('')}</div></div>`;
    }).join('');

    $('#req-notes').innerHTML =
      `<div class="card"><h2>Parameter (Appendix A)</h2><table class="params">${req.parameters.map((p) =>
        `<tr><td><code>${esc(p.key)}</code></td><td>${esc(p.name)}</td><td>${esc(p.value)}</td></tr>`).join('')}</table></div>` +
      `<div class="card"><h2>Offene Punkte aus der Umsetzung</h2><p class="muted">Beim Umsetzen in der Simulation aufgefallen, nicht Teil des Dokuments.</p><ul>${
        (store.config.offenePunkte ?? []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>`;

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
      ${ridHtml(r.id)}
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

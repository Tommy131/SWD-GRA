// Live-Review: Rückmeldungen erfassen, in Echtzeit anzeigen (Server-Sent Events),
// zustimmen, moderieren und exportieren.
import { $, $$, esc, ridHtml, store, TYPES } from './ui.js';
import { STATISCH } from './statisch.js';

const KAT = {
  vollstaendigkeit: ['Vollständigkeit', 'Fehlt etwas? Fall nicht abgedeckt?'],
  ueberschneidung: ['Überschneidung', 'Doppelt oder redundant geregelt?'],
  konflikt: ['Konflikt', 'Widersprechen sich Anforderungen?'],
  sonstiges: ['Sonstiges', 'Formulierung, Verständlichkeit …'],
};
const STATUS = ['offen', 'angenommen', 'abgelehnt', 'umgesetzt'];

export class Review {
  constructor({ onChange, onFolien } = {}) {
    this.items = new Map();
    this.onChange = onChange ?? (() => {});
    this.onFolien = onFolien ?? (() => {});
    this.clientId = localStorage.getItem('gra-client') ?? crypto.randomUUID();
    localStorage.setItem('gra-client', this.clientId);
    this.voted = new Set(JSON.parse(localStorage.getItem('gra-voted') ?? '[]'));
    this.token = sessionStorage.getItem('gra-admin') ?? '';
    this.admin = false;
    this.fresh = new Set();
    this.buildForm();
    this.buildFilters();
    this.bindAdmin();
    if (!STATISCH) this.connect();
    // Erste Prüfung des gespeicherten Tokens; die Seite wartet darauf, bevor sie geschützte Reiter zeigt
    this.bereit = this.token ? this.checkAdmin(this.token) : Promise.resolve(false);
  }

  // ---------------------------------------------------------------------------------
  connect() {
    const live = $('#live');
    const es = new EventSource('api/events');
    es.addEventListener('snapshot', (e) => {
      this.items = new Map(JSON.parse(e.data).map((x) => [x.id, x]));
      this.render();
    });
    es.addEventListener('upsert', (e) => {
      const x = JSON.parse(e.data);
      if (!this.items.has(x.id)) this.fresh.add(x.id);
      this.items.set(x.id, x);
      this.render();
    });
    es.addEventListener('remove', (e) => {
      this.items.delete(JSON.parse(e.data).id);
      this.render();
    });
    es.addEventListener('folien', (e) => this.onFolien(JSON.parse(e.data).rev));
    es.onopen = () => {
      live.textContent = '● live';
      live.classList.add('on');
      this.online = true;
    };
    es.onerror = () => {
      live.textContent = '● offline';
      live.classList.remove('on');
      this.online = false;
    };
  }

  async api(path, { method = 'GET', body, admin = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (admin) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`api/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `Fehler ${res.status}`);
    return data;
  }

  countFor(reqId) {
    let n = 0;
    for (const x of this.items.values()) if (x.reqId === reqId) n++;
    return n;
  }

  // ---------------------------------------------------------------------------------
  buildForm() {
    const sel = $('#f-req');
    sel.innerHTML = '<option value="">Allgemein / ohne Bezug</option>' +
      Object.entries(TYPES).map(([type, [name]]) => `<optgroup label="${name}">${store.req.requirements
        .filter((r) => r.type === type)
        .map((r) => `<option value="${r.id}">${r.id} – ${esc(r.text.slice(0, 60))}${r.text.length > 60 ? ' …' : ''}</option>`).join('')}</optgroup>`).join('');
    const preview = () => {
      const r = store.byId.get(sel.value);
      $('#f-req-text').textContent = r ? r.text : 'Rückmeldung zum Entwurf insgesamt.';
    };
    sel.addEventListener('change', preview);
    preview();

    $('#f-cats').innerHTML = Object.entries(KAT).map(([k, [name, hint]], i) =>
      `<label data-cat="${k}" title="${esc(hint)}"><input type="radio" name="kategorie" value="${k}" ${i === 0 ? 'checked' : ''}>${name}</label>`).join('');
    $('#f-autor').value = localStorage.getItem('gra-autor') ?? '';

    $('#review-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('#f-msg');
      const text = $('#f-text').value.trim();
      if (text.length < 3) {
        msg.className = 'form-msg err';
        msg.textContent = 'Bitte einen Kommentar eingeben.';
        return;
      }
      const autor = $('#f-autor').value.trim();
      localStorage.setItem('gra-autor', autor);
      const btn = e.submitter;
      btn.disabled = true;
      try {
        const x = await this.api('feedback', {
          method: 'POST',
          body: { reqId: sel.value || null, kategorie: $('input[name="kategorie"]:checked').value, autor, text },
        });
        this.items.set(x.id, x);
        this.fresh.add(x.id);
        this.render();
        $('#f-text').value = '';
        msg.className = 'form-msg ok';
        msg.textContent = `Danke! Rückmeldung #${x.nr} ist bei allen sichtbar.`;
      } catch (err) {
        msg.className = 'form-msg err';
        msg.textContent = this.online === false ? 'Review-Server nicht erreichbar.' : err.message;
      } finally {
        btn.disabled = false;
      }
    });
  }

  /** Formular mit einer Anforderung vorbelegen (z. B. aus der Anforderungsansicht) */
  prefill(reqId) {
    $('#f-req').value = reqId ?? '';
    $('#f-req').dispatchEvent(new Event('change'));
    $('#f-text').focus();
  }

  buildFilters() {
    $('#flt-cat').innerHTML += Object.entries(KAT).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('');
    $('#flt-status').innerHTML += STATUS.map((s) => `<option value="${s}">${s}</option>`).join('');
    $('#flt-req').innerHTML += '<option value="-">Allgemein</option>' +
      store.req.requirements.map((r) => `<option value="${r.id}">${r.id}</option>`).join('');
    for (const id of ['#flt-cat', '#flt-status', '#flt-req', '#flt-sort']) $(id).addEventListener('change', () => this.render());

    $('#review-list').addEventListener('focusout', () => setTimeout(() => this.pending && this.render(), 0));
    $('#review-list').addEventListener('click', async (e) => {
      const li = e.target.closest('.review-item');
      if (!li) return;
      const id = li.dataset.id;
      try {
        if (e.target.closest('.vote')) {
          const r = await this.api(`feedback/${id}/vote`, { method: 'POST', body: { clientId: this.clientId } });
          r.voted ? this.voted.add(id) : this.voted.delete(id);
          localStorage.setItem('gra-voted', JSON.stringify([...this.voted]));
          this.items.set(id, { ...this.items.get(id), votes: r.votes });
          this.render();
        } else if (e.target.closest('.save')) {
          await this.api(`feedback/${id}`, {
            method: 'PATCH',
            admin: true,
            body: { status: li.querySelector('.st').value, antwort: li.querySelector('.aw').value },
          });
        } else if (e.target.closest('.del')) {
          if (confirm(`Rückmeldung #${this.items.get(id)?.nr} endgültig löschen?`)) {
            await this.api(`feedback/${id}`, { method: 'DELETE', admin: true });
          }
        }
      } catch (err) {
        alert(err.message);
      }
    });
  }

  bindAdmin() {
    const dlg = $('#admin-dialog');
    $('#admin-btn').addEventListener('click', () => {
      if (this.admin) {
        this.abmelden();
        return;
      }
      this.login();
    });
    $('#admin-ok').addEventListener('click', async (e) => {
      e.preventDefault();
      const ok = await this.checkAdmin($('#admin-token').value);
      if (ok) {
        dlg.close();
        this.nachLogin?.();
      }
      else $('#admin-msg').textContent = 'Token ungültig oder Moderation auf dem Server nicht aktiviert.';
    });
  }

  abmelden() {
    this.admin = false;
    this.token = '';
    sessionStorage.removeItem('gra-admin');
    $('#admin-btn').textContent = 'Moderation';
    this.render();
    this.onAdmin?.(false);
  }

  /** Anmeldedialog zeigen; danach() läuft nach erfolgreicher Anmeldung */
  login(danach) {
    this.nachLogin = danach;
    $('#admin-msg').textContent = '';
    $('#admin-dialog').showModal();
  }

  async checkAdmin(token) {
    try {
      const res = await fetch('api/admin', { headers: { Authorization: `Bearer ${token}` } });
      this.admin = res.ok;
    } catch {
      this.admin = false;
    }
    if (this.admin) {
      this.token = token;
      sessionStorage.setItem('gra-admin', token);
      $('#admin-btn').textContent = 'Moderation beenden';
    }
    this.render();
    this.onAdmin?.(this.admin);
    return this.admin;
  }

  // ---------------------------------------------------------------------------------
  render() {
    // Nicht neu zeichnen, während das Team gerade eine Entscheidung eintippt.
    if (document.activeElement?.closest('#review-list .admin')) {
      this.pending = true;
      return;
    }
    this.pending = false;
    const all = [...this.items.values()];
    $('#review-count').textContent = all.length;
    const cnt = (f) => all.filter(f).length;
    $('#review-stats').innerHTML =
      `<div class="stat"><b>${all.length}</b>Rückmeldungen</div>` +
      Object.entries(KAT).map(([k, [n]]) => `<div class="stat" data-cat="${k}"><b style="color:var(--cc)">${cnt((x) => x.kategorie === k)}</b>${n}</div>`).join('') +
      `<div class="stat"><b>${cnt((x) => x.status === 'offen')}</b>offen</div>`;

    const fc = $('#flt-cat').value;
    const fs = $('#flt-status').value;
    const fr = $('#flt-req').value;
    let list = all.filter((x) => (!fc || x.kategorie === fc) && (!fs || x.status === fs) && (!fr || (fr === '-' ? !x.reqId : x.reqId === fr)));
    const sort = $('#flt-sort').value;
    const order = new Map(store.req.requirements.map((r, i) => [r.id, i]));
    list.sort(sort === 'votes' ? (a, b) => b.votes - a.votes || b.nr - a.nr
      : sort === 'req' ? (a, b) => (order.get(a.reqId) ?? 999) - (order.get(b.reqId) ?? 999) || a.nr - b.nr
      : (a, b) => b.nr - a.nr);

    $('#review-empty').hidden = list.length > 0;
    $('#review-list').innerHTML = list.map((x) => this.itemHtml(x)).join('');
    this.fresh.clear();
    this.onChange();
  }

  itemHtml(x) {
    const r = x.reqId ? store.byId.get(x.reqId) : null;
    const time = new Date(x.createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const admin = this.admin
      ? `<div class="admin">
          <select class="st" aria-label="Status">${STATUS.map((s) => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <textarea class="aw" rows="1" placeholder="Entscheidung / Antwort des Teams" aria-label="Entscheidung">${esc(x.antwort)}</textarea>
          <button class="btn save" type="button">Speichern</button>
          <button class="btn ghost del" type="button" title="Löschen">🗑</button></div>`
      : '';
    return `<li class="review-item ${this.fresh.has(x.id) ? 'new' : ''}" data-id="${esc(x.id)}" data-cat="${esc(x.kategorie)}">
      <div class="head"><span class="nr">#${x.nr}</span>${r ? ridHtml(r.id) : '<span class="muted">allgemein</span>'}
        <span class="cat">${esc(KAT[x.kategorie]?.[0] ?? x.kategorie)}</span><span class="status ${esc(x.status)}">${esc(x.status)}</span></div>
      <div class="text">${esc(x.text)}</div>
      ${r ? `<p class="reqtext">„${esc(r.text)}“</p>` : ''}
      ${x.antwort && !this.admin ? `<div class="antwort"><b>Team:</b> ${esc(x.antwort)}</div>` : ''}
      <div class="foot"><span>${esc(x.autor || 'anonym')} · ${time}</span>
        <button class="vote ${this.voted.has(x.id) ? 'on' : ''}" type="button" title="Zustimmen">👍 ${x.votes}</button></div>
      ${admin}</li>`;
  }
}

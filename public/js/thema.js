// Hell oder dunkel. Läuft als normales Skript im <head>, damit die Seite gleich im richtigen Thema erscheint.
// Standard ist hell (Vortrag bei Tageslicht); die Wahl gilt für Hauptfenster und Referentenansicht.
(() => {
  const KEY = 'gra-thema';
  const lies = () => { try { return localStorage.getItem(KEY) === 'dunkel' ? 'dunkel' : 'hell'; } catch { return 'hell'; } };
  const setze = (t) => { document.documentElement.dataset.thema = t; };
  setze(lies());

  // Das andere Fenster (Referentenansicht) zieht mit.
  addEventListener('storage', (e) => { if (e.key === KEY) { setze(lies()); knopf(); } });

  function knopf() {
    const b = document.getElementById('btn-thema');
    if (!b) return;
    const hell = document.documentElement.dataset.thema === 'hell';
    b.textContent = hell ? '☾' : '☀';
    b.title = hell ? 'Dunkles Thema' : 'Helles Thema';
    b.setAttribute('aria-label', b.title);
  }
  document.addEventListener('DOMContentLoaded', () => {
    knopf();
    document.getElementById('btn-thema')?.addEventListener('click', () => {
      const neu = document.documentElement.dataset.thema === 'hell' ? 'dunkel' : 'hell';
      setze(neu);
      try { localStorage.setItem(KEY, neu); } catch { /* privat: nur für diese Sitzung */ }
      knopf();
    });
  });
})();

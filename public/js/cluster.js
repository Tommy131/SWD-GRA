// Kombiinstrument (Tacho + GRA-Anzeige) als Canvas – wird als Textur im 3D-Cockpit verwendet
// und zusätzlich als 2D-Abbild im Simulator-Panel.

const W = 1024;
const H = 400;
const deg = (d) => (d * Math.PI) / 180;

export function createCluster(canvas = document.createElement('canvas')) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  let last = '';

  function dial(cx, cy, r, max, step, labelStep, value, unit, redFrom) {
    const a0 = deg(135);
    const a1 = deg(405);
    const ang = (v) => a0 + (a1 - a0) * Math.min(1, Math.max(0, v / max));
    ctx.save();
    // Skalenbogen
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1f2a36';
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
    if (redFrom) {
      ctx.strokeStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(cx, cy, r, ang(redFrom), a1);
      ctx.stroke();
    }
    // Wertebogen
    ctx.strokeStyle = '#3ad1ff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, ang(value));
    ctx.stroke();
    // Striche
    for (let v = 0; v <= max + 1e-6; v += step) {
      const a = ang(v);
      const major = Math.abs(v / labelStep - Math.round(v / labelStep)) < 1e-6;
      const r1 = r - (major ? 22 : 12);
      ctx.strokeStyle = major ? '#e6edf3' : '#6b7785';
      ctx.lineWidth = major ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#c9d4df';
        ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lr = r - 48;
        ctx.fillText(String(unit === 'rpm' ? v / 1000 : v), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }
    // Nadel
    const a = ang(value);
    ctx.strokeStyle = '#ff5a4f';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#ff5a4f';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * 18, cy - Math.sin(a) * 18);
    ctx.lineTo(cx + Math.cos(a) * (r - 26), cy + Math.sin(a) * (r - 26));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0d1218';
    ctx.strokeStyle = '#3b4756';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** GRA-Symbol: kleiner Tacho mit Pfeil */
  function icon(cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 26, deg(160), deg(380));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy + 6);
    ctx.lineTo(cx + 15, cy - 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy - 18);
    ctx.lineTo(cx + 48, cy - 2);
    ctx.lineTo(cx + 34, cy + 14);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * @param s { kmh, rpm, gear, mode, funktionsstatus, vSollDisplay, clutch, brake }
   * @returns true, wenn neu gezeichnet wurde
   */
  function draw(s) {
    const key = [Math.round(s.kmh * 4), Math.round(s.rpm / 50), s.gear, s.mode, s.funktionsstatus, s.vSollDisplay, s.clutch, s.brake].join('|');
    if (key === last) return false;
    last = key;

    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1016');
    g.addColorStop(1, '#05080b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    dial(210, 210, 170, 240, 10, 20, s.kmh, 'km/h');
    dial(814, 210, 150, 7000, 500, 1000, s.rpm, 'rpm', 6000);

    // Digitale Geschwindigkeit im Tacho
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 54px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(Math.round(s.kmh).toString(), 210, 310);
    ctx.fillStyle = '#8a98a8';
    ctx.font = '500 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('km/h', 210, 336);

    // Gang
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 64px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(s.gear === 0 ? 'N' : String(s.gear), 814, 318);
    ctx.fillStyle = '#8a98a8';
    ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('× 1000 /min', 814, 344);

    // GRA-Feld in der Mitte – zeigt nur, was die Schnittstelle liefert: Funktionsstatus und v_soll
    const on = s.mode !== 'AUS';
    const aktiv = s.funktionsstatus === 1;
    const color = aktiv ? '#35d07f' : on ? '#e6edf3' : '#2a333d';
    ctx.fillStyle = '#0e151c';
    ctx.strokeStyle = aktiv ? '#1f7a4b' : '#1f2a36';
    ctx.lineWidth = 3;
    roundRect(ctx, 412, 70, 200, 260, 22);
    ctx.fill();
    ctx.stroke();
    icon(497, 120, color);
    ctx.fillStyle = color;
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(aktiv ? 'GRA AKTIV' : on ? 'GRA BEREIT' : 'GRA AUS', 512, 186);
    ctx.font = '700 68px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = on ? (aktiv ? '#35d07f' : '#e6edf3') : '#2a333d';
    ctx.fillText(s.vSollDisplay > 0 ? String(s.vSollDisplay) : '– – –', 512, 262);
    ctx.font = '500 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8a98a8';
    ctx.fillText('Soll km/h', 512, 292);

    // Pedal-Kontrollleuchten
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = s.brake ? '#ff5a4f' : '#26303a';
    ctx.fillText('BREMSE', 452, 372);
    ctx.fillStyle = s.clutch ? '#f5b942' : '#26303a';
    ctx.fillText('KUPPLUNG', 566, 372);
    return true;
  }

  return { canvas, draw };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

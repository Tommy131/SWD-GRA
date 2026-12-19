// Motorklang als physikalisch angelehntes Modell (läuft im Audio-Thread).
// Statt einer festen Wellenform zündet jeder Zylinder einzeln: ein kurzer Druckstoß mit etwas
// Strömungsrauschen, von Takt zu Takt leicht verschieden. Die Stöße laufen je Zylinderbank durch ein
// Rohrmodell (Laufzeit + Reflexion) und einen Schalldämpfer. V8 mit ungleichmäßiger Bankfolge –
// daher kommt das Blubbern im Leerlauf statt eines gleichförmigen Brummens.

const BANK = [0, 1, 1, 0, 1, 0, 0, 1]; // Zündfolge 1-8-4-3-6-5-7-2
const ZYL = [1, 0.9, 1.06, 0.95, 1.08, 0.88, 1.03, 0.94]; // kein Zylinder ist wie der andere

class Rohr {
  constructor(sekunden, reflexion, daempfung) {
    this.n = Math.max(2, Math.round(sekunden * sampleRate));
    this.buf = new Float32Array(this.n);
    this.i = 0;
    this.r = reflexion;
    this.d = daempfung;
    this.lp = 0;
  }
  lauf(x) {
    this.lp += (this.buf[this.i] - this.lp) * this.d; // hohe Anteile werden im Rohr stärker gedämpft
    const y = x - this.r * this.lp; // offenes Rohrende: Reflexion mit umgekehrtem Vorzeichen
    this.buf[this.i] = y;
    if (++this.i === this.n) this.i = 0;
    return y;
  }
}

export class Motor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 9000, automationRate: 'k-rate' },
      { name: 'last', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'an', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.rpm = 800;
    this.last = 0;
    this.an = 0;
    this.phase = 0;
    this.slot = 0;
    this.wander = 0;
    this.ansaug = 0;
    this.baenke = [0.0071, 0.0078].map((lang, k) => ({
      a: 0, h: 0, e: 0, // Stoß: Anstieg, Höhe, Hüllkurve
      kruemmer: new Rohr(0.0019 + k * 0.00023, 0.42, 0.55),
      auspuff: new Rohr(lang, 0.62, 0.22),
      s1: 0, s2: 0, dc: 0, knall: 0, ton: 0,
    }));
  }

  zuende(k) {
    const b = this.baenke[BANK[k]];
    const ruhe = Math.max(0, 1 - (this.rpm - 700) / 1500); // im Leerlauf läuft er unrunder
    const streuung = 1 + (Math.random() - 0.5) * (0.22 + 0.45 * ruhe);
    b.h = (0.26 + 0.74 * this.last) * ZYL[k] * streuung;
    b.a = 1;
    // Schubbetrieb bei höherer Drehzahl: vereinzeltes Blubbern im Auspuff
    if (this.last < 0.04 && this.rpm > 1900 && Math.random() < 0.05) b.knall = 0.5 + Math.random() * 0.6;
  }

  process(_, [out], p) {
    const L = out[0];
    const R = out[1] ?? out[0];
    const zielRpm = p.rpm[0];
    const dt = 1 / sampleRate;
    // Schwungmasse: Drehzahl steigt schneller, als sie fällt
    const kr = 1 - Math.exp(-dt / (zielRpm > this.rpm ? 0.07 : 0.2));
    const kl = 1 - Math.exp(-dt / 0.05);
    this.wander = this.wander * 0.985 + (Math.random() - 0.5) * 0.02;
    for (let n = 0; n < L.length; n++) {
      this.rpm += (zielRpm - this.rpm) * kr;
      this.last += (p.last[0] - this.last) * kl;
      this.an += (p.an[0] - this.an) * kl;
      const unruhe = 1 + this.wander * (this.rpm < 1100 ? 0.5 : 0.12);
      this.phase += (this.rpm * unruhe * dt) / 120; // ein Arbeitsspiel = 2 Umdrehungen
      if (this.phase >= 1) this.phase -= 1;
      const slot = (this.phase * 8) | 0;
      if (slot !== this.slot) {
        this.slot = slot;
        this.zuende(slot);
      }

      // Stoßdauer folgt der Drehzahl, unter Last kommt der Stoß steiler
      const tau = 0.0011 + 0.9 / Math.max(700, this.rpm);
      const fall = Math.exp(-dt / tau);
      const anstieg = 1 - Math.exp(-dt / (0.0007 - 0.00045 * this.last));
      const cut = 1 - Math.exp(-2 * Math.PI * (620 + 0.17 * this.rpm + 2600 * this.last) * dt);
      let puls = 0;
      for (const b of this.baenke) {
        b.a *= fall;
        b.e += (b.a * b.h - b.e) * anstieg;
        const rausch = Math.random() * 2 - 1;
        let x = rausch * 1e-7 + b.e * (1 + rausch * (0.35 + 0.5 * this.last)); // Grundrauschen hält die Filter aus dem Denormal-Bereich
        if (b.knall > 0.01) {
          x += rausch * b.knall * 0.9;
          b.knall *= 1 - dt / 0.006;
        }
        x = b.auspuff.lauf(b.kruemmer.lauf(x));
        b.dc += (x - b.dc) * (1 - Math.exp(-2 * Math.PI * 38 * dt)); // Gleichanteil entfernen
        b.s1 += (x - b.dc - b.s1) * cut;
        b.s2 += (b.s1 - b.s2) * cut; // Schalldämpfer, 2. Ordnung
        b.ton = b.s2;
        puls += b.e;
      }
      // Ansauggeräusch: Rauschen im Takt der Zylinder, nur unter Last deutlich
      this.ansaug += ((Math.random() * 2 - 1) * puls - this.ansaug) * 0.12;
      const luft = this.ansaug * this.last * 0.35;
      const [a, c] = this.baenke;
      const g = this.an * 1.5;
      L[n] = Math.tanh((a.ton * 0.85 + c.ton * 0.5 + luft) * g);
      R[n] = Math.tanh((a.ton * 0.5 + c.ton * 0.85 + luft) * g);
    }
    return true;
  }
}
registerProcessor('motor', Motor);

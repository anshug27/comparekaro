// Spec-only comparison verdicts. Price is deliberately NEVER considered here:
// the winner is decided purely on specifications/features, one point per
// category won, so the score and reasons stay transparent.

export interface Verdict {
  score1: number;
  score2: number;
  winner: 0 | 1 | 2; // 0 = tie / very close
  reasons1: string[];
  reasons2: string[];
}

function num(s: unknown): number {
  const m = String(s ?? '').replace(/,/g, '').match(/[\d.]+/);
  return m ? parseFloat(m[0]) : 0;
}
function maxNum(s: unknown): number {
  const ms = String(s ?? '').replace(/,/g, '').match(/[\d.]+/g);
  return ms ? Math.max(...ms.map(Number)) : 0;
}
function gb(s: unknown): number {
  const v = num(s);
  return /tb/i.test(String(s ?? '')) ? v * 1024 : v;
}

class Scorer {
  s1 = 0; s2 = 0; r1: string[] = []; r2: string[] = [];
  // Award 1 point to the higher value (or lower when lowerBetter).
  cmp(label: string, v1: number, v2: number, fmt: (v: number) => string, lowerBetter = false) {
    if (!v1 || !v2 || v1 === v2) return;
    const oneWins = lowerBetter ? v1 < v2 : v1 > v2;
    if (oneWins) { this.s1++; this.r1.push(`${label} (${fmt(v1)} vs ${fmt(v2)})`); }
    else { this.s2++; this.r2.push(`${label} (${fmt(v2)} vs ${fmt(v1)})`); }
  }
  flag(label: string, a: boolean, b: boolean) {
    if (a === b) return;
    if (a) { this.s1++; this.r1.push(label); } else { this.s2++; this.r2.push(label); }
  }
  result(): Verdict {
    return {
      score1: this.s1, score2: this.s2,
      winner: this.s1 === this.s2 ? 0 : this.s1 > this.s2 ? 1 : 2,
      reasons1: this.r1, reasons2: this.r2,
    };
  }
}

function phoneProcessorTier(p: string): number {
  const s = (p || '').toLowerCase();
  let m;
  if ((m = s.match(/apple a(\d+)( pro)?/))) return 72 + Number(m[1]) + (m[2] ? 6 : 0);
  if (/snapdragon 8 elite/.test(s)) return 96;
  if ((m = s.match(/snapdragon 8 gen (\d)/))) return 86 + Number(m[1]);
  if ((m = s.match(/snapdragon (\d)/))) return 30 + Number(m[1]) * 7;
  if ((m = s.match(/dimensity (\d)/))) return 38 + Number(m[1]) * 6; // 9xxx flagship, 8xxx upper-mid...
  if ((m = s.match(/tensor g(\d)/))) return 58 + Number(m[1]) * 5;
  if ((m = s.match(/exynos (\d)/))) return 44 + Number(m[1]) * 9;
  if (/helio/.test(s)) return 40;
  return 0; // unknown: category skipped unless the other side is known
}

export function phoneVerdict(p1: any, p2: any): Verdict {
  const sc = new Scorer();
  sc.cmp('Faster processor', phoneProcessorTier(p1.processor), phoneProcessorTier(p2.processor), () => '');
  // Replace the generic processor reason with the actual chip names.
  const fixProc = (r: string[], a: any, b: any) => {
    const i = r.findIndex(x => x.startsWith('Faster processor'));
    if (i >= 0) r[i] = `Faster processor (${a.processor} vs ${b.processor})`;
  };
  fixProc(sc.r1, p1, p2); fixProc(sc.r2, p2, p1);
  sc.cmp('More RAM', gb(p1.ram), gb(p2.ram), v => `${v} GB`);
  sc.cmp('More storage', gb(p1.storage), gb(p2.storage), v => v >= 1024 ? `${v / 1024} TB` : `${v} GB`);
  sc.cmp('Bigger battery', num(p1.battery), num(p2.battery), v => `${v} mAh`);
  sc.cmp('Faster charging', num(p1.charging), num(p2.charging), v => `${v}W`);
  sc.cmp('Higher-resolution main camera', num(p1.mainCamera), num(p2.mainCamera), v => `${v} MP`);
  sc.cmp('Higher-resolution selfie camera', num(p1.selfieCamera), num(p2.selfieCamera), v => `${v} MP`);
  sc.flag('Better AMOLED/OLED display', /amoled|oled/i.test(p1.display || ''), /amoled|oled/i.test(p2.display || ''));
  sc.flag('5G support', !!p1.has5G, !!p2.has5G);
  if (p1.rating > 0 && p2.rating > 0) sc.cmp('Higher rated', p1.rating, p2.rating, v => `${v}/5`);
  sc.cmp('Lighter', num(p1.weight), num(p2.weight), v => `${v} g`, true);
  return sc.result();
}

function laptopProcessorTier(p: string): number {
  const s = (p || '').toLowerCase();
  let m;
  if ((m = s.match(/apple m(\d)( max| pro)?/))) return 78 + Number(m[1]) * 3 + (m[2] === ' max' ? 8 : m[2] ? 5 : 0);
  if ((m = s.match(/core ultra (\d)/))) return 62 + Number(m[1]) * 4;
  if ((m = s.match(/core i(\d)/))) return 52 + Number(m[1]) * 5;
  if ((m = s.match(/ryzen (\d)/))) return 52 + Number(m[1]) * 5;
  if (/snapdragon x elite/.test(s)) return 84;
  if (/snapdragon x/.test(s)) return 76;
  if (/celeron|pentium|athlon/.test(s)) return 35;
  return 0;
}
function gpuTier(g: string): number {
  const s = (g || '').toLowerCase();
  let m;
  if ((m = s.match(/rtx (\d{4})/))) return 60 + (Number(m[1]) % 100);
  if ((m = s.match(/gtx (\d{4})/))) return 50 + (Number(m[1]) % 100) / 2;
  if ((m = s.match(/m\d (?:pro |max )?(\d+)-core gpu/))) return 55 + Number(m[1]);
  if (/arc/.test(s)) return 45;
  if (/iris|radeon graphics|uhd|integrated/.test(s)) return 35;
  return 0;
}

export function laptopVerdict(d1: any, d2: any): Verdict {
  const sc = new Scorer();
  sc.cmp('Faster processor', laptopProcessorTier(d1.processor), laptopProcessorTier(d2.processor), () => '');
  const fix = (r: string[], a: any, b: any) => {
    const i = r.findIndex(x => x.startsWith('Faster processor'));
    if (i >= 0) r[i] = `Faster processor (${a.processor} vs ${b.processor})`;
  };
  fix(sc.r1, d1, d2); fix(sc.r2, d2, d1);
  sc.cmp('More RAM', gb(d1.ram), gb(d2.ram), v => `${v} GB`);
  sc.cmp('More storage', gb(d1.storage), gb(d2.storage), v => v >= 1024 ? `${v / 1024} TB` : `${v} GB`);
  sc.cmp('Stronger graphics', gpuTier(d1.gpu), gpuTier(d2.gpu), () => '');
  const fixGpu = (r: string[], a: any, b: any) => {
    const i = r.findIndex(x => x.startsWith('Stronger graphics'));
    if (i >= 0) r[i] = `Stronger graphics (${a.gpu} vs ${b.gpu})`;
  };
  fixGpu(sc.r1, d1, d2); fixGpu(sc.r2, d2, d1);
  sc.cmp('Longer battery life', num(d1.battery), num(d2.battery), v => `${v} hours`);
  sc.flag('Better OLED/XDR display', /oled|xdr/i.test(d1.display || ''), /oled|xdr/i.test(d2.display || ''));
  sc.cmp('Smoother display', num((String(d1.display).match(/(\d+)\s*hz/i) || [])[1]), num((String(d2.display).match(/(\d+)\s*hz/i) || [])[1]), v => `${v}Hz`);
  sc.cmp('Lighter', num(d1.weight), num(d2.weight), v => `${v} kg`, true);
  if (d1.rating > 0 && d2.rating > 0) sc.cmp('Higher rated', d1.rating, d2.rating, v => `${v}/5`);
  return sc.result();
}

export function carVerdict(c1: any, c2: any): Verdict {
  const sc = new Scorer();
  sc.cmp('More power', maxNum(c1.power), maxNum(c2.power), v => `${v} HP`);
  // Mileage only when both are km/l, range only when both are EV range.
  if (/km\/l/i.test(c1.mileage) && /km\/l/i.test(c2.mileage))
    sc.cmp('Better mileage', maxNum(c1.mileage), maxNum(c2.mileage), v => `${v} km/l`);
  else if (/range/i.test(c1.mileage) && /range/i.test(c2.mileage))
    sc.cmp('Longer range', maxNum(c1.mileage), maxNum(c2.mileage), v => `${v} km`);
  sc.cmp('Better safety rating', num(c1.safetyRating), num(c2.safetyRating), v => `${v} star`);
  sc.cmp('More seats', c1.seating || 0, c2.seating || 0, v => `${v} seats`);
  sc.cmp('Bigger boot', num(c1.bootSpace), num(c2.bootSpace), v => `${v} L`);
  sc.cmp('Higher ground clearance', num(c1.groundClearance), num(c2.groundClearance), v => `${v} mm`);
  if (c1.rating > 0 && c2.rating > 0) sc.cmp('Higher rated', c1.rating, c2.rating, v => `${v}/5`);
  return sc.result();
}

// HTML banner for the interactive (client-side) comparison tools.
export function verdictHtml(name1: string, name2: string, v: Verdict): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const winnerName = v.winner === 1 ? name1 : v.winner === 2 ? name2 : '';
  const winReasons = v.winner === 1 ? v.reasons1 : v.reasons2;
  const loseName = v.winner === 1 ? name2 : name1;
  const loseReasons = v.winner === 1 ? v.reasons2 : v.reasons1;
  const headline = v.winner === 0
    ? `Our Verdict: Very close — it's a tie (${v.score1}–${v.score2})`
    : `Our Verdict: ${esc(winnerName)} is better (${v.score1}–${v.score2})`;
  const list = (items: string[]) => items.map(r => `<li>&#10003; ${esc(r)}</li>`).join('');
  return `
  <div class="p-5 sm:p-6 border-b border-white/10 bg-gradient-to-r from-indigo-500/15 to-emerald-500/10">
    <div class="text-lg sm:text-xl font-extrabold text-white">${headline}</div>
    <p class="text-xs text-gray-400 mt-1">Based only on specs &amp; features — <strong class="text-gray-200">price not considered</strong>. One point per category won.</p>
    ${v.winner !== 0 && winReasons.length ? `<p class="text-sm font-semibold text-emerald-300 mt-3">Why ${esc(winnerName)} wins:</p><ul class="text-sm text-gray-300 mt-1 space-y-0.5">${list(winReasons)}</ul>` : ''}
    ${v.winner !== 0 && loseReasons.length ? `<p class="text-sm text-gray-400 mt-3">Where ${esc(loseName)} is better: ${loseReasons.map(esc).join('; ')}.</p>` : ''}
    ${v.winner === 0 ? `<div class="grid sm:grid-cols-2 gap-3 mt-3 text-sm text-gray-300"><div><p class="font-semibold text-indigo-300">${esc(name1)}:</p><ul class="mt-1 space-y-0.5">${list(v.reasons1) || '<li>No clear wins</li>'}</ul></div><div><p class="font-semibold text-emerald-300">${esc(name2)}:</p><ul class="mt-1 space-y-0.5">${list(v.reasons2) || '<li>No clear wins</li>'}</ul></div></div>` : ''}
  </div>`;
}

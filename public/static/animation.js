// Animasi: tiap baris titik adalah satu susunan sukses/gagal, tiap susunan menambah satu irisan batang.
const Animasi = (() => {
  const box = document.getElementById('animasi');
  const svg = box.querySelector('svg');
  const formula = document.getElementById('anim-rumus');
  const note = document.getElementById('anim-ket');
  const play = document.getElementById('anim-putar');
  const seek = document.getElementById('anim-geser');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let q = null, ks = [], duration = 8000, time = 0, last = null, playing = false, visible = false, lastTex = '';

  const num = (x) => x !== 0 && Math.abs(x) < 1e-4 ? x.toExponential(2) : String(Number(x.toFixed(4)));
  const texNum = (x) => num(x).replace(/e(-?\+?\d+)/, '\\times 10^{$1}');

  function choose(n, k) {
    let r = 1n;
    for (let i = 1; i <= Math.min(k, n - k); i++) r = r * BigInt(n - Math.min(k, n - k) + i) / BigInt(i);
    return r;
  }

  // Beberapa susunan pertama (posisi sukses) dari C(n, k)
  function arrangements(n, k, limit) {
    const out = [], idx = Array.from({ length: k }, (_, i) => i);
    while (out.length < limit) {
      out.push(new Set(idx));
      let i = k - 1;
      while (i >= 0 && idx[i] === n - k + i) i--;
      if (i < 0) break;
      idx[i]++;
      for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
    }
    return out;
  }

  function node(tag, attrs, text) {
    const x = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const key in attrs) x.setAttribute(key, attrs[key]);
    if (text !== undefined) x.textContent = text;
    svg.append(x);
    return x;
  }

  function draw() {
    if (!q) return;
    const { n, p, mode, rows } = q;
    const narrow = box.clientWidth < 600;
    const W = narrow ? 380 : 900, H = narrow ? 520 : 340;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren();

    const t = time / duration;
    const run = Math.min(1, t / 0.9);               // 10% terakhir: hasil akhir diam
    const step = Math.min(ks.length - 1, Math.floor(run * ks.length));
    const local = run >= 1 ? 1 : run * ks.length - step;  // kemajuan untuk k yang sedang dibahas
    const k = ks[step];
    const total = k === undefined ? 0 : Number(choose(n, k));

    // Susunan titik
    const area = narrow ? { x: 14, y: 6, w: 352, h: 215 } : { x: 10, y: 10, w: 280, h: 300 };
    const limit = n <= 12 ? 8 : n <= 30 ? 6 : 1;
    const list = k === undefined ? [] : arrangements(n, k, limit);
    const perLine = n <= 30 ? n : Math.ceil(Math.sqrt(n * area.w / area.h));
    const size = Math.min(26, area.w / perLine, n <= 30 ? area.h / limit : area.h / Math.ceil(n / perLine));
    const reveal = Math.min(1, local / 0.8);
    const shown = Math.ceil(reveal * list.length);
    list.slice(0, shown).forEach((set, row) => {
      const x0 = area.x + (area.w - perLine * size) / 2;
      const y0 = n <= 30 ? area.y + (area.h - list.length * Math.max(size, 30)) / 2 + row * Math.max(size, 30) : area.y;
      for (let i = 0; i < n; i++) {
        if (n > 30 && i / n > reveal) break;
        node('circle', { class: set.has(i) ? 'ya' : 'tidak', r: size * 0.38,
          cx: x0 + (i % perLine + 0.5) * size, cy: y0 + (Math.floor(i / perLine) + 0.5) * size });
      }
    });

    // Batang peluang
    const count = Math.min(rows.length, narrow ? 7 : 11);
    const from = Math.max(0, Math.min(rows.length - count, (k ?? 0) - Math.floor(count / 2)));
    const view = rows.slice(from, from + count);
    const max = Math.max(...rows.map((r) => r.pmf));
    const bars = narrow ? { x: 10, w: 360, top: 265, base: 490 } : { x: 320, w: 570, top: 35, base: 305 };
    const slot = bars.w / count;
    node('line', { x1: bars.x, x2: bars.x + bars.w, y1: bars.base, y2: bars.base });
    view.forEach((r, i) => {
      const x = bars.x + i * slot + slot * 0.1, w = slot * 0.8;
      const h = (r.pmf / max) * (bars.base - bars.top);
      const order = ks.indexOf(r.k);
      const done = order > -1 && (order < step || (order === step && run >= 1));
      const active = order === step && run < 1;
      if (active) {
        // Irisan bila susunannya sedikit, tumbuh mulus bila banyak
        const slices = total <= 30 ? total : 1;
        const part = h / slices;
        const filled = slices === 1 ? 1 : Math.ceil(reveal * slices);
        for (let s = 0; s < filled; s++) {
          const height = slices === 1 ? h * reveal : part;
          node('rect', { class: 'aktif', x, width: w, height: Math.max(0, height - (slices > 1 ? 1.5 : 0)),
            y: bars.base - (slices === 1 ? height : part * (s + 1)) });
        }
      } else {
        node('rect', { class: done ? 'aktif' : 'redup', x, width: w, y: bars.base - h, height: h });
      }
      if (!active || reveal === 1) {
        node('text', { class: done || active ? 'terang' : '', x: x + w / 2, y: bars.base - h - 8 }, num(r.pmf));
      }
      node('text', { x: x + w / 2, y: bars.base + 20 }, r.k);
    });

    // Rumus
    const base = mode === 'antara' ? `P(${q.a}\\le X\\le ${q.b})`
      : `P(X${{ tepat: '=', palingBanyak: '\\le ', palingSedikit: '\\ge ', kurangDari: '<', lebihDari: '>' }[mode]}${q.k})`;
    let tex;
    if (k === undefined) tex = `${base}=0`;
    else {
      const term = `\\binom{${n}}{${k}}\\,{\\color{#cfb177}${p}^{${k}}}\\,{\\color{#8fc3b1}${Number((1 - p).toFixed(10))}^{${n - k}}}`;
      const value = local >= 0.8 ? texNum(rows[k].pmf) : '\\ldots';
      if (mode === 'tepat') tex = `${base}=${term}=${value}`;
      else {
        const sum = ks.slice(0, step + (local >= 0.8 ? 1 : 0)).reduce((s, i) => s + rows[i].pmf, 0);
        const head = run >= 1 ? `${base}=${texNum(q.value)}` : `${base}:\\ \\text{jumlah sementara }${texNum(sum)}`;
        tex = `\\begin{gathered}${head}\\\\ P(X=${k})=${term}=${value}\\end{gathered}`;
      }
    }
    if (tex !== lastTex) {
      lastTex = tex;
      if (window.katex) katex.render(tex, formula, { throwOnError: false, displayMode: true });
      else formula.textContent = tex;
    }

    const arr = k === undefined ? 'Tidak ada nilai X yang memenuhi.'
      : `${choose(n, k).toLocaleString('id-ID')} susunan berisi ${k} sukses dari ${n} percobaan` +
        (total > list.length ? `, ditampilkan ${list.length}.` : '.');
    const skipped = q.count > ks.length ? ` Animasi mengambil ${ks.length} dari ${q.count} nilai k.` : '';
    note.textContent = arr + skipped;
  }

  function frame(now) {
    if (!playing) return;
    if (last !== null && visible) time = Math.min(duration, time + (now - last));
    last = now;
    seek.value = Math.round(time / duration * 1000);
    if (visible) draw();
    if (time >= duration) return pause();
    requestAnimationFrame(frame);
  }
  function start() {
    if (time >= duration) time = 0;
    playing = true; last = null; play.textContent = 'Jeda';
    requestAnimationFrame(frame);
  }
  function pause() {
    playing = false; play.textContent = time >= duration ? 'Ulangi' : 'Putar';
  }

  play.addEventListener('click', () => playing ? pause() : start());
  seek.addEventListener('input', () => { pause(); time = seek.value / 1000 * duration; play.textContent = 'Putar'; draw(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.3 }).observe(box);
  new ResizeObserver(draw).observe(box);

  return {
    set(question, selectedKs) {
      q = question;
      q.count = selectedKs.length;
      // Untuk rentang panjang, ambil nilai k dengan peluang terbesar
      ks = selectedKs.length <= 6 ? selectedKs
        : [...selectedKs].sort((x, y) => q.rows[y].pmf - q.rows[x].pmf).slice(0, 6).sort((x, y) => x - y);
      duration = Math.max(8000, ks.length * 3000);
      lastTex = '';
      pause();
      time = reduced.matches ? duration : 0;
      seek.value = reduced.matches ? 1000 : 0;
      draw();
      if (!reduced.matches) start();
      else play.textContent = 'Putar';
    },
    label(text) { document.getElementById('anim-arti').textContent = text; },
  };
})();

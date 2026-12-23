const $ = (id) => document.getElementById(id);
const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text ?? '' }, props);
const fmt = (x) => x === null ? '-' : x !== 0 && Math.abs(x) < 1e-6 ? x.toExponential(3) : String(Number(x.toFixed(6)));
const SIGN = { tepat: '=', palingBanyak: '≤', palingSedikit: '≥', kurangDari: '<', lebihDari: '>' };
let rows = [];
let turn = 0;

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Server bermasalah. Cek terminal Flask.');
  return data;
}

function selected(k) {
  const a = Number($('k').value), b = Number($('b').value);
  return { tepat: k === a, palingBanyak: k <= a, palingSedikit: k >= a, kurangDari: k < a, lebihDari: k > a, antara: k >= a && k <= b }[$('mode').value];
}

async function update() {
  const mine = ++turn;
  const mode = $('mode').value;
  $('rentang-b').hidden = mode !== 'antara';
  const q = new URLSearchParams({ n: $('n').value, p: $('p').value, k: $('k').value });
  try {
    const [hit, dist, steps, approx] = await Promise.all(
      ['hitung', 'distribusi', 'langkah', 'pendekatan'].map((name) => api(`/api/${name}?${q}`)));
    let value = hit.probabilitas[mode];
    if (mode === 'antara') {
      value = (await api(`/api/rentang?${q}&a=${encodeURIComponent($('k').value)}&b=${encodeURIComponent($('b').value)}`)).probabilitas;
    }
    if (mine !== turn) return; // jawaban lama, abaikan
    rows = dist.data;
    const { k } = hit.input, s = hit.statistik;
    $('error').textContent = '';
    $('hasil').style.opacity = 1;
    $('notasi').textContent = mode === 'antara' ? `P(${k} ≤ X ≤ ${Number($('b').value)})` : `P(X ${SIGN[mode]} ${k})`;
    $('nilai').textContent = fmt(value);
    $('persen').textContent = `${Number((value * 100).toFixed(4))}%`;
    $('stats').replaceChildren(...[['Rata-rata', s.mean], ['Variansi', s.variansi], ['Simpangan baku', s.simpanganBaku], ['Modus', s.modus.join(' dan ')]]
      .flatMap(([name, v]) => [el('dt', name), el('dd', typeof v === 'number' ? fmt(v) : v)]));
    $('langkah').replaceChildren(...steps.langkah.map((step) => {
      const li = el('li');
      li.append(el('b', step.judul), step.isi);
      return li;
    }));
    const parts = [['normal', 'Normal'], ['poisson', 'Poisson']].map(([key, name]) =>
      `${name} ${fmt(approx[key].nilai)}${approx[key].layak ? '' : ' (syarat belum terpenuhi)'}`);
    $('pendekatan').textContent = `Pendekatan untuk P(X = ${k}), nilai eksak ${fmt(approx.eksak)}: ${parts.join(', ')}.`;
    $('csv').href = `/api/distribusi?${q}&format=csv`;
    history.replaceState(null, '', `?${q}`);
    drawTable();
    drawChart(s);
    Animasi.label('');
    Animasi.set({ n: hit.input.n, p: hit.input.p, k, mode, rows, value, a: k, b: Number($('b').value) },
      rows.filter((r) => selected(r.k)).map((r) => r.k));
  } catch (err) {
    if (mine !== turn) return;
    $('error').textContent = err.message;
    $('hasil').style.opacity = .35;
  }
}

function drawTable() {
  $('tabel').replaceChildren(...rows.map((r) => {
    const tr = el('tr', '', { className: selected(r.k) ? 'on' : '' });
    tr.append(...[r.k, fmt(r.pmf), fmt(r.cdf), fmt(r.palingSedikit)].map((v) => el('td', v)));
    return tr;
  }));
}

function drawChart(stats) {
  if (!rows.length) return;
  const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight, n = rows.length - 1;
  // Untuk n besar, tampilkan hanya daerah sekitar rata-rata dan k
  let from = 0, to = n;
  if (n > 60) {
    const span = Math.max(5 * stats.simpanganBaku, 10);
    const marks = [Number($('k').value)];
    if ($('mode').value === 'antara') marks.push(Number($('b').value));
    from = Math.max(0, Math.floor(Math.min(stats.mean - span, ...marks)));
    to = Math.min(n, Math.ceil(Math.max(stats.mean + span, ...marks)));
  }
  const view = rows.slice(from, to + 1), max = Math.max(...view.map((r) => r.pmf));
  const slot = (W - 24) / view.length, base = H - 26;
  const every = Math.ceil(view.length / Math.max(1, Math.floor(W / 40)));
  const node = (tag, attrs, text) => {
    const x = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const key in attrs) x.setAttribute(key, attrs[key]);
    if (text !== undefined) x.textContent = text;
    return x;
  };
  svg.replaceChildren();
  view.forEach((r, i) => {
    const x = 12 + i * slot, h = (r.pmf / max) * (base - 24);
    svg.append(node('rect', { class: selected(r.k) ? 'bar on' : 'bar', x: x + slot * .12, y: base - h, width: slot * .76, height: h }));
    const hit = node('rect', { class: 'hit', x, y: 0, width: slot, height: base });
    hit.append(node('title', {}, `k = ${r.k}, peluang ${fmt(r.pmf)}`));
    hit.addEventListener('click', () => { $('k').value = r.k; update(); });
    svg.append(hit);
    if (i % every === 0) svg.append(node('text', { x: x + slot / 2, y: H - 8, 'text-anchor': 'middle' }, r.k));
  });
  const mx = 12 + (stats.mean - from + .5) * slot;
  svg.append(node('line', { x1: mx, x2: mx, y1: 12, y2: base, 'pointer-events': 'none' }));
}

$('form-kasus').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('buat'), box = $('studi');
  button.disabled = true;
  box.hidden = true;
  $('status').textContent = 'Menyusun studi kasus, bisa sampai satu setengah menit...';
  try {
    const d = await api('/api/studi-kasus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ n: $('n').value, p: $('p').value, k: $('k').value, topik: $('topik').value, tingkat: $('tingkat').value }),
    });
    const list = el('ol');
    d.soal.forEach((s) => {
      const li = el('li', s.pertanyaan), more = el('details');
      more.append(el('summary', 'Lihat jawaban'), fmt(s.jawaban));
      li.append(more);
      list.append(li);
    });
    box.replaceChildren(el('h3', d.judul), el('p', d.cerita),
      el('p', `Diketahui: n = ${d.diketahui.n}, p = ${d.diketahui.p}, k = ${d.diketahui.k}. ${d.diketahui.arti}.`),
      list, el('p', d.interpretasi), el('p', `Diskusi: ${d.pertanyaanDiskusi}`));
    box.hidden = false;
    // Animasi memakai istilah dari soal cerita
    Animasi.label(d.diketahui.arti);
    const tonton = el('button', 'Lihat animasi soal ini', { type: 'button' });
    tonton.addEventListener('click', () => {
      $('animasi').scrollIntoView({ block: 'center' });
      $('anim-geser').value = 0;
      $('anim-geser').dispatchEvent(new Event('input'));
      $('anim-putar').click();
    });
    box.append(tonton);
    $('status').textContent = d.catatan || '';
  } catch (err) {
    $('status').textContent = err.message;
  } finally {
    button.disabled = false;
  }
});

let timer;
$('form').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 300); });
$('form').addEventListener('submit', (e) => { e.preventDefault(); update(); });
document.querySelectorAll('.presets button').forEach((button) => button.addEventListener('click', () => {
  for (const key of ['n', 'p', 'k']) $(key).value = button.dataset[key];
  $('mode').value = 'tepat';
  update();
}));
new ResizeObserver(() => { if (rows.length) api(`/api/hitung?${new URLSearchParams(location.search)}`).then((d) => drawChart(d.statistik)).catch(() => {}); }).observe($('chart'));

api('/api/rumus').then((list) => $('rumus').replaceChildren(...list.map((f) => {
  const row = el('div'), dd = el('dd', f.teks);
  if (window.katex) katex.render(f.latex, dd, { throwOnError: false, displayMode: false });
  row.append(el('dt', f.nama), dd);
  return row;
})));

const start = new URLSearchParams(location.search);
for (const key of ['n', 'p', 'k']) if (start.has(key)) $(key).value = start.get(key);
update();

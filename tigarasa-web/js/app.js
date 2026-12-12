// ================================================================
// Tiga Rasa — Web Pelanggan
// Nomor meja dibaca dari link QR, contoh: index.html?meja=04
// Keranjang & pesanan disimpan di localStorage (per meja) untuk sementara.
// ================================================================

// ---------- Nomor meja ----------
const params = new URLSearchParams(location.search);
let MEJA = normalizeTableNumber(params.get('meja'));
const withMeja = (page) => MEJA ? `${page}?meja=${MEJA}&lanjut=1` : page;
const scanHint = 'Pindai QR di meja untuk memesan atau memanggil pelayan.';

// ---------- Notifikasi pesanan (banner atas + bunyi + getar + notifikasi HP) ----------
// Bunyi dibuat langsung di browser (Web Audio), tidak perlu file suara.
let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}
// Browser hanya mengizinkan suara setelah pengguna pernah menyentuh halaman
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, { once: true, passive: true }));

/** Bunyi "ding-dong" diulang 3x (± 4 detik) agar pelanggan pasti mendengar */
function playChime() {
  try {
    unlockAudio();
    if (!audioCtx) return;
    const notes = [];
    for (let r = 0; r < 3; r++) {
      const base = r * 1.35;
      notes.push([1046.5, base], [783.99, base + 0.3], [659.25, base + 0.6]);
    }
    notes.forEach(([freq, at]) => {
      const t = audioCtx.currentTime + at;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 1.05);
    });
  } catch {}
}

/** Minta izin notifikasi HP (dipanggil saat pelanggan menekan "Kirim Pesanan") */
function askNotificationPermission() {
  try {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  } catch {}
}

let swReg = null;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; }).catch(() => {});
}

/** Notifikasi sistem HP (hanya jika diizinkan); berguna saat pelanggan sedang membuka aplikasi lain */
function systemNotify(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, icon: 'img/logo.png', badge: 'img/logo.png', tag: `tigarasa-${MEJA}`, renotify: true, vibrate: [200, 100, 200] };
    if (swReg && swReg.showNotification) swReg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {}
}

let topAlertTimer;
/** Banner yang turun dari atas layar lalu naik lagi */
function showTopAlert(title, subtitle, { sound = false, duration = 5000 } = {}) {
  let el = document.querySelector('.top-alert');
  if (!el) {
    el = document.createElement('div');
    el.className = 'top-alert';
    el.setAttribute('role', 'alert');
    el.innerHTML = '<div class="top-alert-icon">🍽️</div><div class="top-alert-text"><b></b><span></span></div>';
    el.addEventListener('click', () => el.classList.remove('show'));
    document.body.appendChild(el);
  }
  el.querySelector('b').textContent = title;
  el.querySelector('span').textContent = subtitle;
  // paksa animasi ulang
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(topAlertTimer);
  topAlertTimer = setTimeout(() => el.classList.remove('show'), duration);
  if (sound) {
    playChime();
    try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch {}
  }
}

/** Tampilkan notifikasi satu kali saja per pesanan & jenis (walau event datang ganda / tab terbuka lebih dari satu) */
function onceFor(kind, detail) {
  const id = detail && (detail.orderId || detail.orderNumber);
  if (!id) return true;
  const key = `tigarasa_notified_${kind}_${id}`;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, String(Date.now()));
  } catch {}
  return true;
}

// Berlaku di semua halaman (menu, keranjang, status, bantuan)
window.addEventListener('cafe3rasa:order_served', (e) => {
  if (!onceFor('served', e.detail)) return;
  showTopAlert('Pesanan Anda sudah siap! 🎉', `Pesanan Meja ${MEJA} sudah disajikan. Selamat menikmati!`, { sound: true, duration: 6000 });
  systemNotify('Pesanan Anda sudah siap!', `Pesanan Meja ${MEJA} sudah disajikan. Selamat menikmati!`);
});
window.addEventListener('cafe3rasa:order_cancelled', (e) => {
  if (!onceFor('cancelled', e.detail)) return;
  showTopAlert('Pesanan dibatalkan kasir', 'Silakan hubungi kasir bila ada pertanyaan, atau pindai kembali QR di meja untuk memesan lagi.', { sound: true, duration: 7000 });
  systemNotify('Pesanan dibatalkan kasir', 'Silakan hubungi kasir bila ada pertanyaan.');
});
window.addEventListener('cafe3rasa:order_confirmed', () => {
  showTopAlert('Pesanan dikonfirmasi kasir', 'Pesanan Anda sedang disiapkan di dapur.', { duration: 3500 });
});

// ---------- Penyimpanan ----------
let KEY_CART, KEY_ORDERS, KEY_REQ, KEY_SUBMISSION;
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let cart = [];
const saveCart = () => save(KEY_CART, cart);

// ---------- Utilitas ----------
const rupiah = (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
// ID menu dibandingkan sebagai teks (ID dari database bisa berupa angka atau kode)
const findMenu = (id) => MENU.find((m) => String(m.id) === String(id));
const calcTax = (sub) => Math.round(sub * (typeof TAX_RATE === 'number' ? TAX_RATE : 0));
const taxLabel = () => `Pajak PB1 (${Math.round((typeof TAX_RATE === 'number' ? TAX_RATE : 0) * 100)}%)`;
const cartCount = () => cart.reduce((a, c) => a + c.qty, 0);
const cartSubtotal = () => cart.reduce((a, c) => a + (c.price ?? findMenu(c.id)?.price ?? 0) * c.qty, 0);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function addToCart(id) {
  const item = cart.find((c) => String(c.id) === String(id));
  if (item) item.qty += 1; else cart.push({ id, qty: 1, note: '', price: findMenu(id).price, name: findMenu(id).name });
  saveCart();
}
function changeQty(id, delta) {
  const item = cart.find((c) => String(c.id) === String(id));
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter((c) => String(c.id) !== String(id));
  saveCart();
}

let toastTimer;
function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- Ikon (SVG inline) ----------
const ICON = {
  user: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1z"/></svg>',
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  arrowR: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  arrowL: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  bag: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 14H5z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  edit: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#318380" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  cash: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.2"/></svg>',
  menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l2.5-.5L15 12l-3 3-8.5-8.5z"/><path d="M16.5 3.5c2 0 4 2 4 4s-1.5 3.5-3.5 3.5-3-1-3-3 .5-4.5 2.5-4.5z"/><path d="M15 10L4.5 20.5"/><path d="M13.5 15.5l5 5"/></svg>',
  receipt: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h11v15a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-2h4z"/><path d="M7 16v2a3 3 0 0 1-3 3"/><path d="M10.5 8h4.5M10.5 12h4.5"/></svg>',
  cloche: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 16.5a7.5 7.5 0 0 1 15 0z"/><path d="M12 9V7.5"/><path d="M10.5 7.5h3"/><path d="M3 19.5h18"/></svg>',
  pot: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h14v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><path d="M17 13.5h4"/><path d="M7 4c-1 1.5 1 2.5 0 4.5M11 4c-1 1.5 1 2.5 0 4.5"/></svg>'
};

// ---------- Komponen bersama ----------
function renderHeader(subtitle) {
  const el = document.getElementById('header');
  if (!el) return;
  el.innerHTML = `
    <div class="brand">
      <img src="img/logo.png" alt="Logo Tiga Rasa by Maharewa">
      <div><div class="brand-name">Tiga Rasa</div><div class="brand-sub">${subtitle}</div></div>
    </div>
    <div class="header-right">
      ${MEJA ? `<span class="table-badge">Meja ${MEJA}</span>` : ''}
    </div>`;
}

function renderNav(active) {
  const el = document.getElementById('bottom-nav');
  if (!el) return;
  const items = [
    ['index.html', 'Menu', ICON.menu, 'menu'],
    ['status.html', 'Pesanan', ICON.receipt, 'status'],
    ['bantuan.html', 'Bantuan', ICON.cloche, 'bantuan']
  ];
  el.innerHTML = items.map(([href, label, icon, key]) =>
    `<a href="${withMeja(href)}" class="${key === active ? 'active' : ''}" ${key === active ? 'aria-current="page"' : ''}>${icon}${label}</a>`
  ).join('');
}

function renderCartBar(added = false) {
  const el = document.getElementById('cart-bar');
  if (!el) return;
  const n = cartCount();
  const pending = load(KEY_SUBMISSION, null);
  document.body.classList.toggle('has-cart', n > 0);
  el.hidden = n === 0;
  el.innerHTML = n === 0 ? '' : `
    <div class="inner${added ? ' cart-added' : ''}">
      <div class="cart-meta">
        <span class="cart-count">${ICON.bag}${n} porsi</span>
        <strong class="cart-total">${rupiah(cartSubtotal())}</strong>
      </div>
      <a class="cta" href="${withMeja('pesanan.html')}">${pending ? 'Periksa kiriman' : 'Lihat keranjang'} ${ICON.arrowR}</a>
    </div>`;
}

// ================================================================
// Halaman: MENU (index.html)
// ================================================================
function visitPanel(title, description, { help = false, label = 'Jelajahi menu' } = {}) {
  return `<section class="visit-panel ${help ? 'visit-help' : 'visit-receipt'}">
    <span class="visit-mark" aria-hidden="true">${help ? ICON.cloche : ICON.receipt}</span>
    <h1>${esc(title)}</h1><p>${esc(description)}</p>
    ${help ? '<aside>QR sulit dipindai? Minta bantuan staf terdekat.</aside>' : ''}
    <footer><a class="cta teal" href="${withMeja('index.html')}">${label}</a></footer></section>`;
}

function pageMenu() {
  renderHeader('Menu');
  renderNav('menu');
  if (MEJA) document.getElementById('welcome-text').textContent = 'Pilih hidangan untuk meja kamu.';

  // Kategori dari database (urutan sesuai admin); hanya yang punya menu tersedia.
  // Jika server tidak bisa dihubungi, pakai kategori bawaan + kategori dari menu.
  const menuCats = [...new Set(MENU.map((m) => m.category).filter(Boolean))];
  const ALL_CATEGORIES = SERVER_CATEGORIES
    ? ['Semua', ...SERVER_CATEGORIES.filter((c) => menuCats.includes(c)), ...menuCats.filter((c) => !SERVER_CATEGORIES.includes(c))]
    : [...new Set([...DEFAULT_CATEGORIES, ...menuCats])];

  // Filter tag dari admin (CURATED_TAGS tanpa 'Semua')
  const FILTER_TAGS = CURATED_TAGS.filter((t) => t !== 'Semua');

  // State filter
  let activeCategory = 'Semua'; // kategori produk (chips)
  let activeSort     = null;    // 'asc' | 'desc' | null
  let activeTag      = null;    // nama tag e.g. 'Best Seller' | null

  const categoryEl     = document.getElementById('category-chips');
  const listEl         = document.getElementById('menu-list');
  const filterBtn      = document.getElementById('filter-btn');
  const filterLabel    = document.getElementById('filter-label');
  const filterDropdown = document.getElementById('filter-dropdown');
  const filterTagOpts  = document.getElementById('filter-tag-options');
  const filterReset    = document.getElementById('filter-reset');

  function qtyOf(id) { return cart.find((c) => String(c.id) === String(id))?.qty || 0; }

  // ── Render tag filter dari admin ke dalam dropdown ──
  filterTagOpts.innerHTML = FILTER_TAGS.map((t) =>
    `<button class="filter-option" type="button" data-tag="${esc(t)}">${esc(t)}</button>`
  ).join('');

  function getFilterLabel() {
    const parts = [];
    if (activeTag) parts.push(activeTag);
    if (activeSort === 'asc') parts.push('Termurah');
    if (activeSort === 'desc') parts.push('Termahal');
    return parts.length ? parts.join(', ') : 'Filter';
  }

  function updateFilterBtn() {
    const hasFilter = activeSort || activeTag;
    filterLabel.textContent = getFilterLabel();
    filterBtn.classList.toggle('filter-active', !!hasFilter);
    filterDropdown.querySelectorAll('[data-sort]').forEach((b) =>
      b.classList.toggle('selected', b.dataset.sort === activeSort));
    filterDropdown.querySelectorAll('[data-tag]').forEach((b) =>
      b.classList.toggle('selected', b.dataset.tag === activeTag));
  }

  function closeDropdown() {
    filterDropdown.hidden = true;
    filterBtn.setAttribute('aria-expanded', 'false');
  }

  function draw() {
    // ── Render chips kategori ──
    categoryEl.innerHTML = ALL_CATEGORIES.map((c) =>
      `<button type="button" class="chip ${c === activeCategory ? 'active' : ''}" data-cat="${esc(c)}" aria-pressed="${c === activeCategory}">${esc(c)}</button>`
    ).join('');

    updateFilterBtn();

    // ── Filter item menu berdasarkan kategori + tag (semua item termasuk yang sebelumnya featured) ──
    let items = MENU.filter((m) => {
      const matchCat = activeCategory === 'Semua' || m.category === activeCategory;
      const matchTag = !activeTag || (m.curated || []).includes(activeTag);
      return matchCat && matchTag;
    });

    // ── Sort harga ──
    if (activeSort === 'asc')  items = [...items].sort((a, b) => a.price - b.price);
    if (activeSort === 'desc') items = [...items].sort((a, b) => b.price - a.price);

    document.getElementById('menu-count').textContent = `${items.length} Menu`;
    listEl.innerHTML = items.length ? items.map((m) => {
      const q = qtyOf(m.id);
      return `
      <article class="card menu-item">
        <img src="${m.img}" alt="${esc(m.name)}" loading="lazy">
        <div class="info">
          <span class="tag ${m.tagStyle}">${esc(m.tag)}</span>
          <h4>${esc(m.name)}</h4>
          <p class="clamp2">${esc(m.desc)}</p>
          <div class="price-row">
            <div><div class="price">${rupiah(m.price)}</div><span class="in-cart" ${q ? '' : 'hidden'}>${q} di keranjang</span></div>
            ${MEJA ? `<button class="add-btn" type="button" data-add="${m.id}" aria-label="Tambah ${esc(m.name)}">${ICON.plus}</button>` : ''}
          </div>
        </div>
      </article>`;
    }).join('') : '<div class="card empty">Belum ada menu di kategori ini.</div>';

    renderCartBar();
  }

  // ── Toggle dropdown filter ──
  filterBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !filterDropdown.hidden;
    filterDropdown.hidden = isOpen;
    filterBtn.setAttribute('aria-expanded', String(!isOpen));
  });

  // ── Global click handler (tutup dropdown + navigasi chip + keranjang) ──
  document.addEventListener('click', (e) => {
    // Tutup dropdown jika klik di luar filter-wrap
    if (!document.getElementById('filter-wrap')?.contains(e.target)) {
      closeDropdown();
    }

    // Klik chip kategori
    const cat = e.target.closest('[data-cat]');
    if (cat) { activeCategory = cat.dataset.cat; draw(); return; }

    // Klik sort di dropdown
    const sort = e.target.closest('[data-sort]');
    if (sort) {
      activeSort = activeSort === sort.dataset.sort ? null : sort.dataset.sort;
      closeDropdown(); draw(); return;
    }

    // Klik tag filter di dropdown
    const tag = e.target.closest('[data-tag]');
    if (tag) {
      activeTag = activeTag === tag.dataset.tag ? null : tag.dataset.tag;
      closeDropdown(); draw(); return;
    }

    // Tambah ke keranjang
    const add = e.target.closest('[data-add]');
    if (add) {
      if (!MEJA) return toast(scanHint);
      if (load(KEY_SUBMISSION, null)) return toast('Periksa kiriman sebelumnya di keranjang sebelum menambah menu.');
      const m = findMenu(add.dataset.add);
      addToCart(m.id);
      const count = add.closest('.price-row').querySelector('.in-cart');
      count.textContent = `${qtyOf(m.id)} di keranjang`;
      count.hidden = false;
      renderCartBar(true);
      document.getElementById('cart-feedback').textContent = `${m.name} ditambahkan. ${cartCount()} porsi di keranjang.`;
    }
  });

  // ── Reset semua filter ──
  filterReset.addEventListener('click', (e) => {
    e.stopPropagation();
    activeSort = null; activeTag = null;
    closeDropdown(); draw();
  });

  draw();
}

// ================================================================
// Halaman: KONFIRMASI PESANAN (pesanan.html)
// ================================================================
function pagePesanan() {
  const listEl = document.getElementById('order-list');
  const summaryEl = document.getElementById('summary');
  const sendBtn = document.getElementById('send-btn');
  const notice = document.getElementById('cart-changes');
  const sendLabel = document.getElementById('send-label');
  let submission = load(KEY_SUBMISSION, null);
  let sending = false;
  if (submission) cart = submission.items.map(item => ({ ...item }));
  document.getElementById('table-badge').textContent = `MEJA ${MEJA}`;
  document.getElementById('table-badge').hidden = false;
  document.getElementById('back-link').href = withMeja('index.html');
  document.getElementById('more-link').href = withMeja('index.html');
  document.getElementById('lock-table').textContent = `Meja ${MEJA}`;

  function draw() {
    const n = cartCount();
    document.getElementById('menu-chosen').textContent = `${n} porsi`;

    listEl.innerHTML = cart.length ? cart.map((c) => {
      const menu = findMenu(c.id);
      const m = {tag:'Menu', tagStyle:'navy', desc:'', ...menu, id:c.id, price:c.price ?? menu?.price ?? 0, name:c.name ?? menu?.name ?? 'Menu lama'};
      return `
      <article class="card order-card">
        <div class="order-top">
          <div class="left">
            <span class="tag ${m.tagStyle}">${esc(m.tag)}</span>
            <h4>${esc(m.name)}</h4>
            <small class="muted">${esc(m.desc)}</small>
          </div>
          <div class="right"><div class="price">${rupiah(m.price)}</div><small class="muted">per porsi</small></div>
        </div>
        <div class="qty-row">
          <span class="muted" style="font-size:13.5px">Jumlah:</span>
          <div class="qty-controls">
            <div class="stepper">
              <button type="button" data-minus="${m.id}" aria-label="Kurangi ${esc(m.name)}">−</button>
              <span>${c.qty}</span>
              <button type="button" data-plus="${m.id}" aria-label="Tambah ${esc(m.name)}">+</button>
            </div>
            <b>${rupiah(m.price * c.qty)}</b>
          </div>
        </div>
        <label class="note">${ICON.edit}
          <input type="text" maxlength="80" data-note="${m.id}" value="${esc(c.note)}" placeholder="Tambah catatan untuk dapur..." aria-label="Catatan untuk ${esc(m.name)}">
        </label>
      </article>`;
    }).join('') : `
      <div class="card empty"><img src="img/logo.png" alt="">Keranjang masih kosong.<br>Yuk pilih menu dulu.</div>`;

    const sub = cartSubtotal();
    const tax = calcTax(sub);
    const total = sub + tax;
    summaryEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #EEF0F3">
        <b>Ringkasan pembayaran</b>
      </div>
      <div style="padding:10px 0;border-bottom:1px solid #EEF0F3">
        <div class="row"><span>Subtotal (${n} porsi)</span><b>${rupiah(sub)}</b></div>
        ${tax > 0 ? `<div class="row"><span>${taxLabel()}</span><b>${rupiah(tax)}</b></div>` : ''}
        <div class="row"><span>Biaya Layanan Meja</span><b style="color:var(--teal)">GRATIS (Rp 0)</b></div>
      </div>
      <div class="total"><b>Total</b><b>${rupiah(total)}</b></div>
      <small class="muted">${tax > 0 ? 'Sudah termasuk pajak restoran' : 'Harga pas tanpa biaya tambahan'}</small>`;

    updateControls();
    document.getElementById('send-amount').textContent = rupiah(total);
  }

  listEl.addEventListener('click', (e) => {
    if (sending || submission) return;
    const button = e.target.closest('[data-minus], [data-plus]');
    if (!button) return;
    const { minus, plus } = button.dataset;
    const restoreFocus = document.activeElement === button;
    changeQty(minus ?? plus, minus ? -1 : 1);
    draw();
    if (restoreFocus) {
      const replacement = [...listEl.querySelectorAll(minus ? '[data-minus]' : '[data-plus]')]
        .find(el => (el.dataset.minus ?? el.dataset.plus) === (minus ?? plus));
      (replacement || listEl.querySelector('[data-minus]') || document.getElementById('more-link')).focus({ preventScroll: true });
    }
  });
  listEl.addEventListener('input', (e) => {
    if (sending || submission) return;
    const input = e.target.closest('[data-note]');
    if (!input) return;
    const item = cart.find((c) => String(c.id) === String(input.dataset.note));
    if (item) { item.note = input.value; saveCart(); }
  });

  function updateControls() {
    sendBtn.disabled = sending || cart.length === 0;
    listEl.querySelectorAll('button, input').forEach(el => el.disabled = sending || !!submission);
    sendLabel.textContent = sending ? (submission ? 'Memeriksa kiriman…' : 'Memeriksa menu…')
      : submission ? 'Periksa kiriman' : `Kirim pesanan ke Meja ${MEJA}`;
  }

  function showNotice(text, focus = false) {
    notice.textContent = text;
    if (focus) notice.focus();
  }

  const waitingMessage = 'Pesanan mungkin sudah masuk. Sambungkan kembali internet, lalu tekan Periksa kiriman. Pesanan yang sama tidak akan tercatat dua kali.';
  if (submission) showNotice(waitingMessage);
  sendBtn.addEventListener('click', async () => {
    if (!cart.length || sending) return;
    if (!window.Cafe3RasaAPI || !window.Cafe3RasaAPI.apiCreateOrder) {
      toast('Gagal memuat layanan pesanan. Muat ulang halaman.');
      return;
    }

    // Kunci tombol agar pesanan tidak terkirim dua kali
    sending = true;
    updateControls();

    // Siapkan suara & minta izin notifikasi selagi masih ada sentuhan pengguna
    unlockAudio();
    askNotificationPermission();

    const reconcile = async () => {
      const fresh = await window.Cafe3RasaAPI.apiLoadMenu();
      if (!fresh) { showNotice('Menu belum bisa diperiksa. Cek koneksi, lalu coba lagi. Keranjang tetap tersimpan.', true); return false; }
      MENU.splice(0, MENU.length, ...fresh);
      const changes = [];
      cart = cart.filter(c => {
        const m = findMenu(c.id);
        if (!m) { changes.push(`${c.name || 'Menu '+c.id} tidak tersedia dan dikeluarkan dari pesanan.`); return false; }
        if (c.price !== m.price) changes.push(`${m.name}: ${c.price == null ? 'harga saat ini' : rupiah(c.price)+' →'} ${rupiah(m.price)}.`);
        c.price = m.price; c.name = m.name; return true;
      });
      saveCart();
      if (!changes.length) return true;
      showNotice(changes.join(' ') + (cart.length ? ' Periksa total baru, lalu tekan Kirim pesanan jika setuju.' : ' Pilih menu lain untuk melanjutkan.'), true);
      return false;
    };
    if (!submission) {
      if (!await reconcile()) { sending = false; draw(); return; }
      submission = load(KEY_SUBMISSION, null);
      if (!submission) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        const id = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
        submission = { id, items: cart.map(c => ({ ...c })) };
        save(KEY_SUBMISSION, submission);
        if (load(KEY_SUBMISSION, null)?.id !== id) {
          submission = null; sending = false; draw();
          showNotice('Browser tidak bisa menyimpan kiriman. Aktifkan penyimpanan situs sebelum memesan.', true);
          return;
        }
      }
    }
    const items = submission.items;
    const result = await window.Cafe3RasaAPI.apiCreateOrder(MEJA, items, submission.id);

    if (!result || result.uncertain || !result.success) {
      if (!result || result.uncertain) {
        showNotice(waitingMessage, true);
      } else {
        save(KEY_SUBMISSION, null);
        submission = null;
        showNotice(result.message || 'Pesanan belum bisa dikirim.', true);
        if (result.status === 409) await reconcile();
        if (result.status === 410) { location.reload(); return; }
      }
      sending = false;
      draw();
      return;
    }

    const sub = items.reduce((a, c) => a + c.price * c.qty, 0);
    const order = {
      id: `#${result.data.orderNumber}`,
      serverId: result.data.id,
      createdAt: Date.now(),
      items,
      subtotal: sub,
      tax: calcTax(sub)
    };
    const orders = load(KEY_ORDERS, []);
    orders.unshift(order);
    save(KEY_ORDERS, orders);
    cart = []; saveCart();
    save(KEY_SUBMISSION, null);
    location.href = withMeja('status.html') + '&baru=1';
  });

  draw();
}

// ================================================================
// Halaman: STATUS / CATATAN PESANAN (status.html)
// ================================================================
function pageStatus() {
  renderHeader('Pesanan');
  renderNav('status');
  const wrap = document.getElementById('status-wrap');
  const ETA_MIN = 15;
  let timerId = null;

  // Notifikasi "terkirim" hanya sekali; parameter &baru dihapus agar tidak muncul lagi saat refresh
  if (params.get('baru')) {
    toast('Pesanan terkirim ke kasir');
    params.delete('baru');
    history.replaceState(history.state, '', `${location.pathname}?${params.toString()}`);
  }

  // Sidik jari data terakhir: cadangan polling tidak perlu menggambar ulang bila tidak ada perubahan
  let lastSignature = '';
  let lastStage = null;

  const showEmpty = (text) => {
    if (timerId) { clearInterval(timerId); timerId = null; }
    lastSignature = '';
    wrap.innerHTML = `
      <div class="card empty"><img src="img/logo.png" alt="">${esc(text)}</div>
      <a class="cta block teal" style="justify-content:center" href="${withMeja('index.html')}">Lihat Menu</a>`;
  };

  // Tampilan progres dapur (terpisah dari status bayar)
  function progressView(o) {
    switch (o.status) {
      case 'MENUNGGU_KONFIRMASI':
        return { title: 'Menunggu Konfirmasi Kasir', sub: 'Pesanan kamu sudah masuk dan sedang menunggu konfirmasi kasir.', stage: 0, timer: false };
      case 'DIPROSES':
        return { title: 'Pesanan Sedang Dimasak', sub: 'Dapur sedang menyiapkan hidangan kamu.', stage: 1, timer: true };
      case 'DISAJIKAN':
      case 'SELESAI':
        return { title: 'Pesanan Telah Disajikan', sub: 'Selamat menikmati hidangan Cafe 3 Rasa!', stage: 2, timer: false };
      case 'DIBATALKAN':
        return { title: 'Pesanan Dibatalkan', sub: 'Silakan hubungi kasir bila ada pertanyaan.', stage: -1, timer: false };
      default:
        return { title: 'Pesanan Diterima', sub: '', stage: 0, timer: false };
    }
  }

  function render(o) {
    lastSignature = JSON.stringify(o);
    const pv = progressView(o);
    const advanced = lastStage?.id === o.id && lastStage.stage >= 0 && pv.stage > lastStage.stage;
    lastStage = { id: o.id, stage: pv.stage };
    const isPaid = o.paymentBillStatus === 'LUNAS';
    const method = o.paymentMethod === 'TRANSFER' ? 'Transfer' : o.paymentMethod === 'CASH' ? 'Cash' : '';

    wrap.innerHTML = `
      <section class="card live">
        <div class="live-top"><span class="tag navy">Status pesanan</span><small class="muted">#${esc(o.orderNumber)}</small></div>
        <h3 id="live-title">${pv.title}</h3>
        <small class="muted" id="live-sub">${pv.sub}</small>
        ${pv.timer ? `<div class="eta"><span style="display:inline-flex;align-items:center;gap:8px">${ICON.pot}Estimasi Masak: ${ETA_MIN} Menit</span><span class="timer" id="timer">00:00</span></div>` : ''}
        ${pv.stage < 0 ? '' : `<ol class="progress" aria-label="Tahap pesanan" role="list">
          ${['Diterima', 'Dimasak', 'Disajikan'].map((label, i) => {
            const current = i === pv.stage;
            return `<li${current ? ' aria-current="step"' : ''} class="${current ? (advanced ? 'now step-arrived' : 'now') : i < pv.stage ? 'done' : ''}">
              <span class="step-dot" aria-hidden="true">${i < pv.stage || (current && i === 2) ? ICON.check : i + 1}</span>${label}</li>`;
          }).join('')}
        </ol>`}
      </section>

      <section class="card pad">
        <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px solid var(--border)">
          <b style="font-size:16px">Rincian Menu</b><small class="muted">${o.itemCount} Item</small>
        </div>
        ${o.items.map((c) => `<div class="detail-item">
            <div class="line"><span><span class="qty">${c.quantity}x</span> ${esc(c.name)}</span><b>${rupiah(c.subtotal)}</b></div>
            ${c.note ? `<span class="note-chip">Catatan: ${esc(c.note)}</span>` : ''}
          </div>`).join('')}
        <hr class="divider" style="margin:6px 0 8px">
        <div class="summary" style="padding:0">
          <div class="row"><span>Subtotal Pesanan</span><b>${rupiah(o.subtotal)}</b></div>
          ${o.tax > 0 ? `<div class="row"><span>${taxLabel()}</span><b>${rupiah(o.tax)}</b></div>` : ''}
          <div class="row"><span>Layanan Meja</span><b style="color:var(--teal)">GRATIS (Rp 0)</b></div>
        </div>
        <hr class="divider" style="margin:8px 0">
        <div style="display:flex;justify-content:space-between;align-items:center"><b>Total Pembayaran</b><b style="font-size:21px;color:var(--teal)">${rupiah(o.total)}</b></div>
      </section>

      <section class="card pay-info"${isPaid ? ' style="background:#E8F2F1;border-color:var(--teal)"' : ''}>
        <div class="pay-icon"${isPaid ? ' style="background:var(--teal)"' : ''}>${ICON.cash}</div>
        <div>
          <b>Status Bayar: <span class="tag ${isPaid ? 'teal' : 'navy'}" style="font-size:11px${isPaid ? ';background:var(--teal);color:#fff' : ''}">${isPaid ? `LUNAS${method ? ' • ' + method.toUpperCase() : ''}` : 'BELUM BAYAR'}</span></b>
          <p>${isPaid
            ? 'Pembayaran sudah diterima kasir. Terima kasih telah bersantap di Cafe 3 Rasa!'
            : 'Bayar langsung ke pelayan atau kasir. Pilih Minta tagihan di halaman Bantuan bila sudah selesai.'}</p>
        </div>
      </section>

      ${o.status !== 'DIBATALKAN' && !isPaid
        ? `<a class="cta block" style="justify-content:center;background:var(--coral-dark)" href="${withMeja('index.html')}">${ICON.plus} Tambah pesanan</a>`
        : `<a class="cta block teal" style="justify-content:center" href="${withMeja('index.html')}">Lihat Menu</a>`}`;

    if (timerId) { clearInterval(timerId); timerId = null; }
    if (pv.timer) {
      // Timer dihitung sejak kasir mengonfirmasi (mulai dimasak)
      const startMs = Date.parse(o.confirmedAt || o.createdAt) || Date.now();
      const timerEl = document.getElementById('timer');
      const tick = () => {
        const sec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        timerEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')} BERJALAN`;
      };
      tick();
      timerId = setInterval(tick, 1000);
    }
  }

  // Ambil status terbaru dari server (dipakai saat halaman dibuka & saat ada event real-time)
  let loading = false;
  async function load({ quiet = false } = {}) {
    if (loading) return;
    loading = true;
    try {
      if (!window.Cafe3RasaAPI || !window.Cafe3RasaAPI.apiGetActiveOrder) {
        showEmpty('Gagal memuat layanan pesanan. Muat ulang halaman.');
        return;
      }
      const res = await window.Cafe3RasaAPI.apiGetActiveOrder(MEJA);
      if (!res || !res.success) {
        // Polling cadangan tidak boleh menghapus status yang sudah tampil saat jaringan sekadar tersendat
        if (!quiet) showEmpty((res && res.message) || 'Tidak dapat memuat status pesanan.');
        return;
      }
      if (!res.data) {
        // Meja sudah dikosongkan kasir -> riwayat lokal tidak berlaku lagi
        save(KEY_ORDERS, []);
        if (timerId) { clearInterval(timerId); timerId = null; }
        lastSignature = '';
        lastStage = null;
        if (!wrap.querySelector('.visit-panel')) wrap.innerHTML = visitPanel(`Belum ada pesanan di Meja ${MEJA}`, 'Pilih hidangan dari menu. Setelah pesanan dikirim, kamu bisa mengikuti statusnya di sini.', { label: 'Pilih menu' });
        return;
      }
      if (JSON.stringify(res.data) === lastSignature) return;
      render(res.data);
    } finally {
      loading = false;
    }
  }

  wrap.innerHTML = `<div class="card empty">Memuat status pesanan...</div>`;
  load();

  // Cadangan bila notifikasi real-time terputus: periksa status tiap 4 detik
  setInterval(() => { if (!document.hidden) load({ quiet: true }); }, 4000);

  // Notifikasi real-time dari kasir, lalu tampilan disegarkan dari server
  // (banner + bunyi ditangani global; di sini cukup segarkan tampilan)
  window.addEventListener('cafe3rasa:order_confirmed', () => load());
  window.addEventListener('cafe3rasa:order_served', () => load());
  window.addEventListener('cafe3rasa:payment_completed', (e) => {
    if (e.detail && e.detail.paymentBillStatus === 'LUNAS') {
      toast(`Pembayaran lunas (${e.detail.paymentMethod === 'TRANSFER' ? 'Transfer' : 'Cash'}). Terima kasih!`);
    }
    load();
  });
  window.addEventListener('cafe3rasa:order_updated', () => load());
  window.addEventListener('cafe3rasa:table_status_changed', () => load());
  // Saat kembali ke tab ini (HP sempat dikunci), ambil status terbaru
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

// ================================================================
// Halaman: BANTUAN (bantuan.html)
// 1 Tombol Multifungsi + Papan Notepad + Cooldown 3 Menit (180 detik)
// ================================================================
function pageBantuan() {
  renderHeader('Bantuan');
  renderNav('bantuan');
  document.getElementById('meja-title').textContent = `Meja ${MEJA} Terhubung`;

  const COOLDOWN_DURATION_MS = 3 * 60 * 1000; // Jeda 3 menit
  const prefix = `help:${history.state.visit}:`;
  const KEY_COOLDOWN = prefix + 'cooldown', KEY_LAST_REQ = prefix + 'last', KEY_STATUS = prefix + 'status', KEY_REPLY = prefix + 'reply', KEY_REQ_TIME = prefix + 'time';
  const KEY_REQUEST_ID = prefix + 'request-id';

  const noteInput = document.getElementById('req-note');
  const submitBtn = document.getElementById('btn-submit-help');
  const submitIcon = document.getElementById('btn-submit-icon');
  const submitText = document.getElementById('btn-submit-text');
  const helpNotice = document.getElementById('help-notice');
  const charCurrent = document.getElementById('char-current');
  const notepadStatus = document.getElementById('notepad-status');
  const cooldownBanner = document.getElementById('cooldown-banner');
  const lastReqText = document.getElementById('last-req-text');
  const cooldownTimerEl = document.getElementById('cooldown-timer');
  const quickChips = document.querySelectorAll('.quick-chip');

  const feedbackBadge = document.getElementById('feedback-badge');
  const feedbackTime = document.getElementById('feedback-time');
  const feedbackTitle = document.getElementById('feedback-title');
  const cashierReplyStatus = document.getElementById('cashier-reply-status');
  const cashierReplyText = document.getElementById('cashier-reply-text');

  function getRemainingSeconds() {
    if (localStorage.getItem(KEY_STATUS) === 'SELESAI') return 0;
    const expireTime = Number(localStorage.getItem(KEY_COOLDOWN) || 0);
    const diff = expireTime - Date.now();
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  const SVG_CLOCK = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  const SVG_SEND = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
  const SVG_NOTE = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';

  function updateState() {
    const remaining = getRemainingSeconds();
    const status = localStorage.getItem(KEY_STATUS) || 'MENUNGGU';
    const lastText = localStorage.getItem(KEY_LAST_REQ);
    const text = noteInput.value.trim();
    charCurrent.textContent = noteInput.value.length;

    cooldownTimerEl.parentElement.hidden = remaining === 0;
    if (lastText && (remaining > 0 || status === 'SELESAI')) {
      const reply = localStorage.getItem(KEY_REPLY) || 'Permintaan telah masuk di layar dashboard kasir.';
      const timeStr = localStorage.getItem(KEY_REQ_TIME) || 'Baru saja';

      cooldownBanner.hidden = false;
      lastReqText.textContent = lastText;
      cooldownTimerEl.textContent = formatTime(remaining);
      feedbackTime.textContent = timeStr;

      if (status === 'SELESAI') {
        // Kasir menandai permintaan sudah selesai ditangani
        cooldownBanner.classList.add('confirmed');
        feedbackBadge.classList.add('confirmed');
        feedbackBadge.textContent = 'SELESAI DITANGANI';
        feedbackTitle.textContent = 'Permintaan Anda Sudah Ditangani';
        cashierReplyStatus.textContent = 'Selesai';
        cashierReplyText.textContent = 'Permintaan selesai. Kamu bisa mengirim permintaan baru jika perlu.';
      } else if (status === 'DIKONFIRMASI') {
        // Kasir telah mengkonfirmasi & memberi timbal balik!
        cooldownBanner.classList.add('confirmed');
        feedbackBadge.classList.add('confirmed');
        feedbackBadge.textContent = 'DIKONFIRMASI KASIR';
        feedbackTitle.textContent = 'Permintaan dikonfirmasi kasir';
        cashierReplyStatus.textContent = 'Sedang Ditangani';
        cashierReplyText.textContent = reply;

        notepadStatus.textContent = 'Dikonfirmasi';
        notepadStatus.style.borderColor = 'var(--teal)';
        notepadStatus.style.color = 'var(--teal)';

        submitBtn.disabled = true;
        submitBtn.classList.remove('active-ready');
        submitBtn.classList.add('in-cooldown');
        submitIcon.innerHTML = SVG_CLOCK;
        submitText.textContent = `Dikonfirmasi (jeda ${formatTime(remaining)})`;
      } else {
        // Masih menunggu konfirmasi kasir
        cooldownBanner.classList.remove('confirmed');
        feedbackBadge.classList.remove('confirmed');
        feedbackBadge.textContent = 'MENUNGGU KONFIRMASI KASIR';
        feedbackTitle.textContent = 'Permintaan Telah Diteruskan ke Kasir';
        cashierReplyStatus.textContent = 'Dalam Antrean';
        cashierReplyText.textContent = reply;

        notepadStatus.textContent = 'Menunggu Konfirmasi';
        notepadStatus.style.borderColor = 'var(--coral)';
        notepadStatus.style.color = 'var(--coral-dark)';

        submitBtn.disabled = true;
        submitBtn.classList.remove('active-ready');
        submitBtn.classList.add('in-cooldown');
        submitIcon.innerHTML = SVG_CLOCK;
        submitText.textContent = `Menunggu Kasir (Jeda ${formatTime(remaining)})`;
      }

    } else {
      cooldownBanner.hidden = true;
    }
    quickChips.forEach((btn) => btn.disabled = remaining > 0 || requesting);
    noteInput.disabled = remaining > 0 || requesting;
    if (remaining === 0) {

      if (text.length > 0) {
        // Papan pesan terisi -> Tombol aktif!
        notepadStatus.textContent = requesting ? 'Mengirim…' : 'Siap dikirim';
        notepadStatus.style.borderColor = 'var(--teal)';
        notepadStatus.style.color = 'var(--teal)';

        submitBtn.disabled = requesting;
        submitBtn.classList.remove('in-cooldown');
        submitBtn.classList.add('active-ready');
        submitIcon.innerHTML = SVG_SEND;
        submitText.textContent = requesting ? 'Mengirim permintaan…' : 'Kirim permintaan';
      } else {
        // Papan pesan kosong -> Tombol nonaktif
        notepadStatus.textContent = 'Belum ada catatan';
        notepadStatus.style.borderColor = 'var(--border-subtle)';
        notepadStatus.style.color = 'var(--muted)';

        submitBtn.disabled = true;
        submitBtn.classList.remove('active-ready', 'in-cooldown');
        submitIcon.innerHTML = SVG_NOTE;
        submitText.textContent = 'Kirim permintaan';
      }
    }
  }

  // Event listener saat user mengetik di notepad
  noteInput.addEventListener('input', updateState);

  // Quick Chips: Mengisi notepad secara otomatis
  quickChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (getRemainingSeconds() > 0) return;
      const chipText = btn.dataset.text;
      const cur = noteInput.value.trim();
      if (!cur) {
        noteInput.value = chipText;
      } else if (!cur.includes(chipText)) {
        noteInput.value = `${cur}, ${chipText}`;
      }
      noteInput.focus();
      updateState();
    });
  });

  // Klik 1 Tombol Multifungsi
  let requesting = false;
  submitBtn.addEventListener('click', async () => {
    const text = noteInput.value.trim();
    if (!text || getRemainingSeconds() > 0 || requesting) return;

    // Kirim ke server lebih dulu; cooldown hanya berjalan jika permintaan benar-benar tersimpan
    if (!window.Cafe3RasaAPI || !window.Cafe3RasaAPI.apiCreateServiceRequest) {
      helpNotice.textContent = 'Gagal memuat layanan bantuan. Muat ulang halaman.';
      return;
    }
    helpNotice.textContent = '';
    requesting = true;
    updateState();
    const result = await window.Cafe3RasaAPI.apiCreateServiceRequest(MEJA, /minta tagihan/i.test(text) ? 'MINTA_BILL' : 'PANGGIL_PELAYAN', text);
    requesting = false;
    if (!result || !result.success) {
      submitBtn.disabled = false;
      helpNotice.textContent = result?.message || 'Permintaan gagal dikirim. Coba lagi.';
      updateState();
      return;
    }

    const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const expireTime = Date.now() + COOLDOWN_DURATION_MS;

    localStorage.setItem(KEY_COOLDOWN, String(expireTime));
    localStorage.setItem(KEY_LAST_REQ, text);
    localStorage.setItem(KEY_REQUEST_ID, result.data.id);
    localStorage.setItem(KEY_STATUS, 'MENUNGGU');
    localStorage.setItem(KEY_REPLY, 'Permintaan sudah diterima sistem dan menunggu konfirmasi kasir.');
    localStorage.setItem(KEY_REQ_TIME, nowStr);

    // Simpan ke riwayat permintaan meja
    const reqHistory = load(KEY_REQ, []);
    reqHistory.unshift({
      id: `REQ-${Date.now()}`,
      meja: MEJA,
      text: text,
      status: 'MENUNGGU',
      time: nowStr,
      timestamp: Date.now()
    });
    save(KEY_REQ, reqHistory);

    toast('Permintaan bantuan berhasil dikirim ke kasir');
    noteInput.value = '';
    updateState();
    // Konfirmasi kasir datang secara real-time lewat Socket.io (event cafe3rasa:service_confirmed)
  });


  // ── FITUR RATING & ULASAN PELANGGAN CAFE 3 RASA ──
  const KEY_RATING = `tigarasa_rating_${history.state?.visit}`;
  const starBtns = document.querySelectorAll('.star-btn');
  const starScoreText = document.getElementById('star-score-text');
  const aspectChips = document.querySelectorAll('.aspect-chip');
  const ratingComment = document.getElementById('rating-comment');
  const ratingCharCount = document.getElementById('rating-char-count');
  const btnSubmitRating = document.getElementById('btn-submit-rating');
  const ratingFormWrap = document.getElementById('rating-form-wrap');
  const ratingSuccessBox = document.getElementById('rating-success-box');
  const ratingSummaryText = document.getElementById('rating-summary-text');
  const btnEditRating = document.getElementById('btn-edit-rating');

  let currentStars = 0;
  const STAR_LABELS = {
    1: '1/5 — Kurang Memuaskan',
    2: '2/5 — Cukup',
    3: '3/5 — Baik',
    4: '4/5 — Sangat Baik',
    5: '5/5 — Luar Biasa Memuaskan!'
  };

  function updateRatingUI() {
    starBtns.forEach((btn) => {
      const val = Number(btn.dataset.value);
      btn.classList.toggle('active', val <= currentStars);
    });
    if (currentStars > 0) {
      starScoreText.textContent = STAR_LABELS[currentStars] || `${currentStars} Bintang`;
      starScoreText.style.color = '#D97706';
      if (btnSubmitRating) btnSubmitRating.disabled = false;
    } else {
      starScoreText.textContent = 'Pilih Bintang (1 - 5)';
      starScoreText.style.color = 'var(--text)';
      if (btnSubmitRating) btnSubmitRating.disabled = true;
    }
  }

  starBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentStars = Number(btn.dataset.value);
      updateRatingUI();
    });
  });

  aspectChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('selected');
    });
  });

  if (ratingComment && ratingCharCount) {
    ratingComment.addEventListener('input', () => {
      ratingCharCount.textContent = ratingComment.value.length;
    });
  }

  // Rating tersimpan di HP hanya berlaku 6 jam (satu kunjungan);
  // kunjungan berikutnya pelanggan bisa memberi rating baru.
  const RATING_TTL_MS = 6 * 60 * 60 * 1000;
  function getSavedRating() {
    const saved = load(KEY_RATING, null);
    if (!saved || !saved.timestamp || Date.now() - saved.timestamp > RATING_TTL_MS) return null;
    return saved;
  }

  function loadSavedRating() {
    const saved = getSavedRating();
    if (saved && saved.stars) {
      if (ratingFormWrap) ratingFormWrap.hidden = true;
      if (ratingSuccessBox) ratingSuccessBox.hidden = false;
      const aspectsStr = saved.aspects && saved.aspects.length > 0 ? ` • Fokus: ${saved.aspects.join(', ')}` : '';
      const commentStr = saved.comment ? ` "${saved.comment}"` : '';
      if (ratingSummaryText) {
        ratingSummaryText.textContent = `Anda memberikan rating ${saved.stars}/5 bintang${aspectsStr}.${commentStr}`;
      }
    } else {
      if (ratingFormWrap) ratingFormWrap.hidden = false;
      if (ratingSuccessBox) ratingSuccessBox.hidden = true;
    }
  }

  if (btnSubmitRating) {
    btnSubmitRating.addEventListener('click', async () => {
      if (currentStars === 0) return;
      const selectedAspects = Array.from(document.querySelectorAll('.aspect-chip.selected')).map(c => c.dataset.aspect);
      const comment = ratingComment ? ratingComment.value.trim() : '';
      const previous = getSavedRating();

      btnSubmitRating.disabled = true;
      const res = window.Cafe3RasaAPI && window.Cafe3RasaAPI.apiCreateReview
        ? await window.Cafe3RasaAPI.apiCreateReview(MEJA, currentStars, selectedAspects, comment, previous?.reviewId)
        : { success: false, message: 'Server tidak tersedia' };
      btnSubmitRating.disabled = false;

      if (!res.success) {
        toast(res.message || 'Gagal mengirim rating, coba lagi');
        return;
      }
      save(KEY_RATING, {
        meja: MEJA,
        stars: currentStars,
        aspects: selectedAspects,
        comment: comment,
        reviewId: res.data?.id || previous?.reviewId || null,
        // waktu kunjungan dihitung dari rating pertama
        timestamp: previous?.timestamp || Date.now()
      });
      toast(previous ? 'Rating Anda berhasil diperbarui' : 'Terima kasih! Rating & ulasan Anda berhasil dikirim.');
      loadSavedRating();
    });
  }

  if (btnEditRating) {
    btnEditRating.addEventListener('click', () => {
      const saved = getSavedRating();
      if (saved) {
        currentStars = saved.stars;
        updateRatingUI();
        aspectChips.forEach((chip) => chip.classList.toggle('selected', (saved.aspects || []).includes(chip.dataset.aspect)));
        if (ratingComment) {
          ratingComment.value = saved.comment || '';
          if (ratingCharCount) ratingCharCount.textContent = ratingComment.value.length;
        }
      }
      if (ratingFormWrap) ratingFormWrap.hidden = false;
      if (ratingSuccessBox) ratingSuccessBox.hidden = true;
    });
  }

  loadSavedRating();

  // Dengarkan balasan konfirmasi bantuan kasir secara real-time dari Socket.io
  function matchesLastRequest(detail) {
    const id = localStorage.getItem(KEY_REQUEST_ID);
    return !!detail?.id && (id ? detail.id === id : !!detail.message && detail.message === localStorage.getItem(KEY_LAST_REQ));
  }
  function applyRequestStatus(detail) {
    if (!matchesLastRequest(detail) || localStorage.getItem(KEY_STATUS) === 'SELESAI') return;
    if (detail.status === 'SELESAI') {
      localStorage.setItem(KEY_STATUS, 'SELESAI');
      localStorage.removeItem(KEY_COOLDOWN);
      toast('Permintaan bantuan Anda sudah selesai ditangani');
    } else if (detail.status === 'DIKONFIRMASI') {
      const reply = detail.responseMessage || 'Kasir telah mengonfirmasi permintaan.';
      if (localStorage.getItem(KEY_STATUS) === 'DIKONFIRMASI' && localStorage.getItem(KEY_REPLY) === reply) return;
      localStorage.setItem(KEY_STATUS, 'DIKONFIRMASI');
      localStorage.setItem(KEY_REPLY, reply);
      toast(reply);
    } else return;
    updateState();
  }

  window.addEventListener('cafe3rasa:service_confirmed', (e) => applyRequestStatus({ ...e.detail, status: 'DIKONFIRMASI' }));
  window.addEventListener('cafe3rasa:service_completed', (e) => applyRequestStatus({ ...e.detail, status: 'SELESAI' }));

  let checkingRequest = false;
  async function syncRequestStatus() {
    const id = localStorage.getItem(KEY_REQUEST_ID);
    if (!id || checkingRequest || document.hidden || localStorage.getItem(KEY_STATUS) === 'SELESAI') return;
    checkingRequest = true;
    try {
      const status = await window.Cafe3RasaAPI.apiGetServiceRequestStatus(id);
      if (status) applyRequestStatus(status);
    } finally {
      checkingRequest = false;
    }
  }
  void syncRequestStatus();
  setInterval(syncRequestStatus, 4000);
  document.addEventListener('visibilitychange', syncRequestStatus);

  // Jalankan awal dan update timer setiap detik
  updateState();
  setInterval(updateState, 1000);
}

// Inisialisasi koneksi Socket.io ke room meja saat ini

// ---------- Jalankan sesuai halaman ----------
const PAGES = { menu: pageMenu, pesanan: pagePesanan, status: pageStatus, bantuan: pageBantuan };

let SERVER_CATEGORIES = null; // diisi saat boot dari database

// Tunggu pilihan pelanggan tanpa memuat ulang halaman (termasuk saat masih offline).
async function waitForVisitRetry() {
  const main = document.querySelector('main');
  const fallback = document.createElement('main');
  fallback.className = main.className;
  fallback.innerHTML = `<section class="visit-panel visit-receipt">
    <h1>Meja belum bisa diperiksa</h1>
    <p role="status">Periksa koneksi internet, lalu coba lagi untuk Meja ${esc(MEJA)}. Tidak perlu memindai ulang QR.</p>
    <footer><button type="button" class="cta teal">Coba lagi</button> <a href="index.html">Lihat menu saja</a></footer>
  </section>`;
  main.replaceWith(fallback);
  const actions = document.querySelector('.sticky-action');
  if (actions) actions.style.display = 'none';
  const btn = fallback.querySelector('button');
  btn.focus();
  await new Promise(resolve => btn.addEventListener('click', resolve, { once: true }));
  btn.disabled = true;
  btn.textContent = 'Memeriksa…';
  return () => { fallback.replaceWith(main); if (actions) actions.style.removeProperty('display'); };
}

(async function boot() {
  const page = document.body.dataset.page;
  let hint = 'Pindai QR di meja untuk memesan.', visitError = false;
  if (MEJA) {
    const key = `visit:${MEJA}`;
    const token = history.state?.visit || (params.has('lanjut') && sessionStorage.getItem(key));
    try {
      if (params.has('lanjut') && !token) throw Object.assign(Error(scanHint), {status:410});
      const sync = async () => {
        const response = await fetch(`${API_BASE_URL}/tables/${MEJA}/visit`, { cache: 'no-store', headers: { 'X-Table-Visit': history.state?.visit || token || '' }, signal: AbortSignal.timeout(6000) });
        if (!response.ok) throw Object.assign(Error(response.status === 410 ? 'Kunjungan ini sudah selesai. Pindai kembali QR di meja.' : 'Meja tidak ditemukan. Periksa QR di meja atau minta bantuan staf.'), {status:response.status});
        const data = await response.json();
        if (typeof data?.token !== 'string' || !data.token) throw Error('Respons meja tidak lengkap');
        return data;
      };
      let visit, restore;
      let unavailableAttempts = 0;
      try {
        while (!visit) {
          try { visit = await sync(); }
          catch (err) {
            // Beri server yang baru mulai kesempatan menyelesaikan koneksi
            // sebelum menampilkan meja sebagai tidak ditemukan.
            if (err.status === 404 && unavailableAttempts < 2) {
              unavailableAttempts += 1;
              await new Promise((resolve) => setTimeout(resolve, 500));
              continue;
            }
            if (err.status === 410) throw err;
            restore?.();
            restore = await waitForVisitRetry();
          }
        }
      } finally { restore?.(); }
      sessionStorage.setItem(key, visit.token);
      history.replaceState({visit:visit.token}, '');
      KEY_CART = `cart:${visit.token}`; KEY_ORDERS = `orders:${visit.token}`; KEY_REQ = `requests:${visit.token}`;
      KEY_SUBMISSION = `submission:${visit.token}`;
      cart = load(KEY_CART, []);
      const bill = document.querySelector('[data-text="Minta tagihan"]');
      if (bill) bill.hidden = !visit.canBill;
      const refresh = async () => {
        if (document.hidden) return;
        try { const v = await sync(); if (bill) bill.hidden = !v.canBill; }
        catch(e) { if ([410,404].includes(e.status)) location.reload(); else if (bill) bill.hidden = true; }
      };
      setInterval(refresh, 5000);
      document.addEventListener('visibilitychange', refresh);
      window.Cafe3RasaAPI.initTableSocket(MEJA);
    } catch(e) { MEJA = null; visitError = true; hint = e.status ? e.message : `Meja belum terverifikasi. ${scanHint}`; }
  }
  if (!MEJA && page !== 'menu') {
    if (page === 'pesanan') document.querySelector('.sticky-action').remove();
    const help = page === 'bantuan';
    renderHeader(help ? 'Bantuan' : 'Pesanan'); renderNav(page);
    document.querySelector('main').innerHTML = visitPanel(help ? 'Butuh bantuan di meja?' : 'Pesanan meja kamu', visitError ? hint : help ? 'Buka kamera HP dan pindai QR di meja untuk memanggil pelayan.' : 'Pindai QR di meja, lalu pilih menu. Setelah dikirim, pesananmu bisa dipantau di sini.', { help });
    return;
  }
  // Ambil menu terbaru dari database (harga, stok, menu baru dari admin).
  // Jika server tidak bisa dihubungi, web tetap jalan dengan data bawaan data.js.
  if (window.Cafe3RasaAPI && window.Cafe3RasaAPI.apiLoadMenu) {
    const serverMenu = await window.Cafe3RasaAPI.apiLoadMenu();
    if (serverMenu) MENU.splice(0, MENU.length, ...serverMenu);
  }
  if (window.Cafe3RasaAPI && window.Cafe3RasaAPI.apiLoadCategories) {
    SERVER_CATEGORIES = await window.Cafe3RasaAPI.apiLoadCategories();
  }


  PAGES[document.body.dataset.page]?.();
  if (!MEJA) document.getElementById('welcome-text').textContent = hint;

  // Menu diubah admin/kasir saat halaman menu terbuka -> muat ulang agar data selalu terbaru
  window.addEventListener('cafe3rasa:menu_changed', () => {
    if (document.body.dataset.page === 'menu') location.reload();
  });
})();

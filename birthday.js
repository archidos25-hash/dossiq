/* =====================================================
   DOSSIQ V2 — BIRTHDAY.JS
   - Deteksi Ulang Tahun Otomatis (format MM-DD / YYYY-MM-DD)
   - Kartu Pengumuman Ulang Tahun + Tombol WA & IG Story
   - Generator Kartu Ucapan 9:16 (1080x1920) Siap Share IG Story
   - Notifikasi In-App Harian & Pemicu Push Ulang Tahun
   ===================================================== */

let activeBirthdayPerson = null;
let activeBirthdayTheme = 'sunset';
let activeBirthdayCustomMsg = '';
let activeBirthdayRenderSeq = 0;

const BIRTHDAY_THEMES = [
  {
    id: 'sunset',
    label: 'Sunset',
    stops: ['#FF3B30', '#FF6B4A', '#FF9500'],
    accent: '#FFE5B4',
    cardBg: 'rgba(255,255,255,0.16)',
    textColor: '#FFFFFF',
    subColor: 'rgba(255,255,255,0.88)',
    swatch: 'linear-gradient(135deg,#FF3B30,#FF9500)'
  },
  {
    id: 'midnight',
    label: 'Midnight',
    stops: ['#0A0C16', '#1B1E38', '#331B52'],
    accent: '#FFD166',
    cardBg: 'rgba(255,255,255,0.10)',
    textColor: '#F5F5F7',
    subColor: 'rgba(245,245,247,0.82)',
    swatch: 'linear-gradient(135deg,#0A0C16,#331B52)'
  },
  {
    id: 'ocean',
    label: 'Ocean',
    stops: ['#0055D4', '#007AFF', '#5856D6'],
    accent: '#C7E2FF',
    cardBg: 'rgba(255,255,255,0.15)',
    textColor: '#FFFFFF',
    subColor: 'rgba(255,255,255,0.88)',
    swatch: 'linear-gradient(135deg,#007AFF,#5856D6)'
  },
  {
    id: 'rose',
    label: 'Rose',
    stops: ['#D93870', '#FF5E9C', '#FFA07A'],
    accent: '#FFF0F5',
    cardBg: 'rgba(255,255,255,0.16)',
    textColor: '#FFFFFF',
    subColor: 'rgba(255,255,255,0.90)',
    swatch: 'linear-gradient(135deg,#D93870,#FFA07A)'
  }
];

// =====================================================
// 1. HELPER DETEKSI TANGGAL ULANG TAHUN
// =====================================================
function normalizeBirthMMDD(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Mendukung "YYYY-MM-DD", "MM-DD", "M-D", "MM/DD"
  const parts = s.replace(/\//g, '-').split('-').map(p => p.trim()).filter(Boolean);
  if (parts.length === 3) {
    const mm = parts[1].padStart(2, '0');
    const dd = parts[2].padStart(2, '0');
    return `${mm}-${dd}`;
  }
  if (parts.length === 2) {
    const mm = parts[0].padStart(2, '0');
    const dd = parts[1].padStart(2, '0');
    return `${mm}-${dd}`;
  }
  return '';
}

function getBirthdayPeopleToday() {
  const today = typeof getTodayMMDD === 'function' ? getTodayMMDD() : '';
  if (!today || !Array.isArray(dataMahasiswa)) return [];
  return dataMahasiswa.filter(m => normalizeBirthMMDD(m.tanggal_lahir) === today);
}

function isStudentBirthdayToday(mhs) {
  if (!mhs) return false;
  const today = typeof getTodayMMDD === 'function' ? getTodayMMDD() : '';
  return Boolean(today && normalizeBirthMMDD(mhs.tanggal_lahir) === today);
}

function getBirthdayDefaultWish(name) {
  const first = String(name || 'Teman').trim().split(/\s+/)[0];
  if (typeof currentLang !== 'undefined' && currentLang === 'en') {
    return `Wishing you good health, endless happiness, and success in every step ahead, ${first}!`;
  }
  return `Semoga panjang umur, sehat selalu, makin sukses kuliahnya, dan semua impiannya tercapai, ${first}!`;
}

// =====================================================
// 2. RENDER BANNER ULANG TAHUN DI PENGUMUMAN
// =====================================================
function renderBirthdayBanner() {
  const bdayBox = document.getElementById('birthday-container');
  if (!bdayBox) return;

  const birthdayPeople = getBirthdayPeopleToday();
  if (birthdayPeople.length === 0) {
    bdayBox.classList.add('hidden');
    bdayBox.innerHTML = '';
    return;
  }

  bdayBox.classList.remove('hidden');
  bdayBox.innerHTML = birthdayPeople.map(p => {
    const displayName = (typeof getDisplayNameFor === 'function')
      ? getDisplayNameFor(p)
      : (p.nama_panggilan || p.nama || 'Mahasiswa');
    const fullName = String(p.nama || '').trim();
    const showSubFull = displayName.toLowerCase() !== fullName.toLowerCase() && fullName;
    const isMe = Boolean(typeof currentMahasiswa !== 'undefined' && currentMahasiswa && String(currentMahasiswa.id) === String(p.id));
    const dateLabel = typeof formatBirthdayReadable === 'function'
      ? formatBirthdayReadable(normalizeBirthMMDD(p.tanggal_lahir))
      : '';
    const waBase = typeof formatWaLink === 'function' ? formatWaLink(p.no_wa) : null;
    const waText = encodeURIComponent(
      typeof currentLang !== 'undefined' && currentLang === 'en'
        ? `Happy Birthday ${displayName}! Wishing you all the best!`
        : `Selamat ulang tahun ${displayName}! Semoga panjang umur, sehat selalu, dan sukses terus ya!`
    );
    const waUrl = waBase ? `${waBase}?text=${waText}` : null;

    const initials = (typeof getInitialsText === 'function')
      ? getInitialsText(displayName)
      : displayName.slice(0, 2).toUpperCase();

    const avatarHtml = p.foto_url
      ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(displayName)}" class="w-14 h-14 rounded-full object-cover border-2 border-white/80 shadow-md shrink-0" />`
      : `<div class="w-14 h-14 rounded-full bg-white/25 border-2 border-white/60 text-white font-bold text-[18px] flex items-center justify-center shrink-0">${escapeHtml(initials)}</div>`;

    return `
      <div class="relative overflow-hidden rounded-[22px] p-4 sm:p-5 bg-gradient-to-br from-[#FF3B30] via-[#FF6B4A] to-[#FF9500] text-white shadow-md space-y-3.5">
        <div class="flex items-center gap-3.5">
          <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal(${Number(p.id)})"
            class="shrink-0 active:scale-95 transition">
            ${avatarHtml}
          </button>
          <div class="min-w-0 flex-1">
            <div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold tracking-wide mb-1">
              <span>🎉</span>
              <span>${typeof currentLang !== 'undefined' && currentLang === 'en' ? 'Birthday Today' : 'Ulang Tahun Hari Ini'}${dateLabel ? ` · ${escapeHtml(dateLabel)}` : ''}</span>
            </div>
            <div class="text-[17.5px] font-bold leading-snug break-words">
              ${typeof currentLang !== 'undefined' && currentLang === 'en' ? 'Happy Birthday' : 'Selamat Ulang Tahun'}, ${escapeHtml(displayName)}!
            </div>
            ${showSubFull ? `<div class="text-[12px] text-white/85 truncate mt-0.5">${escapeHtml(fullName)}</div>` : ''}
          </div>
        </div>

        <div class="flex items-center flex-wrap gap-2">
          <button type="button" onclick="openBirthdayStoryModal(${Number(p.id)})"
            class="px-3.5 py-2 rounded-full bg-white text-[#D63626] hover:bg-white/95 active:scale-95 text-[12.5px] font-semibold flex items-center gap-1.5 shadow-sm transition">
            <i class="ph-fill ph-instagram-logo text-[16px]"></i>
            <span>${typeof currentLang !== 'undefined' && currentLang === 'en' ? 'IG Story Card' : 'Kartu IG Story'}</span>
          </button>

          ${(!isMe && waUrl) ? `
            <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener"
              class="px-3.5 py-2 rounded-full bg-white/20 hover:bg-white/30 active:scale-95 text-white text-[12.5px] font-semibold flex items-center gap-1.5 backdrop-blur-sm transition">
              <i class="ph-fill ph-whatsapp-logo text-[15px]"></i>
              <span>${typeof currentLang !== 'undefined' && currentLang === 'en' ? 'Send Wish' : 'Ucapkan'}</span>
            </a>
          ` : ''}

          ${(typeof isAdmin !== 'undefined' && isAdmin) ? `
            <button type="button" onclick="sendBirthdayPushNow(${Number(p.id)}, this)"
              class="px-3 py-2 rounded-full bg-black/20 hover:bg-black/30 active:scale-95 text-white text-[12px] font-semibold flex items-center gap-1.5 transition disabled:opacity-50">
              <i class="ph-bold ph-bell-ringing text-[14px]"></i>
              <span>${typeof currentLang !== 'undefined' && currentLang === 'en' ? 'Notify All' : 'Kirim Notif'}</span>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  checkAndTriggerBirthdayInAppNotif(birthdayPeople);
}

// =====================================================
// 3. NOTIFIKASI ULANG TAHUN IN-APP & PUSH ADMIN
// =====================================================
function checkAndTriggerBirthdayInAppNotif(birthdayPeople) {
  if (!Array.isArray(birthdayPeople) || birthdayPeople.length === 0) return;
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const storageKey = `dossiq_bday_notified_${dayKey}`;

  let seenIds = [];
  try {
    seenIds = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(seenIds)) seenIds = [];
  } catch (_) {
    seenIds = [];
  }

  const unseen = birthdayPeople.filter(p => !seenIds.includes(String(p.id)));
  if (unseen.length === 0) return;

  const updatedSeen = [...new Set([...seenIds, ...unseen.map(p => String(p.id))])];
  try { localStorage.setItem(storageKey, JSON.stringify(updatedSeen)); } catch (_) {}

  const names = unseen.map(p => (typeof getDisplayNameFor === 'function' ? getDisplayNameFor(p) : p.nama)).join(', ');
  const firstPerson = unseen[0];

  if (typeof playDossiqNotifSound === 'function') {
    playDossiqNotifSound('info');
  }
  if (typeof showInAppNotifBanner === 'function') {
    showInAppNotifBanner({
      title: typeof currentLang !== 'undefined' && currentLang === 'en'
        ? '🎉 Birthday Today!'
        : '🎉 Ada yang Ulang Tahun Hari Ini!',
      body: typeof currentLang !== 'undefined' && currentLang === 'en'
        ? `Happy Birthday ${names}! Tap to open the IG Story card.`
        : `Selamat ulang tahun ${names}! Ketuk untuk lihat kartu IG Story.`,
      icon: 'ph-cake',
      onClick: () => {
        if (typeof navigate === 'function') navigate('pengumuman');
        if (firstPerson?.id) setTimeout(() => openBirthdayStoryModal(firstPerson.id), 180);
      }
    });
  }
}

async function sendBirthdayPushNow(mahasiswaId, btnEl = null) {
  if (typeof sendPushViaEdge !== 'function') return;
  const person = dataMahasiswa.find(m => String(m.id) === String(mahasiswaId));
  if (!person) return;

  const displayName = (typeof getDisplayNameFor === 'function') ? getDisplayNameFor(person) : person.nama;
  if (btnEl) btnEl.disabled = true;
  try {
    const res = await sendPushViaEdge('broadcast_admin', {
      title: '🎉 Selamat Ulang Tahun!',
      body: `Hari ini ${displayName} berulang tahun! Yuk ucapkan & bagikan kartu IG Story di Dossiq.`,
      url: './?notif_sec=pengumuman',
      tag: `dossiq-bday-${person.id}`
    });
    showToast(
      res?.sent > 0
        ? `Notifikasi ulang tahun terkirim ke ${res.sent} perangkat`
        : 'Notifikasi dikirim (0 perangkat aktif)'
    );
  } catch (err) {
    showToast('Gagal kirim notif: ' + (err?.message || ''), true);
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

// =====================================================
// 4. MODAL GENERATOR KARTU IG STORY (9:16 — 1080x1920)
// =====================================================
function ensureBirthdayStoryModalDom() {
  if (document.getElementById('birthday-story-overlay')) return;

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div id="birthday-story-overlay" onclick="if (event.target === this) closeBirthdayStoryModal()"
      class="sheet-overlay fixed inset-0 z-[92] hidden bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md max-h-[94dvh] rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <div class="min-w-0">
            <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk truncate">Kartu IG Story</h3>
            <div class="text-[11px] text-apple-muted dark:text-apple-darkMuted">Format 9:16 (1080 × 1920 HD)</div>
          </div>
          <button type="button" onclick="closeBirthdayStoryModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>

        <div class="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <!-- Preview Kartu 9:16 -->
          <div class="flex justify-center">
            <div class="relative w-[210px] sm:w-[230px] aspect-[9/16] rounded-[22px] overflow-hidden shadow-xl border border-black/[0.10] dark:border-white/[0.14] bg-black/10">
              <canvas id="bday-story-canvas" width="1080" height="1920" class="w-full h-full block"></canvas>
            </div>
          </div>

          <!-- Pilihan Tema Warna -->
          <div class="space-y-1.5">
            <label class="block text-[11.5px] font-semibold uppercase tracking-wider text-apple-muted dark:text-apple-darkMuted">Tema Kartu</label>
            <div id="bday-theme-picker" class="grid grid-cols-4 gap-2"></div>
          </div>

          <!-- Ucapan yang Bisa Diedit -->
          <div class="space-y-1">
            <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">Ucapan</label>
            <textarea id="bday-wish-input" rows="2" maxlength="160"
              oninput="handleBirthdayWishInput(this.value)"
              class="apple-input w-full px-3.5 py-2 rounded-[12px] text-[13.5px] resize-none leading-snug"></textarea>
          </div>

          <!-- Tombol Bagikan & Simpan -->
          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <button id="bday-download-btn" type="button" onclick="downloadBirthdayStoryCard()"
              class="py-3 px-3 rounded-[14px] bg-[#EFEFF4] dark:bg-apple-darkSurface hover:bg-[#E5E5EA] dark:hover:bg-apple-darkHover text-apple-ink dark:text-apple-darkInk text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition">
              <i class="ph-bold ph-download-simple text-[16px]"></i>
              <span>Simpan PNG</span>
            </button>
            <button id="bday-share-btn" type="button" onclick="shareBirthdayStoryCard()"
              class="py-3 px-3 rounded-[14px] bg-gradient-to-r from-[#FF3B30] via-[#E1306C] to-[#833AB4] hover:opacity-95 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 shadow-sm transition">
              <i class="ph-fill ph-instagram-logo text-[17px]"></i>
              <span>Bagikan Story</span>
            </button>
          </div>
          <p class="text-[11px] text-center text-apple-muted dark:text-apple-darkMuted leading-relaxed">
            Di HP, ketuk <strong>Bagikan Story</strong> lalu pilih <strong>Instagram</strong>, atau <strong>Simpan PNG</strong> untuk langsung unggah ke IG Story.
          </p>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
}

function renderBirthdayThemeButtons() {
  const box = document.getElementById('bday-theme-picker');
  if (!box) return;
  box.innerHTML = BIRTHDAY_THEMES.map(th => {
    const active = th.id === activeBirthdayTheme;
    return `
      <button type="button" onclick="selectBirthdayTheme('${th.id}')"
        class="p-1.5 rounded-[12px] border text-center transition ${
          active
            ? 'border-apple-blue dark:border-apple-darkBlue bg-apple-blue/10 dark:bg-apple-darkBlue/20'
            : 'border-black/[0.08] dark:border-white/[0.10] bg-apple-bg dark:bg-apple-darkSurface'
        }">
        <span class="block w-full h-6 rounded-[8px] mb-1" style="background:${th.swatch}"></span>
        <span class="block text-[11px] font-semibold text-apple-ink dark:text-apple-darkInk">${th.label}</span>
      </button>
    `;
  }).join('');
}

function openBirthdayStoryModal(target) {
  ensureBirthdayStoryModalDom();
  const person = (typeof target === 'object' && target)
    ? target
    : dataMahasiswa.find(m => String(m.id) === String(target));
  if (!person) return;

  activeBirthdayPerson = person;
  const displayName = (typeof getDisplayNameFor === 'function')
    ? getDisplayNameFor(person)
    : (person.nama_panggilan || person.nama || 'Teman');

  activeBirthdayCustomMsg = getBirthdayDefaultWish(displayName);
  const wishInput = document.getElementById('bday-wish-input');
  if (wishInput) wishInput.value = activeBirthdayCustomMsg;

  renderBirthdayThemeButtons();
  document.getElementById('birthday-story-overlay')?.classList.remove('hidden');
  drawBirthdayStoryCanvas();
}

function closeBirthdayStoryModal() {
  document.getElementById('birthday-story-overlay')?.classList.add('hidden');
  activeBirthdayPerson = null;
}

function selectBirthdayTheme(themeId) {
  activeBirthdayTheme = themeId;
  renderBirthdayThemeButtons();
  drawBirthdayStoryCanvas();
}

function handleBirthdayWishInput(val) {
  activeBirthdayCustomMsg = String(val || '');
  drawBirthdayStoryCanvas();
}

// =====================================================
// 5. ENGINE RENDER CANVAS 1080×1920 (CORS-SAFE)
// =====================================================
function loadCorsSafeImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return resolve(null);
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const img2 = new Image();
        img2.onload = () => {
          URL.revokeObjectURL(objUrl);
          resolve(img2);
        };
        img2.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(null);
        };
        img2.src = objUrl;
      } catch (_) {
        resolve(null);
      }
    };
    img.src = url;
  });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth, maxLines = 5) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        current = rest;
        break;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

async function drawBirthdayStoryCanvas() {
  const canvas = document.getElementById('bday-story-canvas');
  if (!canvas || !activeBirthdayPerson) return;

  const seq = ++activeBirthdayRenderSeq;
  const ctx = canvas.getContext('2d');
  const W = 1080;
  const H = 1920;

  const theme = BIRTHDAY_THEMES.find(t => t.id === activeBirthdayTheme) || BIRTHDAY_THEMES[0];
  const person = activeBirthdayPerson;
  const displayName = (typeof getDisplayNameFor === 'function')
    ? getDisplayNameFor(person)
    : (person.nama_panggilan || person.nama || 'Mahasiswa');
  const fullName = String(person.nama || '').trim();
  const hasSeparateFull = displayName.toLowerCase() !== fullName.toLowerCase() && fullName;
  const mmdd = normalizeBirthMMDD(person.tanggal_lahir);
  const dateText = mmdd && typeof formatBirthdayReadable === 'function'
    ? formatBirthdayReadable(mmdd)
    : '';

  // Muat foto profil + ikon Dossiq (jika ada) secara aman
  const [avatarImg, logoImg] = await Promise.all([
    loadCorsSafeImage(person.foto_url || ''),
    loadCorsSafeImage('icon.png')
  ]);
  if (seq !== activeBirthdayRenderSeq) return;

  // 1. Background Gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.stops[0]);
  grad.addColorStop(0.5, theme.stops[1]);
  grad.addColorStop(1, theme.stops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Dekorasi bokeh lembut & konfeti
  const bokehs = [
    { x: 180, y: 260, r: 240, a: 0.10 },
    { x: 920, y: 420, r: 290, a: 0.09 },
    { x: 150, y: 1520, r: 300, a: 0.08 },
    { x: 940, y: 1680, r: 220, a: 0.11 }
  ];
  bokehs.forEach(b => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${b.a})`;
    ctx.fill();
  });

  // Konfeti warna-warni minimalis di bagian atas & bawah
  const confettiColors = ['#FFFFFF', '#FFE066', '#A0E7E5', '#FFAEBC', '#B4F8C8'];
  const dots = [
    [140, 170, 14], [300, 130, 10], [820, 180, 12], [930, 260, 16],
    [220, 420, 11], [860, 520, 9], [160, 1380, 13], [910, 1340, 12],
    [280, 1660, 10], [800, 1620, 14]
  ];
  dots.forEach(([dx, dy, dr], idx) => {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fillStyle = confettiColors[idx % confettiColors.length];
    ctx.globalAlpha = 0.45;
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // 3. Badge Atas: HAPPY BIRTHDAY
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawRoundedRectPath(ctx, W / 2 - 245, 225, 490, 74, 37);
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fill();
  ctx.font = '700 30px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('🎉  HAPPY BIRTHDAY  🎉', W / 2, 263);

  // 4. Kartu Kaca Tengah
  const cardX = 84;
  const cardY = 360;
  const cardW = W - 168;
  const cardH = 1210;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 64);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.stroke();

  // 5. Foto Profil / Inisial di dalam Lingkaran Bercahaya
  const cx = W / 2;
  const cy = 620;
  const radius = 175;

  // Ring luar
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    const side = Math.min(avatarImg.width, avatarImg.height);
    const sx = (avatarImg.width - side) / 2;
    const sy = (avatarImg.height - side) / 2;
    ctx.drawImage(avatarImg, sx, sy, side, side, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    const initials = typeof getInitialsText === 'function' ? getInitialsText(displayName) : displayName.slice(0, 2).toUpperCase();
    ctx.font = '700 116px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(initials, cx, cy + 6);
  }
  ctx.restore();

  // 6. Nama & Tanggal Ulang Tahun
  ctx.fillStyle = theme.textColor;
  ctx.font = '700 66px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const nameLines = wrapCanvasText(ctx, displayName, cardW - 110, 2);
  let cursorY = 890;
  nameLines.forEach((line) => {
    ctx.fillText(line, cx, cursorY);
    cursorY += 78;
  });

  if (hasSeparateFull) {
    ctx.font = '500 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = theme.subColor;
    ctx.fillText(fullName.slice(0, 42), cx, cursorY + 4);
    cursorY += 54;
  }

  if (dateText) {
    const pillW = 280;
    const pillH = 56;
    drawRoundedRectPath(ctx, cx - pillW / 2, cursorY + 12, pillW, pillH, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = theme.accent;
    ctx.fillText(`🎂  ${dateText}`, cx, cursorY + 41);
    cursorY += 108;
  } else {
    cursorY += 36;
  }

  // Garis pemisah tipis
  ctx.beginPath();
  ctx.moveTo(cx - 120, cursorY);
  ctx.lineTo(cx + 120, cursorY);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();
  cursorY += 66;

  // 7. Ucapan Personal
  ctx.font = '500 38px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillStyle = theme.subColor;
  const wishLines = wrapCanvasText(ctx, activeBirthdayCustomMsg || getBirthdayDefaultWish(displayName), cardW - 130, 5);
  wishLines.forEach((line) => {
    ctx.fillText(line, cx, cursorY);
    cursorY += 56;
  });

  // 8. Watermark Bawah: Dossiq · Angkatan 2025
  const footY = 1715;
  drawRoundedRectPath(ctx, cx - 235, footY - 40, 470, 80, 40);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fill();

  if (logoImg) {
    ctx.save();
    drawRoundedRectPath(ctx, cx - 205, footY - 22, 44, 44, 12);
    ctx.clip();
    ctx.drawImage(logoImg, cx - 205, footY - 22, 44, 44);
    ctx.restore();
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Dossiq · Angkatan 2025', cx + 24, footY + 2);
  } else {
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Dossiq · Angkatan 2025', cx, footY + 2);
  }
}

function getBirthdayStoryBlob() {
  return new Promise((resolve, reject) => {
    const canvas = document.getElementById('bday-story-canvas');
    if (!canvas) return reject(new Error('Canvas tidak tersedia'));
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal membuat gambar'));
    }, 'image/png', 1.0);
  });
}

async function downloadBirthdayStoryCard() {
  try {
    const blob = await getBirthdayStoryBlob();
    const displayName = activeBirthdayPerson
      ? ((typeof getDisplayNameFor === 'function' ? getDisplayNameFor(activeBirthdayPerson) : activeBirthdayPerson.nama) || 'Teman')
      : 'Dossiq';
    const safeFile = `Selamat-Ulang-Tahun-${displayName.replace(/[^a-zA-Z0-9_-]+/g, '-')}.png`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFile;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(typeof currentLang !== 'undefined' && currentLang === 'en' ? 'Story card saved!' : 'Kartu IG Story tersimpan!');
  } catch (err) {
    showToast('Gagal menyimpan gambar: ' + (err?.message || ''), true);
  }
}

async function shareBirthdayStoryCard() {
  try {
    const blob = await getBirthdayStoryBlob();
    const displayName = activeBirthdayPerson
      ? ((typeof getDisplayNameFor === 'function' ? getDisplayNameFor(activeBirthdayPerson) : activeBirthdayPerson.nama) || 'Teman')
      : 'Teman';
    const file = new File(
      [blob],
      `Happy-Birthday-${displayName.replace(/[^a-zA-Z0-9_-]+/g, '-')}.png`,
      { type: 'image/png' }
    );

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: `Selamat Ulang Tahun, ${displayName}!`,
        text: `🎉 Selamat ulang tahun ${displayName}!`
      });
      return;
    }

    // Cadangan untuk browser desktop yang belum mendukung share file: langsung unduh
    await downloadBirthdayStoryCard();
    showToast('Gambar disimpan! Unggah langsung dari galeri ke IG Story.');
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    await downloadBirthdayStoryCard();
  }
}

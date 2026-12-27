/* =====================================================
   DOSSIQ V2 — PROFILE.JS
   - Ubah Nama Panggilan kapan saja (auto-sync AI, header, chat, drawer)
   - Foto Profil & Bio pengguna ala IG + Lihat Profil Teman
   - Edit Nama Kelompok & Foto Profil Kelompok
   - Kompresi foto kotak otomatis (512x512 JPEG) ke Supabase Storage `avatars`
   ===================================================== */

let profilePendingAvatarBlob = null;
let profileRemoveAvatarFlag = false;
let groupEditId = null;
let groupPendingAvatarBlob = null;
let groupRemoveAvatarFlag = false;
let profileRealtimeChannel = null;

// =====================================================
// 1. HELPER NAMA TAMPILAN & AVATAR
// =====================================================
function getDisplayNameFor(mhs, fallback = 'Mahasiswa') {
  if (!mhs) return fallback;
  const nick = String(mhs.nama_panggilan || '').trim();
  if (nick) return nick;
  const full = String(mhs.nama || '').trim();
  return full || fallback;
}

function getInitialsText(name) {
  const clean = String(name || '').trim();
  if (!clean) return 'D';
  return clean.split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
}

function renderAvatarCircleHtml(fotoUrl, name, sizeCls = 'w-11 h-11', textCls = 'text-[13px]', ringCls = '') {
  const url = String(fotoUrl || '').trim();
  const initials = getInitialsText(name);
  if (url) {
    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(name || 'Foto')}" class="${sizeCls} rounded-full object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.12] ${ringCls}" />`;
  }
  return `<div class="${sizeCls} rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk font-semibold ${textCls} flex items-center justify-center shrink-0 ${ringCls}">${escapeHtml(initials)}</div>`;
}

function renderGroupAvatarHtml(fotoUrl, groupName, sizeCls = 'w-11 h-11', iconSize = 'text-[20px]') {
  const url = String(fotoUrl || '').trim();
  if (url) {
    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(groupName || 'Kelompok')}" class="${sizeCls} rounded-full object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.12]" />`;
  }
  return `<div class="${sizeCls} rounded-full bg-purple-500/15 dark:bg-purple-400/20 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0"><i class="ph-fill ph-users-three ${iconSize}"></i></div>`;
}

function refreshCurrentUserProfileUi() {
  const userPill = document.getElementById('user-pill');
  const drawerName = document.getElementById('drawer-user-name');
  const drawerNim = document.getElementById('drawer-user-nim');
  const drawerAvatar = document.getElementById('drawer-user-avatar');

  if (typeof currentMahasiswa !== 'undefined' && currentMahasiswa) {
    const displayName = getDisplayNameFor(currentMahasiswa);
    const shortName = String(currentMahasiswa.nama_panggilan || '').trim()
      || String(currentMahasiswa.nama || '').trim().split(/\s+/)[0]
      || 'Mahasiswa';
    const nimTail = String(currentMahasiswa.nim || '').slice(-2);

    if (userPill) {
      const miniAvatar = currentMahasiswa.foto_url
        ? `<img src="${escapeHtml(currentMahasiswa.foto_url)}" alt="" class="w-4 h-4 rounded-full object-cover shrink-0" />`
        : '';
      userPill.innerHTML = `${miniAvatar}<span class="truncate max-w-[120px]">${escapeHtml(shortName)}${nimTail ? ` · ${escapeHtml(nimTail)}` : ''}</span>`;
      userPill.classList.remove('hidden');
    }
    if (drawerName) drawerName.textContent = displayName;
    if (drawerNim) {
      const hasNick = Boolean(String(currentMahasiswa.nama_panggilan || '').trim());
      drawerNim.textContent = hasNick
        ? `${currentMahasiswa.nama} · ${nimTail || ''}`.replace(/\s·\s$/, '')
        : (currentMahasiswa.nim || 'Angkatan 2025');
    }
    if (drawerAvatar) {
      if (currentMahasiswa.foto_url) {
        drawerAvatar.innerHTML = `<img src="${escapeHtml(currentMahasiswa.foto_url)}" alt="${escapeHtml(displayName)}" class="w-full h-full object-cover rounded-full" />`;
      } else {
        drawerAvatar.innerHTML = `<span id="drawer-user-initials">${escapeHtml(getInitialsText(displayName))}</span>`;
      }
    }
  } else {
    if (userPill) userPill.classList.add('hidden');
    if (drawerName) drawerName.textContent = (typeof currentUser !== 'undefined' && currentUser?.email) || 'Mahasiswa';
    if (drawerNim) drawerNim.textContent = 'Angkatan 2025';
    if (drawerAvatar) drawerAvatar.innerHTML = `<span id="drawer-user-initials">D</span>`;
  }
}

function refreshAllAfterProfileUpdate() {
  refreshCurrentUserProfileUi();
  if (typeof renderAll === 'function') renderAll();
  if (typeof renderAiMessages === 'function') renderAiMessages();
  if (typeof activeDetailTugasId !== 'undefined' && activeDetailTugasId && typeof renderTugasDetailBody === 'function') {
    renderTugasDetailBody();
  }
}

// =====================================================
// 2. KOMPRESI FOTO KOTAK (512x512 JPEG) & UPLOAD STORAGE
// =====================================================
function compressSquareAvatar(file, maxSize = 512) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error(currentLang === 'en' ? 'Please choose an image file.' : 'Pilih file gambar (JPG/PNG/WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat dibaca'));
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        const outSize = Math.min(maxSize, side);

        const canvas = document.createElement('canvas');
        canvas.width = outSize;
        canvas.height = outSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);

        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Gagal mengompresi foto'));
            return;
          }
          const previewUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve({ blob, previewUrl });
        }, 'image/jpeg', 0.85);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function uploadAvatarBlobToStorage(folder, entityId, blob) {
  const path = `${folder}/${entityId}_${Date.now()}.jpg`;
  const { error } = await sb.storage
    .from('avatars')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: true });

  if (error) {
    throw new Error(
      (currentLang === 'en' ? 'Failed to upload photo: ' : 'Gagal mengunggah foto: ') +
      (error.message || 'Pastikan bucket avatars sudah dibuat di Supabase.')
    );
  }
  const { data } = sb.storage.from('avatars').getPublicUrl(path);
  return data?.publicUrl || null;
}

// =====================================================
// 3. INJEKSI MODAL PROFIL, EDIT PROFIL, EDIT KELOMPOK, & LIGHTBOX
// =====================================================
function ensureProfileModalsDom() {
  if (document.getElementById('user-profile-overlay')) return;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <!-- MODAL LIHAT PROFIL PENGGUNA ALA IG -->
    <div id="user-profile-overlay" onclick="if (event.target === this) closeUserProfileModal()"
      class="sheet-overlay fixed inset-0 z-[85] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09]">
          <h3 id="up-header-title" class="font-semibold text-[15.5px] text-apple-ink dark:text-apple-darkInk">Profil</h3>
          <button type="button" onclick="closeUserProfileModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>
        <div id="up-body" class="p-6 space-y-5 max-h-[82dvh] overflow-y-auto"></div>
      </div>
    </div>

    <!-- MODAL EDIT PROFIL SAYA (NAMA PANGGILAN, PP, BIO) -->
    <div id="edit-profile-overlay" onclick="if (event.target === this) closeEditMyProfileModal()"
      class="sheet-overlay fixed inset-0 z-[90] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] max-h-[90dvh] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <h3 id="ep-title" class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Edit Profil</h3>
          <button type="button" onclick="closeEditMyProfileModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>
        <form id="edit-profile-form" onsubmit="handleSaveMyProfile(event)" class="p-5 space-y-4 overflow-y-auto">
          <div class="flex flex-col items-center gap-3">
            <div id="ep-avatar-preview" class="w-24 h-24 rounded-full overflow-hidden flex items-center justify-center bg-[#EFEFF4] dark:bg-apple-darkSurface border-2 border-apple-blue/30 shadow-sm"></div>
            <input id="ep-avatar-input" type="file" accept="image/*" onchange="handleMyAvatarFileSelect(event)" class="hidden" />
            <div class="flex items-center gap-2">
              <button type="button" onclick="document.getElementById('ep-avatar-input').click()"
                class="px-3.5 py-1.5 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/20 hover:bg-apple-blue/20 text-apple-blue dark:text-apple-darkBlue text-[12.5px] font-semibold transition">
                <i class="ph-bold ph-camera mr-1"></i> <span id="ep-change-photo-lbl">Ganti Foto</span>
              </button>
              <button id="ep-remove-photo-btn" type="button" onclick="markRemoveMyAvatar()"
                class="hidden px-3 py-1.5 rounded-full bg-apple-red/10 hover:bg-apple-red/20 text-apple-red text-[12.5px] font-semibold transition">
                Hapus Foto
              </button>
            </div>
          </div>

          <div class="rounded-[14px] px-3.5 py-2.5 bg-apple-bg dark:bg-apple-darkSurface text-[12.5px] space-y-0.5">
            <div id="ep-fullname" class="font-semibold text-apple-ink dark:text-apple-darkInk truncate"></div>
            <div id="ep-nim" class="text-apple-muted dark:text-apple-darkMuted"></div>
          </div>

          <div>
            <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Nama Panggilan</label>
            <input id="ep-nickname" type="text" maxlength="40"
              class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14.5px]" />
            <p class="text-[11px] text-apple-muted dark:text-apple-darkMuted mt-1">
              Otomatis dipakai di sapaan AI, profil, dan diskusi. Kosongkan untuk memakai nama asli.
            </p>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">Bio</label>
              <span id="ep-bio-count" class="text-[11px] text-apple-muted dark:text-apple-darkMuted">0/160</span>
            </div>
            <textarea id="ep-bio" rows="3" maxlength="160" oninput="updateBioCharCount()"
              class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14px] resize-none leading-relaxed"></textarea>
          </div>

          <button id="ep-submit-btn" type="submit"
            class="w-full py-3 rounded-[14px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14.5px] transition disabled:opacity-60">
            Simpan Perubahan
          </button>
        </form>
      </div>
    </div>

    <!-- MODAL EDIT KELOMPOK (NAMA & FOTO PROFIL KELOMPOK) -->
    <div id="edit-group-overlay" onclick="if (event.target === this) closeEditGroupModal()"
      class="sheet-overlay fixed inset-0 z-[90] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] max-h-[90dvh] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Edit Kelompok</h3>
          <button type="button" onclick="closeEditGroupModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>
        <form id="edit-group-form" onsubmit="handleSaveGroupEdit(event)" class="p-5 space-y-4 overflow-y-auto">
          <div class="flex flex-col items-center gap-3">
            <div id="eg-avatar-preview" class="w-24 h-24 rounded-full overflow-hidden flex items-center justify-center bg-purple-500/15 dark:bg-purple-400/20 border-2 border-purple-500/30 shadow-sm"></div>
            <input id="eg-avatar-input" type="file" accept="image/*" onchange="handleGroupAvatarFileSelect(event)" class="hidden" />
            <div class="flex items-center gap-2">
              <button type="button" onclick="document.getElementById('eg-avatar-input').click()"
                class="px-3.5 py-1.5 rounded-full bg-purple-500/12 dark:bg-purple-400/20 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 text-[12.5px] font-semibold transition">
                <i class="ph-bold ph-camera mr-1"></i> Ganti Foto Kelompok
              </button>
              <button id="eg-remove-photo-btn" type="button" onclick="markRemoveGroupAvatar()"
                class="hidden px-3 py-1.5 rounded-full bg-apple-red/10 hover:bg-apple-red/20 text-apple-red text-[12.5px] font-semibold transition">
                Hapus Foto
              </button>
            </div>
          </div>

          <div>
            <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Nama Kelompok</label>
            <input id="eg-group-name" type="text" required maxlength="60"
              class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14.5px]" />
          </div>

          <button id="eg-submit-btn" type="submit"
            class="w-full py-3 rounded-[14px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14.5px] transition disabled:opacity-60">
            Simpan Kelompok
          </button>
        </form>
      </div>
    </div>

    <!-- LIGHTBOX PERBESAR FOTO PROFIL -->
    <div id="avatar-lightbox-overlay" onclick="closeAvatarLightbox()"
      class="fixed inset-0 z-[110] hidden bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-5 gap-4">
      <button type="button" onclick="closeAvatarLightbox()" aria-label="Tutup"
        class="fixed top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition">
        <i class="ph-bold ph-x text-lg"></i>
      </button>
      <img id="avatar-lightbox-img" src="" alt="" onclick="event.stopPropagation()"
        class="max-w-[88vw] max-h-[75dvh] rounded-[24px] object-contain shadow-2xl border border-white/15" />
      <div id="avatar-lightbox-caption" class="text-white/90 text-[14px] font-semibold text-center"></div>
    </div>
  `;
  document.body.appendChild(wrapper);
}

function injectProfileShortcutInSettings() {
  const overlay = document.getElementById('settings-overlay');
  if (!overlay || document.getElementById('settings-profile-shortcut')) return;
  const container = overlay.querySelector('.p-5.space-y-5');
  if (!container) return;

  const block = document.createElement('div');
  block.id = 'settings-profile-shortcut';
  block.innerHTML = `
    <button type="button" onclick="closeSettingsModal(); openEditMyProfileModal()"
      class="w-full p-3.5 rounded-[14px] bg-apple-bg dark:bg-apple-darkSurface hover:bg-[#E5E5EA] dark:hover:bg-apple-darkHover flex items-center justify-between gap-3 transition text-left">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-9 h-9 rounded-full bg-apple-blue/15 dark:bg-apple-darkBlue/25 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0">
          <i class="ph-fill ph-user-circle text-[20px]"></i>
        </div>
        <div class="min-w-0">
          <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk">Edit Profil &amp; Bio</div>
          <div class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted">Ubah nama panggilan, foto profil, dan bio.</div>
        </div>
      </div>
      <i class="ph-bold ph-caret-right text-[15px] text-apple-muted shrink-0"></i>
    </button>
  `;
  container.insertBefore(block, container.firstChild);
}

// =====================================================
// 4. LIHAT PROFIL PENGGUNA ALA IG (DIRI SENDIRI / TEMAN)
// =====================================================
function findStudentForProfile(target) {
  if (!target) return null;
  if (typeof target === 'object') return target;
  const str = String(target).trim();
  if (!str) return null;
  const byId = dataMahasiswa.find(m => String(m.id) === str);
  if (byId) return byId;
  const lower = str.toLowerCase();
  return dataMahasiswa.find(m =>
    String(m.email || '').trim().toLowerCase() === lower ||
    String(m.nim || '').trim().toLowerCase() === lower ||
    String(m.nama || '').trim().toLowerCase() === lower ||
    String(m.nama_panggilan || '').trim().toLowerCase() === lower
  ) || null;
}

function openMyProfileModal() {
  if (!currentMahasiswa) return;
  openUserProfileModal(currentMahasiswa);
}

function openUserProfileModal(target) {
  ensureProfileModalsDom();
  const mhs = findStudentForProfile(target);
  if (!mhs) return;

  const isMe = Boolean(currentMahasiswa && String(mhs.id) === String(currentMahasiswa.id));
  const displayName = getDisplayNameFor(mhs);
  const hasNick = Boolean(String(mhs.nama_panggilan || '').trim() && String(mhs.nama_panggilan).trim() !== String(mhs.nama || '').trim());
  const wa = typeof formatWaLink === 'function' ? formatWaLink(mhs.no_wa) : null;
  const bioText = String(mhs.bio || '').trim();
  const bday = mhs.tanggal_lahir && typeof formatBirthdayReadable === 'function'
    ? formatBirthdayReadable(mhs.tanggal_lahir)
    : '';

  const headerTitle = document.getElementById('up-header-title');
  if (headerTitle) {
    headerTitle.textContent = isMe
      ? (currentLang === 'en' ? 'My Profile' : 'Profil Saya')
      : (currentLang === 'en' ? 'Student Profile' : 'Profil Mahasiswa');
  }

  const avatarHtml = mhs.foto_url
    ? `<button type="button" onclick="openAvatarLightbox('${escapeHtml(mhs.foto_url)}', '${escapeHtml(displayName)}')"
         class="relative w-24 h-24 rounded-full p-[3px] bg-gradient-to-tr from-[#007AFF] via-[#5856D6] to-[#FF2D55] shadow-md active:scale-95 transition">
         <img src="${escapeHtml(mhs.foto_url)}" alt="${escapeHtml(displayName)}" class="w-full h-full rounded-full object-cover border-2 border-white dark:border-apple-darkCard" />
       </button>`
    : `<div class="w-24 h-24 rounded-full p-[3px] bg-gradient-to-tr from-[#007AFF]/50 to-[#5856D6]/50">
         <div class="w-full h-full rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[28px] font-bold flex items-center justify-center border-2 border-white dark:border-apple-darkCard">
           ${escapeHtml(getInitialsText(displayName))}
         </div>
       </div>`;

  const body = document.getElementById('up-body');
  if (body) {
    body.innerHTML = `
      <div class="flex flex-col items-center text-center">
        ${avatarHtml}
        <h4 class="text-[21px] font-bold tracking-tight text-apple-ink dark:text-apple-darkInk mt-3.5 leading-snug break-words">
          ${escapeHtml(displayName)}
        </h4>
        ${hasNick ? `<div class="text-[13px] text-apple-sub dark:text-apple-darkSub mt-0.5 break-words">${escapeHtml(mhs.nama)}</div>` : ''}

        <div class="flex items-center justify-center flex-wrap gap-1.5 mt-2.5">
          ${mhs.nim ? `<span class="px-2.5 py-1 rounded-full bg-apple-bg dark:bg-apple-darkSurface text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">${escapeHtml(mhs.nim)}</span>` : ''}
          ${bday ? `<span class="px-2.5 py-1 rounded-full bg-apple-orange/12 text-[#C96A00] dark:text-[#FFB340] text-[12px] font-semibold inline-flex items-center gap-1"><i class="ph-fill ph-cake text-[13px]"></i> ${escapeHtml(bday)}</span>` : ''}
        </div>
      </div>

      <div class="rounded-[18px] p-4 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.05] dark:border-white/[0.07]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-apple-muted dark:text-apple-darkMuted mb-1.5">Bio</div>
        ${bioText
          ? `<p class="text-[14px] text-apple-ink dark:text-apple-darkInk whitespace-pre-line leading-relaxed break-words">${linkifyHtml(bioText)}</p>`
          : `<p class="text-[13.5px] text-apple-muted dark:text-apple-darkMuted italic">${isMe ? (currentLang === 'en' ? 'No bio yet. Tap Edit Profile to add one.' : 'Belum ada bio. Ketuk Edit Profil untuk menambahkan.') : (currentLang === 'en' ? 'No bio yet.' : 'Belum ada bio.')}</p>`
        }
      </div>

      <div class="space-y-2.5">
        <div class="flex items-center gap-2.5">
          ${isMe ? `
            <button type="button" onclick="closeUserProfileModal(); openEditMyProfileModal()"
              class="flex-1 py-3 rounded-[14px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14px] flex items-center justify-center gap-1.5 transition">
              <i class="ph-bold ph-pencil-simple text-[16px]"></i>
              <span>${currentLang === 'en' ? 'Edit Profile' : 'Edit Profil'}</span>
            </button>
          ` : (wa ? `
            <a href="${escapeHtml(wa)}" target="_blank" rel="noopener"
              class="flex-1 py-3 rounded-[14px] bg-apple-green hover:bg-[#2DB84E] text-white font-semibold text-[14px] flex items-center justify-center gap-1.5 transition">
              <i class="ph-fill ph-whatsapp-logo text-[18px]"></i>
              <span>Chat WhatsApp</span>
            </a>
          ` : '')}
        </div>
        ${(typeof openBirthdayStoryModal === 'function' && (bday || (typeof isStudentBirthdayToday === 'function' && isStudentBirthdayToday(mhs)))) ? `
          <button type="button" onclick="closeUserProfileModal(); openBirthdayStoryModal(${Number(mhs.id)})"
            class="w-full py-2.5 rounded-[14px] bg-gradient-to-r from-[#FF3B30]/12 via-[#E1306C]/12 to-[#833AB4]/12 hover:from-[#FF3B30]/20 hover:to-[#833AB4]/20 text-[#D63660] dark:text-[#FF7EB3] font-semibold text-[13px] flex items-center justify-center gap-1.5 transition">
            <i class="ph-fill ph-instagram-logo text-[16px]"></i>
            <span>${currentLang === 'en' ? 'Birthday IG Story Card' : 'Kartu Ulang Tahun (IG Story)'}</span>
          </button>
        ` : ''}
      </div>
    `;
  }

  document.getElementById('user-profile-overlay')?.classList.remove('hidden');
}

function closeUserProfileModal() {
  document.getElementById('user-profile-overlay')?.classList.add('hidden');
}

function openAvatarLightbox(url, caption = '') {
  ensureProfileModalsDom();
  if (!url) return;
  const img = document.getElementById('avatar-lightbox-img');
  const cap = document.getElementById('avatar-lightbox-caption');
  if (img) img.src = url;
  if (cap) cap.textContent = caption || '';
  document.getElementById('avatar-lightbox-overlay')?.classList.remove('hidden');
}

function closeAvatarLightbox() {
  document.getElementById('avatar-lightbox-overlay')?.classList.add('hidden');
}

// =====================================================
// 5. EDIT PROFIL SAYA (NAMA PANGGILAN, FOTO PROFIL, BIO)
// =====================================================
function renderEditProfileAvatarPreview(previewUrl = null) {
  const box = document.getElementById('ep-avatar-preview');
  const rmBtn = document.getElementById('ep-remove-photo-btn');
  if (!box || !currentMahasiswa) return;

  const displayName = getDisplayNameFor(currentMahasiswa);
  const url = profileRemoveAvatarFlag ? '' : (previewUrl ?? currentMahasiswa.foto_url ?? '');

  if (url) {
    box.innerHTML = `<img src="${escapeHtml(url)}" alt="${escapeHtml(displayName)}" class="w-full h-full object-cover" />`;
    rmBtn?.classList.remove('hidden');
  } else {
    box.innerHTML = `<span class="text-[28px] font-bold text-apple-ink dark:text-apple-darkInk">${escapeHtml(getInitialsText(displayName))}</span>`;
    rmBtn?.classList.add('hidden');
  }
}

function updateBioCharCount() {
  const bioEl = document.getElementById('ep-bio');
  const cntEl = document.getElementById('ep-bio-count');
  if (bioEl && cntEl) {
    cntEl.textContent = `${bioEl.value.length}/160`;
  }
}

function openEditMyProfileModal() {
  ensureProfileModalsDom();
  if (!currentMahasiswa) return;

  profilePendingAvatarBlob = null;
  profileRemoveAvatarFlag = false;

  const nickEl = document.getElementById('ep-nickname');
  const bioEl = document.getElementById('ep-bio');
  const fullEl = document.getElementById('ep-fullname');
  const nimEl = document.getElementById('ep-nim');
  const fileEl = document.getElementById('ep-avatar-input');

  if (fileEl) fileEl.value = '';
  if (fullEl) fullEl.textContent = currentMahasiswa.nama || '';
  if (nimEl) nimEl.textContent = currentMahasiswa.nim || '';
  if (nickEl) nickEl.value = currentMahasiswa.nama_panggilan || '';
  if (bioEl) bioEl.value = currentMahasiswa.bio || '';

  updateBioCharCount();
  renderEditProfileAvatarPreview();
  document.getElementById('edit-profile-overlay')?.classList.remove('hidden');
}

function closeEditMyProfileModal() {
  document.getElementById('edit-profile-overlay')?.classList.add('hidden');
  profilePendingAvatarBlob = null;
  profileRemoveAvatarFlag = false;
}

async function handleMyAvatarFileSelect(e) {
  const file = e?.target?.files?.[0];
  if (e?.target) e.target.value = '';
  if (!file) return;

  try {
    const { blob, previewUrl } = await compressSquareAvatar(file, 512);
    profilePendingAvatarBlob = blob;
    profileRemoveAvatarFlag = false;
    renderEditProfileAvatarPreview(previewUrl);
  } catch (err) {
    showToast(err?.message || 'Gagal memproses foto', true);
  }
}

function markRemoveMyAvatar() {
  profilePendingAvatarBlob = null;
  profileRemoveAvatarFlag = true;
  renderEditProfileAvatarPreview('');
}

async function handleSaveMyProfile(e) {
  e.preventDefault();
  if (!currentMahasiswa) return;

  const btn = document.getElementById('ep-submit-btn');
  if (btn) btn.disabled = true;

  try {
    const nickname = String(document.getElementById('ep-nickname')?.value || '').trim();
    const bio = String(document.getElementById('ep-bio')?.value || '').trim();

    let nextFotoUrl = currentMahasiswa.foto_url || null;
    if (profileRemoveAvatarFlag) {
      nextFotoUrl = null;
    } else if (profilePendingAvatarBlob) {
      nextFotoUrl = await uploadAvatarBlobToStorage('users', `mhs_${currentMahasiswa.id}`, profilePendingAvatarBlob);
    }

    const payload = {
      nama_panggilan: nickname || null,
      bio: bio || null,
      foto_url: nextFotoUrl
    };

    const { error } = await sb
      .from('mahasiswa')
      .update(payload)
      .eq('id', currentMahasiswa.id);

    if (error) {
      throw new Error(error.message);
    }

    Object.assign(currentMahasiswa, payload);
    const idx = dataMahasiswa.findIndex(m => String(m.id) === String(currentMahasiswa.id));
    if (idx >= 0) Object.assign(dataMahasiswa[idx], payload);

    closeEditMyProfileModal();
    refreshAllAfterProfileUpdate();
    showToast(currentLang === 'en' ? 'Profile updated!' : 'Profil berhasil diperbarui!');
  } catch (err) {
    showToast((currentLang === 'en' ? 'Failed to save profile: ' : 'Gagal menyimpan profil: ') + (err?.message || ''), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

// =====================================================
// 6. EDIT KELOMPOK (NAMA KELOMPOK & FOTO PROFIL KELOMPOK)
// =====================================================
function renderEditGroupAvatarPreview(previewUrl = null) {
  const box = document.getElementById('eg-avatar-preview');
  const rmBtn = document.getElementById('eg-remove-photo-btn');
  const grp = dataKelompok.find(g => String(g.id) === String(groupEditId));
  if (!box || !grp) return;

  const url = groupRemoveAvatarFlag ? '' : (previewUrl ?? grp.foto_url ?? '');
  if (url) {
    box.innerHTML = `<img src="${escapeHtml(url)}" alt="${escapeHtml(grp.nama_kelompok)}" class="w-full h-full object-cover" />`;
    rmBtn?.classList.remove('hidden');
  } else {
    box.innerHTML = `<i class="ph-fill ph-users-three text-[36px] text-purple-600 dark:text-purple-300"></i>`;
    rmBtn?.classList.add('hidden');
  }
}

function openEditGroupModal(kelompokId) {
  ensureProfileModalsDom();
  const grp = dataKelompok.find(g => String(g.id) === String(kelompokId));
  if (!grp) return;

  groupEditId = grp.id;
  groupPendingAvatarBlob = null;
  groupRemoveAvatarFlag = false;

  const nameEl = document.getElementById('eg-group-name');
  const fileEl = document.getElementById('eg-avatar-input');
  if (fileEl) fileEl.value = '';
  if (nameEl) nameEl.value = grp.nama_kelompok || '';

  renderEditGroupAvatarPreview();
  document.getElementById('edit-group-overlay')?.classList.remove('hidden');
}

function closeEditGroupModal() {
  document.getElementById('edit-group-overlay')?.classList.add('hidden');
  groupEditId = null;
  groupPendingAvatarBlob = null;
  groupRemoveAvatarFlag = false;
}

async function handleGroupAvatarFileSelect(e) {
  const file = e?.target?.files?.[0];
  if (e?.target) e.target.value = '';
  if (!file) return;

  try {
    const { blob, previewUrl } = await compressSquareAvatar(file, 512);
    groupPendingAvatarBlob = blob;
    groupRemoveAvatarFlag = false;
    renderEditGroupAvatarPreview(previewUrl);
  } catch (err) {
    showToast(err?.message || 'Gagal memproses foto kelompok', true);
  }
}

function markRemoveGroupAvatar() {
  groupPendingAvatarBlob = null;
  groupRemoveAvatarFlag = true;
  renderEditGroupAvatarPreview('');
}

async function handleSaveGroupEdit(e) {
  e.preventDefault();
  const grp = dataKelompok.find(g => String(g.id) === String(groupEditId));
  if (!grp) return;

  const nextName = String(document.getElementById('eg-group-name')?.value || '').trim();
  if (!nextName) return;

  const btn = document.getElementById('eg-submit-btn');
  if (btn) btn.disabled = true;

  try {
    let nextFotoUrl = grp.foto_url || null;
    if (groupRemoveAvatarFlag) {
      nextFotoUrl = null;
    } else if (groupPendingAvatarBlob) {
      nextFotoUrl = await uploadAvatarBlobToStorage('groups', `grp_${grp.id}`, groupPendingAvatarBlob);
    }

    const payload = {
      nama_kelompok: nextName,
      foto_url: nextFotoUrl
    };

    const { error } = await sb
      .from('tugas_kelompok')
      .update(payload)
      .eq('id', grp.id);

    if (error) {
      throw new Error(error.message);
    }

    Object.assign(grp, payload);
    closeEditGroupModal();
    if (typeof renderTugas === 'function') renderTugas();
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    if (typeof activeDetailTugasId !== 'undefined' && activeDetailTugasId && typeof renderTugasDetailBody === 'function') {
      renderTugasDetailBody();
    }
    showToast(currentLang === 'en' ? 'Group updated!' : 'Kelompok berhasil diperbarui!');
  } catch (err) {
    showToast((currentLang === 'en' ? 'Failed to update group: ' : 'Gagal memperbarui kelompok: ') + (err?.message || ''), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

// =====================================================
// 7. REALTIME SYNC PROFIL MAHASISWA
// =====================================================
function startProfileRealtime() {
  if (typeof sb === 'undefined') return;
  if (profileRealtimeChannel) {
    try { sb.removeChannel(profileRealtimeChannel); } catch (_) {}
  }
  profileRealtimeChannel = sb
    .channel('dossiq-profile-updates')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'mahasiswa' },
      (payload) => {
        const updated = payload?.new;
        if (!updated || !updated.id) return;
        const idx = dataMahasiswa.findIndex(m => String(m.id) === String(updated.id));
        if (idx >= 0) dataMahasiswa[idx] = { ...dataMahasiswa[idx], ...updated };
        if (currentMahasiswa && String(currentMahasiswa.id) === String(updated.id)) {
          currentMahasiswa = { ...currentMahasiswa, ...updated };
        }
        refreshAllAfterProfileUpdate();
      }
    )
    .subscribe();
}

document.addEventListener('DOMContentLoaded', () => {
  ensureProfileModalsDom();
  injectProfileShortcutInSettings();
  if (typeof sb !== 'undefined' && sb.auth) {
    sb.auth.getSession().then(({ data }) => {
      if (data?.session?.user) startProfileRealtime();
    });
    sb.auth.onAuthStateChange((event, session) => {
      if (session?.user) startProfileRealtime();
      else if (event === 'SIGNED_OUT' && profileRealtimeChannel) {
        try { sb.removeChannel(profileRealtimeChannel); } catch (_) {}
        profileRealtimeChannel = null;
      }
    });
  }
});

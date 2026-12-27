/* =====================================================
   DOSSIQ V2 — TUGAS.JS
   Daftar Tugas dengan Fitur Geser (Swipe Hijau/Merah),
   Detail Tugas 3 Tab (Detail / Kelompok / Diskusi),
   Ketua Kelompok, & Obrolan Kelompok Real-Time (@dossiq).
   ===================================================== */

// =====================================================
// 1. STATE GLOBAL TUGAS & KELOMPOK
// =====================================================
let activeDetailTugasId = null;
let activeTugasTab = 'detail';       // 'detail' | 'kelompok' | 'diskusi'
let tugasTypeFilter = 'all';         // 'all' | 'individu' | 'kelompok'
let submitterPickerTugasId = null;
let activeGroupSubMode = 'buat';     // 'buat' | 'gabung' (saat belum punya kelompok)
let showAddMemberPanel = false;      // panel "+ Anggota" di kelompok (collapsed by default)

// State draf saat membuat kelompok baru
let draftGroupName = '';
let draftGroupMembers = [];          // [{ email, nama, nim }]
let draftLeaderEmail = '';

// State chat kelompok real-time
let activeGroupChats = [];
let activeChatGroupId = null;
let kelompokRealtimeChannel = null;
let isSendingGroupChat = false;
let lastSwipeTimestamp = 0;

// =====================================================
// 2. HELPER DATA & DETEKSI SKEMA AMAN
// =====================================================
function getMyEmailLower() {
  return String(currentMahasiswa?.email || currentUser?.email || '').trim().toLowerCase();
}

function getMyDisplayName() {
  const nick = String(currentMahasiswa?.nama_panggilan || '').trim();
  if (nick) return nick;
  return String(currentMahasiswa?.nama || getFirstName() || 'Mahasiswa').trim();
}

function getMyNim() {
  return String(currentMahasiswa?.nim || '').trim();
}

function findMahasiswaByEmail(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!em) return null;
  return dataMahasiswa.find(m => String(m.email || '').trim().toLowerCase() === em) || null;
}

function getMyMahasiswaId() {
  if (currentMahasiswa && currentMahasiswa.id != null) return currentMahasiswa.id;
  const hit = findMahasiswaByEmail(getMyEmailLower());
  return hit && hit.id != null ? hit.id : null;
}

function getGroupsForTugas(tugasId) {
  return dataKelompok.filter(g => String(g.tugas_id) === String(tugasId));
}

function getMembersForGroup(kelompokId) {
  return dataKelompokAnggota.filter(a => String(a.kelompok_id) === String(kelompokId));
}

function getMyGroupForTugas(tugasId) {
  const myEmail = getMyEmailLower();
  const myMhsId = getMyMahasiswaId();
  if (!myEmail && myMhsId == null) return null;
  const groups = getGroupsForTugas(tugasId);
  for (const g of groups) {
    const members = getMembersForGroup(g.id);
    const matched = members.some(a =>
      (myEmail && String(a.email || '').trim().toLowerCase() === myEmail) ||
      (myMhsId != null && a.mahasiswa_id != null && String(a.mahasiswa_id) === String(myMhsId))
    );
    if (matched) return g;
  }
  return null;
}

function getGroupSubmitterName(g) {
  if (!g) return '';
  return String(
    g.nama_pengumpul ||
    g.dikumpulkan_oleh ||
    g.submitted_by_name ||
    g.submitted_by_nama ||
    g.submitted_by ||
    ''
  ).trim();
}

function isGroupSubmitted(g) {
  if (!g) return false;
  return Boolean(g.sudah_dikumpulkan || g.is_submitted || g.selesai || getGroupSubmitterName(g));
}

function getGroupLeaderInfo(g, members = null) {
  if (!g) return { email: '', nama: '' };
  const leaderEmail = String(g.ketua_email || '').trim().toLowerCase();
  let leaderNama = String(g.ketua_nama || '').trim();
  if (!leaderNama && leaderEmail) {
    const mList = members || getMembersForGroup(g.id);
    const hit = mList.find(a => String(a.email || '').trim().toLowerCase() === leaderEmail);
    const mhs = findMahasiswaByEmail(leaderEmail);
    leaderNama = hit?.nama || mhs?.nama || '';
  }
  return { email: leaderEmail, nama: leaderNama };
}

function getProgresRow(tugasId) {
  return dataProgres.find(p => String(p.tugas_id) === String(tugasId)) || null;
}

function isTugasDoneForMe(tugas) {
  if (!tugas) return false;
  if (tugas.tipe === 'kelompok') {
    const myGroup = getMyGroupForTugas(tugas.id);
    if (myGroup && isGroupSubmitted(myGroup)) return true;
  }
  const row = getProgresRow(tugas.id);
  if (!row) return false;
  if ('selesai' in row) return Boolean(row.selesai);
  if ('is_done' in row) return Boolean(row.is_done);
  if ('status' in row) return String(row.status).toLowerCase() === 'selesai';
  return true;
}

function getMemberDisplay(a) {
  const email = String(a?.email || '').trim().toLowerCase();
  const mhs = findMahasiswaByEmail(email);
  const nama = String(mhs?.nama_panggilan || mhs?.nama || a?.nama || a?.nama_mahasiswa || email || 'Mahasiswa').trim();
  const nim = String(mhs?.nim || a?.nim || '').trim();
  const foto_url = String(mhs?.foto_url || '').trim();
  const id = mhs?.id ?? a?.mahasiswa_id ?? null;
  return { id, email, nama, nim, foto_url };
}

function isDeadlineUrgent(iso) {
  if (!iso) return false;
  const diff = new Date(iso).getTime() - Date.now();
  return diff > 0 && diff < 48 * 3600 * 1000;
}

function isDeadlineOverdue(iso) {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

// =====================================================
// 3. FILTER & RENDER DAFTAR TUGAS (DENGAN SWIPE HIJAU/MERAH)
// =====================================================
function setTugasFilter(val) {
  tugasFilter = val === 'sudah' ? 'sudah' : 'belum';
  document.querySelectorAll('.tfilter-btn').forEach(btn => {
    const active = btn.dataset.tfilter === tugasFilter;
    btn.className = active
      ? 'tfilter-btn py-1.5 rounded-[9px] text-[13px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition'
      : 'tfilter-btn py-1.5 rounded-[9px] text-[13px] font-medium text-apple-sub dark:text-apple-darkSub transition';
  });
  renderTugas();
}

function setTugasTypeFilter(val) {
  tugasTypeFilter = ['individu', 'kelompok'].includes(val) ? val : 'all';
  document.querySelectorAll('.ttype-btn').forEach(btn => {
    const active = btn.dataset.ttype === tugasTypeFilter;
    btn.className = active
      ? 'ttype-btn px-3 py-1.5 rounded-full text-[12px] font-semibold bg-apple-ink dark:bg-white text-white dark:text-apple-ink shadow-sm transition shrink-0'
      : 'ttype-btn px-3 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-apple-darkCard text-apple-sub dark:text-apple-darkSub border border-black/[0.08] dark:border-white/[0.10] transition shrink-0';
  });
  renderTugas();
}

function buildMatkulGroupedTugasHtml(items, matkulMap) {
  const grouped = new Map();
  items.forEach(item => {
    const key = item.matkul_id || 'lainnya';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  });

  let html = '';
  grouped.forEach((groupItems, mkId) => {
    const mk = matkulMap.get(mkId);
    const mkName = mk ? mk.nama_matkul : (currentLang === 'en' ? 'General' : 'Umum');
    html += `
      <div class="space-y-2">
        <div class="flex items-center justify-between px-1">
          <h4 class="text-[12px] font-semibold uppercase tracking-wider text-apple-sub dark:text-apple-darkSub truncate">${escapeHtml(mkName)}</h4>
          <span class="text-[11px] font-medium text-apple-muted dark:text-apple-darkMuted">${groupItems.length}</span>
        </div>
        <div class="space-y-2.5">
          ${groupItems.map(item => buildSwipeableTugasCard(item)).join('')}
        </div>
      </div>
    `;
  });
  return html;
}

function renderTugas() {
  const list = document.getElementById('list-tugas');
  if (!list) return;

  const matkulMap = new Map(dataMatkul.map(m => [m.id, m]));
  const items = dataTugas.filter(item => {
    const done = isTugasDoneForMe(item);
    if (tugasFilter === 'sudah' ? !done : done) return false;
    if (tugasTypeFilter === 'individu' && item.tipe === 'kelompok') return false;
    if (tugasTypeFilter === 'kelompok' && item.tipe !== 'kelompok') return false;
    return true;
  });

  if (items.length === 0) {
    list.innerHTML = `
      <div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">
        ${tugasFilter === 'sudah' ? t('no_tugas_selesai') : t('no_tugas_belum')}
      </div>
    `;
    return;
  }

  const swipeHint = currentLang === 'en'
    ? 'Swipe card left/right to update status · Tap for details'
    : 'Geser kartu untuk ubah status · Ketuk kartu untuk detail';

  let html = `
    <div class="flex items-center gap-1.5 text-[11.5px] text-apple-muted dark:text-apple-darkMuted px-1">
      <i class="ph ph-hand-swipe-right text-[14px]"></i>
      <span>${swipeHint}</span>
    </div>
  `;

  if (tugasTypeFilter === 'all') {
    const individuItems = items.filter(i => i.tipe !== 'kelompok');
    const kelompokItems = items.filter(i => i.tipe === 'kelompok');

    if (individuItems.length > 0) {
      html += `
        <div class="space-y-3">
          <div class="flex items-center gap-2 px-1 pt-1">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue text-[12px] font-bold">
              <i class="ph-fill ph-user text-[13px]"></i> ${t('individu')} (${individuItems.length})
            </span>
          </div>
          <div class="space-y-4">${buildMatkulGroupedTugasHtml(individuItems, matkulMap)}</div>
        </div>
      `;
    }

    if (kelompokItems.length > 0) {
      html += `
        <div class="space-y-3 ${individuItems.length > 0 ? 'pt-3 border-t border-black/[0.06] dark:border-white/[0.08]' : ''}">
          <div class="flex items-center gap-2 px-1 pt-1">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/12 dark:bg-purple-400/20 text-purple-600 dark:text-purple-300 text-[12px] font-bold">
              <i class="ph-fill ph-users-three text-[13px]"></i> ${t('kelompok')} (${kelompokItems.length})
            </span>
          </div>
          <div class="space-y-4">${buildMatkulGroupedTugasHtml(kelompokItems, matkulMap)}</div>
        </div>
      `;
    }
  } else {
    html += `<div class="space-y-4">${buildMatkulGroupedTugasHtml(items, matkulMap)}</div>`;
  }

  list.innerHTML = html;
  bindTugasSwipeEvents();
}

function buildSwipeableTugasCard(item) {
  const done = isTugasDoneForMe(item);
  const isKelompok = item.tipe === 'kelompok';
  const myGroup = isKelompok ? getMyGroupForTugas(item.id) : null;
  const submitter = myGroup ? getGroupSubmitterName(myGroup) : '';
  const urgent = !done && isDeadlineUrgent(item.deadline);
  const overdue = !done && isDeadlineOverdue(item.deadline);

  // Latar belakang swipe: Jika belum -> Hijau "Selesai", jika selesai -> Merah "Belum"
  const actionClass = done ? 'action-belum' : 'action-selesai';
  const actionLabel = done ? t('swipe_undone') : t('swipe_done');
  const actionIcon = done ? 'ph-arrow-u-up-left' : 'ph-check-circle';

  const deadlineColor = overdue
    ? 'text-apple-red font-semibold'
    : (urgent ? 'text-apple-orange font-semibold' : 'text-apple-muted dark:text-apple-darkMuted');

  return `
    <div class="tugas-swipe-wrap" data-tugas-id="${item.id}" data-done="${done ? '1' : '0'}">
      <div class="tugas-swipe-bg ${actionClass}">
        <span class="tugas-swipe-pill">
          <i class="ph-bold ${actionIcon} text-[18px]"></i>
          <span>${escapeHtml(actionLabel)}</span>
        </span>
        <span class="tugas-swipe-pill">
          <span>${escapeHtml(actionLabel)}</span>
          <i class="ph-bold ${actionIcon} text-[18px]"></i>
        </span>
      </div>

      <div class="tugas-swipe-card apple-card rounded-[18px] p-4 flex items-start gap-3 cursor-pointer active:bg-black/[0.02] dark:active:bg-white/[0.03]"
        onclick="handleTugasCardClick(${item.id}, event)">
        <!-- Tombol cepat status (cadangan klik mouse / tap langsung) -->
        <button type="button" onclick="handleQuickToggleTugas(${item.id}, event)"
          aria-label="${done ? t('mark_undone') : t('mark_done')}"
          class="mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition active:scale-90 ${
            done
              ? 'bg-apple-green text-white shadow-sm'
              : 'border-2 border-black/20 dark:border-white/25 hover:border-apple-green text-transparent hover:text-apple-green/40'
          }">
          <i class="ph-bold ph-check text-[12px]"></i>
        </button>

        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h4 class="font-semibold text-[15px] leading-snug break-words [overflow-wrap:anywhere] ${
              done
                ? 'line-through text-apple-muted dark:text-apple-darkMuted'
                : 'text-apple-ink dark:text-apple-darkInk'
            }">${escapeHtml(item.judul)}</h4>
            <div class="flex items-center gap-1 shrink-0">
              ${isAdmin ? `
                <button type="button" onclick="deleteItem('tugas', ${item.id}, event)" aria-label="Hapus"
                  class="p-1.5 -mr-1 text-apple-muted dark:text-apple-darkMuted hover:text-apple-red transition">
                  <i class="ph ph-trash text-[15px]"></i>
                </button>
              ` : ''}
              <i class="ph ph-caret-right text-[15px] text-apple-muted/70 dark:text-apple-darkMuted/70"></i>
            </div>
          </div>

          <div class="flex items-center flex-wrap gap-1.5 mt-2 text-[11.5px]">
            <span class="px-2 py-0.5 rounded-full font-semibold ${
              isKelompok
                ? 'bg-purple-500/12 dark:bg-purple-400/20 text-purple-600 dark:text-purple-300'
                : 'bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue'
            }">
              <i class="ph ${isKelompok ? 'ph-users-three' : 'ph-user'} text-[11px] mr-0.5"></i>
              ${isKelompok ? t('kelompok') : t('individu')}
            </span>

            <span class="inline-flex items-center gap-1 ${deadlineColor}">
              <i class="ph ph-clock text-[13px]"></i>
              ${escapeHtml(formatDeadline(item.deadline))}
            </span>

            ${item.file_url ? `
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.09] text-apple-sub dark:text-apple-darkSub">
                <i class="ph ph-paperclip text-[12px]"></i> File
              </span>
            ` : ''}

            ${myGroup ? `
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-apple-green/12 dark:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158] font-medium max-w-[160px] truncate">
                <i class="ph-fill ph-users text-[11px] shrink-0"></i>
                <span class="truncate">${escapeHtml(myGroup.nama_kelompok)}</span>
              </span>
            ` : ''}
          </div>

          ${done && submitter ? `
            <div class="mt-2 text-[11.5px] text-[#248A3D] dark:text-[#30D158] flex items-center gap-1">
              <i class="ph-fill ph-check-circle text-[13px] shrink-0"></i>
              <span class="truncate">${t('submitted_by')}: ${escapeHtml(submitter)}</span>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

// =====================================================
// 4. INTERAKSI GESER (SWIPE) SENTUHAN & MOUSE (FIX #3)
// =====================================================
function bindTugasSwipeEvents() {
  const wraps = document.querySelectorAll('.tugas-swipe-wrap');
  const THRESHOLD = 72;
  const MAX_DRAG = 132;

  wraps.forEach(wrap => {
    const card = wrap.querySelector('.tugas-swipe-card');
    if (!card) return;

    let startX = 0;
    let startY = 0;
    let currentDx = 0;
    let dragging = false;
    let lockedHorizontal = false;
    let lockedVertical = false;

    const onStart = (clientX, clientY) => {
      startX = clientX;
      startY = clientY;
      currentDx = 0;
      dragging = true;
      lockedHorizontal = false;
      lockedVertical = false;
    };

    const onMove = (clientX, clientY, e) => {
      if (!dragging || lockedVertical) return;
      const dx = clientX - startX;
      const dy = clientY - startY;

      if (!lockedHorizontal) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          lockedVertical = true;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          lockedHorizontal = true;
          card.classList.add('is-dragging');
          wrap.classList.add('is-swiping');
        } else {
          return;
        }
      }

      if (e && e.cancelable) e.preventDefault();
      // Sedikit efek elastis saat lewat batas
      const clamped = Math.max(-MAX_DRAG, Math.min(MAX_DRAG, dx));
      currentDx = clamped;
      card.style.transform = `translate3d(${clamped}px, 0, 0)`;

      const armed = Math.abs(clamped) >= THRESHOLD;
      const wasArmed = wrap.classList.contains('is-armed');
      wrap.classList.toggle('is-armed', armed);
      if (armed && !wasArmed && navigator.vibrate) {
        try { navigator.vibrate(12); } catch (_) {}
      }
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      card.classList.remove('is-dragging');

      if (!lockedHorizontal) return;
      lastSwipeTimestamp = Date.now();

      const armed = Math.abs(currentDx) >= THRESHOLD;
      const tugasId = Number(wrap.dataset.tugasId);
      const wasDone = wrap.dataset.done === '1';

      if (armed) {
        const dir = currentDx >= 0 ? 1 : -1;
        card.style.transform = `translate3d(${dir * 160}px, 0, 0)`;
        setTimeout(() => {
          card.style.transform = '';
          wrap.classList.remove('is-swiping', 'is-armed');
          toggleTugasStatus(tugasId, !wasDone);
        }, 150);
      } else {
        card.style.transform = 'translate3d(0, 0, 0)';
        setTimeout(() => {
          card.style.transform = '';
          wrap.classList.remove('is-swiping', 'is-armed');
        }, 230);
      }
    };

    // Touch events (HP)
    wrap.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      onStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    wrap.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) return;
      onMove(e.touches[0].clientX, e.touches[0].clientY, e);
    }, { passive: false });

    wrap.addEventListener('touchend', onEnd);
    wrap.addEventListener('touchcancel', onEnd);

    // Mouse drag (Laptop, opsional jika ingin menggeser dengan mouse)
    wrap.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('button, a, input, textarea')) return;
      onStart(e.clientX, e.clientY);
      const handleMouseMove = (ev) => onMove(ev.clientX, ev.clientY, ev);
      const handleMouseUp = () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        onEnd();
      };
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    });
  });
}

function handleTugasCardClick(tugasId, event) {
  // Hindari membuka modal tepat setelah gesture swipe
  if (Date.now() - lastSwipeTimestamp < 320) return;
  if (event && event.target.closest('button, a')) return;
  openTugasDetail(tugasId);
}

async function handleQuickToggleTugas(tugasId, event) {
  if (event) event.stopPropagation();
  const tugas = dataTugas.find(item => item.id === tugasId);
  if (!tugas) return;
  const currentlyDone = isTugasDoneForMe(tugas);
  await toggleTugasStatus(tugasId, !currentlyDone);
}

// =====================================================
// 5. UPDATE STATUS SELESAI / BELUM (INDIVIDU & KELOMPOK)
// =====================================================
async function updateGroupSubmissionDb(group, markDone, customSubmitterName = null) {
  let userId = currentUser?.id || null;
  if (!userId) {
    const { data: { session } } = await sb.auth.getSession();
    userId = session?.user?.id || null;
  }

  const submitterName = markDone ? String(customSubmitterName || getMyDisplayName()).trim() : null;
  const nowIso = markDone ? new Date().toISOString() : null;

  const candidates = [
    {
      sudah_dikumpulkan: Boolean(markDone),
      nama_pengumpul: submitterName,
      dikumpulkan_oleh_user_id: markDone ? userId : null,
      dikumpulkan_at: nowIso
    },
    {
      sudah_dikumpulkan: Boolean(markDone),
      nama_pengumpul: submitterName
    },
    {
      sudah_dikumpulkan: Boolean(markDone),
      dikumpulkan_oleh: submitterName
    }
  ];

  for (const payload of candidates) {
    const { error } = await sb.from('tugas_kelompok').update(payload).eq('id', group.id);
    if (!error) {
      Object.assign(group, payload);
      return true;
    }
    if (!/column|schema cache/i.test(error.message || '')) {
      throw new Error(error.message);
    }
  }
  return false;
}

async function upsertPersonalProgresDb(tugasId, markDone) {
  if (!currentUser) return;
  const existing = getProgresRow(tugasId);

  if (existing) {
    if ('selesai' in existing) {
      const { error } = await sb.from('progres_tugas').update({ selesai: markDone }).eq('id', existing.id);
      if (error) throw new Error(error.message);
      existing.selesai = markDone;
    } else if (!markDone) {
      const { error } = await sb.from('progres_tugas').delete().eq('id', existing.id);
      if (error) throw new Error(error.message);
      dataProgres = dataProgres.filter(p => p.id !== existing.id);
    }
    return;
  }

  if (!markDone) return;

  let res = await sb
    .from('progres_tugas')
    .insert([{ user_id: currentUser.id, tugas_id: tugasId, selesai: true }])
    .select()
    .single();

  if (res.error && /column|schema cache/i.test(res.error.message || '')) {
    res = await sb
      .from('progres_tugas')
      .insert([{ user_id: currentUser.id, tugas_id: tugasId }])
      .select()
      .single();
  }

  if (res.error) throw new Error(res.error.message);
  if (res.data) dataProgres.push(res.data);
}

function openSubmitterPickerModal(tugasId) {
  const tugas = dataTugas.find(item => item.id === tugasId);
  const myGroup = tugas ? getMyGroupForTugas(tugas.id) : null;
  if (!tugas || !myGroup) return;

  submitterPickerTugasId = tugasId;
  const members = getMembersForGroup(myGroup.id).map(a => getMemberDisplay(a));
  const currentSubmitter = getGroupSubmitterName(myGroup) || getMyDisplayName();

  const chipsEl = document.getElementById('submitter-member-chips');
  const inp = document.getElementById('submitter-name-input');
  if (chipsEl) {
    chipsEl.innerHTML = members.map(m => `
      <button type="button" onclick="selectSubmitterChip('${escapeHtml(m.nama)}')"
        class="px-2.5 py-1.5 rounded-full text-[12px] font-medium bg-apple-bg dark:bg-apple-darkSurface hover:bg-apple-blue/15 hover:text-apple-blue dark:hover:text-apple-darkBlue text-apple-ink dark:text-apple-darkInk transition">
        ${escapeHtml(m.nama)}
      </button>
    `).join('');
  }
  if (inp) {
    inp.value = currentSubmitter;
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
  }
  document.getElementById('submitter-overlay')?.classList.remove('hidden');
}

function selectSubmitterChip(name) {
  const inp = document.getElementById('submitter-name-input');
  if (inp) {
    inp.value = name;
    inp.focus();
  }
}

function closeSubmitterModal() {
  document.getElementById('submitter-overlay')?.classList.add('hidden');
  submitterPickerTugasId = null;
}

async function confirmSubmitterModal() {
  if (!submitterPickerTugasId) return;
  const inp = document.getElementById('submitter-name-input');
  const name = String(inp?.value || '').trim();
  if (!name) {
    showToast(currentLang === 'en' ? 'Enter submitter name' : 'Ketik nama yang mengumpulkan', true);
    return;
  }
  const tid = submitterPickerTugasId;
  closeSubmitterModal();
  await toggleTugasStatus(tid, true, name);
}

async function toggleTugasStatus(tugasId, markDone, customSubmitterName = null) {
  const tugas = dataTugas.find(item => item.id === tugasId);
  if (!tugas) return;

  // Untuk tugas kelompok yang punya grup, saat menandai selesai tanpa nama pengumpul -> tampilkan pilihan/ketik pengumpul
  if (tugas.tipe === 'kelompok' && markDone && customSubmitterName === null) {
    const myGroup = getMyGroupForTugas(tugas.id);
    if (myGroup) {
      openSubmitterPickerModal(tugasId);
      return;
    }
  }

  try {
    if (tugas.tipe === 'kelompok') {
      const myGroup = getMyGroupForTugas(tugas.id);
      if (myGroup) {
        await updateGroupSubmissionDb(myGroup, markDone, customSubmitterName);
      }
    }

    await upsertPersonalProgresDb(tugasId, markDone);

    showToast(
      markDone
        ? (currentLang === 'en' ? 'Marked as completed' : 'Ditandai selesai')
        : (currentLang === 'en' ? 'Marked as incomplete' : 'Dikembalikan ke belum selesai')
    );

    renderTugas();
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    if (activeDetailTugasId === tugasId) renderTugasDetailBody();
  } catch (err) {
    showToast((currentLang === 'en' ? 'Failed to update: ' : 'Gagal mengubah status: ') + (err?.message || ''), true);
  }
}

// =====================================================
// 6. MODAL DETAIL TUGAS (3 TAB RAPI: DETAIL / KELOMPOK / DISKUSI)
// =====================================================
function openTugasDetail(tugasId, preferredTab = null) {
  const tugas = dataTugas.find(item => item.id === tugasId);
  if (!tugas) return;

  cleanupKelompokRealtime();
  activeDetailTugasId = tugasId;
  activeTugasTab = preferredTab || 'detail';
  showAddMemberPanel = false;
  resetDraftGroup(tugasId);

  const mk = dataMatkul.find(m => m.id === tugas.matkul_id);
  const mkEl = document.getElementById('td-matkul');
  const titleEl = document.getElementById('td-title');
  if (mkEl) mkEl.textContent = mk ? mk.nama_matkul : t('title_tugas');
  if (titleEl) titleEl.textContent = tugas.judul || 'Detail Tugas';

  const overlay = document.getElementById('tugas-detail-overlay');
  if (overlay) overlay.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');

  renderTugasDetailBody();

  if (tugas.tipe === 'kelompok') {
    reloadKelompokTablesOnly().then(() => {
      if (activeDetailTugasId !== tugasId) return;
      renderTugas();
      if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
      renderTugasDetailBody();
      const refreshedGroup = getMyGroupForTugas(tugas.id);
      if (refreshedGroup && String(activeChatGroupId) !== String(refreshedGroup.id)) {
        loadAndSubscribeGroupChat(refreshedGroup.id);
      }
    }).catch(() => {});
  }
}

function closeTugasDetailModal() {
  cleanupKelompokRealtime();
  activeDetailTugasId = null;
  activeGroupChats = [];
  activeChatGroupId = null;
  showAddMemberPanel = false;

  document.getElementById('tugas-detail-overlay')?.classList.add('hidden');
  const readerHidden = document.getElementById('reader-overlay')?.classList.contains('hidden') !== false;
  const drawerHidden = document.getElementById('side-drawer-overlay')?.classList.contains('hidden') !== false;
  if (readerHidden && drawerHidden) {
    document.body.classList.remove('overflow-hidden');
  }
}

function setTugasDetailTab(tab) {
  activeTugasTab = tab;
  renderTugasDetailBody();
  if (tab === 'diskusi') {
    requestAnimationFrame(() => scrollGroupChatToBottom(false));
  }
}

function setGroupSubMode(mode) {
  activeGroupSubMode = mode === 'gabung' ? 'gabung' : 'buat';
  renderTugasDetailBody();
}

function toggleAddMemberPanel() {
  showAddMemberPanel = !showAddMemberPanel;
  renderTugasDetailBody();
  if (showAddMemberPanel) {
    setTimeout(() => document.getElementById('td-add-member-search')?.focus(), 40);
  }
}

function renderTugasDetailBody() {
  const body = document.getElementById('td-body');
  if (!body || !activeDetailTugasId) return;

  const tugas = dataTugas.find(item => item.id === activeDetailTugasId);
  if (!tugas) return;

  const isKelompok = tugas.tipe === 'kelompok';
  const myGroup = isKelompok ? getMyGroupForTugas(tugas.id) : null;

  // Pastikan tab valid
  if (!isKelompok) activeTugasTab = 'detail';
  if (activeTugasTab === 'diskusi' && !myGroup) activeTugasTab = 'kelompok';

  // Atur padding & scroll area td-body sesuai tab (tab Diskusi butuh flex penuh)
  if (activeTugasTab === 'diskusi' && myGroup) {
    body.className = 'flex-1 flex flex-col min-h-0 overflow-hidden p-4 sm:p-5 gap-3';
  } else {
    body.className = 'flex-1 overflow-y-auto p-4 sm:p-5 space-y-4';
  }

  let tabsHtml = '';
  if (isKelompok) {
    const tabCols = myGroup ? 'grid-cols-3' : 'grid-cols-2';

    tabsHtml = `
      <div class="td-segmented ${tabCols} shrink-0">
        <button type="button" onclick="setTugasDetailTab('detail')" class="td-tab-btn ${activeTugasTab === 'detail' ? 'is-active' : ''}">
          <i class="ph ph-info text-[15px]"></i>
          <span>${t('tab_detail')}</span>
        </button>
        <button type="button" onclick="setTugasDetailTab('kelompok')" class="td-tab-btn ${activeTugasTab === 'kelompok' ? 'is-active' : ''}">
          <i class="ph ph-users-three text-[15px]"></i>
          <span>${t('tab_group')}</span>
        </button>
        ${myGroup ? `
          <button type="button" onclick="setTugasDetailTab('diskusi')" class="td-tab-btn ${activeTugasTab === 'diskusi' ? 'is-active' : ''}">
            <i class="ph ph-chats-circle text-[15px]"></i>
            <span>${t('tab_chat')}</span>
          </button>
        ` : ''}
      </div>
    `;
  }

  if (activeTugasTab === 'detail') {
    body.innerHTML = tabsHtml + buildTugasDetailTabHtml(tugas, myGroup);
  } else if (activeTugasTab === 'kelompok') {
    body.innerHTML = tabsHtml + buildTugasKelompokTabHtml(tugas, myGroup);
  } else if (activeTugasTab === 'diskusi' && myGroup) {
    body.innerHTML = tabsHtml + buildTugasDiskusiTabHtml(tugas, myGroup);
    requestAnimationFrame(() => scrollGroupChatToBottom(false));
  }
}

// =====================================================
// 6A. TAB 1: DETAIL TUGAS (RINGKAS & BERSIH)
// =====================================================
function buildTugasDetailTabHtml(tugas, myGroup) {
  const done = isTugasDoneForMe(tugas);
  const isKelompok = tugas.tipe === 'kelompok';
  const submitter = myGroup ? getGroupSubmitterName(myGroup) : '';
  const leader = myGroup ? getGroupLeaderInfo(myGroup) : { nama: '' };

  const statusPill = done
    ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-apple-green/15 dark:bg-apple-green/25 text-[#248A3D] dark:text-[#30D158] text-[12px] font-semibold">
         <i class="ph-fill ph-check-circle text-[14px]"></i> ${t('tugas_selesai')}
       </span>`
    : `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-apple-orange/15 dark:bg-apple-orange/25 text-[#C96A00] dark:text-[#FFB340] text-[12px] font-semibold">
         <i class="ph-fill ph-clock text-[14px]"></i> ${t('tugas_belum')}
       </span>`;

  const fileCard = tugas.file_url
    ? `<div class="rounded-[16px] p-3.5 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
         <div class="flex items-center gap-3 min-w-0">
           <div class="w-10 h-10 rounded-[12px] bg-apple-blue/12 dark:bg-apple-darkBlue/25 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0">
             <i class="ph-fill ph-file-text text-[20px]"></i>
           </div>
           <div class="min-w-0">
             <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(tugas.file_name || 'Lampiran Soal')}</div>
             <div class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted">${tugas.file_size ? formatFileSize(tugas.file_size) : 'File Soal'}</div>
           </div>
         </div>
         <div class="flex items-center gap-1.5 shrink-0">
           <a href="${escapeHtml(tugas.file_url)}" target="_blank" rel="noopener"
             class="px-3.5 py-2 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[12px] font-semibold flex items-center gap-1 transition">
             <i class="ph-bold ph-download-simple text-[14px]"></i> ${t('download')}
           </a>
         </div>
       </div>`
    : '';

  const groupQuickCard = isKelompok
    ? (myGroup
        ? `<div class="rounded-[16px] p-3.5 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
             <div class="min-w-0">
               <div class="text-[11px] font-semibold uppercase tracking-wider text-apple-muted dark:text-apple-darkMuted">${t('tab_group')}</div>
               <div class="text-[14px] font-semibold text-apple-ink dark:text-apple-darkInk truncate mt-0.5">${escapeHtml(myGroup.nama_kelompok)}</div>
               ${leader.nama ? `<div class="text-[11.5px] text-apple-sub dark:text-apple-darkSub truncate mt-0.5">${t('leader')}: ${escapeHtml(leader.nama)}</div>` : ''}
             </div>
             <button type="button" onclick="setTugasDetailTab('diskusi')"
               class="px-3.5 py-2 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/25 text-apple-blue dark:text-apple-darkBlue text-[12px] font-semibold flex items-center gap-1.5 shrink-0 transition">
               <i class="ph-fill ph-chats-circle text-[15px]"></i> ${t('tab_chat')}
             </button>
           </div>`
        : `<button type="button" onclick="setTugasDetailTab('kelompok')"
             class="w-full rounded-[16px] p-3.5 bg-purple-500/10 dark:bg-purple-400/15 border border-purple-500/20 text-left flex items-center justify-between gap-3 transition hover:bg-purple-500/15">
             <div>
               <div class="text-[13.5px] font-semibold text-purple-700 dark:text-purple-300">
                 ${currentLang === 'en' ? 'Not in a group yet' : 'Belum tergabung di kelompok'}
               </div>
               <div class="text-[12px] text-apple-sub dark:text-apple-darkSub mt-0.5">
                 ${currentLang === 'en' ? 'Tap here to create or join a group.' : 'Ketuk untuk buat atau gabung kelompok.'}
               </div>
             </div>
             <i class="ph-bold ph-arrow-right text-purple-600 dark:text-purple-300 text-[16px] shrink-0"></i>
           </button>`)
    : '';

  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          ${statusPill}
          <span class="px-2.5 py-1 rounded-full text-[12px] font-semibold ${
            isKelompok
              ? 'bg-purple-500/12 dark:bg-purple-400/20 text-purple-600 dark:text-purple-300'
              : 'bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue'
          }">
            ${isKelompok ? t('kelompok') : t('individu')}
          </span>
        </div>
        <div class="text-[12.5px] font-medium text-apple-sub dark:text-apple-darkSub flex items-center gap-1.5">
          <i class="ph ph-calendar-blank text-[15px]"></i>
          <span>${escapeHtml(formatDeadline(tugas.deadline))}</span>
        </div>
      </div>

      <div class="rounded-[16px] p-4 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.05] dark:border-white/[0.07]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-apple-muted dark:text-apple-darkMuted mb-1.5">
          ${currentLang === 'en' ? 'Description' : 'Instruksi / Deskripsi'}
        </div>
        <p class="text-[14px] text-apple-ink dark:text-apple-darkInk whitespace-pre-line leading-relaxed break-words">
          ${tugas.deskripsi ? linkifyHtml(tugas.deskripsi) : `<span class="text-apple-muted dark:text-apple-darkMuted italic">${currentLang === 'en' ? 'No additional description.' : 'Tidak ada deskripsi tambahan.'}</span>`}
        </p>
      </div>

      ${fileCard}
      ${groupQuickCard}

      ${done && submitter ? `
        <div class="rounded-[14px] px-4 py-3 bg-apple-green/12 dark:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158] text-[13px] font-medium flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <i class="ph-fill ph-check-circle text-[17px] shrink-0"></i>
            <span class="truncate">${t('submitted_by')}: <strong>${escapeHtml(submitter)}</strong></span>
          </div>
          ${myGroup ? `<button type="button" onclick="openSubmitterPickerModal(${tugas.id})" class="px-2.5 py-1 rounded-full bg-white/70 dark:bg-black/25 text-[11.5px] font-semibold shrink-0 hover:opacity-80 transition">Ubah</button>` : ''}
        </div>
      ` : ''}

      <button type="button" onclick="toggleTugasStatus(${tugas.id}, ${done ? 'false' : 'true'})"
        class="w-full py-3 rounded-[14px] font-semibold text-[14.5px] flex items-center justify-center gap-2 transition active:scale-[0.99] ${
          done
            ? 'bg-apple-red/12 hover:bg-apple-red/20 text-apple-red'
            : 'bg-apple-green hover:bg-[#2DB84E] text-white shadow-sm'
        }">
        <i class="ph-bold ${done ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-[18px]"></i>
        <span>${done ? t('mark_undone') : (isKelompok && myGroup ? t('i_submitted') : t('mark_done'))}</span>
      </button>
    </div>
  `;
}

// =====================================================
// 6B. TAB 2: KELOMPOK (BUAT + PILIH KETUA / GABUNG / KELOLA)
// =====================================================
function resetDraftGroup(tugasId) {
  draftGroupName = '';
  draftGroupMembers = [];
  const myEmail = getMyEmailLower();
  if (myEmail) {
    draftGroupMembers.push({
      mahasiswa_id: getMyMahasiswaId(),
      email: myEmail,
      nama: getMyDisplayName(),
      nim: getMyNim()
    });
  }
  draftLeaderEmail = '';

  const existingGroups = getGroupsForTugas(tugasId);
  activeGroupSubMode = existingGroups.length > 0 ? 'gabung' : 'buat';
}

function buildTugasKelompokTabHtml(tugas, myGroup) {
  if (!myGroup) {
    return buildNoGroupPanelHtml(tugas);
  }
  return buildMyGroupPanelHtml(tugas, myGroup);
}

function buildNoGroupPanelHtml(tugas) {
  const existingGroups = getGroupsForTugas(tugas.id);
  const subTabCls = (act) => act
    ? 'py-2 rounded-[10px] text-[13px] font-semibold bg-apple-ink dark:bg-white text-white dark:text-apple-ink transition'
    : 'py-2 rounded-[10px] text-[13px] font-medium bg-apple-bg dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub transition';

  const switcher = `
    <div class="grid grid-cols-2 gap-2">
      <button type="button" onclick="setGroupSubMode('buat')" class="${subTabCls(activeGroupSubMode === 'buat')}">
        <i class="ph-bold ph-plus mr-1"></i> ${t('create_group')}
      </button>
      <button type="button" onclick="setGroupSubMode('gabung')" class="${subTabCls(activeGroupSubMode === 'gabung')}">
        <i class="ph-bold ph-sign-in mr-1"></i> ${t('join_group')} (${existingGroups.length})
      </button>
    </div>
  `;

  if (activeGroupSubMode === 'buat') {
    const memberRows = draftGroupMembers.map(m => {
      const isLeader = m.email === draftLeaderEmail;
      const isMe = m.email === getMyEmailLower();
      return `
        <div class="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-apple-darkCard border ${
          isLeader ? 'border-apple-orange/50' : 'border-black/[0.06] dark:border-white/[0.08]'
        }">
          <div class="min-w-0 flex-1">
            <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(m.nama)}${isMe ? (currentLang === 'en' ? ' (You)' : ' (Kamu)') : ''}</div>
            ${m.nim ? `<div class="text-[11px] text-apple-muted dark:text-apple-darkMuted mt-0.5">${escapeHtml(m.nim)}</div>` : ''}
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${isLeader
              ? `<button type="button" onclick="setDraftGroupLeader('')" title="Hapus ketua"
                   class="leader-badge shrink-0 hover:opacity-80 transition cursor-pointer">
                   <i class="ph-fill ph-crown text-[12px]"></i> ${t('leader')} <i class="ph-bold ph-x text-[10px] ml-0.5 opacity-70"></i>
                 </button>`
              : `<button type="button" onclick="setDraftGroupLeader('${escapeHtml(m.email)}')" title="${t('set_leader')}"
                   class="px-2.5 py-1 rounded-full text-[11.5px] font-semibold transition flex items-center gap-1 bg-black/[0.05] dark:bg-white/[0.08] text-apple-sub dark:text-apple-darkSub hover:bg-apple-orange/15 hover:text-[#C96A00] dark:hover:text-[#FFB340]">
                   <i class="ph ph-crown text-[13px]"></i>
                   <span>${t('set_leader')}</span>
                 </button>`
            }
            ${!isMe ? `
              <button type="button" onclick="removeDraftGroupMember('${escapeHtml(m.email)}')" aria-label="Hapus anggota"
                class="w-7 h-7 rounded-full hover:bg-apple-red/12 text-apple-muted hover:text-apple-red flex items-center justify-center transition">
                <i class="ph-bold ph-x text-[12px]"></i>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="space-y-4">
        ${switcher}

        <form onsubmit="handleCreateGroupSubmit(event)" class="space-y-4">
          <div>
            <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1.5">
              ${currentLang === 'en' ? 'Group Name' : 'Nama Kelompok'}
            </label>
            <input id="draft-group-name" type="text" required maxlength="60"
              value="${escapeHtml(draftGroupName)}"
              oninput="draftGroupName = this.value"
              class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" />
          </div>

          <div class="relative" id="draft-member-wrap">
            <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1.5">
              ${currentLang === 'en' ? 'Add Members (Optional)' : 'Tambah Anggota (Opsional)'}
            </label>
            <div class="relative">
              <input id="draft-member-search" type="text" autocomplete="off"
                oninput="handleDraftMemberSearch(this.value)"
                onfocus="handleDraftMemberSearch(this.value)"
                onkeydown="if (event.key === 'Escape') closeMemberDropdown('draft')"
                class="apple-input w-full pl-3.5 pr-10 py-2.5 rounded-[12px] text-[14px]" />
              <button id="draft-member-close-btn" type="button" onmousedown="event.preventDefault()" onclick="closeMemberDropdown('draft', true)" aria-label="Tutup daftar"
                class="hidden absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white flex items-center justify-center transition">
                <i class="ph-bold ph-x text-[12px]"></i>
              </button>
            </div>
            <div id="draft-member-dropdown" class="hidden absolute left-0 right-0 top-full mt-1 z-30 max-h-44 overflow-y-auto rounded-[14px] bg-white dark:bg-[#252528] border border-black/[0.10] dark:border-white/[0.12] shadow-xl p-1"></div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">
                ${currentLang === 'en' ? 'Members (Leader Optional)' : 'Daftar Anggota (Ketua Opsional)'} (${draftGroupMembers.length})
              </span>
              <span class="text-[11px] text-apple-muted dark:text-apple-darkMuted">
                <i class="ph-fill ph-crown text-apple-orange"></i> ${currentLang === 'en' ? 'Tap crown for leader' : 'Ketuk mahkota = Ketua'}
              </span>
            </div>
            <div class="space-y-2">${memberRows}</div>
          </div>

          <button id="create-group-submit-btn" type="submit"
            class="w-full py-3 rounded-[14px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14.5px] transition disabled:opacity-60">
            ${t('create_group')}
          </button>
        </form>
      </div>
    `;
  }

  // Sub-mode: Gabung Kelompok
  const groupCards = existingGroups.length === 0
    ? `<div class="rounded-[16px] p-8 text-center bg-apple-bg dark:bg-apple-darkSurface text-[13.5px] text-apple-muted dark:text-apple-darkMuted">
         ${currentLang === 'en' ? 'No groups created yet for this task.' : 'Belum ada kelompok dibuat untuk tugas ini.'}
       </div>`
    : existingGroups.map(g => {
        const members = getMembersForGroup(g.id);
        const leader = getGroupLeaderInfo(g, members);
        const memberNames = members.map(a => getMemberDisplay(a).nama.split(' ')[0]).join(', ');
        return `
          <div class="rounded-[16px] p-4 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
            ${typeof renderGroupAvatarHtml === 'function' ? renderGroupAvatarHtml(g.foto_url, g.nama_kelompok, 'w-11 h-11', 'text-[19px]') : ''}
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-semibold text-[14.5px] text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(g.nama_kelompok)}</span>
                <span class="text-[11px] px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-apple-sub dark:text-apple-darkSub font-medium">
                  ${members.length} ${currentLang === 'en' ? 'members' : 'anggota'}
                </span>
              </div>
              ${leader.nama ? `
                <div class="mt-1 flex items-center gap-1 text-[12px] text-[#C96A00] dark:text-[#FFB340] font-medium">
                  <i class="ph-fill ph-crown text-[12px]"></i>
                  <span class="truncate">${t('leader')}: ${escapeHtml(leader.nama)}</span>
                </div>
              ` : ''}
              ${memberNames ? `<div class="text-[12px] text-apple-muted dark:text-apple-darkMuted mt-0.5 truncate">${escapeHtml(memberNames)}</div>` : ''}
            </div>
            <button type="button" onclick="joinExistingGroup('${escapeHtml(g.id)}')"
              class="px-4 py-2 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[12.5px] font-semibold shrink-0 transition">
              ${currentLang === 'en' ? 'Join' : 'Gabung'}
            </button>
          </div>
        `;
      }).join('');

  return `
    <div class="space-y-4">
      ${switcher}
      <div class="space-y-2.5">${groupCards}</div>
    </div>
  `;
}

function buildMyGroupPanelHtml(tugas, myGroup) {
  const members = getMembersForGroup(myGroup.id);
  const leader = getGroupLeaderInfo(myGroup, members);
  const submitted = isGroupSubmitted(myGroup);
  const submitter = getGroupSubmitterName(myGroup);

  const memberListHtml = members.map(a => {
    const info = getMemberDisplay(a);
    const isLeader = leader.email && info.email === leader.email;
    const isMe = info.email === getMyEmailLower();
    const initials = info.nama.split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();

    return `
      <div class="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[14px] bg-white dark:bg-apple-darkCard border ${
        isLeader ? 'border-apple-orange/45' : 'border-black/[0.06] dark:border-white/[0.08]'
      }">
        <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${escapeHtml(info.email || info.id || '')}')"
          class="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:opacity-85 transition">
          ${info.foto_url
            ? `<img src="${escapeHtml(info.foto_url)}" alt="${escapeHtml(info.nama)}" class="w-8 h-8 rounded-full object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.12]" />`
            : `<div class="w-8 h-8 rounded-full ${
                isLeader
                  ? 'bg-apple-orange/15 text-[#C96A00] dark:text-[#FFB340]'
                  : 'bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk'
              } text-[11.5px] font-bold flex items-center justify-center shrink-0">${escapeHtml(initials)}</div>`
          }
          <div class="min-w-0 flex-1">
            <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(info.nama)}${isMe ? (currentLang === 'en' ? ' (You)' : ' (Kamu)') : ''}</div>
            ${info.nim ? `<div class="text-[11px] text-apple-muted dark:text-apple-darkMuted mt-0.5">${escapeHtml(info.nim)}</div>` : ''}
          </div>
        </button>
        ${isLeader
          ? `<button type="button" onclick="setExistingGroupLeader('${escapeHtml(myGroup.id)}', '', '')" title="Hapus ketua"
               class="leader-badge shrink-0 hover:opacity-80 transition cursor-pointer">
               <i class="ph-fill ph-crown text-[12px]"></i> ${t('leader')} <i class="ph-bold ph-x text-[10px] ml-0.5 opacity-70"></i>
             </button>`
          : `<button type="button" onclick="setExistingGroupLeader('${escapeHtml(myGroup.id)}', '${escapeHtml(info.email)}', '${escapeHtml(info.nama)}')"
               title="${t('set_leader')}"
               class="px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-apple-orange/15 text-apple-sub dark:text-apple-darkSub hover:text-[#C96A00] dark:hover:text-[#FFB340] text-[11px] font-semibold flex items-center gap-1 shrink-0 transition">
               <i class="ph ph-crown text-[13px]"></i>
               <span>${t('set_leader')}</span>
             </button>`
        }
      </div>
    `;
  }).join('');

  return `
    <div class="space-y-4">
      <!-- Ringkasan Kartu Kelompok -->
      <div class="rounded-[18px] p-4 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <button type="button" onclick="${myGroup.foto_url ? `if (typeof openAvatarLightbox === 'function') openAvatarLightbox('${escapeHtml(myGroup.foto_url)}', '${escapeHtml(myGroup.nama_kelompok)}')` : `if (typeof openEditGroupModal === 'function') openEditGroupModal('${escapeHtml(myGroup.id)}')`}"
            class="shrink-0 active:scale-95 transition">
            ${typeof renderGroupAvatarHtml === 'function' ? renderGroupAvatarHtml(myGroup.foto_url, myGroup.nama_kelompok, 'w-12 h-12', 'text-[22px]') : ''}
          </button>
          <div class="min-w-0 flex-1">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-apple-muted dark:text-apple-darkMuted">
              ${currentLang === 'en' ? 'Your Group' : 'Kelompok Kamu'}
            </div>
            <h4 class="text-[16.5px] font-bold text-apple-ink dark:text-apple-darkInk truncate mt-0.5">${escapeHtml(myGroup.nama_kelompok)}</h4>
            ${leader.nama ? `
              <div class="mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#C96A00] dark:text-[#FFB340]">
                <i class="ph-fill ph-crown text-[13px]"></i>
                <span class="truncate">${t('leader')}: ${escapeHtml(leader.nama)}</span>
              </div>
            ` : ''}
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="if (typeof openEditGroupModal === 'function') openEditGroupModal('${escapeHtml(myGroup.id)}')" title="Edit kelompok"
            class="w-9 h-9 rounded-full bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] text-apple-sub dark:text-apple-darkSub hover:text-apple-blue dark:hover:text-apple-darkBlue flex items-center justify-center transition">
            <i class="ph-bold ph-pencil-simple text-[15px]"></i>
          </button>
          <button type="button" onclick="toggleAddMemberPanel()"
            class="px-3 py-2 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/25 hover:bg-apple-blue/20 text-apple-blue dark:text-apple-darkBlue text-[12px] font-semibold flex items-center gap-1 transition">
            <i class="ph-bold ${showAddMemberPanel ? 'ph-x' : 'ph-user-plus'} text-[14px]"></i>
            <span>${showAddMemberPanel ? t('cancel') : (currentLang === 'en' ? 'Member' : 'Anggota')}</span>
          </button>
        </div>
      </div>

      <!-- Panel Tambah Anggota (Muncul hanya saat diklik agar rapi) -->
      ${showAddMemberPanel ? `
        <div class="relative rounded-[16px] p-3.5 bg-apple-blue/[0.06] dark:bg-apple-darkBlue/15 border border-apple-blue/20" id="td-add-member-wrap">
          <label class="block text-[12px] font-semibold text-apple-blue dark:text-apple-darkBlue mb-1.5">
            ${currentLang === 'en' ? 'Add teammate to group' : 'Tambah teman ke kelompok'}
          </label>
          <div class="relative">
            <input id="td-add-member-search" type="text" autocomplete="off"
              oninput="handleAddExistingMemberSearch(this.value)"
              onfocus="handleAddExistingMemberSearch(this.value)"
              onkeydown="if (event.key === 'Escape') closeMemberDropdown('existing')"
              class="apple-input w-full pl-3.5 pr-10 py-2 rounded-[11px] text-[14px]" />
            <button id="td-add-member-close-btn" type="button" onmousedown="event.preventDefault()" onclick="closeMemberDropdown('existing', true)" aria-label="Tutup daftar"
              class="hidden absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white flex items-center justify-center transition">
              <i class="ph-bold ph-x text-[12px]"></i>
            </button>
          </div>
          <div id="td-add-member-dropdown" class="hidden mt-1.5 max-h-40 overflow-y-auto rounded-[12px] bg-white dark:bg-[#252528] border border-black/[0.08] dark:border-white/[0.12] shadow-lg p-1"></div>
        </div>
      ` : ''}

      <!-- Daftar Anggota -->
      <div class="space-y-2">
        <div class="flex items-center justify-between px-1">
          <span class="text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">
            ${currentLang === 'en' ? 'Members' : 'Anggota'} (${members.length})
          </span>
        </div>
        <div class="space-y-2">${memberListHtml}</div>
      </div>

      <!-- Aksi Pengumpulan & Keluar -->
      <div class="pt-1 space-y-2.5">
        ${submitted && submitter ? `
          <div class="rounded-[14px] px-4 py-3 bg-apple-green/12 dark:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158] text-[13px] font-medium flex items-center gap-2">
            <i class="ph-fill ph-check-circle text-[17px] shrink-0"></i>
            <span>${t('submitted_by')}: <strong>${escapeHtml(submitter)}</strong></span>
          </div>
        ` : ''}

        <button type="button" onclick="toggleTugasStatus(${tugas.id}, ${submitted ? 'false' : 'true'})"
          class="w-full py-3 rounded-[14px] font-semibold text-[14px] flex items-center justify-center gap-2 transition ${
            submitted
              ? 'bg-apple-red/12 hover:bg-apple-red/20 text-apple-red'
              : 'bg-apple-green hover:bg-[#2DB84E] text-white shadow-sm'
          }">
          <i class="ph-bold ${submitted ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-[17px]"></i>
          <span>${submitted ? t('mark_undone') : t('i_submitted')}</span>
        </button>

        <button type="button" onclick="leaveCurrentGroup('${escapeHtml(myGroup.id)}')"
          class="w-full py-2.5 rounded-[12px] text-[13px] font-semibold text-apple-red hover:bg-apple-red/10 transition">
          ${currentLang === 'en' ? 'Leave Group' : 'Keluar dari Kelompok'}
        </button>
      </div>
    </div>
  `;
}

// =====================================================
// 6C. TAB 3: DISKUSI KELOMPOK REAL-TIME (@teman & @dossiq)
// =====================================================
function buildTugasDiskusiTabHtml(tugas, myGroup) {
  const myEmail = getMyEmailLower();

  const chatRows = activeGroupChats.length === 0
    ? `<div class="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-6 text-apple-muted dark:text-apple-darkMuted">
         <i class="ph ph-chats-circle text-3xl mb-2 opacity-70"></i>
         <div class="text-[13.5px] font-medium">${currentLang === 'en' ? 'Start group discussion' : 'Mulai diskusi kelompok'}</div>
       </div>`
    : activeGroupChats.map(msg => buildGroupChatBubbleHtml(msg, myEmail)).join('');

  return `
    <div class="flex-1 flex flex-col min-h-0 gap-2.5">
      <div id="td-chat-messages" class="flex-1 overflow-y-auto px-1 py-1 space-y-3 min-h-0">
        ${chatRows}
      </div>

      <div class="shrink-0 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
        <form onsubmit="handleGroupChatSubmit(event)" class="flex items-end gap-2">
          <textarea id="td-chat-input" rows="1"
            oninput="autoResizeTextarea(this)"
            onkeydown="handleGroupChatKeydown(event)"
            placeholder="${currentLang === 'en' ? 'Write a message...' : 'Tulis pesan...'}"
            class="apple-input flex-1 px-3.5 py-2.5 rounded-[18px] text-[14.5px] resize-none max-h-28 leading-snug"></textarea>
          <button id="td-chat-send-btn" type="submit" aria-label="Kirim"
            class="w-10 h-10 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition">
            <i class="ph-bold ph-paper-plane-right text-[17px]"></i>
          </button>
        </form>
      </div>
    </div>
  `;
}

function buildGroupChatBubbleHtml(msg, myEmail) {
  const isAi = Boolean(
    msg.is_ai ||
    msg.role === 'assistant' ||
    msg.role === 'model' ||
    String(msg.sender_email || '').toLowerCase() === 'ai@dossiq.app'
  );
  const myUserId = currentUser?.id ? String(currentUser.id) : '';
  const senderUid = msg.sender_user_id ? String(msg.sender_user_id) : '';
  const senderEmail = String(msg.sender_email || '').trim().toLowerCase();
  const isMe = !isAi && (
    (myUserId && senderUid && senderUid === myUserId) ||
    (senderEmail && myEmail && senderEmail === myEmail)
  );
  const senderName = String(msg.sender_name || msg.sender_nama || msg.pengirim_nama || (isAi ? 'Dossiq AI' : 'Teman')).trim();
  const text = String(msg.content ?? msg.message ?? msg.pesan ?? '').trim();
  const timeStr = formatRelativeChatTime(msg.created_at);

  if (isAi) {
    return `
      <div class="flex items-start gap-2.5">
        <div class="no-save-wrap w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5">
          <img src="icon-ai.png" alt="Dossiq" draggable="false"
            onerror="this.onerror=null; this.src='icon.png';"
            oncontextmenu="return false;"
            class="no-save-img w-6 h-6 object-contain" />
        </div>
        <div class="max-w-[85%] rounded-[18px] rounded-tl-[6px] px-3.5 py-2.5 bg-apple-blue/[0.08] dark:bg-apple-darkBlue/15 border border-apple-blue/15">
          <div class="flex items-center justify-between gap-3 mb-1">
            <span class="text-[11.5px] font-bold text-apple-blue dark:text-apple-darkBlue">Dossiq AI</span>
            <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted">${escapeHtml(timeStr)}</span>
          </div>
          <div class="ai-markdown text-[13.5px] text-apple-ink dark:text-apple-darkInk">${renderSafeMarkdown(text)}</div>
        </div>
      </div>
    `;
  }

  if (isMe) {
    return `
      <div class="flex flex-col items-end">
        <div class="max-w-[82%] rounded-[18px] rounded-br-[6px] px-3.5 py-2.5 bg-apple-blue dark:bg-apple-darkBlue text-white text-[14px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${escapeHtml(text)}</div>
        <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted mt-1 px-1">${escapeHtml(timeStr)}</span>
      </div>
    `;
  }

  const senderMhs = (typeof findStudentForProfile === 'function')
    ? (findStudentForProfile(senderEmail) || findStudentForProfile(senderName))
    : null;
  const liveSenderName = senderMhs && typeof getDisplayNameFor === 'function'
    ? getDisplayNameFor(senderMhs, senderName)
    : senderName;
  const profileArg = senderMhs ? String(senderMhs.id) : escapeHtml(senderEmail || senderName);
  const senderAvatarHtml = typeof renderAvatarCircleHtml === 'function'
    ? renderAvatarCircleHtml(senderMhs?.foto_url, liveSenderName, 'w-7 h-7', 'text-[10px]')
    : '';

  return `
    <div class="flex items-end gap-2">
      <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${profileArg}')" class="shrink-0 mb-4 active:scale-95 transition">
        ${senderAvatarHtml}
      </button>
      <div class="flex flex-col items-start min-w-0 max-w-[80%]">
        <div class="rounded-[18px] rounded-bl-[6px] px-3.5 py-2.5 bg-apple-bg dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk">
          <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${profileArg}')"
            class="text-[11.5px] font-semibold text-apple-blue dark:text-apple-darkBlue hover:underline mb-0.5 block text-left">
            ${escapeHtml(liveSenderName)}
          </button>
          <div class="text-[14px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${escapeHtml(text)}</div>
        </div>
        <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted mt-1 px-1">${escapeHtml(timeStr)}</span>
      </div>
    </div>
  `;
}

// =====================================================
// 7. LOGIKA BUAT KELOMPOK, PILIH KETUA, GABUNG, & KELUAR
// =====================================================
function getEmailsAlreadyInTugasGroups(tugasId) {
  const groupIds = new Set(getGroupsForTugas(tugasId).map(g => String(g.id)));
  const taken = new Set();
  dataKelompokAnggota.forEach(a => {
    if (groupIds.has(String(a.kelompok_id))) {
      taken.add(String(a.email || '').trim().toLowerCase());
    }
  });
  return taken;
}

function handleDraftMemberSearch(query) {
  const dd = document.getElementById('draft-member-dropdown');
  if (!dd || !activeDetailTugasId) return;

  const q = String(query || '').trim().toLowerCase();
  const taken = getEmailsAlreadyInTugasGroups(activeDetailTugasId);
  const draftEmails = new Set(draftGroupMembers.map(m => m.email));

  const matches = dataMahasiswa.filter(m => {
    const em = String(m.email || '').trim().toLowerCase();
    if (!em || draftEmails.has(em) || taken.has(em)) return false;
    if (!q) return true;
    return (m.nama || '').toLowerCase().includes(q) || (m.nim || '').toLowerCase().includes(q);
  }).slice(0, 10);

  if (matches.length === 0) {
    dd.innerHTML = `<div class="px-3 py-2 text-[12px] text-apple-muted">${currentLang === 'en' ? 'No available students found' : 'Tidak ada mahasiswa tersedia'}</div>`;
  } else {
    dd.innerHTML = matches.map(m => `
      <button type="button" onclick="addDraftGroupMember('${escapeHtml(String(m.email || '').toLowerCase())}')"
        class="w-full px-3 py-2 rounded-[10px] hover:bg-apple-blue/10 text-left flex items-center justify-between gap-2 transition">
        <span class="text-[13.5px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(m.nama)}</span>
        <span class="text-[11px] text-apple-muted shrink-0">${escapeHtml((m.nim || '').slice(-2))}</span>
      </button>
    `).join('');
  }
  dd.classList.remove('hidden');
  document.getElementById('draft-member-close-btn')?.classList.remove('hidden');
}

function closeMemberDropdown(which = 'all', clearInput = false) {
  if (which === 'draft' || which === 'all') {
    document.getElementById('draft-member-dropdown')?.classList.add('hidden');
    document.getElementById('draft-member-close-btn')?.classList.add('hidden');
    const inp = document.getElementById('draft-member-search');
    if (inp) {
      if (clearInput) inp.value = '';
      if (document.activeElement === inp) inp.blur();
    }
  }
  if (which === 'existing' || which === 'all') {
    document.getElementById('td-add-member-dropdown')?.classList.add('hidden');
    document.getElementById('td-add-member-close-btn')?.classList.add('hidden');
    const inp = document.getElementById('td-add-member-search');
    if (inp) {
      if (clearInput) inp.value = '';
      if (document.activeElement === inp) inp.blur();
    }
  }
}

function addDraftGroupMember(email) {
  const em = String(email || '').trim().toLowerCase();
  const mhs = findMahasiswaByEmail(em);
  if (!mhs || draftGroupMembers.some(m => m.email === em)) return;
  draftGroupMembers.push({
    mahasiswa_id: mhs.id,
    email: em,
    nama: mhs.nama,
    nim: mhs.nim || ''
  });
  renderTugasDetailBody();
}

function removeDraftGroupMember(email) {
  const em = String(email || '').trim().toLowerCase();
  if (em === getMyEmailLower()) return;
  draftGroupMembers = draftGroupMembers.filter(m => m.email !== em);
  if (draftLeaderEmail === em) {
    draftLeaderEmail = draftGroupMembers[0]?.email || '';
  }
  renderTugasDetailBody();
}

function setDraftGroupLeader(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!em) {
    draftLeaderEmail = '';
    renderTugasDetailBody();
    return;
  }
  if (!draftGroupMembers.some(m => m.email === em)) return;
  draftLeaderEmail = em;
  renderTugasDetailBody();
}

async function insertMemberRowSafe(kelompokId, tugasId, member) {
  const mhs = findMahasiswaByEmail(member.email);
  const mahasiswaId = member.mahasiswa_id ?? mhs?.id ?? null;
  if (mahasiswaId == null) {
    throw new Error(
      currentLang === 'en'
        ? `Student record not found for ${member.nama || member.email}`
        : `Data mahasiswa tidak ditemukan untuk ${member.nama || member.email}`
    );
  }

  const exactRow = {
    kelompok_id: Number(kelompokId),
    tugas_id: Number(tugasId),
    mahasiswa_id: Number(mahasiswaId),
    email: String(member.email || '').trim().toLowerCase(),
    nama: String(member.nama || mhs?.nama || 'Mahasiswa').trim(),
    nim: member.nim || mhs?.nim || null
  };

  const { error } = await sb.from('tugas_kelompok_anggota').insert([exactRow]);
  if (error) {
    throw new Error(error.message);
  }
}

async function handleCreateGroupSubmit(e) {
  e.preventDefault();
  if (!activeDetailTugasId) return;

  const nameInput = document.getElementById('draft-group-name');
  const namaKelompok = String(nameInput?.value || draftGroupName || '').trim();
  if (!namaKelompok) return;

  const btn = document.getElementById('create-group-submit-btn');
  if (btn) btn.disabled = true;

  let created = null;
  try {
    let userId = currentUser?.id || null;
    if (!userId) {
      const { data: { session } } = await sb.auth.getSession();
      userId = session?.user?.id || null;
    }
    if (!userId) {
      throw new Error(currentLang === 'en' ? 'Session expired. Please sign in again.' : 'Sesi login tidak ditemukan. Silakan masuk ulang.');
    }

    const leaderObj = draftLeaderEmail ? draftGroupMembers.find(m => m.email === draftLeaderEmail) : null;
    const ketuaEmail = leaderObj?.email || null;
    const ketuaNama = leaderObj?.nama || null;

    const payload = {
      tugas_id: Number(activeDetailTugasId),
      nama_kelompok: namaKelompok,
      created_by: userId,
      ketua_email: ketuaEmail,
      ketua_nama: ketuaNama,
      sudah_dikumpulkan: false
    };

    const res = await sb.from('tugas_kelompok').insert([payload]).select().single();
    if (res.error || !res.data) {
      throw new Error(res.error?.message || 'Gagal membuat kelompok');
    }
    created = res.data;

    // Tambahkan semua anggota draf dengan kolom wajib tugas_id & mahasiswa_id
    for (const member of draftGroupMembers) {
      await insertMemberRowSafe(created.id, activeDetailTugasId, member);
    }

    const invitedEmails = draftGroupMembers
      .map(m => m.email)
      .filter(em => em && em !== getMyEmailLower());
    if (invitedEmails.length > 0 && typeof notifyGroupEvent === 'function') {
      notifyGroupEvent({
        kelompokId: created.id,
        tugasId: activeDetailTugasId,
        targetEmails: invitedEmails,
        title: `Kelompok Baru · ${namaKelompok}`,
        body: `${getMyDisplayName()} menambahkanmu ke kelompok "${namaKelompok}".`
      }).catch(() => {});
    }

    await reloadKelompokTablesOnly();
    showToast(currentLang === 'en' ? 'Group created!' : 'Kelompok berhasil dibuat!');
    activeTugasTab = 'kelompok';
    renderTugas();
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    renderTugasDetailBody();
    await loadAndSubscribeGroupChat(created.id);
  } catch (err) {
    // Batalkan kelompok kosong jika gagal menambahkan anggota
    if (created?.id) {
      await sb.from('tugas_kelompok').delete().eq('id', created.id);
    }
    showToast((currentLang === 'en' ? 'Failed to create group: ' : 'Gagal membuat kelompok: ') + (err?.message || ''), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function joinExistingGroup(kelompokId) {
  const myEmail = getMyEmailLower();
  if (!myEmail || !activeDetailTugasId) return;

  try {
    await insertMemberRowSafe(kelompokId, activeDetailTugasId, {
      mahasiswa_id: getMyMahasiswaId(),
      email: myEmail,
      nama: getMyDisplayName(),
      nim: getMyNim()
    });
    await reloadKelompokTablesOnly();
    const joinedGrp = dataKelompok.find(g => String(g.id) === String(kelompokId));
    const otherMembers = getMembersForGroup(kelompokId)
      .map(a => String(a.email || '').trim().toLowerCase())
      .filter(em => em && em !== myEmail);
    if (otherMembers.length > 0 && typeof notifyGroupEvent === 'function') {
      notifyGroupEvent({
        kelompokId,
        tugasId: activeDetailTugasId,
        targetEmails: otherMembers,
        title: `Anggota Baru · ${joinedGrp?.nama_kelompok || 'Kelompok'}`,
        body: `${getMyDisplayName()} baru saja bergabung ke kelompokmu.`
      }).catch(() => {});
    }
    showToast(currentLang === 'en' ? 'Joined group!' : 'Berhasil bergabung ke kelompok!');
    renderTugas();
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    renderTugasDetailBody();
    await loadAndSubscribeGroupChat(kelompokId);
  } catch (err) {
    showToast((currentLang === 'en' ? 'Failed to join: ' : 'Gagal bergabung: ') + (err?.message || ''), true);
  }
}

function handleAddExistingMemberSearch(query) {
  const dd = document.getElementById('td-add-member-dropdown');
  if (!dd || !activeDetailTugasId) return;

  const q = String(query || '').trim().toLowerCase();
  const taken = getEmailsAlreadyInTugasGroups(activeDetailTugasId);

  const matches = dataMahasiswa.filter(m => {
    const em = String(m.email || '').trim().toLowerCase();
    if (!em || taken.has(em)) return false;
    if (!q) return true;
    return (m.nama || '').toLowerCase().includes(q) || (m.nim || '').toLowerCase().includes(q);
  }).slice(0, 8);

  if (matches.length === 0) {
    dd.innerHTML = `<div class="px-3 py-2 text-[12px] text-apple-muted">${currentLang === 'en' ? 'No available students' : 'Tidak ada mahasiswa tersedia'}</div>`;
  } else {
    dd.innerHTML = matches.map(m => `
      <button type="button" onclick="addMemberToMyGroup('${escapeHtml(String(m.email || '').toLowerCase())}')"
        class="w-full px-3 py-2 rounded-[9px] hover:bg-apple-blue/10 text-left flex items-center justify-between gap-2 transition">
        <span class="text-[13.5px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(m.nama)}</span>
        <span class="text-[11px] text-apple-muted shrink-0">${escapeHtml((m.nim || '').slice(-2))}</span>
      </button>
    `).join('');
  }
  dd.classList.remove('hidden');
  document.getElementById('td-add-member-close-btn')?.classList.remove('hidden');
}

async function addMemberToMyGroup(email) {
  if (!activeDetailTugasId) return;
  const myGroup = getMyGroupForTugas(activeDetailTugasId);
  const mhs = findMahasiswaByEmail(email);
  if (!myGroup || !mhs) return;

  try {
    await insertMemberRowSafe(myGroup.id, activeDetailTugasId, {
      mahasiswa_id: mhs.id,
      email: String(mhs.email).toLowerCase(),
      nama: mhs.nama,
      nim: mhs.nim || ''
    });
    showAddMemberPanel = false;
    if (typeof notifyGroupEvent === 'function') {
      notifyGroupEvent({
        kelompokId: myGroup.id,
        tugasId: activeDetailTugasId,
        targetEmails: [String(mhs.email).trim().toLowerCase()],
        title: `Undangan Kelompok · ${myGroup.nama_kelompok}`,
        body: `${getMyDisplayName()} menambahkanmu ke kelompok "${myGroup.nama_kelompok}".`
      }).catch(() => {});
    }
    await reloadKelompokTablesOnly();
    showToast(currentLang === 'en' ? `${mhs.nama} added` : `${mhs.nama} ditambahkan`);
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    renderTugasDetailBody();
  } catch (err) {
    showToast(err?.message || 'Gagal menambahkan anggota', true);
  }
}

async function setExistingGroupLeader(kelompokId, leaderEmail, leaderNama) {
  try {
    const nextEmail = leaderEmail ? String(leaderEmail).trim().toLowerCase() : null;
    const nextNama = leaderNama ? String(leaderNama).trim() : null;
    const { error } = await sb
      .from('tugas_kelompok')
      .update({ ketua_email: nextEmail, ketua_nama: nextNama })
      .eq('id', kelompokId);

    if (error) throw new Error(error.message);

    const g = dataKelompok.find(item => String(item.id) === String(kelompokId));
    if (g) {
      g.ketua_email = nextEmail;
      g.ketua_nama = nextNama;
    }
    showToast(
      nextNama
        ? (currentLang === 'en' ? `${nextNama} is now the group leader` : `${nextNama} dipilih sebagai Ketua Kelompok`)
        : (currentLang === 'en' ? 'Group leader removed' : 'Ketua kelompok dihapus (opsional)')
    );
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    renderTugasDetailBody();
  } catch (err) {
    showToast((currentLang === 'en' ? 'Failed to set leader: ' : 'Gagal mengatur ketua: ') + (err?.message || ''), true);
  }
}

async function leaveCurrentGroup(kelompokId) {
  const ok = await showConfirmDialog(
    currentLang === 'en' ? 'Leave this group?' : 'Keluar dari kelompok ini?',
    currentLang === 'en' ? 'Leave Group' : 'Keluar Kelompok',
    'OK'
  );
  if (!ok) return;

  try {
    const myEmail = getMyEmailLower();
    const { error } = await sb
      .from('tugas_kelompok_anggota')
      .delete()
      .eq('kelompok_id', kelompokId)
      .ilike('email', myEmail);

    if (error) throw new Error(error.message);

    // Jika tersisa 0 anggota, hapus kelompok kosongnya; jika ketua keluar, oper ke anggota pertama
    await reloadKelompokTablesOnly();
    const remaining = getMembersForGroup(kelompokId);
    if (remaining.length === 0) {
      await sb.from('tugas_kelompok').delete().eq('id', kelompokId);
      await reloadKelompokTablesOnly();
    } else {
      const grp = dataKelompok.find(g => String(g.id) === String(kelompokId));
      if (grp && String(grp.ketua_email || '').toLowerCase() === myEmail) {
        const nextLeader = getMemberDisplay(remaining[0]);
        await sb.from('tugas_kelompok').update({
          ketua_email: nextLeader.email,
          ketua_nama: nextLeader.nama
        }).eq('id', kelompokId);
        await reloadKelompokTablesOnly();
      }
    }

    cleanupKelompokRealtime();
    activeGroupChats = [];
    activeTugasTab = 'kelompok';
    resetDraftGroup(activeDetailTugasId);
    renderTugas();
    renderTugasDetailBody();
    showToast(currentLang === 'en' ? 'Left group' : 'Kamu keluar dari kelompok');
  } catch (err) {
    showToast(err?.message || 'Gagal keluar dari kelompok', true);
  }
}

async function reloadKelompokTablesOnly() {
  const [klpRes, angRes] = await Promise.all([
    sb.from('tugas_kelompok').select('*').order('created_at', { ascending: true }),
    sb.from('tugas_kelompok_anggota').select('*').order('added_at', { ascending: true })
  ]);
  dataKelompok = klpRes.data || [];
  dataKelompokAnggota = angRes.data || [];
}

// =====================================================
// 8. OBROLAN KELOMPOK REAL-TIME & @DOSSIQ
// =====================================================
function cleanupKelompokRealtime() {
  if (kelompokRealtimeChannel) {
    try { sb.removeChannel(kelompokRealtimeChannel); } catch (_) {}
    kelompokRealtimeChannel = null;
  }
  activeChatGroupId = null;
}

async function loadAndSubscribeGroupChat(kelompokId) {
  cleanupKelompokRealtime();
  activeChatGroupId = kelompokId;

  const { data } = await sb
    .from('tugas_kelompok_chat')
    .select('*')
    .eq('kelompok_id', kelompokId)
    .order('created_at', { ascending: true });

  activeGroupChats = data || [];
  if (activeDetailTugasId) renderTugasDetailBody();

  kelompokRealtimeChannel = sb
    .channel(`kelompok-chat-${kelompokId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'tugas_kelompok_chat',
        filter: `kelompok_id=eq.${kelompokId}`
      },
      (payload) => {
        const row = payload?.new;
        if (!row) return;
        if (activeGroupChats.some(m => String(m.id) === String(row.id))) return;
        activeGroupChats.push(row);
        if (activeTugasTab === 'diskusi') {
          appendGroupChatBubbleDom(row);
        } else if (activeDetailTugasId) {
          renderTugasDetailBody();
        }
      }
    )
    .subscribe();
}

function appendGroupChatBubbleDom(row) {
  const container = document.getElementById('td-chat-messages');
  if (!container) return;
  if (activeGroupChats.length === 1) {
    renderTugasDetailBody();
    return;
  }
  container.insertAdjacentHTML('beforeend', buildGroupChatBubbleHtml(row, getMyEmailLower()));
  scrollGroupChatToBottom(true);
}

function scrollGroupChatToBottom(smooth = true) {
  const box = document.getElementById('td-chat-messages');
  if (!box) return;
  try {
    box.scrollTo({ top: box.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  } catch (_) {
    box.scrollTop = box.scrollHeight;
  }
}

function insertGroupMention(handle) {
  const inp = document.getElementById('td-chat-input');
  if (!inp) return;
  const cur = inp.value;
  const spacer = cur && !cur.endsWith(' ') ? ' ' : '';
  inp.value = `${cur}${spacer}${handle} `;
  autoResizeTextarea(inp);
  inp.focus();
}

function handleGroupChatKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
    e.preventDefault();
    e.target.form?.requestSubmit();
  }
}

async function insertGroupChatRowSafe(kelompokId, senderEmail, senderName, text, isAi) {
  let senderUserId = null;
  if (!isAi) {
    senderUserId = currentUser?.id || null;
    if (!senderUserId) {
      const { data: { session } } = await sb.auth.getSession();
      senderUserId = session?.user?.id || null;
    }
  }

  const exactRow = {
    kelompok_id: Number(kelompokId),
    sender_user_id: isAi ? null : senderUserId,
    sender_name: String(senderName || (isAi ? 'Dossiq AI' : 'Mahasiswa')).trim(),
    content: String(text || '').trim(),
    is_ai: Boolean(isAi)
  };

  const { data, error } = await sb
    .from('tugas_kelompok_chat')
    .insert([exactRow])
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

async function handleGroupChatSubmit(e) {
  e.preventDefault();
  if (isSendingGroupChat || !activeChatGroupId) return;

  const inp = document.getElementById('td-chat-input');
  const btn = document.getElementById('td-chat-send-btn');
  const text = (inp?.value || '').trim();
  if (!text) return;

  inp.value = '';
  inp.style.height = 'auto';
  isSendingGroupChat = true;
  if (btn) btn.disabled = true;

  try {
    const tugas = dataTugas.find(item => item.id === activeDetailTugasId);
    const myGroup = tugas ? getMyGroupForTugas(tugas.id) : dataKelompok.find(g => String(g.id) === String(activeChatGroupId));

    const saved = await insertGroupChatRowSafe(
      activeChatGroupId,
      getMyEmailLower(),
      getMyDisplayName(),
      text,
      false
    );
    if (saved && !activeGroupChats.some(m => String(m.id) === String(saved.id))) {
      activeGroupChats.push(saved);
      appendGroupChatBubbleDom(saved);
    }

    // Kirim Push Notification HP ke anggota kelompok lain (non-blocking)
    if (typeof notifyGroupChatSent === 'function') {
      notifyGroupChatSent({
        kelompokId: activeChatGroupId,
        tugasId: activeDetailTugasId,
        groupName: myGroup?.nama_kelompok || '',
        senderName: getMyDisplayName(),
        messageText: text
      }).catch(() => {});
    }

    // Jika pesan menyebut @dossiq, panggil AI dan simpan balasannya ke chat kelompok
    if (/@dossiq\b/i.test(text) && typeof callDossiqAiEndpoint === 'function') {
      const mk = tugas ? dataMatkul.find(m => m.id === tugas.matkul_id) : null;
      const recentHistory = activeGroupChats.slice(-8).map(m => ({
        role: (m.is_ai || String(m.sender_email || '').toLowerCase() === 'ai@dossiq.app') ? 'assistant' : 'user',
        content: `${m.sender_name || m.sender_nama || 'Mahasiswa'}: ${m.message ?? m.pesan ?? m.content ?? ''}`
      }));

      const contextPrompt = [
        `Konteks Tugas Kelompok: "${tugas?.judul || ''}" (${mk?.nama_matkul || ''}).`,
        tugas?.deskripsi ? `Instruksi tugas: ${tugas.deskripsi}` : '',
        myGroup ? `Kelompok: ${myGroup.nama_kelompok}` : '',
        `Pertanyaan dari ${getMyDisplayName()}: ${text.replace(/@dossiq\b/ig, '').trim() || text}`
      ].filter(Boolean).join('\n');

      try {
        const aiData = await callDossiqAiEndpoint({
          question: contextPrompt,
          messages: recentHistory,
          lang: currentLang,
          mode: 'group_chat'
        });
        const aiReply = String(aiData?.answer || aiData?.reply || aiData?.text || '').trim();
        if (aiReply) {
          const savedAi = await insertGroupChatRowSafe(activeChatGroupId, 'ai@dossiq.app', 'Dossiq AI', aiReply, true);
          if (savedAi && !activeGroupChats.some(m => String(m.id) === String(savedAi.id))) {
            activeGroupChats.push(savedAi);
            appendGroupChatBubbleDom(savedAi);
          }
          if (typeof notifyGroupChatSent === 'function') {
            notifyGroupChatSent({
              kelompokId: activeChatGroupId,
              tugasId: activeDetailTugasId,
              groupName: myGroup?.nama_kelompok || '',
              senderName: 'Dossiq AI',
              messageText: aiReply
            }).catch(() => {});
          }
        }
      } catch (aiErr) {
        showToast('Dossiq AI: ' + (aiErr?.message || 'gagal merespons'), true);
      }
    }
  } catch (err) {
    showToast((currentLang === 'en' ? 'Failed to send message: ' : 'Gagal mengirim pesan: ') + (err?.message || ''), true);
  } finally {
    isSendingGroupChat = false;
    if (btn) btn.disabled = false;
  }
}

// Tutup dropdown autocomplete anggota saat ketuk/klik di luar (termasuk iOS Safari)
function handleOutsideMemberDropdown(e) {
  const target = e.target;
  const w1 = document.getElementById('draft-member-wrap');
  const d1 = document.getElementById('draft-member-dropdown');
  if (d1 && !d1.classList.contains('hidden') && (!w1 || !w1.contains(target))) {
    closeMemberDropdown('draft');
  }
  const w2 = document.getElementById('td-add-member-wrap');
  const d2 = document.getElementById('td-add-member-dropdown');
  if (d2 && !d2.classList.contains('hidden') && (!w2 || !w2.contains(target))) {
    closeMemberDropdown('existing');
  }
}
document.addEventListener('pointerdown', handleOutsideMemberDropdown, true);
document.addEventListener('touchstart', handleOutsideMemberDropdown, { passive: true, capture: true });


// =====================================================
// 9. HALAMAN KELOMPOK SAYA (MENU SIDE DRAWER)
// =====================================================
function renderMyGroupsPage() {
  const list = document.getElementById('list-my-kelompok');
  const countEl = document.getElementById('kelompok-count');
  const badgeEl = document.getElementById('drawer-kelompok-badge');

  const matkulMap = new Map(dataMatkul.map(m => [m.id, m]));
  const groupTasks = dataTugas.filter(item => item.tipe === 'kelompok');

  const joined = [];
  const notJoined = [];
  groupTasks.forEach(tgs => {
    const grp = getMyGroupForTugas(tgs.id);
    if (grp) joined.push({ tugas: tgs, group: grp });
    else notJoined.push(tgs);
  });

  if (badgeEl) {
    badgeEl.textContent = String(joined.length);
    badgeEl.classList.toggle('hidden', joined.length === 0);
  }

  if (countEl) {
    countEl.textContent = currentLang === 'en'
      ? `${joined.length} active group(s)`
      : `${joined.length} kelompok diikuti`;
  }

  if (!list) return;

  if (groupTasks.length === 0) {
    list.innerHTML = `
      <div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">
        ${currentLang === 'en' ? 'No group tasks yet.' : 'Belum ada tugas kelompok.'}
      </div>
    `;
    return;
  }

  let html = '';

  if (joined.length > 0) {
    html += `<div class="space-y-3">` + joined.map(({ tugas, group }) => {
      const mk = matkulMap.get(tugas.matkul_id);
      const members = getMembersForGroup(group.id);
      const leader = getGroupLeaderInfo(group, members);
      const done = isTugasDoneForMe(tugas);
      return `
        <div class="apple-card rounded-[20px] p-4 sm:p-5 space-y-3">
          <div class="flex items-start gap-3">
            ${typeof renderGroupAvatarHtml === 'function' ? renderGroupAvatarHtml(group.foto_url, group.nama_kelompok, 'w-12 h-12', 'text-[22px]') : ''}
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${mk ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue">${escapeHtml(mk.nama_matkul)}</span>` : ''}
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${done ? 'bg-apple-green/15 text-[#248A3D] dark:text-[#30D158]' : 'bg-apple-orange/15 text-[#C96A00] dark:text-[#FFB340]'}">
                  ${done ? t('tugas_selesai') : t('tugas_belum')}
                </span>
              </div>
              <h3 class="font-bold text-[16.5px] text-apple-ink dark:text-apple-darkInk mt-1.5 truncate">${escapeHtml(group.nama_kelompok)}</h3>
              <div class="text-[13px] text-apple-sub dark:text-apple-darkSub truncate mt-0.5">${escapeHtml(tugas.judul)}</div>
              <div class="flex items-center flex-wrap gap-2.5 mt-2 text-[12px] text-apple-muted dark:text-apple-darkMuted">
                <span class="inline-flex items-center gap-1"><i class="ph ph-users text-[13px]"></i> ${members.length} anggota</span>
                ${leader.nama ? `<span class="inline-flex items-center gap-1 text-[#C96A00] dark:text-[#FFB340]"><i class="ph-fill ph-crown text-[12px]"></i> ${escapeHtml(leader.nama.split(' ')[0])}</span>` : ''}
                <span class="inline-flex items-center gap-1"><i class="ph ph-clock text-[13px]"></i> ${escapeHtml(formatDeadline(tugas.deadline))}</span>
              </div>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onclick="openTugasDetail(${tugas.id}, 'kelompok')"
              class="py-2 px-3 rounded-[12px] bg-apple-bg dark:bg-apple-darkSurface hover:bg-[#E5E5EA] dark:hover:bg-apple-darkHover text-apple-ink dark:text-apple-darkInk text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition">
              <i class="ph ph-users-three text-[15px]"></i> ${t('tab_group')}
            </button>
            <button type="button" onclick="openTugasDetail(${tugas.id}, 'diskusi')"
              class="py-2 px-3 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition">
              <i class="ph-fill ph-chats-circle text-[15px]"></i> ${t('tab_chat')}
            </button>
          </div>
        </div>
      `;
    }).join('') + `</div>`;
  } else {
    html += `
      <div class="apple-card rounded-[20px] p-7 text-center text-[13.5px] text-apple-muted dark:text-apple-darkMuted">
        ${currentLang === 'en' ? 'You have not joined any group yet.' : 'Kamu belum bergabung di kelompok mana pun.'}
      </div>
    `;
  }

  if (notJoined.length > 0) {
    html += `
      <div class="space-y-2.5 pt-2">
        <div class="px-1 text-[12px] font-semibold uppercase tracking-wider text-apple-sub dark:text-apple-darkSub">
          ${currentLang === 'en' ? 'Group Tasks Without a Group' : 'Tugas Kelompok Belum Punya Kelompok'} (${notJoined.length})
        </div>
        <div class="space-y-2.5">
          ${notJoined.map(tugas => {
            const mk = matkulMap.get(tugas.matkul_id);
            return `
              <button type="button" onclick="openTugasDetail(${tugas.id}, 'kelompok')"
                class="w-full apple-card rounded-[18px] p-4 text-left flex items-center justify-between gap-3 hover:border-purple-500/40 transition">
                <div class="min-w-0 flex-1">
                  ${mk ? `<div class="text-[11px] font-semibold text-apple-blue dark:text-apple-darkBlue truncate">${escapeHtml(mk.nama_matkul)}</div>` : ''}
                  <div class="font-semibold text-[14.5px] text-apple-ink dark:text-apple-darkInk truncate mt-0.5">${escapeHtml(tugas.judul)}</div>
                  <div class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted mt-0.5">${escapeHtml(formatDeadline(tugas.deadline))}</div>
                </div>
                <span class="px-3 py-1.5 rounded-full bg-purple-500/12 dark:bg-purple-400/20 text-purple-600 dark:text-purple-300 text-[12px] font-semibold shrink-0">
                  Buat / Gabung
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  list.innerHTML = html;
}

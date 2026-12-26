/* =====================================================
   DOSSIQ V2 — TUGAS.JS
   Daftar Tugas Dikelompokkan per Mata Kuliah (Belum/Selesai),
   Detail Tugas & Pratinjau File Soal, Sistem Kelompok,
   Diskusi Kelompok Real-Time (@teman & @dossiq),
   serta Sinkronisasi Status Selesai Otomatis.
   ===================================================== */

// =====================================================
// 1. STATE TUGAS & KELOMPOK
// =====================================================
let activeDetailTugasId = null;
let activeKelompokId = null;
let kelompokChatMessages = [];
let kelompokAiLoading = false;
let kelompokRealtimeChannel = null;
let selectedNewGroupMemberIds = [];
let addingMemberMode = false;

// =====================================================
// 2. FILTER & HELPER STATUS TUGAS
// =====================================================
function setTugasFilter(f) {
  tugasFilter = f;
  document.querySelectorAll('.tfilter-btn').forEach(btn => {
    btn.className = btn.dataset.tfilter === f
      ? 'tfilter-btn py-1.5 rounded-[9px] text-[13px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition'
      : 'tfilter-btn py-1.5 rounded-[9px] text-[13px] font-medium text-apple-sub dark:text-apple-darkSub transition';
  });
  renderTugas();
}

function getMyGroupForTugas(tugasId) {
  const myEmail = (currentUser?.email || '').toLowerCase();
  const myMem = dataKelompokAnggota.find(
    a => a.tugas_id === tugasId && (a.email || '').toLowerCase() === myEmail
  );
  if (!myMem) return null;
  return dataKelompok.find(k => k.id === myMem.kelompok_id) || null;
}

function getGroupMembers(kelompokId) {
  return dataKelompokAnggota.filter(a => a.kelompok_id === kelompokId);
}

function getTugasEffectiveState(tugas) {
  const prg = dataProgres.find(p => p.tugas_id === tugas.id);
  if (tugas.tipe === 'kelompok') {
    const myGroup = getMyGroupForTugas(tugas.id);
    if (myGroup) {
      const members = getGroupMembers(myGroup.id);
      return {
        done: Boolean(myGroup.sudah_dikumpulkan),
        pengumpul: myGroup.nama_pengumpul || '',
        group: myGroup,
        members
      };
    }
  }
  return {
    done: Boolean(prg && prg.sudah_dikerjakan),
    pengumpul: prg?.nama_pengumpul || '',
    group: null,
    members: []
  };
}

// =====================================================
// 3. RENDER DAFTAR TUGAS (DIKELOMPOKKAN PER MATKUL)
// =====================================================
function renderTugas() {
  const list = document.getElementById('list-tugas');
  if (!list) return;

  const enriched = dataTugas.map(item => ({ ...item, _state: getTugasEffectiveState(item) }));
  const items = enriched.filter(item => (tugasFilter === 'belum' ? !item._state.done : item._state.done));

  if (items.length === 0) {
    list.innerHTML = `<div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">${
      tugasFilter === 'belum' ? t('no_tugas_belum') : t('no_tugas_selesai')
    }</div>`;
    return;
  }

  // Kelompokkan berdasarkan mata kuliah agar tidak menumpuk
  const groupsMap = new Map();
  items.forEach(item => {
    const key = item.matkul_id ? String(item.matkul_id) : 'lainnya';
    if (!groupsMap.has(key)) {
      const mk = dataMatkul.find(m => m.id === item.matkul_id);
      groupsMap.set(key, {
        matkulName: mk ? mk.nama_matkul : (currentLang === 'en' ? 'General' : 'Umum'),
        semester: mk?.semester || null,
        tasks: []
      });
    }
    groupsMap.get(key).tasks.push(item);
  });

  list.innerHTML = [...groupsMap.values()].map(grp => `
    <div class="apple-card rounded-[20px] overflow-hidden">
      <div class="px-4 py-3 bg-black/[0.025] dark:bg-white/[0.03] border-b border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="font-semibold text-[14px] text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(grp.matkulName)}</span>
          ${grp.semester ? `<span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue shrink-0">S${grp.semester}</span>` : ''}
        </div>
        <span class="text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-apple-sub dark:text-apple-darkSub shrink-0">${grp.tasks.length}</span>
      </div>
      <div class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
        ${grp.tasks.map(item => {
          const st = item._state;
          const isKel = item.tipe === 'kelompok';
          return `
            <div onclick="openTugasDetail(${item.id})" class="p-4 flex items-start gap-3 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] cursor-pointer transition min-w-0">
              ${!isKel ? `
                <button type="button" onclick="event.stopPropagation(); toggleTugas(${item.id}, ${!st.done})" aria-label="Status tugas"
                  class="mt-0.5 w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition ${st.done ? 'bg-apple-blue dark:bg-apple-darkBlue border-apple-blue dark:border-apple-darkBlue text-white' : 'border-[#C7C7CC] dark:border-[#48484A] hover:border-apple-blue'}">
                  ${st.done ? '<i class="ph-bold ph-check text-xs"></i>' : ''}
                </button>
              ` : `
                <div class="mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${st.done ? 'bg-apple-green text-white' : 'bg-apple-orange/15 text-[#C96B00] dark:text-[#FF9F0A]'}">
                  <i class="ph-bold ${st.done ? 'ph-check' : 'ph-users-three'} text-xs"></i>
                </div>
              `}
              <div class="flex-1 min-w-0">
                <div class="flex items-start justify-between gap-2">
                  <h3 class="font-semibold text-[15px] leading-snug break-words ${st.done ? 'text-apple-sub dark:text-apple-darkSub' : 'text-apple-ink dark:text-apple-darkInk'}">${escapeHtml(item.judul)}</h3>
                  <div class="flex items-center gap-1.5 shrink-0">
                    ${isAdmin ? `<button type="button" onclick="deleteItem('tugas', ${item.id}, event)" aria-label="Hapus" class="p-1 text-apple-muted hover:text-apple-red transition"><i class="ph ph-trash text-[15px]"></i></button>` : ''}
                    <i class="ph ph-caret-right text-apple-muted text-sm"></i>
                  </div>
                </div>
                <div class="flex items-center gap-2 flex-wrap mt-1.5 text-[11.5px]">
                  <span class="font-semibold px-2 py-0.5 rounded-full ${isKel ? 'bg-apple-orange/[0.12] dark:bg-apple-orange/20 text-[#C96B00] dark:text-[#FF9F0A]' : 'bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue'}">
                    ${isKel ? t('kelompok') : t('individu')}
                  </span>
                  <span class="text-apple-muted dark:text-apple-darkMuted flex items-center gap-1">
                    <i class="ph ph-clock"></i> ${formatDeadline(item.deadline)}
                  </span>
                  ${item.file_url ? `
                    <span class="text-apple-blue dark:text-apple-darkBlue flex items-center gap-1 font-medium">
                      <i class="ph ph-paperclip"></i> File
                    </span>
                  ` : ''}
                  ${isKel && st.group ? `
                    <span class="text-apple-sub dark:text-apple-darkSub flex items-center gap-1">
                      <i class="ph ph-users"></i> ${escapeHtml(st.group.nama_kelompok)} (${st.members.length})
                    </span>
                  ` : ''}
                </div>
                ${st.done && st.pengumpul ? `
                  <div class="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-apple-green/12 dark:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158] text-[11.5px] font-medium">
                    <i class="ph-fill ph-check-circle text-xs"></i>
                    <span>${t('submitted_by')} ${escapeHtml(st.pengumpul)}</span>
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');
}

async function toggleTugas(tugasId, newStatus) {
  const existing = dataProgres.find(p => p.tugas_id === tugasId);
  const payload = {
    tugas_id: tugasId,
    user_id: currentUser.id,
    sudah_dikerjakan: newStatus,
    nama_pengumpul: existing?.nama_pengumpul || null,
    updated_at: new Date().toISOString()
  };

  const { error } = await sb.from('progres_tugas').upsert(payload, { onConflict: 'tugas_id,user_id' });
  if (error) return showToast('Gagal menyimpan status', true);

  if (existing) existing.sudah_dikerjakan = newStatus;
  else dataProgres.push(payload);

  renderTugas();
  if (activeDetailTugasId === tugasId) renderTugasDetailBody();
  showToast(
    newStatus
      ? (currentLang === 'en' ? 'Marked completed' : 'Ditandai selesai')
      : (currentLang === 'en' ? 'Marked incomplete' : 'Ditandai belum selesai')
  );
}

// =====================================================
// 4. MODAL DETAIL TUGAS & REALTIME KOLABORASI KELOMPOK
// =====================================================
async function openTugasDetail(tugasId) {
  activeDetailTugasId = tugasId;
  selectedNewGroupMemberIds = currentMahasiswa ? [currentMahasiswa.id] : [];
  addingMemberMode = false;
  kelompokChatMessages = [];
  kelompokAiLoading = false;
  cleanupKelompokRealtime();

  const item = dataTugas.find(x => x.id === tugasId);
  if (!item) return;
  const mk = dataMatkul.find(m => m.id === item.matkul_id);

  document.getElementById('td-matkul').textContent = mk ? mk.nama_matkul : (currentLang === 'en' ? 'General' : 'Umum');
  document.getElementById('td-title').textContent = item.judul || 'Detail Tugas';
  document.getElementById('tugas-detail-overlay').classList.remove('hidden');
  document.body.classList.add('overflow-hidden');

  await refreshKelompokForTugas(tugasId);
  renderTugasDetailBody();
}

function closeTugasDetailModal() {
  cleanupKelompokRealtime();
  activeDetailTugasId = null;
  activeKelompokId = null;
  kelompokChatMessages = [];
  kelompokAiLoading = false;
  document.getElementById('tugas-detail-overlay')?.classList.add('hidden');
  const readerHidden = document.getElementById('reader-overlay')?.classList.contains('hidden') !== false;
  if (readerHidden) document.body.classList.remove('overflow-hidden');
}

function cleanupKelompokRealtime() {
  if (kelompokRealtimeChannel) {
    try { sb.removeChannel(kelompokRealtimeChannel); } catch (_) {}
    kelompokRealtimeChannel = null;
  }
}

async function refreshKelompokForTugas(tugasId) {
  const [klpRes, angRes] = await Promise.all([
    sb.from('tugas_kelompok').select('*').order('created_at', { ascending: true }),
    sb.from('tugas_kelompok_anggota').select('*').order('added_at', { ascending: true })
  ]);
  if (klpRes.data) dataKelompok = klpRes.data;
  if (angRes.data) dataKelompokAnggota = angRes.data;

  const myGroup = getMyGroupForTugas(tugasId);
  activeKelompokId = myGroup ? myGroup.id : null;

  if (activeKelompokId) {
    const { data: chatData } = await sb
      .from('tugas_kelompok_chat')
      .select('*')
      .eq('kelompok_id', activeKelompokId)
      .order('created_at', { ascending: true })
      .limit(150);
    kelompokChatMessages = chatData || [];
  } else {
    kelompokChatMessages = [];
  }

  subscribeKelompokRealtime(tugasId, activeKelompokId);
  renderTugas();
}

function subscribeKelompokRealtime(tugasId, kelompokId) {
  cleanupKelompokRealtime();
  const chan = sb.channel(`dossiq-tugas-${tugasId}-${kelompokId || 'none'}-${Date.now()}`);

  if (kelompokId) {
    chan.on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'tugas_kelompok_chat',
      filter: `kelompok_id=eq.${kelompokId}`
    }, payload => {
      const msg = payload.new;
      if (!msg) return;
      if (!kelompokChatMessages.some(m => m.id === msg.id)) {
        kelompokChatMessages.push(msg);
        renderKelompokChatList();
      }
    });
  }

  chan
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'tugas_kelompok',
      filter: `tugas_id=eq.${tugasId}`
    }, async () => {
      const { data } = await sb.from('tugas_kelompok').select('*').order('created_at', { ascending: true });
      if (data) dataKelompok = data;
      renderTugas();
      if (activeDetailTugasId === tugasId) renderTugasDetailBody();
    })
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'tugas_kelompok_anggota',
      filter: `tugas_id=eq.${tugasId}`
    }, async () => {
      const prevKlp = activeKelompokId;
      const { data } = await sb.from('tugas_kelompok_anggota').select('*').order('added_at', { ascending: true });
      if (data) dataKelompokAnggota = data;
      const nowGroup = getMyGroupForTugas(tugasId);
      const nextKlp = nowGroup ? nowGroup.id : null;
      if (nextKlp !== prevKlp && activeDetailTugasId === tugasId) {
        await refreshKelompokForTugas(tugasId);
        renderTugasDetailBody();
        return;
      }
      renderTugas();
      if (activeDetailTugasId === tugasId) renderTugasDetailBody();
    })
    .subscribe();

  kelompokRealtimeChannel = chan;
}

function openTaskFilePreviewByTugasId(tugasId) {
  const item = dataTugas.find(x => x.id === tugasId);
  if (!item || !item.file_url) return showToast('File soal tidak tersedia', true);
  const url = item.file_url;
  const name = item.file_name || 'File Soal';
  if (/\.(pdf|png|jpg|jpeg|webp|gif)$/i.test(name) || /\.(pdf|png|jpg|jpeg|webp|gif)(\?|$)/i.test(url) || /drive\.google\.com/i.test(url)) {
    openReaderModal(name, t('title_tugas'), null, url, url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function renderTugasDetailBody() {
  const body = document.getElementById('td-body');
  const item = dataTugas.find(x => x.id === activeDetailTugasId);
  if (!body || !item) return;

  const st = getTugasEffectiveState(item);
  const isKel = item.tipe === 'kelompok';

  let html = `
    <div class="space-y-3">
      <div class="flex items-center gap-2 flex-wrap text-[12px]">
        <span class="font-semibold px-2.5 py-0.5 rounded-full ${isKel ? 'bg-apple-orange/[0.12] dark:bg-apple-orange/20 text-[#C96B00] dark:text-[#FF9F0A]' : 'bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue'}">
          ${isKel ? t('kelompok') : t('individu')}
        </span>
        <span class="text-apple-sub dark:text-apple-darkSub flex items-center gap-1">
          <i class="ph ph-clock"></i> ${formatDeadline(item.deadline)}
        </span>
        ${st.done ? `<span class="font-semibold px-2.5 py-0.5 rounded-full bg-apple-green/15 text-[#248A3D] dark:text-[#30D158]">${t('tugas_selesai')}</span>` : ''}
      </div>

      ${item.deskripsi ? `
        <div class="p-3.5 rounded-[16px] bg-apple-bg dark:bg-apple-darkSurface text-[14px] text-apple-ink dark:text-apple-darkInk whitespace-pre-line leading-relaxed break-words">
          ${linkifyHtml(item.deskripsi)}
        </div>
      ` : `<p class="text-[13px] text-apple-muted dark:text-apple-darkMuted italic">${currentLang === 'en' ? 'No additional description.' : 'Tidak ada deskripsi tambahan.'}</p>`}

      ${item.file_url ? `
        <div class="p-3.5 rounded-[16px] border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#232326] flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-10 h-10 rounded-[12px] bg-apple-blue/12 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0">
              <i class="ph-fill ph-file-text text-xl"></i>
            </div>
            <div class="min-w-0">
              <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(item.file_name || 'Lampiran Soal')}</div>
              ${item.file_size ? `<div class="text-[11px] text-apple-muted">${formatFileSize(item.file_size)}</div>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="openTaskFilePreviewByTugasId(${item.id})"
              class="px-3 py-1.5 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue text-[12px] font-semibold">
              ${currentLang === 'en' ? 'Open' : 'Buka'}
            </button>
            <a href="${escapeHtml(item.file_url)}" target="_blank" download="${escapeHtml(item.file_name || 'file')}" rel="noopener"
              class="w-8 h-8 rounded-full bg-apple-ink dark:bg-white text-white dark:text-apple-ink flex items-center justify-center">
              <i class="ph-bold ph-download-simple text-sm"></i>
            </a>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  // TUGAS INDIVIDU
  if (!isKel) {
    html += `
      <div class="pt-2">
        <button type="button" onclick="toggleTugas(${item.id}, ${!st.done})"
          class="w-full py-3 rounded-[14px] font-semibold text-[14px] transition flex items-center justify-center gap-2 ${st.done ? 'bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk' : 'bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white'}">
          <i class="ph-bold ${st.done ? 'ph-arrow-counter-clockwise' : 'ph-check'}"></i>
          <span>${st.done ? t('mark_undone') : t('mark_done')}</span>
        </button>
      </div>
    `;
    body.innerHTML = html;
    return;
  }

  // TUGAS KELOMPOK
  const myGroup = st.group;
  const allGroupsForTask = dataKelompok.filter(k => k.tugas_id === item.id);

  if (!myGroup) {
    html += `
      <div class="border-t border-black/[0.06] dark:border-white/[0.08] pt-4 space-y-4">
        <div class="p-4 rounded-[18px] bg-apple-bg dark:bg-apple-darkSurface space-y-3">
          <h4 class="font-semibold text-[14.5px] text-apple-ink dark:text-apple-darkInk flex items-center gap-2">
            <i class="ph-fill ph-users-three text-apple-orange"></i>
            <span>${currentLang === 'en' ? 'Create Group' : 'Buat Kelompok Baru'}</span>
          </h4>
          <input id="new-group-name" type="text"
            placeholder="${currentLang === 'en' ? 'Group name (e.g. Group 1)' : 'Nama kelompok (misal: Kelompok 1)'}"
            class="w-full px-3.5 py-2.5 rounded-[12px] bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] text-[14px] text-apple-ink dark:text-apple-darkInk outline-none focus:border-apple-blue" />

          <div>
            <div class="text-[12px] font-medium text-apple-sub dark:text-apple-darkSub mb-1.5">
              ${currentLang === 'en' ? 'Select members (you are included):' : 'Pilih anggota kelompok (kamu otomatis masuk):'}
            </div>
            <div id="selected-members-chips" class="flex flex-wrap gap-1.5 mb-2"></div>
            <input id="search-group-member" type="text" oninput="renderGroupMemberPicker()"
              placeholder="${currentLang === 'en' ? 'Search classmate name or NIM...' : 'Ketik nama atau NIM teman...'}"
              class="w-full px-3 py-2 rounded-[10px] bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] text-[13px] text-apple-ink dark:text-apple-darkInk outline-none focus:border-apple-blue" />
            <div id="group-member-picker-list" class="mt-2 max-h-40 overflow-y-auto space-y-1"></div>
          </div>

          <button type="button" onclick="createKelompok(${item.id})"
            class="w-full py-2.5 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14px] transition">
            ${currentLang === 'en' ? 'Create & Open Group Chat' : 'Buat Kelompok & Mulai Diskusi'}
          </button>
        </div>

        ${allGroupsForTask.length > 0 ? `
          <div class="space-y-2">
            <div class="text-[12px] font-semibold uppercase tracking-wider text-apple-muted">
              ${currentLang === 'en' ? 'Existing Groups' : 'Kelompok yang Sudah Ada'}
            </div>
            ${allGroupsForTask.map(g => {
              const mems = getGroupMembers(g.id);
              return `
                <div class="p-3.5 rounded-[15px] border border-black/[0.07] dark:border-white/[0.09] flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="font-semibold text-[14px] text-apple-ink dark:text-apple-darkInk">${escapeHtml(g.nama_kelompok)}</div>
                    <div class="text-[12px] text-apple-sub dark:text-apple-darkSub truncate">${escapeHtml(mems.map(m => m.nama.split(' ')[0]).join(', ') || '-')} (${mems.length})</div>
                  </div>
                  <button type="button" onclick="joinKelompok(${g.id}, ${item.id})"
                    class="px-3.5 py-1.5 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue text-[12px] font-semibold shrink-0">
                    ${currentLang === 'en' ? 'Join' : 'Gabung'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    `;
    body.innerHTML = html;
    renderGroupMemberPicker();
    return;
  }

  // SUDAH TERGABUNG DI KELOMPOK
  const members = st.members;
  html += `
    <div class="border-t border-black/[0.06] dark:border-white/[0.08] pt-4 space-y-4">
      <div class="p-4 rounded-[18px] bg-apple-bg dark:bg-apple-darkSurface space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h4 class="font-semibold text-[15px] text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(myGroup.nama_kelompok)}</h4>
            <div class="text-[11.5px] text-apple-muted">${members.length} ${currentLang === 'en' ? 'members' : 'anggota'}</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="toggleAddMemberMode()"
              class="px-3 py-1.5 rounded-full bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] text-[12px] font-semibold text-apple-ink dark:text-apple-darkInk flex items-center gap-1">
              <i class="ph-bold ph-user-plus text-xs"></i> ${t('add')}
            </button>
            <button type="button" onclick="leaveKelompok(${myGroup.id}, ${item.id})" title="Keluar kelompok"
              class="w-8 h-8 rounded-full hover:bg-apple-red/15 text-apple-muted hover:text-apple-red flex items-center justify-center transition">
              <i class="ph ph-sign-out text-base"></i>
            </button>
          </div>
        </div>

        <div class="flex flex-wrap gap-1.5">
          ${members.map(m => `
            <span class="px-2.5 py-1 rounded-full bg-white dark:bg-apple-darkCard border border-black/[0.06] dark:border-white/[0.08] text-[12px] font-medium text-apple-ink dark:text-apple-darkInk">
              ${escapeHtml(m.nama.split(' ').slice(0, 2).join(' '))}
            </span>
          `).join('')}
        </div>

        ${addingMemberMode ? `
          <div class="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
            <input id="add-existing-member-search" type="text" oninput="renderExistingGroupAddPicker()"
              placeholder="${currentLang === 'en' ? 'Search classmate to add...' : 'Cari nama/NIM teman untuk ditambahkan...'}"
              class="w-full px-3 py-2 rounded-[10px] bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] text-[13px] outline-none focus:border-apple-blue" />
            <div id="existing-group-add-list" class="max-h-36 overflow-y-auto space-y-1"></div>
          </div>
        ` : ''}

        <!-- Sinkronisasi Status Pengumpulan ke Semua Anggota -->
        <div class="pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
          ${myGroup.sudah_dikumpulkan ? `
            <div class="flex items-center justify-between gap-2 p-3 rounded-[13px] bg-apple-green/15 dark:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158]">
              <div class="flex items-center gap-2 min-w-0">
                <i class="ph-fill ph-check-circle text-lg shrink-0"></i>
                <div class="text-[13px] font-semibold truncate">${t('submitted_by')} ${escapeHtml(myGroup.nama_pengumpul || '-')}</div>
              </div>
              <button type="button" onclick="markKelompokSubmitted(${myGroup.id}, false)" class="text-[11.5px] font-semibold underline shrink-0 opacity-85 hover:opacity-100">
                ${t('cancel')}
              </button>
            </div>
          ` : `
            <button type="button" onclick="markKelompokSubmitted(${myGroup.id}, true)"
              class="w-full py-2.5 px-4 rounded-[13px] bg-apple-green hover:bg-[#2DB84D] text-white font-semibold text-[13.5px] flex items-center justify-center gap-2 transition shadow-sm">
              <i class="ph-bold ph-check-circle text-base"></i>
              <span>${t('i_submitted')}</span>
            </button>
            <p class="text-[11px] text-apple-muted text-center mt-1.5">
              ${currentLang === 'en' ? 'Automatically marks completed for all group members with your name.' : 'Otomatis menandai selesai untuk semua anggota kelompok atas namamu.'}
            </p>
          `}
        </div>
      </div>

      <!-- Ruang Obrolan Kelompok Real-Time (@teman & @dossiq) -->
      <div class="rounded-[18px] border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#141416] flex flex-col overflow-hidden">
        <div class="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
          <span class="text-[13px] font-semibold text-apple-ink dark:text-apple-darkInk flex items-center gap-1.5">
            <i class="ph-fill ph-chats-circle text-apple-blue dark:text-apple-darkBlue"></i>
            ${currentLang === 'en' ? 'Group Chat' : 'Diskusi Kelompok'}
          </span>
          <span class="text-[11px] text-apple-muted">${currentLang === 'en' ? 'Type @dossiq or @name' : 'Ketik @dossiq atau @nama'}</span>
        </div>

        <div id="kelompok-chat-list" class="h-[260px] overflow-y-auto p-3.5 space-y-3 bg-apple-bg/50 dark:bg-black/30"></div>

        <div class="relative border-t border-black/[0.06] dark:border-white/[0.08] p-2.5 bg-white dark:bg-[#1C1C1E]">
          <div id="kelompok-mention-popup" class="hidden absolute bottom-full left-2.5 right-2.5 mb-1.5 max-h-44 overflow-y-auto rounded-[14px] bg-white dark:bg-[#252528] border border-black/[0.10] dark:border-white/[0.12] shadow-xl p-1 z-20"></div>
          <form onsubmit="handleKelompokChatSubmit(event)" class="flex items-end gap-2">
            <textarea id="kelompok-chat-input" rows="1"
              oninput="autoResizeTextarea(this); handleKelompokMentionInput(this)"
              onkeydown="handleKelompokChatKeydown(event)"
              placeholder="${currentLang === 'en' ? 'Message group or @dossiq...' : 'Tulis pesan, @teman, atau @dossiq...'}"
              class="flex-1 bg-[#F5F5F7] dark:bg-[#2C2C2E] rounded-[18px] px-3.5 py-2 text-[13.5px] text-apple-ink dark:text-apple-darkInk placeholder:text-apple-muted outline-none resize-none max-h-24"></textarea>
            <button id="kelompok-chat-send" type="submit" aria-label="Kirim pesan kelompok"
              class="w-9 h-9 rounded-full bg-apple-blue dark:bg-apple-darkBlue text-white flex items-center justify-center shrink-0 hover:bg-apple-blueHover transition">
              <i class="ph-bold ph-paper-plane-tilt text-[15px]"></i>
            </button>
          </form>
        </div>
      </div>
    </div>
  `;

  body.innerHTML = html;
  renderKelompokChatList();
  if (addingMemberMode) renderExistingGroupAddPicker();
}

// =====================================================
// 5. AKSI KELOMPOK (BUAT, GABUNG, TAMBAH ANGGOTA, KELUAR, SUBMIT)
// =====================================================
function renderGroupMemberPicker() {
  const chipsEl = document.getElementById('selected-members-chips');
  const listEl = document.getElementById('group-member-picker-list');
  const q = (document.getElementById('search-group-member')?.value || '').trim().toLowerCase();
  if (!chipsEl || !listEl) return;

  const takenIds = new Set(
    dataKelompokAnggota.filter(a => a.tugas_id === activeDetailTugasId).map(a => a.mahasiswa_id)
  );

  chipsEl.innerHTML = selectedNewGroupMemberIds.map(id => {
    const m = dataMahasiswa.find(x => x.id === id);
    if (!m) return '';
    const isMe = currentMahasiswa && m.id === currentMahasiswa.id;
    return `
      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/25 text-apple-blue dark:text-apple-darkBlue text-[12px] font-medium">
        ${escapeHtml(m.nama.split(' ')[0])}
        ${!isMe ? `<button type="button" onclick="toggleSelectNewMember(${m.id})" class="hover:text-apple-red"><i class="ph-bold ph-x text-[10px]"></i></button>` : ''}
      </span>
    `;
  }).join('');

  const candidates = dataMahasiswa
    .filter(m => !takenIds.has(m.id) && !selectedNewGroupMemberIds.includes(m.id))
    .filter(m => !q || (m.nama || '').toLowerCase().includes(q) || (m.nim || '').toLowerCase().includes(q))
    .slice(0, 12);

  if (candidates.length === 0) {
    listEl.innerHTML = `<div class="text-[12px] text-apple-muted px-2 py-1">${currentLang === 'en' ? 'No available classmates.' : 'Tidak ada teman tersedia.'}</div>`;
    return;
  }

  listEl.innerHTML = candidates.map(m => `
    <button type="button" onclick="toggleSelectNewMember(${m.id})"
      class="w-full px-3 py-2 rounded-[10px] bg-white dark:bg-apple-darkCard hover:bg-apple-blue/10 flex items-center justify-between text-left transition">
      <div class="min-w-0">
        <div class="text-[13px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(m.nama)}</div>
        <div class="text-[11px] text-apple-muted">${escapeHtml(m.nim || '')}</div>
      </div>
      <i class="ph-bold ph-plus text-apple-blue dark:text-apple-darkBlue text-sm shrink-0"></i>
    </button>
  `).join('');
}

function toggleSelectNewMember(mhsId) {
  if (currentMahasiswa && mhsId === currentMahasiswa.id) return;
  if (selectedNewGroupMemberIds.includes(mhsId)) {
    selectedNewGroupMemberIds = selectedNewGroupMemberIds.filter(id => id !== mhsId);
  } else {
    selectedNewGroupMemberIds.push(mhsId);
  }
  renderGroupMemberPicker();
}

async function createKelompok(tugasId) {
  const nameInput = document.getElementById('new-group-name');
  const namaKelompok = (nameInput?.value || '').trim()
    || `Kelompok ${dataKelompok.filter(k => k.tugas_id === tugasId).length + 1}`;

  const { data: grp, error: gErr } = await sb
    .from('tugas_kelompok')
    .insert([{ tugas_id: tugasId, nama_kelompok: namaKelompok, created_by: currentUser.id }])
    .select('*')
    .single();

  if (gErr || !grp) return showToast('Gagal membuat kelompok: ' + (gErr?.message || ''), true);

  const memberIds = [...new Set(selectedNewGroupMemberIds)];
  if (currentMahasiswa && !memberIds.includes(currentMahasiswa.id)) {
    memberIds.unshift(currentMahasiswa.id);
  }

  const rows = memberIds.map(id => {
    const m = dataMahasiswa.find(x => x.id === id);
    if (!m) return null;
    return {
      kelompok_id: grp.id,
      tugas_id: tugasId,
      mahasiswa_id: m.id,
      nim: m.nim,
      nama: m.nama,
      email: m.email
    };
  }).filter(Boolean);

  if (rows.length > 0) {
    const { error: aErr } = await sb.from('tugas_kelompok_anggota').insert(rows);
    if (aErr) showToast('Sebagian anggota gagal ditambahkan: ' + aErr.message, true);
  }

  showToast(currentLang === 'en' ? 'Group created!' : 'Kelompok berhasil dibuat!');
  await refreshKelompokForTugas(tugasId);
  renderTugasDetailBody();
}

async function joinKelompok(kelompokId, tugasId) {
  if (!currentMahasiswa) return showToast('Data mahasiswa tidak ditemukan', true);
  const { error } = await sb.from('tugas_kelompok_anggota').insert([{
    kelompok_id: kelompokId,
    tugas_id: tugasId,
    mahasiswa_id: currentMahasiswa.id,
    nim: currentMahasiswa.nim,
    nama: currentMahasiswa.nama,
    email: currentMahasiswa.email
  }]);
  if (error) return showToast('Gagal bergabung: ' + error.message, true);
  showToast(currentLang === 'en' ? 'Joined group!' : 'Berhasil bergabung ke kelompok!');
  await refreshKelompokForTugas(tugasId);
  renderTugasDetailBody();
}

function toggleAddMemberMode() {
  addingMemberMode = !addingMemberMode;
  renderTugasDetailBody();
}

function renderExistingGroupAddPicker() {
  const listEl = document.getElementById('existing-group-add-list');
  const q = (document.getElementById('add-existing-member-search')?.value || '').trim().toLowerCase();
  if (!listEl) return;

  const takenIds = new Set(
    dataKelompokAnggota.filter(a => a.tugas_id === activeDetailTugasId).map(a => a.mahasiswa_id)
  );
  const candidates = dataMahasiswa
    .filter(m => !takenIds.has(m.id))
    .filter(m => !q || (m.nama || '').toLowerCase().includes(q) || (m.nim || '').toLowerCase().includes(q))
    .slice(0, 10);

  if (candidates.length === 0) {
    listEl.innerHTML = `<div class="text-[12px] text-apple-muted px-2 py-1">${currentLang === 'en' ? 'No available classmates.' : 'Tidak ditemukan.'}</div>`;
    return;
  }

  listEl.innerHTML = candidates.map(m => `
    <button type="button" onclick="addMemberToActiveGroup(${m.id})"
      class="w-full px-3 py-1.5 rounded-[10px] bg-white dark:bg-apple-darkCard hover:bg-apple-blue/10 flex items-center justify-between text-left transition">
      <span class="text-[13px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(m.nama)} <span class="text-apple-muted text-[11px]">· ${escapeHtml((m.nim || '').slice(-2))}</span></span>
      <i class="ph-bold ph-plus text-apple-blue text-sm shrink-0"></i>
    </button>
  `).join('');
}

async function addMemberToActiveGroup(mhsId) {
  if (!activeKelompokId || !activeDetailTugasId) return;
  const m = dataMahasiswa.find(x => x.id === mhsId);
  if (!m) return;

  const { error } = await sb.from('tugas_kelompok_anggota').insert([{
    kelompok_id: activeKelompokId,
    tugas_id: activeDetailTugasId,
    mahasiswa_id: m.id,
    nim: m.nim,
    nama: m.nama,
    email: m.email
  }]);
  if (error) return showToast('Gagal menambah anggota: ' + error.message, true);
  showToast(`${m.nama.split(' ')[0]} ditambahkan`);
  await refreshKelompokForTugas(activeDetailTugasId);
  renderTugasDetailBody();
}

async function leaveKelompok(kelompokId, tugasId) {
  const ok = await showConfirmDialog(
    currentLang === 'en' ? 'Leave this group?' : 'Keluar dari kelompok ini?',
    currentLang === 'en' ? 'Leave Group' : 'Keluar Kelompok',
    'OK'
  );
  if (!ok || !currentMahasiswa) return;

  const { error } = await sb.from('tugas_kelompok_anggota')
    .delete()
    .eq('kelompok_id', kelompokId)
    .eq('mahasiswa_id', currentMahasiswa.id);

  if (error) return showToast('Gagal keluar kelompok', true);
  await refreshKelompokForTugas(tugasId);
  renderTugasDetailBody();
}

async function markKelompokSubmitted(kelompokId, submitted) {
  const myName = currentMahasiswa?.nama || currentUser?.email || 'Mahasiswa';
  const payload = submitted
    ? {
        sudah_dikumpulkan: true,
        nama_pengumpul: myName,
        dikumpulkan_oleh_user_id: currentUser.id,
        dikumpulkan_at: new Date().toISOString()
      }
    : {
        sudah_dikumpulkan: false,
        nama_pengumpul: null,
        dikumpulkan_oleh_user_id: null,
        dikumpulkan_at: null
      };

  const { error } = await sb.from('tugas_kelompok').update(payload).eq('id', kelompokId);
  if (error) return showToast('Gagal memperbarui status kelompok', true);

  const grp = dataKelompok.find(k => k.id === kelompokId);
  if (grp) Object.assign(grp, payload);
  renderTugas();
  renderTugasDetailBody();
  showToast(
    submitted
      ? (currentLang === 'en' ? 'Synced to all members!' : 'Status selesai tersinkron ke semua anggota!')
      : (currentLang === 'en' ? 'Status reset' : 'Status dibatalkan')
  );
}

// =====================================================
// 6. OBROLAN KELOMPOK REAL-TIME (@teman & @dossiq)
// =====================================================
function formatGroupChatContent(text, isAi) {
  if (isAi) return renderSafeMarkdown(text);
  let safe = escapeHtml(text);
  safe = safe.replace(
    /(@dossiq)\b/gi,
    '<span class="px-1.5 py-0.5 rounded-md bg-apple-blue/15 dark:bg-apple-darkBlue/30 text-apple-blue dark:text-apple-darkBlue font-semibold">$1</span>'
  );
  safe = safe.replace(/(^|\s)(@[A-Za-z0-9_.]+)/g, (m, sp, tag) => {
    if (tag.toLowerCase() === '@dossiq') return m;
    return `${sp}<span class="font-semibold text-apple-blue dark:text-apple-darkBlue">${tag}</span>`;
  });
  return safe.replace(/\n/g, '<br/>');
}

function renderKelompokChatList() {
  const box = document.getElementById('kelompok-chat-list');
  if (!box) return;

  if (kelompokChatMessages.length === 0 && !kelompokAiLoading) {
    box.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-center px-4 text-[12.5px] text-apple-muted">
        <i class="ph ph-chats-teardrop text-2xl mb-1.5 opacity-60"></i>
        <p>${currentLang === 'en' ? 'Start chatting with your group. Mention @dossiq anytime to ask AI together!' : 'Mulai diskusi kelompok di sini. Ketik @dossiq kapan saja untuk tanya AI bareng!'}</p>
      </div>
    `;
    return;
  }

  let html = kelompokChatMessages.map(m => {
    const isMe = !m.is_ai && m.sender_user_id === currentUser?.id;
    if (m.is_ai) {
      return `
        <div class="flex justify-start msg-appear">
          <div class="max-w-[92%] rounded-[16px] rounded-tl-[4px] bg-white dark:bg-[#232326] border border-apple-blue/25 dark:border-apple-darkBlue/30 px-3.5 py-2.5 shadow-sm">
            <div class="flex items-center gap-1.5 mb-1">
              <img src="icon-ai.png" alt="Dossiq" draggable="false" oncontextmenu="return false;" class="no-save-img w-4 h-4 object-contain" />
              <span class="text-[11.5px] font-semibold text-apple-blue dark:text-apple-darkBlue">Dossiq AI</span>
              <span class="text-[10px] text-apple-muted ml-auto">${formatRelativeChatTime(m.created_at)}</span>
            </div>
            <div class="text-[13.5px] text-apple-ink dark:text-apple-darkInk ai-prose">${formatGroupChatContent(m.content, true)}</div>
          </div>
        </div>
      `;
    }

    return `
      <div class="flex ${isMe ? 'justify-end' : 'justify-start'} msg-appear">
        <div class="max-w-[82%] rounded-[16px] ${isMe ? 'rounded-br-[4px] bg-apple-blue dark:bg-apple-darkBlue text-white' : 'rounded-bl-[4px] bg-white dark:bg-[#2C2C2E] text-apple-ink dark:text-apple-darkInk border border-black/[0.06] dark:border-white/[0.08]'} px-3.5 py-2 shadow-sm">
          ${!isMe ? `<div class="text-[11px] font-semibold text-apple-blue dark:text-apple-darkBlue mb-0.5">${escapeHtml(m.sender_name)}</div>` : ''}
          <div class="text-[13.5px] leading-relaxed break-words ${isMe ? '[&_span]:!bg-white/20 [&_span]:!text-white' : ''}">${formatGroupChatContent(m.content, false)}</div>
          <div class="text-[10px] mt-1 text-right ${isMe ? 'text-white/75' : 'text-apple-muted'}">${formatRelativeChatTime(m.created_at)}</div>
        </div>
      </div>
    `;
  }).join('');

  if (kelompokAiLoading) {
    html += `
      <div class="flex justify-start">
        <div class="px-3.5 py-2.5 rounded-[14px] bg-white dark:bg-[#232326] border border-apple-blue/20 flex items-center gap-1.5">
          <span class="typing-dot w-1.5 h-1.5 rounded-full bg-apple-blue inline-block"></span>
          <span class="typing-dot w-1.5 h-1.5 rounded-full bg-apple-blue inline-block"></span>
          <span class="typing-dot w-1.5 h-1.5 rounded-full bg-apple-blue inline-block"></span>
        </div>
      </div>
    `;
  }

  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
}

function handleKelompokMentionInput(el) {
  const popup = document.getElementById('kelompok-mention-popup');
  if (!popup || !activeKelompokId) return;

  const val = el.value.slice(0, el.selectionStart || el.value.length);
  const match = val.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);
  if (!match) {
    popup.classList.add('hidden');
    return;
  }

  const query = match[1].toLowerCase();
  const members = getGroupMembers(activeKelompokId);
  const options = [
    {
      tag: 'dossiq',
      label: 'Dossiq AI',
      sub: currentLang === 'en' ? 'Ask AI inside chat' : 'Tanya AI di obrolan',
      isAi: true
    },
    ...members.map(m => ({
      tag: (m.nama.split(' ')[0] || 'teman').replace(/[^a-zA-Z0-9_]/g, '') || 'teman',
      label: m.nama,
      sub: m.nim ? m.nim.slice(-2) : '',
      isAi: false
    }))
  ].filter(o => !query || o.tag.toLowerCase().includes(query) || o.label.toLowerCase().includes(query));

  if (options.length === 0) {
    popup.classList.add('hidden');
    return;
  }

  popup.classList.remove('hidden');
  popup.innerHTML = options.map(o => `
    <button type="button" onclick="insertKelompokMention('${o.tag}')"
      class="w-full px-3 py-2 rounded-[10px] hover:bg-apple-bg dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 text-left transition">
      <div class="flex items-center gap-2 min-w-0">
        ${o.isAi
          ? '<img src="icon-ai.png" alt="Dossiq" draggable="false" class="no-save-img w-5 h-5 object-contain shrink-0" />'
          : `<div class="w-5 h-5 rounded-full bg-apple-blue/15 text-apple-blue text-[10px] font-bold flex items-center justify-center shrink-0">${escapeHtml(o.label[0] || '?')}</div>`
        }
        <div class="min-w-0">
          <div class="text-[13px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">@${escapeHtml(o.tag)} <span class="font-normal text-apple-sub">(${escapeHtml(o.label)})</span></div>
          ${o.sub ? `<div class="text-[10.5px] text-apple-muted truncate">${escapeHtml(o.sub)}</div>` : ''}
        </div>
      </div>
    </button>
  `).join('');
}

function insertKelompokMention(tag) {
  const inp = document.getElementById('kelompok-chat-input');
  const popup = document.getElementById('kelompok-mention-popup');
  if (!inp) return;
  const curPos = inp.selectionStart || inp.value.length;
  const before = inp.value.slice(0, curPos).replace(/@([a-zA-Z0-9_]*)$/, `@${tag} `);
  const after = inp.value.slice(curPos);
  inp.value = before + after;
  inp.focus();
  if (popup) popup.classList.add('hidden');
}

function handleKelompokChatKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    e.target.closest('form')?.requestSubmit();
  }
}

async function handleKelompokChatSubmit(e) {
  e.preventDefault();
  if (!activeKelompokId) return;
  const inp = document.getElementById('kelompok-chat-input');
  const popup = document.getElementById('kelompok-mention-popup');
  if (popup) popup.classList.add('hidden');

  const text = (inp?.value || '').trim();
  if (!text) return;

  inp.value = '';
  autoResizeTextarea(inp);

  const senderName = currentMahasiswa?.nama?.split(' ').slice(0, 2).join(' ') || currentUser?.email || 'Mahasiswa';
  const { data: inserted, error } = await sb
    .from('tugas_kelompok_chat')
    .insert([{
      kelompok_id: activeKelompokId,
      sender_user_id: currentUser.id,
      sender_name: senderName,
      is_ai: false,
      content: text
    }])
    .select('*')
    .single();

  if (error) return showToast('Gagal mengirim pesan', true);
  if (inserted && !kelompokChatMessages.some(m => m.id === inserted.id)) {
    kelompokChatMessages.push(inserted);
    renderKelompokChatList();
  }

  // Jika ada mention @dossiq, panggil AI dan simpan balasannya langsung ke obrolan kelompok
  if (/@dossiq\b/i.test(text)) {
    const cleanQ = text.replace(/@dossiq\b/gi, '').trim() || text;
    const tugas = dataTugas.find(item => item.id === activeDetailTugasId);
    const mk = dataMatkul.find(m => m.id === tugas?.matkul_id);
    const recentCtx = kelompokChatMessages.slice(-6).map(m => `${m.sender_name}: ${m.content}`).join('\n');

    const promptWithContext = `[Konteks Diskusi Kelompok Tugas: "${tugas?.judul || ''}" | Mata Kuliah: "${mk?.nama_matkul || ''}"${tugas?.deskripsi ? ` | Deskripsi Tugas: ${tugas.deskripsi}` : ''}]\n\nPercakapan terbaru:\n${recentCtx}\n\nPertanyaan dari ${senderName}: ${cleanQ}`;

    kelompokAiLoading = true;
    renderKelompokChatList();

    try {
      const res = await fetch(AI_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`
        },
        body: JSON.stringify({
          question: promptWithContext,
          semester: mk?.semester || null,
          matkul_id: mk?.id || null,
          history: []
        })
      });
      const data = await res.json().catch(() => ({}));
      const aiReply = data?.answer || 'Maaf, Dossiq belum bisa menjawab saat ini.';

      const { data: aiRow } = await sb
        .from('tugas_kelompok_chat')
        .insert([{
          kelompok_id: activeKelompokId,
          sender_user_id: null,
          sender_name: 'Dossiq AI',
          is_ai: true,
          content: aiReply
        }])
        .select('*')
        .single();

      if (aiRow && !kelompokChatMessages.some(m => m.id === aiRow.id)) {
        kelompokChatMessages.push(aiRow);
      }
    } catch (_) {
      showToast('Gagal memanggil @dossiq', true);
    } finally {
      kelompokAiLoading = false;
      renderKelompokChatList();
    }
  }
}

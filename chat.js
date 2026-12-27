/* =====================================================
   DOSSIQ V2 — CHAT.JS (FASE 5 — TAHAP A)
   Upgrade Ruang Diskusi Kelompok ala WhatsApp:
   - Kirim Kamera, Galeri (Foto/Video), & Dokumen (Bucket `chat-media`)
   - Polling Real-Time (Single/Multi-Vote, Progress Bar, Lihat Pemilih)
   - Edit Pesan + Label "(diedit)" Real-Time
   - Hapus Pesan: "Hapus untuk saya" & "Hapus untuk semua"
     (tampil huruf miring: "Pesan ini dihapus oleh [Nama]")
   - Realtime Sync INSERT / UPDATE / DELETE + @dossiq AI
   ===================================================== */

// =====================================================
// 1. STATE CHAT KELOMPOK
// =====================================================
let chatAttachMenuOpen = false;
let chatPendingMedia = null;       // { kind: 'image'|'video'|'document', file, blob, name, size, mime, previewUrl }
let chatEditingMsgId = null;
let chatActionMsgId = null;
let chatDeleteTargetMsgId = null;
let chatPollOptionsDraft = ['', ''];
let chatPollAllowMulti = false;
let chatPollVotersMsgId = null;

const CHAT_MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const CHAT_MAX_DOC_BYTES = 20 * 1024 * 1024;

// =====================================================
// 2. HELPER DATA PESAN & IDENTITAS
// =====================================================
function getChatMyUserId() {
  return (typeof currentUser !== 'undefined' && currentUser?.id) ? String(currentUser.id) : '';
}

function isChatMessageMine(msg) {
  if (!msg) return false;
  const isAi = Boolean(
    msg.is_ai ||
    msg.role === 'assistant' ||
    msg.role === 'model' ||
    String(msg.sender_email || '').toLowerCase() === 'ai@dossiq.app'
  );
  if (isAi) return false;
  const myUid = getChatMyUserId();
  const senderUid = msg.sender_user_id ? String(msg.sender_user_id) : '';
  const myEmail = typeof getMyEmailLower === 'function' ? getMyEmailLower() : '';
  const senderEmail = String(msg.sender_email || '').trim().toLowerCase();
  return Boolean(
    (myUid && senderUid && senderUid === myUid) ||
    (myEmail && senderEmail && senderEmail === myEmail)
  );
}

function isChatMessageHiddenForMe(msg) {
  if (!msg) return true;
  const myUid = getChatMyUserId();
  if (!myUid) return false;
  const arr = Array.isArray(msg.deleted_for_users) ? msg.deleted_for_users : [];
  return arr.map(String).includes(myUid);
}

function findGroupChatMsgById(msgId) {
  return (typeof activeGroupChats !== 'undefined' ? activeGroupChats : [])
    .find(m => String(m.id) === String(msgId)) || null;
}

function getChatMsgPreviewForNotif(msgType, text, mediaName, pollQuestion, viewOnce = false) {
  const cleanText = String(text || '').trim();
  if (viewOnce && msgType === 'image') return '🔒 Foto sekali lihat';
  if (viewOnce && msgType === 'video') return '🔒 Video sekali lihat';
  if (msgType === 'image') return cleanText ? `📷 Foto: ${cleanText}` : '📷 Mengirim foto';
  if (msgType === 'video') return cleanText ? `🎥 Video: ${cleanText}` : '🎥 Mengirim video';
  if (msgType === 'document') return `📄 Dokumen: ${mediaName || cleanText || 'File'}`;
  if (msgType === 'poll') return `📊 Polling: ${pollQuestion || cleanText || 'Polling baru'}`;
  if (msgType === 'voice') return '🎤 Pesan suara';
  if (msgType === 'sticker') return '✨ Stiker';
  return cleanText || 'Pesan baru';
}

function formatChatClockOnly(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function formatChatDayDivider(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getTime() - 86400000);
  const yestStr = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const dStr = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (dStr === todayStr) return currentLang === 'en' ? 'Today' : 'Hari ini';
  if (dStr === yestStr) return currentLang === 'en' ? 'Yesterday' : 'Kemarin';
  return d.toLocaleDateString(currentLang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric'
  });
}

function resetChatComposerState() {
  chatAttachMenuOpen = false;
  if (typeof chatStickerDrawerOpen !== 'undefined') chatStickerDrawerOpen = false;
  if (typeof cleanupVoiceRecorderResources === 'function') cleanupVoiceRecorderResources();
  if (typeof stopActiveVoiceNotePlayback === 'function') stopActiveVoiceNotePlayback();
  if (chatPendingMedia?.previewUrl && String(chatPendingMedia.previewUrl).startsWith('blob:')) {
    try { URL.revokeObjectURL(chatPendingMedia.previewUrl); } catch (_) {}
  }
  chatPendingMedia = null;
  chatEditingMsgId = null;
}

// =====================================================
// 3. INJEKSI MODAL CHAT (AKSI PESAN, HAPUS, POLLING, PEMILIH, LIGHTBOX)
// =====================================================
function ensureChatModalsDom() {
  if (document.getElementById('chat-action-sheet-overlay')) return;

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <!-- ACTION SHEET PESAN (SALIN / EDIT / HAPUS) -->
    <div id="chat-action-sheet-overlay" onclick="if (event.target === this) closeChatActionSheet()"
      class="sheet-overlay fixed inset-0 z-[94] hidden bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-xs rounded-t-[24px] sm:rounded-[22px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div id="chat-action-sheet-body" class="p-3 space-y-1.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-3"></div>
      </div>
    </div>

    <!-- MODAL PILIH HAPUS PESAN (UNTUK SAYA / UNTUK SEMUA) -->
    <div id="chat-delete-overlay" onclick="if (event.target === this) closeChatDeleteModal()"
      class="fixed inset-0 z-[98] hidden bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full max-w-[340px] rounded-[22px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] p-5 space-y-4">
        <div>
          <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Hapus Pesan?</h3>
          <p id="chat-delete-desc" class="text-[13px] text-apple-sub dark:text-apple-darkSub mt-1 leading-relaxed">
            Pilih apakah pesan ini dihapus untuk kamu sendiri atau untuk semua anggota kelompok.
          </p>
        </div>
        <div id="chat-delete-actions" class="space-y-2"></div>
      </div>
    </div>

    <!-- MODAL BUAT POLLING ALA WA -->
    <div id="chat-poll-overlay" onclick="if (event.target === this) closeCreatePollModal()"
      class="sheet-overlay fixed inset-0 z-[94] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md max-h-[90dvh] rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Buat Polling</h3>
          <button type="button" onclick="closeCreatePollModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>
        <form id="chat-poll-form" onsubmit="handleCreatePollSubmit(event)" class="p-5 space-y-4 overflow-y-auto">
          <div>
            <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Pertanyaan</label>
            <input id="chat-poll-question" type="text" required maxlength="160"
              class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14.5px]" />
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">Pilihan Jawaban</label>
              <button type="button" onclick="addChatPollOptionRow()"
                class="text-[12px] font-semibold text-apple-blue dark:text-apple-darkBlue hover:underline flex items-center gap-1">
                <i class="ph-bold ph-plus text-xs"></i> Tambah pilihan
              </button>
            </div>
            <div id="chat-poll-options-list" class="space-y-2"></div>
          </div>

          <label class="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[14px] bg-apple-bg dark:bg-apple-darkSurface cursor-pointer">
            <span class="text-[13.5px] font-medium text-apple-ink dark:text-apple-darkInk">Izinkan pilih lebih dari satu</span>
            <input id="chat-poll-multi" type="checkbox" onchange="chatPollAllowMulti = this.checked" class="w-4 h-4 accent-apple-blue rounded" />
          </label>

          <button id="chat-poll-submit-btn" type="submit"
            class="w-full py-3 rounded-[14px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14.5px] transition disabled:opacity-60">
            Kirim Polling
          </button>
        </form>
      </div>
    </div>

    <!-- MODAL LIHAT DETAIL PEMILIH POLLING -->
    <div id="chat-poll-voters-overlay" onclick="if (event.target === this) closePollVotersModal()"
      class="sheet-overlay fixed inset-0 z-[96] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md max-h-[82dvh] rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Detail Suara Polling</h3>
          <button type="button" onclick="closePollVotersModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>
        <div id="chat-poll-voters-body" class="p-5 space-y-4 overflow-y-auto"></div>
      </div>
    </div>

    <!-- LIGHTBOX MEDIA CHAT (FOTO & UNDUH) -->
    <div id="chat-media-lightbox" onclick="closeChatMediaLightbox()"
      class="fixed inset-0 z-[112] hidden bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-3">
      <div class="fixed top-4 right-4 flex items-center gap-2 z-10" onclick="event.stopPropagation()">
        <a id="chat-media-lb-dl" href="#" target="_blank" rel="noopener" download
          class="h-10 px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[13px] font-semibold flex items-center gap-1.5 transition">
          <i class="ph-bold ph-download-simple text-[16px]"></i> Unduh
        </a>
        <button type="button" onclick="closeChatMediaLightbox()" aria-label="Tutup"
          class="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition">
          <i class="ph-bold ph-x text-lg"></i>
        </button>
      </div>
      <img id="chat-media-lb-img" src="" alt="" onclick="event.stopPropagation()"
        class="max-w-[92vw] max-h-[78dvh] rounded-[18px] object-contain shadow-2xl" />
      <div id="chat-media-lb-caption" class="text-white/90 text-[13.5px] text-center max-w-md px-3"></div>
    </div>
  `;
  document.body.appendChild(wrap);
}

// =====================================================
// 4. RENDER TAB DISKUSI ALA WHATSAPP (OVERRIDE tugas.js)
// =====================================================
function buildTugasDiskusiTabHtml(tugas, myGroup) {
  ensureChatModalsDom();
  const myEmail = getMyEmailLower();
  const visibleMsgs = (activeGroupChats || []).filter(m => !isChatMessageHiddenForMe(m));

  let chatRows = '';
  if (visibleMsgs.length === 0) {
    chatRows = `
      <div class="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-6 text-apple-muted dark:text-apple-darkMuted">
        <i class="ph ph-chats-circle text-3xl mb-2 opacity-70"></i>
        <div class="text-[13.5px] font-medium">${currentLang === 'en' ? 'Start group discussion' : 'Mulai diskusi kelompok'}</div>
      </div>`;
  } else {
    let lastDay = '';
    chatRows = visibleMsgs.map(msg => {
      const dayLabel = formatChatDayDivider(msg.created_at);
      let divider = '';
      if (dayLabel && dayLabel !== lastDay) {
        lastDay = dayLabel;
        divider = `
          <div class="flex justify-center my-1">
            <span class="px-3 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-[10.5px] font-semibold text-apple-sub dark:text-apple-darkSub">
              ${escapeHtml(dayLabel)}
            </span>
          </div>`;
      }
      return divider + buildGroupChatBubbleHtml(msg, myEmail);
    }).join('');
  }

  const editingBanner = chatEditingMsgId ? (() => {
    const target = findGroupChatMsgById(chatEditingMsgId);
    const preview = String(target?.content || '').trim().slice(0, 80);
    return `
      <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-[13px] bg-apple-blue/10 dark:bg-apple-darkBlue/20 border-l-4 border-apple-blue dark:border-apple-darkBlue mb-2">
        <div class="min-w-0 flex-1">
          <div class="text-[11px] font-bold text-apple-blue dark:text-apple-darkBlue">Mengedit pesan</div>
          <div class="text-[12px] text-apple-sub dark:text-apple-darkSub truncate">${escapeHtml(preview)}</div>
        </div>
        <button type="button" onclick="cancelEditGroupMessage()" aria-label="Batal edit"
          class="w-6 h-6 rounded-full hover:bg-black/10 dark:hover:bg-white/15 text-apple-sub dark:text-apple-darkSub flex items-center justify-center shrink-0">
          <i class="ph-bold ph-x text-xs"></i>
        </button>
      </div>`;
  })() : '';

  const canViewOnce = chatPendingMedia && (chatPendingMedia.kind === 'image' || chatPendingMedia.kind === 'video');
  const pendingPreviewHtml = chatPendingMedia ? `
    <div class="relative flex items-center gap-2.5 p-2 pr-9 mb-2 rounded-[14px] bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.08] dark:border-white/[0.12]">
      ${chatPendingMedia.kind === 'image' && chatPendingMedia.previewUrl
        ? `<img src="${chatPendingMedia.previewUrl}" alt="" class="w-11 h-11 rounded-[10px] object-cover shrink-0" />`
        : chatPendingMedia.kind === 'video'
          ? `<div class="w-11 h-11 rounded-[10px] bg-purple-500/15 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0"><i class="ph-fill ph-video-camera text-[20px]"></i></div>`
          : `<div class="w-11 h-11 rounded-[10px] bg-apple-blue/15 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0"><i class="ph-fill ph-file-text text-[20px]"></i></div>`
      }
      <div class="min-w-0 flex-1">
        <div class="text-[13px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(chatPendingMedia.name)}</div>
        <div class="flex items-center gap-2 mt-0.5 flex-wrap">
          <span class="text-[11px] text-apple-muted dark:text-apple-darkMuted">${formatFileSize(chatPendingMedia.size)}</span>
          ${canViewOnce && typeof togglePendingViewOnce === 'function' ? `
            <button type="button" onclick="togglePendingViewOnce()"
              class="px-2 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                chatPendingMedia.viewOnce
                  ? 'bg-apple-green text-white shadow-sm'
                  : 'bg-black/[0.07] dark:bg-white/[0.12] text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white'
              }">
              <i class="ph-fill ph-number-circle-one text-[13px]"></i>
              <span>Sekali lihat</span>
            </button>
          ` : ''}
        </div>
      </div>
      <button type="button" onclick="clearPendingChatMedia()" aria-label="Batal lampiran"
        class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/[0.09] dark:bg-white/[0.15] hover:bg-apple-red hover:text-white text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
        <i class="ph-bold ph-x text-[11px]"></i>
      </button>
    </div>` : '';

  const attachMenuHtml = chatAttachMenuOpen ? `
    <div id="td-attach-tray" class="mb-2.5 p-3 rounded-[18px] bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.10] grid grid-cols-4 gap-2">
      <button type="button" onclick="triggerChatMediaPicker('camera')" class="flex flex-col items-center gap-1.5 py-1.5 rounded-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition">
        <span class="w-11 h-11 rounded-full bg-gradient-to-br from-[#FF2D55] to-[#FF6482] text-white flex items-center justify-center shadow-sm">
          <i class="ph-fill ph-camera text-[20px]"></i>
        </span>
        <span class="text-[11.5px] font-medium text-apple-ink dark:text-apple-darkInk">Kamera</span>
      </button>
      <button type="button" onclick="triggerChatMediaPicker('gallery')" class="flex flex-col items-center gap-1.5 py-1.5 rounded-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition">
        <span class="w-11 h-11 rounded-full bg-gradient-to-br from-[#AF52DE] to-[#7D3C98] text-white flex items-center justify-center shadow-sm">
          <i class="ph-fill ph-image text-[20px]"></i>
        </span>
        <span class="text-[11.5px] font-medium text-apple-ink dark:text-apple-darkInk">Galeri</span>
      </button>
      <button type="button" onclick="triggerChatMediaPicker('document')" class="flex flex-col items-center gap-1.5 py-1.5 rounded-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition">
        <span class="w-11 h-11 rounded-full bg-gradient-to-br from-[#007AFF] to-[#5AC8FA] text-white flex items-center justify-center shadow-sm">
          <i class="ph-fill ph-file-text text-[20px]"></i>
        </span>
        <span class="text-[11.5px] font-medium text-apple-ink dark:text-apple-darkInk">Dokumen</span>
      </button>
      <button type="button" onclick="openCreatePollModal()" class="flex flex-col items-center gap-1.5 py-1.5 rounded-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition">
        <span class="w-11 h-11 rounded-full bg-gradient-to-br from-[#34C759] to-[#28A745] text-white flex items-center justify-center shadow-sm">
          <i class="ph-fill ph-chart-bar text-[20px]"></i>
        </span>
        <span class="text-[11.5px] font-medium text-apple-ink dark:text-apple-darkInk">Polling</span>
      </button>
    </div>` : '';

  const isRecording = Boolean(typeof chatIsRecordingVn !== 'undefined' && chatIsRecordingVn);
  const stickerOpen = Boolean(typeof chatStickerDrawerOpen !== 'undefined' && chatStickerDrawerOpen);
  const stickerDrawerHtml = (stickerOpen && typeof buildChatStickerDrawerHtml === 'function')
    ? buildChatStickerDrawerHtml()
    : '';
  const showSendByDefault = Boolean(chatEditingMsgId || chatPendingMedia);
  const hasVoiceSupport = typeof startVoiceNoteRecording === 'function';

  const composerFormHtml = isRecording
    ? `
      <div class="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[20px] bg-apple-red/10 dark:bg-apple-red/15 border border-apple-red/25">
        <button type="button" onclick="cancelVoiceNoteRecording()" aria-label="Batal rekam"
          class="w-10 h-10 rounded-full bg-white dark:bg-apple-darkCard text-apple-red hover:bg-apple-red hover:text-white flex items-center justify-center shrink-0 transition">
          <i class="ph-bold ph-trash text-[18px]"></i>
        </button>
        <div class="flex items-center gap-2 min-w-0 flex-1 justify-center">
          <span class="w-2.5 h-2.5 rounded-full bg-apple-red animate-pulse shrink-0"></span>
          <span id="td-vn-timer" class="text-[14.5px] font-bold text-apple-ink dark:text-apple-darkInk tabular-nums">${typeof formatVnTime === 'function' ? formatVnTime(chatVnSeconds || 0) : '0:00'}</span>
          <span class="text-[12.5px] text-apple-sub dark:text-apple-darkSub truncate">Merekam suara...</span>
        </div>
        <button type="button" onclick="stopAndSendVoiceNote()" aria-label="Kirim pesan suara"
          class="w-10 h-10 rounded-full bg-apple-green hover:bg-[#2DB84E] text-white flex items-center justify-center shrink-0 shadow-sm transition">
          <i class="ph-bold ph-paper-plane-right text-[17px]"></i>
        </button>
      </div>`
    : `
      <form onsubmit="handleGroupChatSubmit(event)" class="flex items-end gap-1.5">
        ${!chatEditingMsgId ? `
          <button type="button" onclick="toggleChatAttachMenu()" aria-label="Lampirkan"
            class="w-9 h-9 rounded-full ${chatAttachMenuOpen ? 'bg-apple-ink dark:bg-white text-white dark:text-apple-ink rotate-45' : 'bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white'} flex items-center justify-center shrink-0 transition duration-150">
            <i class="ph-bold ph-plus text-[17px]"></i>
          </button>
          ${typeof toggleChatStickerDrawer === 'function' ? `
            <button type="button" onclick="toggleChatStickerDrawer()" aria-label="Stiker"
              class="w-9 h-9 rounded-full ${stickerOpen ? 'bg-apple-blue dark:bg-apple-darkBlue text-white' : 'bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white'} flex items-center justify-center shrink-0 transition">
              <i class="ph-bold ph-smiley-sticker text-[18px]"></i>
            </button>
          ` : ''}
        ` : ''}
        <textarea id="td-chat-input" rows="1"
          oninput="autoResizeTextarea(this); if (typeof syncChatSendOrMicButton === 'function') syncChatSendOrMicButton()"
          onkeydown="handleGroupChatKeydown(event)"
          placeholder="${chatEditingMsgId ? 'Edit pesan...' : (chatPendingMedia ? 'Tambah keterangan...' : (currentLang === 'en' ? 'Write a message...' : 'Tulis pesan...'))}"
          class="apple-input flex-1 px-3.5 py-2 rounded-[18px] text-[14.5px] resize-none max-h-28 leading-snug"></textarea>
        <button id="td-chat-send-btn" type="submit" aria-label="Kirim"
          class="${hasVoiceSupport && !showSendByDefault ? 'hidden ' : ''}w-10 h-10 rounded-full ${chatEditingMsgId ? 'bg-apple-green hover:bg-[#2DB84E]' : 'bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover'} disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition">
          <i class="ph-bold ${chatEditingMsgId ? 'ph-check' : 'ph-paper-plane-right'} text-[17px]"></i>
        </button>
        ${hasVoiceSupport ? `
          <button id="td-chat-mic-btn" type="button" onclick="startVoiceNoteRecording()" aria-label="Rekam pesan suara"
            class="${showSendByDefault ? 'hidden ' : ''}w-10 h-10 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white flex items-center justify-center shrink-0 transition">
            <i class="ph-fill ph-microphone text-[18px]"></i>
          </button>
        ` : ''}
      </form>`;

  return `
    <div class="flex-1 flex flex-col min-h-0 gap-2">
      <div id="td-chat-messages" class="flex-1 overflow-y-auto px-1 py-1 space-y-2.5 min-h-0">
        ${chatRows}
      </div>

      <div class="shrink-0 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
        ${editingBanner}
        ${pendingPreviewHtml}
        ${attachMenuHtml}
        ${stickerDrawerHtml}

        <!-- Hidden file inputs -->
        <input id="td-camera-input" type="file" accept="image/*" capture="environment" onchange="handleChatFilePicked(event, 'camera')" class="hidden" />
        <input id="td-gallery-input" type="file" accept="image/*,video/*" onchange="handleChatFilePicked(event, 'gallery')" class="hidden" />
        <input id="td-doc-input" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,*/*" onchange="handleChatFilePicked(event, 'document')" class="hidden" />
        <input id="td-sticker-file-input" type="file" accept="image/*" onchange="if (typeof handleStickerPhotoPicked === 'function') handleStickerPhotoPicked(event)" class="hidden" />

        ${composerFormHtml}
      </div>
    </div>
  `;
}

// =====================================================
// 5. RENDER BUBBLE PESAN (TEKS, MEDIA, POLLING, DIHAPUS)
// =====================================================
function buildPollCardHtml(msg, isMe) {
  const poll = msg.poll_data;
  if (!poll || !Array.isArray(poll.options)) return '';

  const myUid = getChatMyUserId();
  const votesMap = (poll.votes && typeof poll.votes === 'object') ? poll.votes : {};
  const mySelected = Array.isArray(votesMap[myUid]) ? votesMap[myUid].map(String) : [];

  const optionCounts = {};
  let totalVoters = 0;
  Object.keys(votesMap).forEach(uid => {
    const arr = Array.isArray(votesMap[uid]) ? votesMap[uid] : [];
    if (arr.length > 0) totalVoters += 1;
    arr.forEach(optId => {
      const k = String(optId);
      optionCounts[k] = (optionCounts[k] || 0) + 1;
    });
  });

  const subText = poll.multi
    ? (currentLang === 'en' ? 'Select one or more' : 'Pilih satu atau lebih')
    : (currentLang === 'en' ? 'Select one' : 'Pilih satu');

  const optionsHtml = poll.options.map(opt => {
    const oid = String(opt.id);
    const cnt = optionCounts[oid] || 0;
    const pct = totalVoters > 0 ? Math.round((cnt / totalVoters) * 100) : 0;
    const picked = mySelected.includes(oid);

    const trackBg = isMe ? 'bg-white/20' : 'bg-black/[0.08] dark:bg-white/[0.12]';
    const fillBg = isMe ? 'bg-white' : 'bg-apple-blue dark:bg-apple-darkBlue';
    const boxCls = picked
      ? (isMe ? 'bg-white text-apple-blue border-white' : 'bg-apple-blue dark:bg-apple-darkBlue text-white border-transparent')
      : (isMe ? 'border-white/60 text-transparent' : 'border-black/25 dark:border-white/30 text-transparent');

    return `
      <button type="button" onclick="voteChatPoll('${escapeHtml(msg.id)}', '${escapeHtml(oid)}')"
        class="w-full text-left py-1.5 group transition active:scale-[0.99]">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <span class="w-4 h-4 ${poll.multi ? 'rounded-[5px]' : 'rounded-full'} border-2 flex items-center justify-center shrink-0 transition ${boxCls}">
              <i class="ph-bold ph-check text-[9px]"></i>
            </span>
            <span class="text-[13.5px] font-medium break-words [overflow-wrap:anywhere] leading-snug">${escapeHtml(opt.text)}</span>
          </div>
          <span class="text-[11.5px] font-semibold opacity-85 shrink-0">${cnt}</span>
        </div>
        <div class="mt-1.5 ml-6 h-1.5 rounded-full overflow-hidden ${trackBg}">
          <div class="h-full rounded-full transition-all duration-300 ${fillBg}" style="width:${pct}%"></div>
        </div>
      </button>
    `;
  }).join('');

  return `
    <div class="min-w-[215px] sm:min-w-[250px] space-y-2">
      <div>
        <div class="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-75">
          <i class="ph-fill ph-chart-bar text-[13px]"></i> Polling
        </div>
        <div class="text-[14.5px] font-bold leading-snug mt-0.5 break-words">${escapeHtml(poll.question)}</div>
        <div class="text-[11px] opacity-75 mt-0.5">${subText}</div>
      </div>
      <div class="space-y-1">${optionsHtml}</div>
      <div class="pt-1.5 border-t ${isMe ? 'border-white/20' : 'border-black/[0.08] dark:border-white/[0.10]'} flex items-center justify-between text-[11.5px]">
        <span class="opacity-80">${totalVoters} suara</span>
        <button type="button" onclick="openPollVotersModal('${escapeHtml(msg.id)}')"
          class="font-semibold hover:underline">
          Lihat suara
        </button>
      </div>
    </div>
  `;
}

function buildChatMediaInnerHtml(msg, isMe) {
  const msgType = String(msg.msg_type || 'text');
  const url = String(msg.media_url || '').trim();
  const caption = String(msg.content ?? msg.message ?? msg.pesan ?? '').trim();

  if (msgType === 'poll') {
    return buildPollCardHtml(msg, isMe);
  }

  if (msgType === 'voice' && url && typeof buildVoiceNoteBubbleHtml === 'function') {
    return buildVoiceNoteBubbleHtml(msg, isMe);
  }

  if (msg.view_once && (msgType === 'image' || msgType === 'video') && typeof buildViewOnceBubbleHtml === 'function') {
    return buildViewOnceBubbleHtml(msg, isMe);
  }

  if (msgType === 'image' && url) {
    return `
      <div class="space-y-1.5">
        <button type="button" onclick="openChatMediaLightbox('${escapeHtml(url)}', '${escapeHtml(caption || msg.media_name || '')}')"
          class="block rounded-[12px] overflow-hidden max-w-[240px] sm:max-w-[270px] bg-black/10 active:scale-[0.98] transition">
          <img src="${escapeHtml(url)}" alt="Foto" loading="lazy" class="w-full max-h-[280px] object-cover block" />
        </button>
        ${caption ? `<div class="text-[14px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${linkifyHtml(caption)}</div>` : ''}
      </div>
    `;
  }

  if (msgType === 'video' && url) {
    return `
      <div class="space-y-1.5">
        <div class="rounded-[12px] overflow-hidden max-w-[250px] sm:max-w-[280px] bg-black">
          <video src="${escapeHtml(url)}" controls playsinline preload="metadata" class="w-full max-h-[260px] block"></video>
        </div>
        ${caption ? `<div class="text-[14px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${linkifyHtml(caption)}</div>` : ''}
      </div>
    `;
  }

  if (msgType === 'document' && url) {
    const fileName = msg.media_name || 'Dokumen';
    const sizeText = msg.media_size ? formatFileSize(msg.media_size) : 'File';
    return `
      <div class="space-y-1.5">
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener"
          class="flex items-center gap-2.5 p-2.5 rounded-[12px] ${isMe ? 'bg-white/15 hover:bg-white/25' : 'bg-white dark:bg-apple-darkCard border border-black/[0.06] dark:border-white/[0.10] hover:border-apple-blue/40'} transition min-w-[200px]">
          <div class="w-9 h-9 rounded-[10px] ${isMe ? 'bg-white/20 text-white' : 'bg-apple-blue/12 dark:bg-apple-darkBlue/25 text-apple-blue dark:text-apple-darkBlue'} flex items-center justify-center shrink-0">
            <i class="ph-fill ph-file-text text-[19px]"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-[13px] font-semibold truncate">${escapeHtml(fileName)}</div>
            <div class="text-[11px] opacity-75">${escapeHtml(sizeText)}</div>
          </div>
          <i class="ph-bold ph-download-simple text-[15px] opacity-80 shrink-0"></i>
        </a>
        ${caption ? `<div class="text-[14px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${linkifyHtml(caption)}</div>` : ''}
      </div>
    `;
  }

  return `<div class="text-[14px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${linkifyHtml(caption)}</div>`;
}

function buildGroupChatBubbleHtml(msg, myEmail) {
  if (isChatMessageHiddenForMe(msg)) return '';

  const isAi = Boolean(
    msg.is_ai ||
    msg.role === 'assistant' ||
    msg.role === 'model' ||
    String(msg.sender_email || '').toLowerCase() === 'ai@dossiq.app'
  );
  const isMe = !isAi && isChatMessageMine(msg);
  const senderEmail = String(msg.sender_email || '').trim().toLowerCase();
  const senderName = String(msg.sender_name || msg.sender_nama || msg.pengirim_nama || (isAi ? 'Dossiq AI' : 'Teman')).trim();
  const timeStr = formatChatClockOnly(msg.created_at) || formatRelativeChatTime(msg.created_at);
  const editedBadge = msg.edited_at ? `<span class="opacity-70 italic mr-1">diedit</span>` : '';

  // Pesan yang dihapus untuk semua orang (huruf miring sesuai permintaan #18)
  if (msg.deleted_for_all) {
    const deleter = String(msg.deleted_by_name || senderName || 'pengguna').trim();
    const deletedLabel = `Pesan ini dihapus oleh ${deleter}`;
    const bubbleAlign = isMe ? 'items-end' : 'items-start';
    const bubbleStyle = isMe
      ? 'bg-apple-blue/12 dark:bg-apple-darkBlue/20 text-apple-sub dark:text-apple-darkSub border border-apple-blue/20 rounded-br-[6px]'
      : 'bg-apple-bg dark:bg-apple-darkSurface text-apple-muted dark:text-apple-darkMuted border border-black/[0.06] dark:border-white/[0.08] rounded-bl-[6px]';

    return `
      <div class="flex flex-col ${bubbleAlign}" data-chat-id="${escapeHtml(msg.id)}">
        <div class="max-w-[82%] rounded-[16px] px-3.5 py-2 ${bubbleStyle} flex items-center gap-1.5 text-[13px] italic">
          <i class="ph ph-prohibit text-[14px] shrink-0 opacity-75"></i>
          <span>${escapeHtml(deletedLabel)}</span>
        </div>
        <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted mt-0.5 px-1">${escapeHtml(timeStr)}</span>
      </div>
    `;
  }

  // Pesan Dossiq AI
  if (isAi) {
    const text = String(msg.content ?? msg.message ?? msg.pesan ?? '').trim();
    return `
      <div class="flex items-start gap-2.5 group" data-chat-id="${escapeHtml(msg.id)}">
        <div class="no-save-wrap w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5">
          <img src="icon-ai.png" alt="Dossiq" draggable="false"
            onerror="this.onerror=null; this.src='icon.png';"
            oncontextmenu="return false;"
            class="no-save-img w-6 h-6 object-contain" />
        </div>
        <div class="max-w-[85%] rounded-[18px] rounded-tl-[6px] px-3.5 py-2.5 bg-apple-blue/[0.08] dark:bg-apple-darkBlue/15 border border-apple-blue/15">
          <div class="flex items-center justify-between gap-3 mb-1">
            <span class="text-[11.5px] font-bold text-apple-blue dark:text-apple-darkBlue">Dossiq AI</span>
            <div class="flex items-center gap-1">
              <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted">${escapeHtml(timeStr)}</span>
              <button type="button" onclick="openChatActionSheet('${escapeHtml(msg.id)}', event)" aria-label="Opsi pesan"
                class="w-6 h-6 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.10] text-apple-muted flex items-center justify-center transition">
                <i class="ph-bold ph-dots-three text-[14px]"></i>
              </button>
            </div>
          </div>
          <div class="ai-markdown text-[13.5px] text-apple-ink dark:text-apple-darkInk">${renderSafeMarkdown(text)}</div>
        </div>
      </div>
    `;
  }

  // Stiker tampil melayang bersih tanpa kotak bubble tebal (ala WA)
  if (String(msg.msg_type || '') === 'sticker' && msg.media_url) {
    const stickerUrl = escapeHtml(msg.media_url);
    if (isMe) {
      return `
        <div class="flex flex-col items-end group" data-chat-id="${escapeHtml(msg.id)}">
          <div class="flex items-center gap-1">
            <button type="button" onclick="openChatActionSheet('${escapeHtml(msg.id)}', event)" aria-label="Opsi stiker"
              class="w-7 h-7 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.10] text-apple-muted flex items-center justify-center shrink-0 opacity-75 hover:opacity-100 transition">
              <i class="ph-bold ph-dots-three-vertical text-[14px]"></i>
            </button>
            <button type="button" onclick="if (typeof openStickerPreviewSheet === 'function') openStickerPreviewSheet('${stickerUrl}')"
              class="active:scale-95 transition">
              <img src="${stickerUrl}" alt="Stiker" loading="lazy" class="w-32 h-32 object-contain drop-shadow-md" />
            </button>
          </div>
          <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted mt-0.5 px-1">${escapeHtml(timeStr)}</span>
        </div>
      `;
    }

    const senderMhsSt = (typeof findStudentForProfile === 'function')
      ? (findStudentForProfile(senderEmail) || findStudentForProfile(senderName))
      : null;
    const liveSenderSt = senderMhsSt && typeof getDisplayNameFor === 'function'
      ? getDisplayNameFor(senderMhsSt, senderName)
      : senderName;
    const profArgSt = senderMhsSt ? String(senderMhsSt.id) : escapeHtml(senderEmail || senderName);
    const avSt = typeof renderAvatarCircleHtml === 'function'
      ? renderAvatarCircleHtml(senderMhsSt?.foto_url, liveSenderSt, 'w-7 h-7', 'text-[10px]')
      : '';

    return `
      <div class="flex items-end gap-2 group" data-chat-id="${escapeHtml(msg.id)}">
        <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${profArgSt}')" class="shrink-0 mb-4 active:scale-95 transition">
          ${avSt}
        </button>
        <div class="flex flex-col items-start">
          <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${profArgSt}')"
            class="text-[11px] font-semibold text-apple-blue dark:text-apple-darkBlue hover:underline mb-0.5 px-1">
            ${escapeHtml(liveSenderSt)}
          </button>
          <div class="flex items-center gap-1">
            <button type="button" onclick="if (typeof openStickerPreviewSheet === 'function') openStickerPreviewSheet('${stickerUrl}')"
              class="active:scale-95 transition">
              <img src="${stickerUrl}" alt="Stiker" loading="lazy" class="w-32 h-32 object-contain drop-shadow-md" />
            </button>
            <button type="button" onclick="openChatActionSheet('${escapeHtml(msg.id)}', event)" aria-label="Opsi stiker"
              class="w-7 h-7 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.10] text-apple-muted flex items-center justify-center shrink-0 opacity-75 hover:opacity-100 transition">
              <i class="ph-bold ph-dots-three-vertical text-[14px]"></i>
            </button>
          </div>
          <span class="text-[10px] text-apple-muted dark:text-apple-darkMuted mt-0.5 px-1">${escapeHtml(timeStr)}</span>
        </div>
      </div>
    `;
  }

  const innerHtml = buildChatMediaInnerHtml(msg, isMe);

  // Pesan milik sendiri (kanan)
  if (isMe) {
    return `
      <div class="flex flex-col items-end group" data-chat-id="${escapeHtml(msg.id)}">
        <div class="flex items-center gap-1 max-w-[88%]">
          <button type="button" onclick="openChatActionSheet('${escapeHtml(msg.id)}', event)" aria-label="Opsi pesan"
            class="w-7 h-7 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.10] text-apple-muted dark:text-apple-darkMuted flex items-center justify-center shrink-0 opacity-75 hover:opacity-100 transition">
            <i class="ph-bold ph-dots-three-vertical text-[14px]"></i>
          </button>
          <div class="rounded-[18px] rounded-br-[6px] px-3.5 py-2.5 bg-apple-blue dark:bg-apple-darkBlue text-white min-w-0">
            ${innerHtml}
            <div class="flex items-center justify-end gap-1 mt-1 text-[10px] text-white/75">
              ${editedBadge}
              <span>${escapeHtml(timeStr)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // Pesan dari anggota kelompok lain (kiri)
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
    <div class="flex items-end gap-2 group" data-chat-id="${escapeHtml(msg.id)}">
      <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${profileArg}')" class="shrink-0 mb-1 active:scale-95 transition">
        ${senderAvatarHtml}
      </button>
      <div class="flex items-center gap-1 max-w-[82%] min-w-0">
        <div class="rounded-[18px] rounded-bl-[6px] px-3.5 py-2.5 bg-apple-bg dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk min-w-0">
          <button type="button" onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${profileArg}')"
            class="text-[11.5px] font-semibold text-apple-blue dark:text-apple-darkBlue hover:underline mb-0.5 block text-left">
            ${escapeHtml(liveSenderName)}
          </button>
          ${innerHtml}
          <div class="flex items-center justify-end gap-1 mt-1 text-[10px] text-apple-muted dark:text-apple-darkMuted">
            ${editedBadge}
            <span>${escapeHtml(timeStr)}</span>
          </div>
        </div>
        <button type="button" onclick="openChatActionSheet('${escapeHtml(msg.id)}', event)" aria-label="Opsi pesan"
          class="w-7 h-7 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.10] text-apple-muted dark:text-apple-darkMuted flex items-center justify-center shrink-0 opacity-75 hover:opacity-100 transition">
          <i class="ph-bold ph-dots-three-vertical text-[14px]"></i>
        </button>
      </div>
    </div>
  `;
}

// =====================================================
// 6. REALTIME SYNC (INSERT, UPDATE, DELETE)
// =====================================================
async function loadAndSubscribeGroupChat(kelompokId) {
  cleanupKelompokRealtime();
  resetChatComposerState();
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
        event: '*',
        schema: 'public',
        table: 'tugas_kelompok_chat',
        filter: `kelompok_id=eq.${kelompokId}`
      },
      (payload) => {
        const ev = payload?.eventType;
        if (ev === 'INSERT' && payload?.new) {
          const row = payload.new;
          if (!activeGroupChats.some(m => String(m.id) === String(row.id))) {
            activeGroupChats.push(row);
            if (activeTugasTab === 'diskusi') {
              renderChatMessagesContainerOnly(true);
            }
          }
        } else if (ev === 'UPDATE' && payload?.new) {
          const row = payload.new;
          const idx = activeGroupChats.findIndex(m => String(m.id) === String(row.id));
          if (idx >= 0) activeGroupChats[idx] = { ...activeGroupChats[idx], ...row };
          else activeGroupChats.push(row);
          if (activeTugasTab === 'diskusi') {
            renderChatMessagesContainerOnly(false);
          }
          if (chatPollVotersMsgId && String(chatPollVotersMsgId) === String(row.id)) {
            renderPollVotersModalBody(row);
          }
        } else if (ev === 'DELETE' && payload?.old) {
          activeGroupChats = activeGroupChats.filter(m => String(m.id) !== String(payload.old.id));
          if (activeTugasTab === 'diskusi') {
            renderChatMessagesContainerOnly(false);
          }
        }
      }
    )
    .subscribe();
}

function renderChatMessagesContainerOnly(scrollDown = false) {
  const box = document.getElementById('td-chat-messages');
  if (!box) {
    if (activeDetailTugasId) renderTugasDetailBody();
    return;
  }
  const prevScrollTop = box.scrollTop;
  const myEmail = getMyEmailLower();
  const visibleMsgs = (activeGroupChats || []).filter(m => !isChatMessageHiddenForMe(m));

  if (visibleMsgs.length === 0) {
    box.innerHTML = `
      <div class="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-6 text-apple-muted dark:text-apple-darkMuted">
        <i class="ph ph-chats-circle text-3xl mb-2 opacity-70"></i>
        <div class="text-[13.5px] font-medium">${currentLang === 'en' ? 'Start group discussion' : 'Mulai diskusi kelompok'}</div>
      </div>`;
  } else {
    let lastDay = '';
    box.innerHTML = visibleMsgs.map(msg => {
      const dayLabel = formatChatDayDivider(msg.created_at);
      let divider = '';
      if (dayLabel && dayLabel !== lastDay) {
        lastDay = dayLabel;
        divider = `
          <div class="flex justify-center my-1">
            <span class="px-3 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-[10.5px] font-semibold text-apple-sub dark:text-apple-darkSub">
              ${escapeHtml(dayLabel)}
            </span>
          </div>`;
      }
      return divider + buildGroupChatBubbleHtml(msg, myEmail);
    }).join('');
  }

  if (scrollDown) {
    scrollGroupChatToBottom(true);
  } else {
    box.scrollTop = prevScrollTop;
  }
}

// =====================================================
// 7. LAMPIRAN KAMERA, GALERI (FOTO/VIDEO), & DOKUMEN
// =====================================================
function toggleChatAttachMenu(forceVal = null) {
  chatAttachMenuOpen = forceVal === null ? !chatAttachMenuOpen : Boolean(forceVal);
  if (chatAttachMenuOpen && typeof chatStickerDrawerOpen !== 'undefined') {
    chatStickerDrawerOpen = false;
  }
  renderTugasDetailBody();
}

function triggerChatMediaPicker(kind) {
  chatAttachMenuOpen = false;
  const idMap = {
    camera: 'td-camera-input',
    gallery: 'td-gallery-input',
    document: 'td-doc-input'
  };
  const inp = document.getElementById(idMap[kind]);
  if (inp) inp.click();
}

function compressChatImage(file, maxDim = 1600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const r = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Gagal mengompresi foto'));
          resolve({
            blob,
            previewUrl: canvas.toDataURL('image/jpeg', 0.82),
            mime: 'image/jpeg'
          });
        }, 'image/jpeg', 0.82);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleChatFilePicked(e, sourceKind) {
  const file = e?.target?.files?.[0];
  if (e?.target) e.target.value = '';
  if (!file) return;

  const mime = String(file.type || '').toLowerCase();
  try {
    if (sourceKind === 'camera' || (sourceKind === 'gallery' && mime.startsWith('image/'))) {
      const { blob, previewUrl, mime: outMime } = await compressChatImage(file, 1600);
      chatPendingMedia = {
        kind: 'image',
        viewOnce: false,
        file,
        blob,
        name: file.name || `foto_${Date.now()}.jpg`,
        size: blob.size,
        mime: outMime,
        previewUrl
      };
    } else if (sourceKind === 'gallery' && mime.startsWith('video/')) {
      if (file.size > CHAT_MAX_VIDEO_BYTES) {
        showToast('Ukuran video maksimal 25 MB', true);
        return;
      }
      chatPendingMedia = {
        kind: 'video',
        viewOnce: false,
        file,
        blob: file,
        name: file.name || `video_${Date.now()}.mp4`,
        size: file.size,
        mime: mime || 'video/mp4',
        previewUrl: URL.createObjectURL(file)
      };
    } else {
      if (file.size > CHAT_MAX_DOC_BYTES) {
        showToast('Ukuran dokumen maksimal 20 MB', true);
        return;
      }
      chatPendingMedia = {
        kind: 'document',
        file,
        blob: file,
        name: file.name || 'dokumen',
        size: file.size,
        mime: mime || 'application/octet-stream',
        previewUrl: ''
      };
    }
    chatAttachMenuOpen = false;
    renderTugasDetailBody();
    setTimeout(() => document.getElementById('td-chat-input')?.focus(), 40);
  } catch (err) {
    showToast(err?.message || 'Gagal menyiapkan file', true);
  }
}

function clearPendingChatMedia() {
  if (chatPendingMedia?.previewUrl && String(chatPendingMedia.previewUrl).startsWith('blob:')) {
    try { URL.revokeObjectURL(chatPendingMedia.previewUrl); } catch (_) {}
  }
  chatPendingMedia = null;
  renderTugasDetailBody();
}

async function uploadChatMediaFile(kelompokId, mediaObj) {
  const cleanName = String(mediaObj.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = mediaObj.kind === 'image' && !cleanName.includes('.') ? '.jpg' : '';
  const path = `grp_${kelompokId}/${Date.now()}_${cleanName}${ext}`;
  const { error } = await sb.storage
    .from('chat-media')
    .upload(path, mediaObj.blob, {
      contentType: mediaObj.mime || 'application/octet-stream',
      upsert: false
    });

  if (error) {
    throw new Error('Gagal mengunggah media: ' + (error.message || 'Pastikan bucket chat-media sudah dibuat.'));
  }
  const { data } = sb.storage.from('chat-media').getPublicUrl(path);
  return data?.publicUrl || null;
}

function openChatMediaLightbox(url, caption = '') {
  ensureChatModalsDom();
  const img = document.getElementById('chat-media-lb-img');
  const cap = document.getElementById('chat-media-lb-caption');
  const dl = document.getElementById('chat-media-lb-dl');
  if (img) img.src = url;
  if (cap) cap.textContent = caption || '';
  if (dl) dl.href = url;
  document.getElementById('chat-media-lightbox')?.classList.remove('hidden');
}

function closeChatMediaLightbox() {
  document.getElementById('chat-media-lightbox')?.classList.add('hidden');
}

// =====================================================
// 8. KIRIM PESAN, MEDIA, EDIT PESAN, & @DOSSIQ
// =====================================================
async function insertEnhancedGroupChatRow(kelompokId, opts) {
  let senderUserId = null;
  if (!opts.isAi) {
    senderUserId = getChatMyUserId() || null;
    if (!senderUserId) {
      const { data: { session } } = await sb.auth.getSession();
      senderUserId = session?.user?.id || null;
    }
  }

  const fullRow = {
    kelompok_id: Number(kelompokId),
    sender_user_id: opts.isAi ? null : senderUserId,
    sender_email: opts.isAi ? 'ai@dossiq.app' : getMyEmailLower(),
    sender_name: String(opts.senderName || (opts.isAi ? 'Dossiq AI' : getMyDisplayName())).trim(),
    content: String(opts.content || '').trim(),
    is_ai: Boolean(opts.isAi),
    msg_type: opts.msgType || 'text',
    media_url: opts.mediaUrl || null,
    media_name: opts.mediaName || null,
    media_size: opts.mediaSize || null,
    media_mime: opts.mediaMime || null,
    media_duration: opts.mediaDuration || null,
    poll_data: opts.pollData || null,
    view_once: Boolean(opts.viewOnce),
    viewed_by_users: []
  };

  let res = await sb.from('tugas_kelompok_chat').insert([fullRow]).select().single();
  if (res.error && /column|schema cache/i.test(res.error.message || '')) {
    // Fallback jika kolom baru belum dijalankan di SQL
    const basicRow = {
      kelompok_id: Number(kelompokId),
      sender_user_id: opts.isAi ? null : senderUserId,
      sender_name: fullRow.sender_name,
      content: fullRow.content || fullRow.media_name || 'Lampiran',
      is_ai: fullRow.is_ai
    };
    res = await sb.from('tugas_kelompok_chat').insert([basicRow]).select().single();
  }

  if (res.error) throw new Error(res.error.message);
  return res.data;
}

async function handleGroupChatSubmit(e) {
  e.preventDefault();
  if (isSendingGroupChat || !activeChatGroupId) return;

  const inp = document.getElementById('td-chat-input');
  const btn = document.getElementById('td-chat-send-btn');
  const text = (inp?.value || '').trim();

  // Mode Edit Pesan
  if (chatEditingMsgId) {
    if (!text) {
      showToast('Pesan tidak boleh kosong', true);
      return;
    }
    const targetId = chatEditingMsgId;
    isSendingGroupChat = true;
    if (btn) btn.disabled = true;
    try {
      const nowIso = new Date().toISOString();
      const { data, error } = await sb
        .from('tugas_kelompok_chat')
        .update({ content: text, edited_at: nowIso })
        .eq('id', targetId)
        .select()
        .single();
      if (error) throw new Error(error.message);

      const idx = activeGroupChats.findIndex(m => String(m.id) === String(targetId));
      if (idx >= 0) activeGroupChats[idx] = { ...activeGroupChats[idx], ...(data || { content: text, edited_at: nowIso }) };
      chatEditingMsgId = null;
      renderTugasDetailBody();
      showToast('Pesan diperbarui');
    } catch (err) {
      showToast('Gagal mengedit pesan: ' + (err?.message || ''), true);
    } finally {
      isSendingGroupChat = false;
      if (btn) btn.disabled = false;
    }
    return;
  }

  if (!text && !chatPendingMedia) return;

  const mediaToSend = chatPendingMedia ? { ...chatPendingMedia } : null;
  if (inp) {
    inp.value = '';
    inp.style.height = 'auto';
  }
  chatPendingMedia = null;
  chatAttachMenuOpen = false;
  isSendingGroupChat = true;
  if (btn) btn.disabled = true;

  try {
    const tugas = dataTugas.find(item => item.id === activeDetailTugasId);
    const myGroup = tugas ? getMyGroupForTugas(tugas.id) : dataKelompok.find(g => String(g.id) === String(activeChatGroupId));

    let mediaUrl = null;
    if (mediaToSend) {
      showToast('Mengunggah file...');
      mediaUrl = await uploadChatMediaFile(activeChatGroupId, mediaToSend);
    }

    const msgType = mediaToSend ? mediaToSend.kind : 'text';
    const saved = await insertEnhancedGroupChatRow(activeChatGroupId, {
      isAi: false,
      senderName: getMyDisplayName(),
      content: text,
      msgType,
      mediaUrl,
      mediaName: mediaToSend?.name || null,
      mediaSize: mediaToSend?.size || null,
      mediaMime: mediaToSend?.mime || null,
      viewOnce: Boolean(mediaToSend?.viewOnce)
    });

    if (mediaToSend?.previewUrl && String(mediaToSend.previewUrl).startsWith('blob:')) {
      try { URL.revokeObjectURL(mediaToSend.previewUrl); } catch (_) {}
    }

    if (saved && !activeGroupChats.some(m => String(m.id) === String(saved.id))) {
      activeGroupChats.push(saved);
    }
    renderTugasDetailBody();
    scrollGroupChatToBottom(true);

    if (typeof notifyGroupChatSent === 'function') {
      notifyGroupChatSent({
        kelompokId: activeChatGroupId,
        tugasId: activeDetailTugasId,
        groupName: myGroup?.nama_kelompok || '',
        senderName: getMyDisplayName(),
        messageText: getChatMsgPreviewForNotif(msgType, text, mediaToSend?.name, '', Boolean(mediaToSend?.viewOnce))
      }).catch(() => {});
    }

    // Jika pesan menyebut @dossiq, panggil AI
    if (text && /@dossiq\b/i.test(text) && typeof callDossiqAiEndpoint === 'function') {
      const mk = tugas ? dataMatkul.find(m => m.id === tugas.matkul_id) : null;
      const recentHistory = activeGroupChats.slice(-8).map(m => ({
        role: (m.is_ai || String(m.sender_email || '').toLowerCase() === 'ai@dossiq.app') ? 'assistant' : 'user',
        content: `${m.sender_name || m.sender_nama || 'Mahasiswa'}: ${m.content ?? m.message ?? m.pesan ?? ''}`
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
          const savedAi = await insertEnhancedGroupChatRow(activeChatGroupId, {
            isAi: true,
            senderName: 'Dossiq AI',
            content: aiReply,
            msgType: 'text'
          });
          if (savedAi && !activeGroupChats.some(m => String(m.id) === String(savedAi.id))) {
            activeGroupChats.push(savedAi);
          }
          renderChatMessagesContainerOnly(true);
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
    showToast('Gagal mengirim: ' + (err?.message || ''), true);
    renderTugasDetailBody();
  } finally {
    isSendingGroupChat = false;
    if (btn) btn.disabled = false;
  }
}

// =====================================================
// 9. AKSI PESAN: SALIN, EDIT, & HAPUS (UNTUK SAYA / SEMUA)
// =====================================================
function openChatActionSheet(msgId, event) {
  if (event) event.stopPropagation();
  ensureChatModalsDom();
  const msg = findGroupChatMsgById(msgId);
  if (!msg || msg.deleted_for_all) return;

  chatActionMsgId = msgId;
  const mine = isChatMessageMine(msg);
  const mType = String(msg.msg_type || 'text');
  const canEdit = mine && !msg.is_ai && !msg.view_once && !['poll', 'voice', 'sticker'].includes(mType);
  const hasText = Boolean(String(msg.content || '').trim());

  const body = document.getElementById('chat-action-sheet-body');
  if (!body) return;

  body.innerHTML = `
    ${hasText ? `
      <button type="button" onclick="copyGroupChatMessage('${escapeHtml(msgId)}')"
        class="w-full px-4 py-3 rounded-[14px] hover:bg-apple-bg dark:hover:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[14.5px] font-medium flex items-center gap-3 transition text-left">
        <i class="ph ph-copy text-[19px] text-apple-sub dark:text-apple-darkSub"></i>
        <span>Salin Pesan</span>
      </button>
    ` : ''}
    ${canEdit ? `
      <button type="button" onclick="startEditGroupMessage('${escapeHtml(msgId)}')"
        class="w-full px-4 py-3 rounded-[14px] hover:bg-apple-bg dark:hover:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[14.5px] font-medium flex items-center gap-3 transition text-left">
        <i class="ph ph-pencil-simple text-[19px] text-apple-blue dark:text-apple-darkBlue"></i>
        <span>Edit Pesan</span>
      </button>
    ` : ''}
    <button type="button" onclick="openChatDeleteModal('${escapeHtml(msgId)}')"
      class="w-full px-4 py-3 rounded-[14px] hover:bg-apple-red/10 text-apple-red text-[14.5px] font-semibold flex items-center gap-3 transition text-left">
      <i class="ph ph-trash text-[19px]"></i>
      <span>Hapus Pesan</span>
    </button>
    <button type="button" onclick="closeChatActionSheet()"
      class="w-full py-2.5 rounded-[14px] bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[14px] font-semibold transition mt-1">
      Batal
    </button>
  `;

  document.getElementById('chat-action-sheet-overlay')?.classList.remove('hidden');
}

function closeChatActionSheet() {
  document.getElementById('chat-action-sheet-overlay')?.classList.add('hidden');
  chatActionMsgId = null;
}

async function copyGroupChatMessage(msgId) {
  const msg = findGroupChatMsgById(msgId);
  closeChatActionSheet();
  if (!msg || !msg.content) return;
  try {
    await navigator.clipboard.writeText(msg.content);
    showToast('Pesan disalin');
  } catch (_) {
    showToast('Gagal menyalin', true);
  }
}

function startEditGroupMessage(msgId) {
  const msg = findGroupChatMsgById(msgId);
  closeChatActionSheet();
  if (!msg || !isChatMessageMine(msg)) return;
  chatPendingMedia = null;
  chatAttachMenuOpen = false;
  chatEditingMsgId = msg.id;
  renderTugasDetailBody();
  setTimeout(() => {
    const inp = document.getElementById('td-chat-input');
    if (inp) {
      inp.value = msg.content || '';
      autoResizeTextarea(inp);
      inp.focus();
      try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (_) {}
    }
  }, 40);
}

function cancelEditGroupMessage() {
  chatEditingMsgId = null;
  renderTugasDetailBody();
}

function openChatDeleteModal(msgId) {
  closeChatActionSheet();
  ensureChatModalsDom();
  const msg = findGroupChatMsgById(msgId);
  if (!msg) return;

  chatDeleteTargetMsgId = msgId;
  const canDeleteAll = isChatMessageMine(msg) || Boolean(typeof isAdmin !== 'undefined' && isAdmin);
  const actionsEl = document.getElementById('chat-delete-actions');
  if (!actionsEl) return;

  actionsEl.innerHTML = `
    ${canDeleteAll ? `
      <button type="button" onclick="executeDeleteGroupMessage('all')"
        class="w-full py-2.5 px-4 rounded-[12px] bg-apple-red hover:bg-[#E02D24] text-white text-[14px] font-semibold transition">
        Hapus untuk semua
      </button>
    ` : ''}
    <button type="button" onclick="executeDeleteGroupMessage('me')"
      class="w-full py-2.5 px-4 rounded-[12px] bg-apple-red/12 hover:bg-apple-red/20 text-apple-red text-[14px] font-semibold transition">
      Hapus untuk saya
    </button>
    <button type="button" onclick="closeChatDeleteModal()"
      class="w-full py-2.5 px-4 rounded-[12px] bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[14px] font-medium transition">
      Batal
    </button>
  `;

  document.getElementById('chat-delete-overlay')?.classList.remove('hidden');
}

function closeChatDeleteModal() {
  document.getElementById('chat-delete-overlay')?.classList.add('hidden');
  chatDeleteTargetMsgId = null;
}

async function executeDeleteGroupMessage(scope) {
  const msgId = chatDeleteTargetMsgId;
  closeChatDeleteModal();
  const msg = findGroupChatMsgById(msgId);
  if (!msg) return;

  try {
    if (scope === 'all') {
      const deleterName = getMyDisplayName();
      const payload = {
        deleted_for_all: true,
        deleted_by_name: deleterName,
        content: '',
        media_url: null,
        media_name: null,
        poll_data: null
      };
      const { error } = await sb
        .from('tugas_kelompok_chat')
        .update(payload)
        .eq('id', msg.id);
      if (error) throw new Error(error.message);

      Object.assign(msg, payload);
      if (chatEditingMsgId && String(chatEditingMsgId) === String(msg.id)) {
        chatEditingMsgId = null;
      }
      renderChatMessagesContainerOnly(false);
      showToast('Pesan dihapus untuk semua');
    } else {
      const myUid = getChatMyUserId();
      const currentArr = Array.isArray(msg.deleted_for_users) ? msg.deleted_for_users.map(String) : [];
      const nextArr = myUid ? [...new Set([...currentArr, myUid])] : currentArr;
      const { error } = await sb
        .from('tugas_kelompok_chat')
        .update({ deleted_for_users: nextArr })
        .eq('id', msg.id);
      if (error) throw new Error(error.message);

      msg.deleted_for_users = nextArr;
      renderChatMessagesContainerOnly(false);
      showToast('Pesan dihapus untuk kamu');
    }
  } catch (err) {
    showToast('Gagal menghapus pesan: ' + (err?.message || ''), true);
  }
}

// =====================================================
// 10. POLLING REAL-TIME (BUAT, VOTE, & LIHAT PEMILIH)
// =====================================================
function openCreatePollModal() {
  chatAttachMenuOpen = false;
  ensureChatModalsDom();
  chatPollOptionsDraft = ['', ''];
  chatPollAllowMulti = false;

  const qEl = document.getElementById('chat-poll-question');
  const mEl = document.getElementById('chat-poll-multi');
  if (qEl) qEl.value = '';
  if (mEl) mEl.checked = false;

  renderChatPollOptionsInputs();
  document.getElementById('chat-poll-overlay')?.classList.remove('hidden');
  setTimeout(() => qEl?.focus(), 60);
}

function closeCreatePollModal() {
  document.getElementById('chat-poll-overlay')?.classList.add('hidden');
}

function renderChatPollOptionsInputs() {
  const list = document.getElementById('chat-poll-options-list');
  if (!list) return;
  list.innerHTML = chatPollOptionsDraft.map((val, idx) => `
    <div class="flex items-center gap-2">
      <input type="text" maxlength="80" required value="${escapeHtml(val)}"
        oninput="chatPollOptionsDraft[${idx}] = this.value"
        class="apple-input flex-1 px-3.5 py-2.5 rounded-[12px] text-[14px]" />
      ${chatPollOptionsDraft.length > 2 ? `
        <button type="button" onclick="removeChatPollOptionRow(${idx})" aria-label="Hapus opsi"
          class="w-8 h-8 rounded-full hover:bg-apple-red/12 text-apple-muted hover:text-apple-red flex items-center justify-center shrink-0 transition">
          <i class="ph-bold ph-x text-xs"></i>
        </button>
      ` : ''}
    </div>
  `).join('');
}

function addChatPollOptionRow() {
  if (chatPollOptionsDraft.length >= 8) {
    showToast('Maksimal 8 pilihan polling', true);
    return;
  }
  chatPollOptionsDraft.push('');
  renderChatPollOptionsInputs();
}

function removeChatPollOptionRow(idx) {
  if (chatPollOptionsDraft.length <= 2) return;
  chatPollOptionsDraft.splice(idx, 1);
  renderChatPollOptionsInputs();
}

async function handleCreatePollSubmit(e) {
  e.preventDefault();
  if (!activeChatGroupId) return;

  const question = String(document.getElementById('chat-poll-question')?.value || '').trim();
  const cleanOpts = chatPollOptionsDraft.map(s => String(s || '').trim()).filter(Boolean);
  if (!question) return;
  if (cleanOpts.length < 2) {
    showToast('Isi minimal 2 pilihan jawaban', true);
    return;
  }

  const btn = document.getElementById('chat-poll-submit-btn');
  if (btn) btn.disabled = true;

  try {
    const pollData = {
      question,
      multi: Boolean(chatPollAllowMulti),
      options: cleanOpts.map((txt, i) => ({ id: `opt_${i + 1}`, text: txt })),
      votes: {}
    };

    const saved = await insertEnhancedGroupChatRow(activeChatGroupId, {
      isAi: false,
      senderName: getMyDisplayName(),
      content: question,
      msgType: 'poll',
      pollData
    });

    closeCreatePollModal();
    if (saved && !activeGroupChats.some(m => String(m.id) === String(saved.id))) {
      activeGroupChats.push(saved);
    }
    renderTugasDetailBody();
    scrollGroupChatToBottom(true);

    const tugas = dataTugas.find(item => item.id === activeDetailTugasId);
    const myGroup = tugas ? getMyGroupForTugas(tugas.id) : dataKelompok.find(g => String(g.id) === String(activeChatGroupId));
    if (typeof notifyGroupChatSent === 'function') {
      notifyGroupChatSent({
        kelompokId: activeChatGroupId,
        tugasId: activeDetailTugasId,
        groupName: myGroup?.nama_kelompok || '',
        senderName: getMyDisplayName(),
        messageText: getChatMsgPreviewForNotif('poll', '', '', question)
      }).catch(() => {});
    }
  } catch (err) {
    showToast('Gagal membuat polling: ' + (err?.message || ''), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function voteChatPoll(msgId, optionId) {
  const myUid = getChatMyUserId();
  if (!myUid) return;
  const msg = findGroupChatMsgById(msgId);
  if (!msg || !msg.poll_data) return;

  // Ambil versi terbaru dari DB sebelum mengubah vote agar tidak menimpa vote teman
  try {
    const { data: fresh } = await sb
      .from('tugas_kelompok_chat')
      .select('poll_data')
      .eq('id', msg.id)
      .single();

    const poll = JSON.parse(JSON.stringify(fresh?.poll_data || msg.poll_data));
    if (!poll.votes || typeof poll.votes !== 'object') poll.votes = {};
    const cur = Array.isArray(poll.votes[myUid]) ? poll.votes[myUid].map(String) : [];
    const oid = String(optionId);

    if (poll.multi) {
      poll.votes[myUid] = cur.includes(oid) ? cur.filter(x => x !== oid) : [...cur, oid];
    } else {
      poll.votes[myUid] = cur.includes(oid) ? [] : [oid];
    }

    if (poll.votes[myUid].length === 0) delete poll.votes[myUid];

    const { error } = await sb
      .from('tugas_kelompok_chat')
      .update({ poll_data: poll })
      .eq('id', msg.id);
    if (error) throw new Error(error.message);

    msg.poll_data = poll;
    renderChatMessagesContainerOnly(false);
  } catch (err) {
    showToast('Gagal menyimpan suara: ' + (err?.message || ''), true);
  }
}

function openPollVotersModal(msgId) {
  ensureChatModalsDom();
  const msg = findGroupChatMsgById(msgId);
  if (!msg || !msg.poll_data) return;
  chatPollVotersMsgId = msg.id;
  renderPollVotersModalBody(msg);
  document.getElementById('chat-poll-voters-overlay')?.classList.remove('hidden');
}

function closePollVotersModal() {
  document.getElementById('chat-poll-voters-overlay')?.classList.add('hidden');
  chatPollVotersMsgId = null;
}

function renderPollVotersModalBody(msg) {
  const body = document.getElementById('chat-poll-voters-body');
  if (!body || !msg?.poll_data) return;

  const poll = msg.poll_data;
  const votesMap = (poll.votes && typeof poll.votes === 'object') ? poll.votes : {};

  // Peta user_id -> nama tampilan (dari chat + currentUser)
  const uidNameMap = {};
  const myUid = getChatMyUserId();
  if (myUid) uidNameMap[myUid] = getMyDisplayName();
  (activeGroupChats || []).forEach(c => {
    if (c.sender_user_id && c.sender_name) {
      const mhs = typeof findStudentForProfile === 'function'
        ? (findStudentForProfile(c.sender_email) || findStudentForProfile(c.sender_name))
        : null;
      uidNameMap[String(c.sender_user_id)] = mhs && typeof getDisplayNameFor === 'function'
        ? getDisplayNameFor(mhs, c.sender_name)
        : c.sender_name;
    }
  });

  body.innerHTML = `
    <div class="font-bold text-[15.5px] text-apple-ink dark:text-apple-darkInk leading-snug">${escapeHtml(poll.question)}</div>
    <div class="space-y-3">
      ${(poll.options || []).map(opt => {
        const oid = String(opt.id);
        const voterIds = Object.keys(votesMap).filter(uid =>
          Array.isArray(votesMap[uid]) && votesMap[uid].map(String).includes(oid)
        );
        const namesHtml = voterIds.length === 0
          ? `<div class="text-[12px] text-apple-muted dark:text-apple-darkMuted italic">Belum ada suara</div>`
          : voterIds.map(uid => `
              <span class="px-2.5 py-1 rounded-full bg-white dark:bg-apple-darkCard border border-black/[0.06] dark:border-white/[0.08] text-[12px] font-medium text-apple-ink dark:text-apple-darkInk">
                ${escapeHtml(uidNameMap[uid] || 'Anggota')}
              </span>
            `).join('');

        return `
          <div class="rounded-[14px] p-3.5 bg-apple-bg dark:bg-apple-darkSurface space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk">${escapeHtml(opt.text)}</span>
              <span class="text-[11.5px] font-bold text-apple-blue dark:text-apple-darkBlue shrink-0">${voterIds.length} suara</span>
            </div>
            <div class="flex flex-wrap gap-1.5">${namesHtml}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

document.addEventListener('DOMContentLoaded', () => {
  ensureChatModalsDom();
});

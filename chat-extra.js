/* =====================================================
   DOSSIQ V2 — CHAT-EXTRA.JS (FASE 6 — TAHAP B)
   Fitur Lanjutan Diskusi Kelompok ala WhatsApp:
   - Voice Note (Rekam audio iOS/Android/Desktop + Player WA 1x/1.5x/2x)
   - Foto & Video Sekali Lihat (View Once + Tracking Dibuka)
   - Panel Stiker (Bawaan + Favorit + Buat Stiker dari Foto + Simpan Stiker Teman)
   ===================================================== */

// =====================================================
// 1. STATE VOICE NOTE, VIEW ONCE, & STIKER
// =====================================================
let chatStickerDrawerOpen = false;
let chatStickerTab = 'builtin';       // 'mine' | 'builtin'
let chatUserStickers = [];            // [{ id, url, label }]
let chatUserStickersLoaded = false;

// State Voice Note Recorder
let chatIsRecordingVn = false;
let chatVnRecorder = null;
let chatVnStream = null;
let chatVnChunks = [];
let chatVnStartTs = 0;
let chatVnTimerInterval = null;
let chatVnSeconds = 0;
let chatVnCancelFlag = false;
const CHAT_VN_MAX_SECONDS = 120;

// State Voice Note Player (1 audio aktif sekaligus)
let chatAudioEl = null;
let chatPlayingMsgId = null;
let chatAudioRate = 1;

// State Sticker Maker
let stickerMakerSourceImg = null;
let stickerMakerShape = 'rounded';    // 'rounded' | 'circle' | 'square'
let stickerMakerTopText = '';
let stickerMakerBottomText = '';

// State Preview Stiker dari Chat
let activeStickerPreviewUrl = '';

const CHAT_STICKERS_LS_KEY = 'dossiq_user_stickers_v1';

// =====================================================
// 2. PACK STIKER BAWAAN (16 STIKER KAMPUS RINGAN & TAJAM)
// =====================================================
const BUILTIN_STICKER_DEFS = [
  { id: 'gas', emoji: '🔥', label: 'GAS!', bg1: '#FF3B30', bg2: '#FF9500' },
  { id: 'otw', emoji: '🏃‍♂️', label: 'OTW', bg1: '#007AFF', bg2: '#5AC8FA' },
  { id: 'mantap', emoji: '👍', label: 'MANTAP', bg1: '#34C759', bg2: '#30D158' },
  { id: 'siap', emoji: '🫡', label: 'SIAP!', bg1: '#5856D6', bg2: '#AF52DE' },
  { id: 'wkwk', emoji: '😂', label: 'WKWKWK', bg1: '#FF9500', bg2: '#FFD60A' },
  { id: 'makasih', emoji: '🙏', label: 'MAKASIH', bg1: '#FF2D55', bg2: '#FF6482' },
  { id: 'deadline', emoji: '😱', label: 'DEADLINE!', bg1: '#D70015', bg2: '#FF453A' },
  { id: 'ngantuk', emoji: '😴', label: 'NGANTUK', bg1: '#3634A3', bg2: '#5E5CE6' },
  { id: 'acc', emoji: '✅', label: 'ACC!', bg1: '#248A3D', bg2: '#34C759' },
  { id: 'bingung', emoji: '🤔', label: 'BINGUNG', bg1: '#6E6E73', bg2: '#48484A' },
  { id: 'semangat', emoji: '💪', label: 'SEMANGAT', bg1: '#0A84FF', bg2: '#30B0C7' },
  { id: 'panik', emoji: '😵‍💫', label: 'PANIK!', bg1: '#FF375F', bg2: '#FF9F0A' },
  { id: 'ngopi', emoji: '☕', label: 'NGOPI DULU', bg1: '#8E5A2B', bg2: '#C58B52' },
  { id: 'mampus', emoji: '💀', label: 'MAMPUS', bg1: '#1C1C1E', bg2: '#48484A' },
  { id: 'okesip', emoji: '👌', label: 'OKE SIP', bg1: '#00C7BE', bg2: '#32ADE6' },
  { id: 'ggwp', emoji: '🏆', label: 'GGWP!', bg1: '#AF52DE', bg2: '#FF2D55' }
];

function makeBuiltinStickerDataUrl(def) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${def.bg1}"/>
        <stop offset="100%" stop-color="${def.bg2}"/>
      </linearGradient>
    </defs>
    <rect x="12" y="12" width="232" height="232" rx="56" fill="url(#g)" stroke="#FFFFFF" stroke-width="10"/>
    <text x="128" y="132" text-anchor="middle" font-size="96" dominant-baseline="central">${def.emoji}</text>
    <rect x="28" y="182" width="200" height="44" rx="22" fill="rgba(0,0,0,0.34)"/>
    <text x="128" y="205" text-anchor="middle" dominant-baseline="central" fill="#FFFFFF" font-family="-apple-system,BlinkMacSystemFont,Inter,sans-serif" font-weight="800" font-size="25" letter-spacing="1">${def.label}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const BUILTIN_STICKERS = BUILTIN_STICKER_DEFS.map(d => ({
  id: d.id,
  label: d.label,
  url: makeBuiltinStickerDataUrl(d)
}));

// =====================================================
// 3. INJEKSI MODAL FASE 6 (VIEW ONCE, BUAT STIKER, DETAIL STIKER)
// =====================================================
function ensureChatExtraModalsDom() {
  if (document.getElementById('chat-view-once-overlay')) return;

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <!-- VIEW ONCE FULLSCREEN VIEWER (TANPA UNDUH, SEKALI BUKA) -->
    <div id="chat-view-once-overlay" onclick="if (event.target === this) closeViewOnceModal()"
      oncontextmenu="return false;"
      class="fixed inset-0 z-[114] hidden bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-3 select-none">
      <div class="fixed top-4 left-4 right-4 flex items-center justify-between gap-2 z-10 pointer-events-none">
        <span class="px-3 py-1.5 rounded-full bg-white/15 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-md">
          <i class="ph-fill ph-number-circle-one text-[16px] text-[#30D158]"></i>
          <span>Sekali lihat</span>
        </span>
        <button type="button" onclick="closeViewOnceModal()" aria-label="Tutup"
          class="pointer-events-auto w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition">
          <i class="ph-bold ph-x text-lg"></i>
        </button>
      </div>
      <div id="chat-view-once-content" class="flex items-center justify-center max-w-[92vw] max-h-[76dvh]"></div>
      <div id="chat-view-once-caption" class="text-white/90 text-[13.5px] text-center max-w-md px-3"></div>
    </div>

    <!-- MODAL BUAT STIKER DARI FOTO -->
    <div id="chat-sticker-maker-overlay" onclick="if (event.target === this) closeStickerMakerModal()"
      class="sheet-overlay fixed inset-0 z-[96] hidden bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-md max-h-[92dvh] rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Buat Stiker</h3>
          <button type="button" onclick="closeStickerMakerModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>

        <div class="p-5 space-y-4 overflow-y-auto">
          <div class="flex justify-center">
            <div class="w-44 h-44 rounded-[20px] p-2 bg-[#EFEFF4] dark:bg-apple-darkSurface flex items-center justify-center border border-black/[0.06] dark:border-white/[0.10]">
              <canvas id="sticker-maker-canvas" width="512" height="512" class="w-full h-full block"></canvas>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-1.5 bg-[#EFEFF4] dark:bg-apple-darkSurface p-1 rounded-[12px]">
            <button type="button" id="sm-shape-rounded" onclick="setStickerMakerShape('rounded')" class="py-1.5 rounded-[9px] text-[12px] font-semibold transition">Melengkung</button>
            <button type="button" id="sm-shape-circle" onclick="setStickerMakerShape('circle')" class="py-1.5 rounded-[9px] text-[12px] font-medium transition">Bulat</button>
            <button type="button" id="sm-shape-square" onclick="setStickerMakerShape('square')" class="py-1.5 rounded-[9px] text-[12px] font-medium transition">Kotak</button>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11.5px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Teks Atas (Opsional)</label>
              <input id="sm-top-text" type="text" maxlength="24" oninput="stickerMakerTopText = this.value; drawStickerMakerCanvas()"
                class="apple-input w-full px-3 py-2 rounded-[11px] text-[13.5px]" />
            </div>
            <div>
              <label class="block text-[11.5px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Teks Bawah (Opsional)</label>
              <input id="sm-bottom-text" type="text" maxlength="24" oninput="stickerMakerBottomText = this.value; drawStickerMakerCanvas()"
                class="apple-input w-full px-3 py-2 rounded-[11px] text-[13.5px]" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <button id="sm-save-only-btn" type="button" onclick="saveCustomSticker(false)"
              class="py-3 rounded-[13px] bg-[#EFEFF4] dark:bg-apple-darkSurface hover:bg-[#E5E5EA] dark:hover:bg-apple-darkHover text-apple-ink dark:text-apple-darkInk text-[13.5px] font-semibold transition disabled:opacity-50">
              Simpan Saja
            </button>
            <button id="sm-save-send-btn" type="button" onclick="saveCustomSticker(true)"
              class="py-3 rounded-[13px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[13.5px] font-semibold transition disabled:opacity-50">
              Simpan &amp; Kirim
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL PREVIEW STIKER DARI CHAT (SIMPAN FAVORIT / KIRIM LAGI) -->
    <div id="chat-sticker-preview-overlay" onclick="if (event.target === this) closeStickerPreviewSheet()"
      class="sheet-overlay fixed inset-0 z-[95] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-xs rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] p-5 space-y-4">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex justify-center">
          <img id="sp-img" src="" alt="Stiker" class="w-40 h-40 object-contain drop-shadow-md" />
        </div>
        <div id="sp-actions" class="space-y-2"></div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
}

// =====================================================
// 4. VOICE NOTE: REKAM, BATAL, KIRIM, & PLAYER ALA WA
// =====================================================
function formatVnTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

function getBestAudioMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = [
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus'
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch (_) {}
  }
  return '';
}

function cleanupVoiceRecorderResources() {
  if (chatVnTimerInterval) {
    clearInterval(chatVnTimerInterval);
    chatVnTimerInterval = null;
  }
  if (chatVnStream) {
    try { chatVnStream.getTracks().forEach(tr => tr.stop()); } catch (_) {}
    chatVnStream = null;
  }
  chatVnRecorder = null;
  chatVnChunks = [];
  chatIsRecordingVn = false;
  chatVnSeconds = 0;
}

async function startVoiceNoteRecording() {
  if (chatIsRecordingVn || isSendingGroupChat || !activeChatGroupId) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    showToast('Browser ini belum mendukung rekaman pesan suara.', true);
    return;
  }

  chatAttachMenuOpen = false;
  chatStickerDrawerOpen = false;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chatVnStream = stream;
    chatVnChunks = [];
    chatVnCancelFlag = false;
    chatVnSeconds = 0;

    const mimeType = getBestAudioMimeType();
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    chatVnRecorder = rec;

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chatVnChunks.push(ev.data);
    };

    rec.onstop = async () => {
      const wasCancelled = chatVnCancelFlag;
      const recordedDuration = Math.max(1, Math.round((Date.now() - chatVnStartTs) / 1000));
      const finalMime = rec.mimeType || mimeType || 'audio/mp4';
      const chunks = [...chatVnChunks];
      cleanupVoiceRecorderResources();
      renderTugasDetailBody();

      if (wasCancelled || chunks.length === 0) return;

      const blob = new Blob(chunks, { type: finalMime });
      if (blob.size < 400) {
        showToast('Rekaman terlalu singkat', true);
        return;
      }
      await uploadAndSendVoiceNote(blob, finalMime, recordedDuration);
    };

    rec.start(250);
    chatIsRecordingVn = true;
    chatVnStartTs = Date.now();
    renderTugasDetailBody();

    chatVnTimerInterval = setInterval(() => {
      chatVnSeconds = Math.floor((Date.now() - chatVnStartTs) / 1000);
      const timerEl = document.getElementById('td-vn-timer');
      if (timerEl) timerEl.textContent = formatVnTime(chatVnSeconds);
      if (chatVnSeconds >= CHAT_VN_MAX_SECONDS) {
        stopAndSendVoiceNote();
      }
    }, 300);
  } catch (err) {
    cleanupVoiceRecorderResources();
    showToast('Izin mikrofon ditolak atau tidak tersedia.', true);
  }
}

function cancelVoiceNoteRecording() {
  chatVnCancelFlag = true;
  if (chatVnRecorder && chatVnRecorder.state !== 'inactive') {
    try { chatVnRecorder.stop(); } catch (_) { cleanupVoiceRecorderResources(); renderTugasDetailBody(); }
  } else {
    cleanupVoiceRecorderResources();
    renderTugasDetailBody();
  }
}

function stopAndSendVoiceNote() {
  chatVnCancelFlag = false;
  if (chatVnRecorder && chatVnRecorder.state !== 'inactive') {
    try { chatVnRecorder.stop(); } catch (_) { cleanupVoiceRecorderResources(); renderTugasDetailBody(); }
  }
}

async function uploadAndSendVoiceNote(blob, mime, durationSec) {
  if (!activeChatGroupId) return;
  isSendingGroupChat = true;
  try {
    const ext = /mp4|aac|m4a/i.test(mime) ? 'm4a' : (/ogg/i.test(mime) ? 'ogg' : 'webm');
    const fileName = `vn_${Date.now()}.${ext}`;
    const path = `grp_${activeChatGroupId}/${fileName}`;

    showToast('Mengirim pesan suara...');
    const { error: upErr } = await sb.storage
      .from('chat-media')
      .upload(path, blob, { contentType: mime || 'audio/mp4', upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { data: pub } = sb.storage.from('chat-media').getPublicUrl(path);
    const mediaUrl = pub?.publicUrl || null;

    const saved = await insertEnhancedGroupChatRow(activeChatGroupId, {
      isAi: false,
      senderName: getMyDisplayName(),
      content: '',
      msgType: 'voice',
      mediaUrl,
      mediaName: fileName,
      mediaSize: blob.size,
      mediaMime: mime,
      mediaDuration: durationSec
    });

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
        messageText: `🎤 Pesan suara (${formatVnTime(durationSec)})`
      }).catch(() => {});
    }
  } catch (err) {
    showToast('Gagal mengirim pesan suara: ' + (err?.message || ''), true);
  } finally {
    isSendingGroupChat = false;
  }
}

function buildVoiceNoteBubbleHtml(msg, isMe) {
  const idStr = escapeHtml(msg.id);
  const url = escapeHtml(msg.media_url || '');
  const dur = formatVnTime(msg.media_duration || 0);
  const isPlaying = chatPlayingMsgId && String(chatPlayingMsgId) === String(msg.id) && chatAudioEl && !chatAudioEl.paused;

  const playBtnCls = isMe
    ? 'bg-white text-apple-blue hover:bg-white/90'
    : 'bg-apple-blue dark:bg-apple-darkBlue text-white hover:opacity-90';
  const trackCls = isMe ? 'bg-white/25' : 'bg-black/[0.12] dark:bg-white/[0.16]';
  const fillCls = isMe ? 'bg-white' : 'bg-apple-blue dark:bg-apple-darkBlue';
  const rateCls = isMe ? 'bg-white/20 text-white' : 'bg-black/[0.07] dark:bg-white/[0.12] text-apple-ink dark:text-apple-darkInk';

  return `
    <div class="flex items-center gap-2.5 min-w-[205px] sm:min-w-[235px] py-0.5" data-vn-box="${idStr}">
      <button type="button" onclick="togglePlayVoiceNote('${idStr}', '${url}')" aria-label="Putar pesan suara"
        class="w-9 h-9 rounded-full ${playBtnCls} flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition">
        <i id="vn-icon-${idStr}" class="ph-fill ${isPlaying ? 'ph-pause' : 'ph-play'} text-[16px] ${isPlaying ? '' : 'ml-0.5'}"></i>
      </button>
      <div class="flex-1 min-w-0 space-y-1">
        <div onclick="seekVoiceNote('${idStr}', event)" class="h-2 rounded-full overflow-hidden cursor-pointer ${trackCls}">
          <div id="vn-bar-${idStr}" class="h-full rounded-full ${fillCls} transition-[width] duration-100" style="width:0%"></div>
        </div>
        <div class="flex items-center justify-between text-[10.5px] opacity-85">
          <span id="vn-time-${idStr}">${dur}</span>
          <button type="button" onclick="cycleVoiceNoteSpeed('${idStr}')"
            class="px-1.5 py-0.5 rounded-full text-[10px] font-bold ${rateCls}">
            <span id="vn-rate-${idStr}">${chatAudioRate}×</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function stopActiveVoiceNotePlayback() {
  if (chatAudioEl) {
    try { chatAudioEl.pause(); } catch (_) {}
  }
  if (chatPlayingMsgId) {
    const oldId = String(chatPlayingMsgId);
    const oldIcon = document.getElementById(`vn-icon-${oldId}`);
    if (oldIcon) oldIcon.className = 'ph-fill ph-play text-[16px] ml-0.5';
  }
  chatPlayingMsgId = null;
}

function togglePlayVoiceNote(msgId, url) {
  if (!url) return;
  const idStr = String(msgId);

  if (!chatAudioEl) {
    chatAudioEl = new Audio();
    chatAudioEl.preload = 'metadata';
  }

  if (chatPlayingMsgId === idStr && !chatAudioEl.paused) {
    chatAudioEl.pause();
    const ic = document.getElementById(`vn-icon-${idStr}`);
    if (ic) ic.className = 'ph-fill ph-play text-[16px] ml-0.5';
    return;
  }

  if (chatPlayingMsgId !== idStr) {
    stopActiveVoiceNotePlayback();
    chatPlayingMsgId = idStr;
    chatAudioEl.src = url;
    chatAudioEl.playbackRate = chatAudioRate;

    chatAudioEl.ontimeupdate = () => {
      if (chatPlayingMsgId !== idStr) return;
      const dur = Number.isFinite(chatAudioEl.duration) && chatAudioEl.duration > 0 ? chatAudioEl.duration : 0;
      const pct = dur > 0 ? Math.min(100, (chatAudioEl.currentTime / dur) * 100) : 0;
      const bar = document.getElementById(`vn-bar-${idStr}`);
      const tm = document.getElementById(`vn-time-${idStr}`);
      if (bar) bar.style.width = `${pct}%`;
      if (tm) tm.textContent = formatVnTime(chatAudioEl.currentTime);
    };

    chatAudioEl.onended = () => {
      const bar = document.getElementById(`vn-bar-${idStr}`);
      const ic = document.getElementById(`vn-icon-${idStr}`);
      const tm = document.getElementById(`vn-time-${idStr}`);
      const msg = findGroupChatMsgById(idStr);
      if (bar) bar.style.width = '0%';
      if (ic) ic.className = 'ph-fill ph-play text-[16px] ml-0.5';
      if (tm && msg) tm.textContent = formatVnTime(msg.media_duration || 0);
      chatPlayingMsgId = null;
    };
  }

  chatAudioEl.play().then(() => {
    const ic = document.getElementById(`vn-icon-${idStr}`);
    if (ic) ic.className = 'ph-fill ph-pause text-[16px]';
  }).catch(() => {
    showToast('Gagal memutar pesan suara', true);
  });
}

function seekVoiceNote(msgId, event) {
  const idStr = String(msgId);
  if (!chatAudioEl || chatPlayingMsgId !== idStr || !Number.isFinite(chatAudioEl.duration) || chatAudioEl.duration <= 0) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  chatAudioEl.currentTime = ratio * chatAudioEl.duration;
}

function cycleVoiceNoteSpeed(msgId) {
  const speeds = [1, 1.5, 2];
  const idx = speeds.indexOf(chatAudioRate);
  chatAudioRate = speeds[(idx + 1) % speeds.length];
  if (chatAudioEl) chatAudioEl.playbackRate = chatAudioRate;
  document.querySelectorAll('[id^="vn-rate-"]').forEach(el => {
    el.textContent = `${chatAudioRate}×`;
  });
}

// =====================================================
// 5. FOTO & VIDEO SEKALI LIHAT (VIEW ONCE)
// =====================================================
function togglePendingViewOnce() {
  if (!chatPendingMedia || (chatPendingMedia.kind !== 'image' && chatPendingMedia.kind !== 'video')) return;
  chatPendingMedia.viewOnce = !chatPendingMedia.viewOnce;
  renderTugasDetailBody();
}

function buildViewOnceBubbleHtml(msg, isMe) {
  const msgType = String(msg.msg_type || 'image');
  const myUid = getChatMyUserId();
  const viewedArr = Array.isArray(msg.viewed_by_users) ? msg.viewed_by_users.map(String) : [];
  const labelMedia = msgType === 'video' ? 'Video' : 'Foto';

  if (isMe) {
    const openedCount = viewedArr.filter(u => u !== myUid).length;
    const statusTxt = openedCount > 0 ? `Dibuka oleh ${openedCount} orang` : 'Sekali lihat';
    return `
      <div class="flex items-center gap-2.5 min-w-[165px] py-0.5 opacity-95">
        <span class="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <i class="ph-fill ph-number-circle-one text-[20px]"></i>
        </span>
        <div class="min-w-0">
          <div class="text-[13.5px] font-semibold leading-tight">${labelMedia}</div>
          <div class="text-[11px] opacity-80 mt-0.5">${statusTxt}</div>
        </div>
      </div>
    `;
  }

  const alreadyOpened = myUid && viewedArr.includes(myUid);
  if (alreadyOpened) {
    return `
      <div class="flex items-center gap-2 min-w-[140px] py-0.5 opacity-65 italic">
        <i class="ph ph-circle-dashed text-[18px] shrink-0"></i>
        <span class="text-[13.5px]">Dibuka</span>
      </div>
    `;
  }

  return `
    <button type="button" onclick="openViewOnceModal('${escapeHtml(msg.id)}')"
      class="flex items-center gap-2.5 min-w-[165px] py-0.5 text-left active:scale-[0.98] transition">
      <span class="w-8 h-8 rounded-full bg-apple-green/18 text-[#248A3D] dark:text-[#30D158] flex items-center justify-center shrink-0">
        <i class="ph-fill ph-number-circle-one text-[20px]"></i>
      </span>
      <div class="min-w-0">
        <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk leading-tight">${labelMedia}</div>
        <div class="text-[11px] text-apple-sub dark:text-apple-darkSub mt-0.5">Ketuk untuk melihat sekali</div>
      </div>
    </button>
  `;
}

async function openViewOnceModal(msgId) {
  ensureChatExtraModalsDom();
  const msg = findGroupChatMsgById(msgId);
  if (!msg || !msg.media_url) return;

  const myUid = getChatMyUserId();
  const viewedArr = Array.isArray(msg.viewed_by_users) ? msg.viewed_by_users.map(String) : [];
  if (myUid && viewedArr.includes(myUid)) {
    showToast('Media sekali lihat ini sudah pernah dibuka.', true);
    return;
  }

  // Segera tandai dibuka di state lokal + DB agar tidak bisa dibuka 2x
  const nextLocal = myUid ? [...new Set([...viewedArr, myUid])] : viewedArr;
  msg.viewed_by_users = nextLocal;
  renderChatMessagesContainerOnly(false);

  if (myUid) {
    sb.from('tugas_kelompok_chat')
      .select('viewed_by_users')
      .eq('id', msg.id)
      .single()
      .then(({ data }) => {
        const freshArr = Array.isArray(data?.viewed_by_users) ? data.viewed_by_users.map(String) : [];
        const merged = [...new Set([...freshArr, myUid])];
        return sb.from('tugas_kelompok_chat').update({ viewed_by_users: merged }).eq('id', msg.id);
      })
      .catch(() => {});
  }

  const box = document.getElementById('chat-view-once-content');
  const cap = document.getElementById('chat-view-once-caption');
  if (!box) return;

  if (msg.msg_type === 'video') {
    box.innerHTML = `<video src="${escapeHtml(msg.media_url)}" controls autoplay playsinline controlsList="nodownload" oncontextmenu="return false;" class="max-w-[92vw] max-h-[74dvh] rounded-[16px] shadow-2xl bg-black"></video>`;
  } else {
    box.innerHTML = `<img src="${escapeHtml(msg.media_url)}" alt="Sekali lihat" draggable="false" oncontextmenu="return false;" class="no-save-img max-w-[92vw] max-h-[74dvh] rounded-[16px] object-contain shadow-2xl" />`;
  }
  if (cap) cap.textContent = String(msg.content || '').trim();
  document.getElementById('chat-view-once-overlay')?.classList.remove('hidden');
}

function closeViewOnceModal() {
  document.getElementById('chat-view-once-overlay')?.classList.add('hidden');
  const box = document.getElementById('chat-view-once-content');
  if (box) box.innerHTML = '';
}

// =====================================================
// 6. STIKER: PANEL, FAVORIT, BUAT STIKER DARI FOTO, & KIRIM
// =====================================================
function readLocalStickersCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAT_STICKERS_LS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function writeLocalStickersCache(list) {
  try { localStorage.setItem(CHAT_STICKERS_LS_KEY, JSON.stringify(list.slice(0, 60))); } catch (_) {}
}

async function loadUserStickers(force = false) {
  if (chatUserStickersLoaded && !force) return;
  const local = readLocalStickersCache();
  if (local.length > 0 && chatUserStickers.length === 0) {
    chatUserStickers = local;
  }

  const myUid = getChatMyUserId();
  if (!myUid || typeof sb === 'undefined') {
    chatUserStickersLoaded = true;
    return;
  }

  try {
    const { data, error } = await sb
      .from('user_stickers')
      .select('id, url, label, created_at')
      .eq('user_id', myUid)
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      chatUserStickers = data;
      writeLocalStickersCache(data);
    }
  } catch (_) {}
  chatUserStickersLoaded = true;
}

async function toggleChatStickerDrawer(forceVal = null) {
  const next = forceVal === null ? !chatStickerDrawerOpen : Boolean(forceVal);
  chatStickerDrawerOpen = next;
  if (next) {
    chatAttachMenuOpen = false;
    await loadUserStickers(false);
    if (chatUserStickers.length > 0 && !chatStickerTab) chatStickerTab = 'mine';
  }
  renderTugasDetailBody();
}

function setChatStickerTab(tab) {
  chatStickerTab = tab === 'mine' ? 'mine' : 'builtin';
  renderTugasDetailBody();
}

function buildChatStickerDrawerHtml() {
  const tabCls = (active) => active
    ? 'px-3 py-1 rounded-full text-[11.5px] font-semibold bg-apple-ink dark:bg-white text-white dark:text-apple-ink transition'
    : 'px-3 py-1 rounded-full text-[11.5px] font-medium text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white transition';

  let gridHtml = '';
  if (chatStickerTab === 'mine') {
    const makeBtn = `
      <button type="button" onclick="triggerCreateStickerPicker()"
        class="aspect-square rounded-[14px] border-2 border-dashed border-apple-blue/45 dark:border-apple-darkBlue/45 bg-apple-blue/[0.06] dark:bg-apple-darkBlue/15 hover:bg-apple-blue/15 text-apple-blue dark:text-apple-darkBlue flex flex-col items-center justify-center gap-1 active:scale-95 transition">
        <i class="ph-bold ph-plus text-[20px]"></i>
        <span class="text-[10.5px] font-bold">Buat</span>
      </button>`;

    const userItems = chatUserStickers.map((st, idx) => `
      <div class="relative group aspect-square rounded-[14px] p-1 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition">
        <button type="button" onclick="sendStickerToGroupChat('${escapeHtml(st.url)}', '${escapeHtml(st.label || 'Stiker')}')"
          class="w-full h-full flex items-center justify-center active:scale-90 transition">
          <img src="${escapeHtml(st.url)}" alt="Stiker" loading="lazy" class="w-full h-full object-contain rounded-[10px]" />
        </button>
        <button type="button" onclick="removeSavedSticker(${idx}, event)" aria-label="Hapus stiker"
          class="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-black/65 text-white hover:bg-apple-red flex items-center justify-center text-[10px] opacity-85">
          <i class="ph-bold ph-x text-[9px]"></i>
        </button>
      </div>
    `).join('');

    gridHtml = makeBtn + userItems;
  } else {
    gridHtml = BUILTIN_STICKERS.map(st => `
      <button type="button" onclick="sendStickerToGroupChat('${escapeHtml(st.url)}', '${escapeHtml(st.label)}')"
        class="aspect-square rounded-[14px] p-1 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center active:scale-90 transition">
        <img src="${escapeHtml(st.url)}" alt="${escapeHtml(st.label)}" class="w-full h-full object-contain" />
      </button>
    `).join('');
  }

  return `
    <div id="td-sticker-drawer" class="mb-2.5 p-3 rounded-[18px] bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.10] space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="setChatStickerTab('mine')" class="${tabCls(chatStickerTab === 'mine')}">
            ⭐ Saya (${chatUserStickers.length})
          </button>
          <button type="button" onclick="setChatStickerTab('builtin')" class="${tabCls(chatStickerTab === 'builtin')}">
            ✨ Bawaan
          </button>
        </div>
        <button type="button" onclick="triggerCreateStickerPicker()"
          class="px-2.5 py-1 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue text-[11.5px] font-semibold flex items-center gap-1 hover:bg-apple-blue/20 transition">
          <i class="ph-bold ph-magic-wand text-[13px]"></i> Buat Stiker
        </button>
      </div>
      <div class="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-44 overflow-y-auto pr-0.5">
        ${gridHtml}
      </div>
    </div>
  `;
}

async function sendStickerToGroupChat(stickerUrl, label = 'Stiker') {
  if (isSendingGroupChat || !activeChatGroupId || !stickerUrl) return;
  chatStickerDrawerOpen = false;
  isSendingGroupChat = true;
  try {
    const saved = await insertEnhancedGroupChatRow(activeChatGroupId, {
      isAi: false,
      senderName: getMyDisplayName(),
      content: '',
      msgType: 'sticker',
      mediaUrl: stickerUrl,
      mediaName: label
    });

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
        messageText: '✨ Mengirim stiker'
      }).catch(() => {});
    }
  } catch (err) {
    showToast('Gagal mengirim stiker: ' + (err?.message || ''), true);
  } finally {
    isSendingGroupChat = false;
  }
}

function triggerCreateStickerPicker() {
  const inp = document.getElementById('td-sticker-file-input');
  if (inp) inp.click();
}

function handleStickerPhotoPicked(e) {
  const file = e?.target?.files?.[0];
  if (e?.target) e.target.value = '';
  if (!file) return;
  if (!String(file.type || '').startsWith('image/')) {
    showToast('Pilih file gambar untuk dijadikan stiker', true);
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      ensureChatExtraModalsDom();
      stickerMakerSourceImg = img;
      stickerMakerShape = 'rounded';
      stickerMakerTopText = '';
      stickerMakerBottomText = '';
      const tEl = document.getElementById('sm-top-text');
      const bEl = document.getElementById('sm-bottom-text');
      if (tEl) tEl.value = '';
      if (bEl) bEl.value = '';
      updateStickerMakerShapeButtons();
      drawStickerMakerCanvas();
      document.getElementById('chat-sticker-maker-overlay')?.classList.remove('hidden');
    };
    img.onerror = () => showToast('Gambar tidak dapat dibaca', true);
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function setStickerMakerShape(shape) {
  stickerMakerShape = shape;
  updateStickerMakerShapeButtons();
  drawStickerMakerCanvas();
}

function updateStickerMakerShapeButtons() {
  const act = 'py-1.5 rounded-[9px] text-[12px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition';
  const inact = 'py-1.5 rounded-[9px] text-[12px] font-medium text-apple-sub dark:text-apple-darkSub transition';
  ['rounded', 'circle', 'square'].forEach(s => {
    const el = document.getElementById(`sm-shape-${s}`);
    if (el) el.className = stickerMakerShape === s ? act : inact;
  });
}

function drawStickerMakerCanvas() {
  const canvas = document.getElementById('sticker-maker-canvas');
  if (!canvas || !stickerMakerSourceImg) return;
  const ctx = canvas.getContext('2d');
  const S = 512;
  ctx.clearRect(0, 0, S, S);

  const img = stickerMakerSourceImg;
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;

  ctx.save();
  ctx.beginPath();
  if (stickerMakerShape === 'circle') {
    ctx.arc(S / 2, S / 2, S / 2 - 12, 0, Math.PI * 2);
  } else if (stickerMakerShape === 'rounded') {
    const r = 84;
    const m = 12;
    const w = S - m * 2;
    ctx.moveTo(m + r, m);
    ctx.arcTo(m + w, m, m + w, m + w, r);
    ctx.arcTo(m + w, m + w, m, m + w, r);
    ctx.arcTo(m, m + w, m, m, r);
    ctx.arcTo(m, m, m + w, m, r);
  } else {
    ctx.rect(12, 12, S - 24, S - 24);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, side, side, 12, 12, S - 24, S - 24);
  ctx.restore();

  // Garis tepi putih khas stiker
  ctx.save();
  ctx.beginPath();
  if (stickerMakerShape === 'circle') {
    ctx.arc(S / 2, S / 2, S / 2 - 12, 0, Math.PI * 2);
  } else if (stickerMakerShape === 'rounded') {
    const r = 84;
    const m = 12;
    const w = S - m * 2;
    ctx.moveTo(m + r, m);
    ctx.arcTo(m + w, m, m + w, m + w, r);
    ctx.arcTo(m + w, m + w, m, m + w, r);
    ctx.arcTo(m, m + w, m, m, r);
    ctx.arcTo(m, m, m + w, m, r);
  } else {
    ctx.rect(12, 12, S - 24, S - 24);
  }
  ctx.closePath();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.restore();

  // Teks meme atas/bawah dengan outline hitam tebal
  const drawStickerCaption = (txt, y) => {
    const clean = String(txt || '').trim().toUpperCase();
    if (!clean) return;
    ctx.font = '900 52px -apple-system, BlinkMacSystemFont, Impact, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(clean, S / 2, y, S - 64);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(clean, S / 2, y, S - 64);
  };

  drawStickerCaption(stickerMakerTopText, 84);
  drawStickerCaption(stickerMakerBottomText, S - 78);
}

function closeStickerMakerModal() {
  document.getElementById('chat-sticker-maker-overlay')?.classList.add('hidden');
  stickerMakerSourceImg = null;
}

async function saveCustomSticker(alsoSend = true) {
  const canvas = document.getElementById('sticker-maker-canvas');
  if (!canvas) return;

  const b1 = document.getElementById('sm-save-only-btn');
  const b2 = document.getElementById('sm-save-send-btn');
  if (b1) b1.disabled = true;
  if (b2) b2.disabled = true;

  try {
    const blob = await new Promise((resolve) => {
      canvas.toBlob((b) => {
        if (b && b.type === 'image/webp') resolve(b);
        else canvas.toBlob((b2) => resolve(b2), 'image/png', 0.92);
      }, 'image/webp', 0.88);
    });
    if (!blob) throw new Error('Gagal membuat stiker');

    const isWebp = blob.type === 'image/webp';
    const myUid = getChatMyUserId() || 'user';
    const path = `stickers/${myUid}_${Date.now()}.${isWebp ? 'webp' : 'png'}`;

    const { error: upErr } = await sb.storage
      .from('chat-media')
      .upload(path, blob, { contentType: blob.type, upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { data: pub } = sb.storage.from('chat-media').getPublicUrl(path);
    const url = pub?.publicUrl;
    if (!url) throw new Error('URL stiker tidak tersedia');

    const label = (stickerMakerBottomText || stickerMakerTopText || 'Stiker').trim();
    await addStickerToUserLibrary(url, label);
    closeStickerMakerModal();
    chatStickerTab = 'mine';

    if (alsoSend) {
      await sendStickerToGroupChat(url, label);
    } else {
      showToast('Stiker disimpan ke koleksi!');
      renderTugasDetailBody();
    }
  } catch (err) {
    showToast('Gagal membuat stiker: ' + (err?.message || ''), true);
  } finally {
    if (b1) b1.disabled = false;
    if (b2) b2.disabled = false;
  }
}

async function addStickerToUserLibrary(url, label = 'Stiker') {
  if (!url) return;
  if (chatUserStickers.some(s => s.url === url)) return;

  const myUid = getChatMyUserId();
  let newEntry = { id: `local_${Date.now()}`, url, label };

  if (myUid && typeof sb !== 'undefined') {
    try {
      const { data, error } = await sb
        .from('user_stickers')
        .insert([{ user_id: myUid, url, label }])
        .select('id, url, label, created_at')
        .single();
      if (!error && data) newEntry = data;
    } catch (_) {}
  }

  chatUserStickers.unshift(newEntry);
  writeLocalStickersCache(chatUserStickers);
}

async function removeSavedSticker(idx, event) {
  if (event) event.stopPropagation();
  const target = chatUserStickers[idx];
  if (!target) return;

  chatUserStickers.splice(idx, 1);
  writeLocalStickersCache(chatUserStickers);

  if (target.id && !String(target.id).startsWith('local_') && typeof sb !== 'undefined') {
    sb.from('user_stickers').delete().eq('id', target.id).catch(() => {});
  }
  renderTugasDetailBody();
}

function openStickerPreviewSheet(url) {
  ensureChatExtraModalsDom();
  if (!url) return;
  activeStickerPreviewUrl = url;

  const img = document.getElementById('sp-img');
  const actions = document.getElementById('sp-actions');
  if (img) img.src = url;

  const alreadySaved = chatUserStickers.some(s => s.url === url);
  if (actions) {
    actions.innerHTML = `
      <button type="button" onclick="sendStickerFromPreview()"
        class="w-full py-2.5 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[14px] font-semibold transition">
        Kirim Lagi
      </button>
      ${alreadySaved
        ? `<button type="button" onclick="removePreviewStickerFromFav()"
             class="w-full py-2.5 rounded-[12px] bg-apple-red/12 hover:bg-apple-red/20 text-apple-red text-[14px] font-semibold transition">
             Hapus dari Stiker Saya
           </button>`
        : `<button type="button" onclick="savePreviewStickerToFav()"
             class="w-full py-2.5 rounded-[12px] bg-apple-green/15 hover:bg-apple-green/25 text-[#248A3D] dark:text-[#30D158] text-[14px] font-semibold transition">
             Simpan ke Stiker Saya
           </button>`
      }
      <button type="button" onclick="closeStickerPreviewSheet()"
        class="w-full py-2.5 rounded-[12px] bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[14px] font-medium transition">
        Tutup
      </button>
    `;
  }
  document.getElementById('chat-sticker-preview-overlay')?.classList.remove('hidden');
}

function closeStickerPreviewSheet() {
  document.getElementById('chat-sticker-preview-overlay')?.classList.add('hidden');
  activeStickerPreviewUrl = '';
}

async function savePreviewStickerToFav() {
  const url = activeStickerPreviewUrl;
  closeStickerPreviewSheet();
  await loadUserStickers(false);
  await addStickerToUserLibrary(url, 'Favorit');
  showToast('Stiker disimpan ke ⭐ Stiker Saya!');
}

async function removePreviewStickerFromFav() {
  const url = activeStickerPreviewUrl;
  closeStickerPreviewSheet();
  const idx = chatUserStickers.findIndex(s => s.url === url);
  if (idx >= 0) await removeSavedSticker(idx);
  showToast('Stiker dihapus dari favorit');
}

async function sendStickerFromPreview() {
  const url = activeStickerPreviewUrl;
  closeStickerPreviewSheet();
  await sendStickerToGroupChat(url, 'Stiker');
}

// =====================================================
// 7. SINKRON TOMBOL MIC / KIRIM DINAMIS SAAT MENGETIK
// =====================================================
function syncChatSendOrMicButton() {
  const inp = document.getElementById('td-chat-input');
  const sendBtn = document.getElementById('td-chat-send-btn');
  const micBtn = document.getElementById('td-chat-mic-btn');
  if (!sendBtn || !micBtn) return;

  const hasText = Boolean(String(inp?.value || '').trim());
  const forceSend = Boolean(chatEditingMsgId || chatPendingMedia || hasText);
  sendBtn.classList.toggle('hidden', !forceSend);
  micBtn.classList.toggle('hidden', forceSend);
}

document.addEventListener('DOMContentLoaded', () => {
  ensureChatExtraModalsDom();
});

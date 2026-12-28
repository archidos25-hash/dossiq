/* =====================================================
   DOSSIQ V2 — FEEDBACK.JS
   Fitur Kritik, Saran & Bantuan (CS)
   - Pengguna bisa kirim kritik, saran, atau keluhan + lampiran foto/gambar
   - Pengguna bisa melihat riwayat & balasan dari 74
   - Khusus akun 74 (74@dossiq.app): bisa melihat semua laporan & membalasnya
   ===================================================== */

let feedbackItems = [];
let feedbackActiveTab = 'kirim'; // 'kirim' | 'riwayat' | 'inbox'
let feedbackPendingFile = null;  // { blob, previewUrl, name, size, mime }
let feedbackRealtimeChannel = null;
let feedbackReplyingId = null;

function isFeedbackOwner74() {
  const em = String((typeof currentMahasiswa !== 'undefined' && currentMahasiswa?.email) || (typeof currentUser !== 'undefined' && currentUser?.email) || '').trim().toLowerCase();
  const nim = String((typeof currentMahasiswa !== 'undefined' && currentMahasiswa?.nim) || '').trim();
  return em === '74@dossiq.app' || nim.endsWith('74');
}

function getFeedbackMyName() {
  if (typeof getDisplayNameFor === 'function' && currentMahasiswa) {
    return getDisplayNameFor(currentMahasiswa);
  }
  return String(currentMahasiswa?.nama_panggilan || currentMahasiswa?.nama || 'Mahasiswa').trim();
}

function compressFeedbackImage(file, maxDim = 1400) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Pilih file gambar (JPG/PNG/WebP).'));
      return;
    }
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
          if (!blob) return reject(new Error('Gagal mengompresi gambar'));
          resolve({
            blob,
            previewUrl: canvas.toDataURL('image/jpeg', 0.84),
            name: file.name || `feedback_${Date.now()}.jpg`,
            size: blob.size,
            mime: 'image/jpeg'
          });
        }, 'image/jpeg', 0.84);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function injectFeedbackShortcutInSettings() {
  const overlay = document.getElementById('settings-overlay');
  if (!overlay || document.getElementById('settings-feedback-shortcut')) return;
  const container = overlay.querySelector('.p-5.space-y-5');
  if (!container) return;

  const deleteBlock = container.querySelector('.pt-3.border-t');
  const block = document.createElement('div');
  block.id = 'settings-feedback-shortcut';
  block.className = 'pt-3 border-t border-black/[0.06] dark:border-white/[0.08]';
  block.innerHTML = `
    <button type="button" onclick="closeSettingsModal(); openFeedbackModal()"
      class="w-full p-3.5 rounded-[14px] bg-apple-bg dark:bg-apple-darkSurface hover:bg-[#E5E5EA] dark:hover:bg-apple-darkHover flex items-center justify-between gap-3 transition text-left">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-9 h-9 rounded-full bg-apple-orange/15 dark:bg-apple-orange/25 text-[#C96A00] dark:text-[#FFB340] flex items-center justify-center shrink-0">
          <i class="ph-fill ph-chat-centered-text text-[19px]"></i>
        </div>
        <div class="min-w-0">
          <div class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk">Kritik, Saran &amp; Bantuan</div>
          <div class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted">Kirim keluhan atau saran (bisa lampirkan foto).</div>
        </div>
      </div>
      <i class="ph-bold ph-caret-right text-[15px] text-apple-muted shrink-0"></i>
    </button>
  `;
  if (deleteBlock && deleteBlock.nextSibling) {
    container.insertBefore(block, deleteBlock);
  } else {
    container.appendChild(block);
  }
}

function ensureFeedbackModalDom() {
  if (document.getElementById('feedback-overlay')) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div id="feedback-overlay" onclick="if (event.target === this) closeFeedbackModal()"
      class="sheet-overlay fixed inset-0 z-[90] hidden bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white dark:bg-apple-darkCard w-full sm:max-w-lg max-h-[92dvh] rounded-t-[26px] sm:rounded-[26px] shadow-2xl border border-black/[0.06] dark:border-white/[0.10] flex flex-col overflow-hidden">
        <div class="sheet-handle sm:hidden"></div>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.09] shrink-0">
          <div class="min-w-0">
            <h3 class="font-semibold text-[16px] text-apple-ink dark:text-apple-darkInk">Kritik, Saran &amp; Bantuan</h3>
            <div id="fb-subtitle" class="text-[11px] text-apple-muted dark:text-apple-darkMuted">Akan dibalas langsung oleh 74</div>
          </div>
          <button type="button" onclick="closeFeedbackModal()" aria-label="Tutup"
            class="w-7 h-7 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
            <i class="ph-bold ph-x text-xs"></i>
          </button>
        </div>
        <div id="feedback-modal-body" class="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0"></div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
}

async function openFeedbackModal(preferredTab = null) {
  ensureFeedbackModalDom();
  if (preferredTab) {
    feedbackActiveTab = preferredTab;
  } else {
    feedbackActiveTab = isFeedbackOwner74() ? 'inbox' : 'kirim';
  }
  feedbackReplyingId = null;
  document.getElementById('feedback-overlay')?.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  renderFeedbackModalBody();
  await loadFeedbackItems();
}

function closeFeedbackModal() {
  document.getElementById('feedback-overlay')?.classList.add('hidden');
  feedbackReplyingId = null;
  const readerHidden = document.getElementById('reader-overlay')?.classList.contains('hidden') !== false;
  const tugasHidden = document.getElementById('tugas-detail-overlay')?.classList.contains('hidden') !== false;
  const drawerHidden = document.getElementById('side-drawer-overlay')?.classList.contains('hidden') !== false;
  if (readerHidden && tugasHidden && drawerHidden) {
    document.body.classList.remove('overflow-hidden');
  }
}

function setFeedbackTab(tab) {
  feedbackActiveTab = tab;
  feedbackReplyingId = null;
  renderFeedbackModalBody();
}

async function loadFeedbackItems() {
  if (typeof sb === 'undefined' || !currentUser) return;
  const { data, error } = await sb
    .from('feedback')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('[Dossiq Feedback] load error:', error.message);
    return;
  }
  feedbackItems = data || [];
  renderFeedbackModalBody();
}

function renderFeedbackModalBody() {
  const body = document.getElementById('feedback-modal-body');
  if (!body) return;

  const is74 = isFeedbackOwner74();
  const myUid = currentUser?.id ? String(currentUser.id) : '';
  const myEmail = String(currentMahasiswa?.email || currentUser?.email || '').trim().toLowerCase();

  const myItems = feedbackItems.filter(f =>
    (myUid && String(f.user_id || '') === myUid) ||
    (myEmail && String(f.user_email || '').trim().toLowerCase() === myEmail)
  );
  const pendingCount = feedbackItems.filter(f => !String(f.reply_text || '').trim()).length;

  const tabCls = (active) => active
    ? 'py-1.5 rounded-[9px] text-[12.5px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition'
    : 'py-1.5 rounded-[9px] text-[12.5px] font-medium text-apple-sub dark:text-apple-darkSub transition';

  const tabsHtml = is74
    ? `
      <div class="grid grid-cols-2 bg-[#EFEFF4] dark:bg-apple-darkSurface p-1 rounded-[12px]">
        <button type="button" onclick="setFeedbackTab('inbox')" class="${tabCls(feedbackActiveTab === 'inbox')}">
          Masuk (${feedbackItems.length}${pendingCount > 0 ? ` · ${pendingCount} baru` : ''})
        </button>
        <button type="button" onclick="setFeedbackTab('kirim')" class="${tabCls(feedbackActiveTab === 'kirim')}">
          Kirim Baru
        </button>
      </div>`
    : `
      <div class="grid grid-cols-2 bg-[#EFEFF4] dark:bg-apple-darkSurface p-1 rounded-[12px]">
        <button type="button" onclick="setFeedbackTab('kirim')" class="${tabCls(feedbackActiveTab === 'kirim')}">
          Kirim Feedback
        </button>
        <button type="button" onclick="setFeedbackTab('riwayat')" class="${tabCls(feedbackActiveTab === 'riwayat')}">
          Riwayat Saya (${myItems.length})
        </button>
      </div>`;

  if (feedbackActiveTab === 'kirim') {
    const previewHtml = feedbackPendingFile ? `
      <div class="relative flex items-center gap-2.5 p-2 pr-9 rounded-[12px] bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.08] dark:border-white/[0.10]">
        <img src="${feedbackPendingFile.previewUrl}" alt="" class="w-12 h-12 rounded-[9px] object-cover shrink-0" />
        <div class="min-w-0 flex-1">
          <div class="text-[12.5px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(feedbackPendingFile.name)}</div>
          <div class="text-[11px] text-apple-muted dark:text-apple-darkMuted">${formatFileSize(feedbackPendingFile.size)}</div>
        </div>
        <button type="button" onclick="clearFeedbackImage()" aria-label="Hapus foto"
          class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/[0.09] dark:bg-white/[0.15] hover:bg-apple-red hover:text-white text-apple-sub flex items-center justify-center transition">
          <i class="ph-bold ph-x text-[11px]"></i>
        </button>
      </div>` : '';

    body.innerHTML = `
      ${tabsHtml}
      <form onsubmit="handleFeedbackSubmit(event)" class="space-y-3.5">
        <div>
          <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Kategori</label>
          <select id="fb-category" class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14px]">
            <option value="Saran">Saran</option>
            <option value="Kritik">Kritik</option>
            <option value="Keluhan / Bug">Keluhan / Bug</option>
            <option value="Lainnya">Lainnya</option>
          </select>
        </div>
        <div>
          <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub mb-1">Pesan</label>
          <textarea id="fb-message" rows="4" required maxlength="1000"
            class="apple-input w-full px-3.5 py-2.5 rounded-[12px] text-[14px] resize-none leading-relaxed"></textarea>
        </div>
        <div class="space-y-2">
          <label class="block text-[12px] font-semibold text-apple-sub dark:text-apple-darkSub">Lampiran Foto / Screenshot (Opsional)</label>
          <input id="fb-file-input" type="file" accept="image/*" onchange="handleFeedbackFileSelect(event)"
            class="block w-full text-[13px] text-apple-sub dark:text-apple-darkSub file:mr-3 file:py-2 file:px-3.5 file:rounded-full file:border-0 file:text-[12px] file:font-semibold file:bg-apple-blue/12 file:text-apple-blue dark:file:bg-apple-darkBlue/25 dark:file:text-apple-darkBlue hover:file:bg-apple-blue/20 cursor-pointer" />
          ${previewHtml}
        </div>
        <button id="fb-submit-btn" type="submit"
          class="w-full py-3 rounded-[14px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[14.5px] transition disabled:opacity-60">
          Kirim ke 74
        </button>
      </form>
    `;
    return;
  }

  const listToRender = (is74 && feedbackActiveTab === 'inbox') ? feedbackItems : myItems;
  if (listToRender.length === 0) {
    body.innerHTML = `
      ${tabsHtml}
      <div class="rounded-[18px] p-10 text-center text-[13.5px] text-apple-muted dark:text-apple-darkMuted bg-apple-bg dark:bg-apple-darkSurface">
        ${is74 && feedbackActiveTab === 'inbox' ? 'Belum ada feedback masuk.' : 'Kamu belum pernah mengirim feedback.'}
      </div>
    `;
    return;
  }

  const cardsHtml = listToRender.map(item => {
    const hasReply = Boolean(String(item.reply_text || '').trim());
    const statusBadge = hasReply
      ? `<span class="px-2 py-0.5 rounded-full bg-apple-green/15 text-[#248A3D] dark:text-[#30D158] text-[10.5px] font-semibold">Dibalas</span>`
      : `<span class="px-2 py-0.5 rounded-full bg-apple-orange/15 text-[#C96A00] dark:text-[#FFB340] text-[10.5px] font-semibold">Menunggu</span>`;
    const timeStr = typeof formatRelativeChatTime === 'function' ? formatRelativeChatTime(item.created_at) : '';
    const replyTime = item.replied_at && typeof formatRelativeChatTime === 'function' ? formatRelativeChatTime(item.replied_at) : '';
    const isReplying = is74 && String(feedbackReplyingId) === String(item.id);

    return `
      <div class="rounded-[16px] p-4 bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex items-center flex-wrap gap-1.5">
            <span class="px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-[10.5px] font-semibold text-apple-sub dark:text-apple-darkSub">${escapeHtml(item.category || 'Feedback')}</span>
            ${statusBadge}
          </div>
          <span class="text-[11px] text-apple-muted dark:text-apple-darkMuted shrink-0">${escapeHtml(timeStr)}</span>
        </div>

        ${is74 ? `<div class="text-[12px] font-semibold text-apple-blue dark:text-apple-darkBlue">${escapeHtml(item.user_name || item.user_email || 'Mahasiswa')}</div>` : ''}

        <p class="text-[13.5px] text-apple-ink dark:text-apple-darkInk whitespace-pre-line leading-relaxed break-words">${linkifyHtml(item.message || '')}</p>

        ${item.image_url ? `
          <button type="button" onclick="if (typeof openAvatarLightbox === 'function') openAvatarLightbox('${escapeHtml(item.image_url)}', 'Lampiran Feedback')"
            class="block rounded-[12px] overflow-hidden max-w-[200px] border border-black/[0.08] dark:border-white/[0.10] active:scale-[0.98] transition">
            <img src="${escapeHtml(item.image_url)}" alt="Lampiran" class="w-full max-h-[160px] object-cover block" />
          </button>
        ` : ''}

        ${hasReply ? `
          <div class="mt-2 p-3 rounded-[12px] bg-white dark:bg-apple-darkCard border-l-4 border-apple-blue dark:border-apple-darkBlue space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11.5px] font-bold text-apple-blue dark:text-apple-darkBlue">Balasan dari 74</span>
              <span class="text-[10.5px] text-apple-muted dark:text-apple-darkMuted">${escapeHtml(replyTime)}</span>
            </div>
            <p class="text-[13px] text-apple-ink dark:text-apple-darkInk whitespace-pre-line leading-relaxed break-words">${linkifyHtml(item.reply_text)}</p>
          </div>
        ` : ''}

        ${is74 ? (isReplying ? `
          <form onsubmit="handleFeedbackReplySubmit(event, ${Number(item.id)})" class="space-y-2 pt-1">
            <textarea id="fb-reply-input" rows="2" required maxlength="1000"
              class="apple-input w-full px-3 py-2 rounded-[11px] text-[13.5px] resize-none">${escapeHtml(item.reply_text || '')}</textarea>
            <div class="flex items-center justify-end gap-2">
              <button type="button" onclick="cancelFeedbackReply()" class="px-3 py-1.5 rounded-[10px] bg-white dark:bg-apple-darkCard text-[12px] font-medium text-apple-sub">Batal</button>
              <button type="submit" class="px-3.5 py-1.5 rounded-[10px] bg-apple-blue dark:bg-apple-darkBlue text-white text-[12px] font-semibold">Kirim Balasan</button>
            </div>
          </form>
        ` : `
          <div class="pt-1 flex justify-end">
            <button type="button" onclick="startFeedbackReply(${Number(item.id)})"
              class="px-3 py-1.5 rounded-full bg-apple-blue/12 dark:bg-apple-darkBlue/20 hover:bg-apple-blue/20 text-apple-blue dark:text-apple-darkBlue text-[12px] font-semibold flex items-center gap-1 transition">
              <i class="ph-bold ph-arrow-bend-up-left text-[13px]"></i>
              <span>${hasReply ? 'Edit Balasan' : 'Balas'}</span>
            </button>
          </div>
        `) : ''}
      </div>
    `;
  }).join('');

  body.innerHTML = `${tabsHtml}<div class="space-y-3">${cardsHtml}</div>`;
}

async function handleFeedbackFileSelect(e) {
  const file = e?.target?.files?.[0];
  if (e?.target) e.target.value = '';
  if (!file) return;
  try {
    feedbackPendingFile = await compressFeedbackImage(file);
    renderFeedbackModalBody();
  } catch (err) {
    showToast(err?.message || 'Gagal membaca gambar', true);
  }
}

function clearFeedbackImage() {
  feedbackPendingFile = null;
  renderFeedbackModalBody();
}

async function handleFeedbackSubmit(e) {
  e.preventDefault();
  if (!currentUser) return;
  const cat = document.getElementById('fb-category')?.value || 'Saran';
  const msg = String(document.getElementById('fb-message')?.value || '').trim();
  if (!msg) return;

  const btn = document.getElementById('fb-submit-btn');
  if (btn) btn.disabled = true;

  try {
    let imageUrl = null;
    if (feedbackPendingFile) {
      const path = `feedback/${currentUser.id}_${Date.now()}.jpg`;
      const { error: upErr } = await sb.storage
        .from('chat-media')
        .upload(path, feedbackPendingFile.blob, { contentType: 'image/jpeg', upsert: false });
      if (upErr) throw new Error('Gagal mengunggah foto: ' + upErr.message);
      const { data: pub } = sb.storage.from('chat-media').getPublicUrl(path);
      imageUrl = pub?.publicUrl || null;
    }

    const row = {
      user_id: currentUser.id,
      user_email: String(currentMahasiswa?.email || currentUser.email || '').trim().toLowerCase(),
      user_name: getFeedbackMyName(),
      category: cat,
      message: msg,
      image_url: imageUrl
    };

    const { data, error } = await sb.from('feedback').insert([row]).select().single();
    if (error) throw new Error(error.message);

    feedbackPendingFile = null;
    if (data) feedbackItems.unshift(data);
    feedbackActiveTab = isFeedbackOwner74() ? 'inbox' : 'riwayat';
    renderFeedbackModalBody();
    showToast('Feedback terkirim ke 74!');
  } catch (err) {
    showToast('Gagal mengirim feedback: ' + (err?.message || ''), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function startFeedbackReply(id) {
  feedbackReplyingId = id;
  renderFeedbackModalBody();
  setTimeout(() => document.getElementById('fb-reply-input')?.focus(), 40);
}

function cancelFeedbackReply() {
  feedbackReplyingId = null;
  renderFeedbackModalBody();
}

async function handleFeedbackReplySubmit(e, id) {
  e.preventDefault();
  if (!isFeedbackOwner74()) return;
  const replyText = String(document.getElementById('fb-reply-input')?.value || '').trim();
  if (!replyText) return;

  try {
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('feedback')
      .update({ reply_text: replyText, replied_at: nowIso })
      .eq('id', id);
    if (error) throw new Error(error.message);

    const hit = feedbackItems.find(f => Number(f.id) === Number(id));
    if (hit) {
      hit.reply_text = replyText;
      hit.replied_at = nowIso;
    }
    feedbackReplyingId = null;
    renderFeedbackModalBody();
    showToast('Balasan terkirim!');
  } catch (err) {
    showToast('Gagal membalas: ' + (err?.message || ''), true);
  }
}

function startFeedbackRealtime() {
  if (typeof sb === 'undefined') return;
  if (feedbackRealtimeChannel) {
    try { sb.removeChannel(feedbackRealtimeChannel); } catch (_) {}
  }
  feedbackRealtimeChannel = sb
    .channel('dossiq-feedback-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'feedback' },
      () => {
        if (document.getElementById('feedback-overlay')?.classList.contains('hidden') === false) {
          loadFeedbackItems();
        }
      }
    )
    .subscribe();
}

document.addEventListener('DOMContentLoaded', () => {
  ensureFeedbackModalDom();
  injectFeedbackShortcutInSettings();
  if (typeof sb !== 'undefined' && sb.auth) {
    sb.auth.getSession().then(({ data }) => {
      if (data?.session?.user) startFeedbackRealtime();
    });
    sb.auth.onAuthStateChange((event, session) => {
      if (session?.user) startFeedbackRealtime();
      else if (event === 'SIGNED_OUT' && feedbackRealtimeChannel) {
        try { sb.removeChannel(feedbackRealtimeChannel); } catch (_) {}
        feedbackRealtimeChannel = null;
      }
    });
  }
});

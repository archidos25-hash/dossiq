/* =====================================================
   DOSSIQ V2 — AI.JS
   Layar AI ala Gemini/Claude, Lampiran Sementara,
   Streaming Halus, Riwayat Chat (Share, Rename, Delete),
   dan Halaman Percakapan Dibagikan (?share=...).
   ===================================================== */

// =====================================================
// 1. KONSTANTA & STATE AI
// =====================================================
const MAX_AI_ATTACHMENTS = 4;
const MAX_PDF_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_RAW_BYTES = 15 * 1024 * 1024;
const MAX_DOC_BYTES = 8 * 1024 * 1024;
const MAX_TEXT_ATTACHMENT_CHARS = 30000;

let aiConversations = [];
let currentConversationId = null;
let aiMessages = [];
let aiPendingAttachments = [];
let aiLoading = false;
let aiProcessingFiles = false;
let aiHistoryLoading = false;
let activePopoverConvId = null;
let activeShareConvId = null;
let activeRenameConvId = null;
let aiStreamTimer = null;

function resetAiStateOnLogout() {
  if (aiStreamTimer) {
    clearInterval(aiStreamTimer);
    aiStreamTimer = null;
  }
  aiConversations = [];
  currentConversationId = null;
  aiMessages = [];
  aiLoading = false;
  aiProcessingFiles = false;
  activePopoverConvId = null;
  activeShareConvId = null;
  activeRenameConvId = null;
  clearAiAttachments();
  closeChatActionPopover();
  closeShareModal();
  closeRenameModal();
}

// =====================================================
// 2. LAMPIRAN SEMENTARA (FOTO, PDF, DOCX, XLSX, TEKS)
// =====================================================
function triggerAiFilePicker() {
  if (aiLoading || aiProcessingFiles) return;
  if (aiPendingAttachments.length >= MAX_AI_ATTACHMENTS) {
    showToast(
      currentLang === 'en'
        ? `Maximum ${MAX_AI_ATTACHMENTS} attachments per message`
        : `Maksimal ${MAX_AI_ATTACHMENTS} lampiran per pesan`,
      true
    );
    return;
  }
  const input = document.getElementById('ai-file-input');
  if (input) {
    input.value = '';
    input.click();
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file, maxDim = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result || ''), mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', quality), mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function extractDocxInBrowser(file) {
  if (!window.mammoth) throw new Error('Pustaka pembaca DOCX belum termuat.');
  const result = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return String(result?.value || '').trim();
}

async function extractExcelInBrowser(file) {
  if (!window.XLSX) throw new Error('Pustaka pembaca Excel belum termuat.');
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const parts = [];
  for (const sheetName of wb.SheetNames) {
    const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[sheetName], { blankrows: false }).trim();
    if (csv) parts.push(`Sheet ${sheetName}:\n${csv}`);
  }
  return parts.join('\n\n').trim();
}

async function processIncomingAiFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  const remaining = MAX_AI_ATTACHMENTS - aiPendingAttachments.length;
  if (remaining <= 0) {
    showToast(
      currentLang === 'en'
        ? `Maximum ${MAX_AI_ATTACHMENTS} attachments`
        : `Maksimal ${MAX_AI_ATTACHMENTS} lampiran`,
      true
    );
    return;
  }

  const selected = files.slice(0, remaining);
  aiProcessingFiles = true;
  const attachBtn = document.getElementById('ai-attach-btn');
  if (attachBtn) attachBtn.disabled = true;

  let addedCount = 0;

  for (const file of selected) {
    const name = file.name || `file-${Date.now()}`;
    const lower = name.toLowerCase();
    const mime = (file.type || '').toLowerCase();
    const itemId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(lower)) {
        if (file.size > MAX_IMAGE_RAW_BYTES) {
          showToast(`"${name}" > 15 MB`, true);
          continue;
        }
        const { dataUrl, mimeType } = await compressImageToDataUrl(file);
        aiPendingAttachments.push({
          id: itemId,
          name,
          mime_type: mimeType,
          type: 'image',
          data_url: dataUrl,
          extLabel: currentLang === 'en' ? 'PHOTO' : 'FOTO',
          sizeLabel: formatFileSize(file.size)
        });
        addedCount++;
      } else if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
        if (file.size > MAX_PDF_BYTES) {
          showToast(`"${name}" > 4 MB`, true);
          continue;
        }
        const dataUrl = await readFileAsDataUrl(file);
        aiPendingAttachments.push({
          id: itemId,
          name,
          mime_type: 'application/pdf',
          type: 'pdf',
          data_url: dataUrl,
          extLabel: 'PDF',
          sizeLabel: formatFileSize(file.size)
        });
        addedCount++;
      } else if (lower.endsWith('.docx') || mime.includes('wordprocessingml')) {
        if (file.size > MAX_DOC_BYTES) {
          showToast(`"${name}" > 8 MB`, true);
          continue;
        }
        const text = await extractDocxInBrowser(file);
        if (!text) {
          showToast(`Tidak ada teks di "${name}"`, true);
          continue;
        }
        aiPendingAttachments.push({
          id: itemId,
          name,
          mime_type: 'text/plain',
          type: 'text',
          text_content: text.slice(0, MAX_TEXT_ATTACHMENT_CHARS),
          extLabel: 'DOCX',
          sizeLabel: formatFileSize(file.size)
        });
        addedCount++;
      } else if (
        lower.endsWith('.xlsx') ||
        lower.endsWith('.xls') ||
        mime.includes('spreadsheetml') ||
        mime.includes('ms-excel')
      ) {
        if (file.size > MAX_DOC_BYTES) {
          showToast(`"${name}" > 8 MB`, true);
          continue;
        }
        const text = await extractExcelInBrowser(file);
        if (!text) {
          showToast(`Tidak ada data di "${name}"`, true);
          continue;
        }
        aiPendingAttachments.push({
          id: itemId,
          name,
          mime_type: 'text/plain',
          type: 'text',
          text_content: text.slice(0, MAX_TEXT_ATTACHMENT_CHARS),
          extLabel: 'XLSX',
          sizeLabel: formatFileSize(file.size)
        });
        addedCount++;
      } else if (mime.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(lower)) {
        if (file.size > MAX_DOC_BYTES) {
          showToast(`"${name}" > 8 MB`, true);
          continue;
        }
        const text = (await file.text()).trim();
        if (!text) continue;
        const extMatch = lower.match(/\.([a-z0-9]+)$/);
        aiPendingAttachments.push({
          id: itemId,
          name,
          mime_type: 'text/plain',
          type: 'text',
          text_content: text.slice(0, MAX_TEXT_ATTACHMENT_CHARS),
          extLabel: (extMatch ? extMatch[1] : 'TXT').toUpperCase(),
          sizeLabel: formatFileSize(file.size)
        });
        addedCount++;
      } else {
        showToast(
          currentLang === 'en'
            ? `Unsupported format "${name}". Use photo, PDF, DOCX, XLSX, or TXT.`
            : `Format "${name}" belum didukung. Gunakan foto, PDF, DOCX, XLSX, atau TXT.`,
          true
        );
      }
    } catch (err) {
      showToast(err?.message || `Gagal membaca "${name}"`, true);
    }
  }

  aiProcessingFiles = false;
  if (attachBtn && !aiLoading) attachBtn.disabled = false;
  renderAiAttachmentPreview();
  if (addedCount > 0) document.getElementById('ai-input')?.focus();
}

function handleAiFileSelect(e) {
  if (e?.target?.files?.length) processIncomingAiFiles(e.target.files);
}

function handleAiPaste(e) {
  const items = Array.from(e?.clipboardData?.items || []);
  const imgs = items
    .filter(i => i.kind === 'file' && i.type.startsWith('image/'))
    .map(i => i.getAsFile())
    .filter(Boolean);
  if (imgs.length > 0) {
    e.preventDefault();
    processIncomingAiFiles(imgs);
  }
}

function removeAiAttachment(id) {
  aiPendingAttachments = aiPendingAttachments.filter(a => a.id !== id);
  renderAiAttachmentPreview();
}

function clearAiAttachments() {
  aiPendingAttachments = [];
  const inp = document.getElementById('ai-file-input');
  if (inp) inp.value = '';
  renderAiAttachmentPreview();
}

function renderAiAttachmentPreview() {
  const bar = document.getElementById('ai-attachment-preview');
  if (!bar) return;
  if (aiPendingAttachments.length === 0) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  bar.classList.remove('hidden');
  bar.innerHTML = aiPendingAttachments.map(att => `
    <div class="shrink-0 flex items-center gap-2 pl-2 pr-2 py-1.5 rounded-[13px] bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] max-w-[215px] shadow-sm">
      ${att.type === 'image' && att.data_url
        ? `<img src="${att.data_url}" alt="${escapeHtml(att.name)}" class="w-8 h-8 rounded-[7px] object-cover shrink-0" />`
        : `<div class="w-8 h-8 rounded-[7px] bg-apple-blue/10 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0"><i class="ph-fill ph-file-text text-base"></i></div>`
      }
      <div class="min-w-0 flex-1">
        <div class="text-[11.5px] font-semibold text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(att.name)}</div>
        <div class="text-[10px] text-apple-muted">${att.extLabel} · ${att.sizeLabel}</div>
      </div>
      <button type="button" onclick="removeAiAttachment('${att.id}')" aria-label="Hapus lampiran"
        class="w-5 h-5 rounded-full hover:bg-apple-red/15 hover:text-apple-red text-apple-sub flex items-center justify-center shrink-0 transition">
        <i class="ph-bold ph-x text-[10px]"></i>
      </button>
    </div>
  `).join('');
}

// =====================================================
// 3. RIWAYAT CHAT (SHARE, RENAME, DELETE ALA GEMINI)
// =====================================================
function updateAiActiveBar() {
  const bar = document.getElementById('ai-active-bar');
  const titleEl = document.getElementById('ai-active-title');
  if (!bar || !titleEl) return;

  if (aiMessages.length > 0 && currentConversationId) {
    const conv = aiConversations.find(c => c.id === currentConversationId);
    titleEl.textContent = conv?.title || t('new_chat');
    bar.classList.remove('hidden');
    bar.classList.add('flex');
  } else {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
  }
}

async function loadAiConversations(showFeedback = false) {
  if (!currentUser) return;
  aiHistoryLoading = true;
  renderAiHistoryList();

  const { data, error } = await sb
    .from('ai_conversations')
    .select('id, title, share_id, is_shared, created_at, updated_at')
    .eq('user_id', currentUser.id)
    .order('updated_at', { ascending: false })
    .limit(60);

  aiHistoryLoading = false;
  if (!error) {
    aiConversations = data || [];
    if (showFeedback) showToast(currentLang === 'en' ? 'Synced' : 'Riwayat tersinkron');
  }
  updateAiActiveBar();
  renderAiHistoryList();
}

function renderAiHistoryList() {
  const list = document.getElementById('ai-history-list');
  if (!list) return;

  if (aiHistoryLoading && aiConversations.length === 0) {
    list.innerHTML = `<div class="px-3 py-6 text-center text-[12px] text-apple-muted"><i class="ph ph-spinner-gap animate-spin text-base"></i></div>`;
    return;
  }

  if (aiConversations.length === 0) {
    list.innerHTML = `<div class="px-3 py-6 text-center text-[12.5px] text-apple-muted dark:text-apple-darkMuted">${t('no_chats')}</div>`;
    return;
  }

  list.innerHTML = aiConversations.map(conv => {
    const isActive = conv.id === currentConversationId && currentSection === 'ai';
    return `
      <div onclick="selectAiConversation('${conv.id}')"
        class="group cursor-pointer px-3 py-2 rounded-[12px] flex items-center justify-between gap-1.5 transition ${isActive ? 'bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue' : 'hover:bg-apple-bg dark:hover:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk'}">
        <div class="min-w-0 flex-1">
          <div class="text-[13.5px] ${isActive ? 'font-semibold' : 'font-normal'} truncate">${escapeHtml(conv.title || t('new_chat'))}</div>
        </div>
        <button type="button" onclick="openChatActionPopover('${conv.id}', event)" aria-label="Opsi obrolan"
          class="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-apple-muted dark:text-apple-darkMuted hover:text-apple-ink dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.10] transition">
          <i class="ph-bold ph-dots-three-vertical text-[16px]"></i>
        </button>
      </div>
    `;
  }).join('');
}

function openChatActionPopover(convId, event) {
  if (event) event.stopPropagation();
  activePopoverConvId = convId;
  const pop = document.getElementById('chat-action-popover');
  if (!pop) return;

  const rect = event.currentTarget.getBoundingClientRect();
  pop.classList.remove('hidden');

  const popW = 192;
  const popH = 148;
  let left = Math.min(rect.right - popW, window.innerWidth - popW - 12);
  if (left < 12) left = 12;
  let top = rect.bottom + 6;
  if (top + popH > window.innerHeight - 12) top = rect.top - popH - 6;

  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function closeChatActionPopover() {
  document.getElementById('chat-action-popover')?.classList.add('hidden');
  activePopoverConvId = null;
}

async function handleChatAction(action) {
  const convId = activePopoverConvId;
  closeChatActionPopover();
  if (!convId) return;
  if (action === 'share') await shareAiConversation(convId);
  else if (action === 'rename') openRenameModal(convId);
  else if (action === 'delete') await deleteAiConversation(convId);
}

function shareActiveAiConversation() {
  if (currentConversationId) shareAiConversation(currentConversationId);
}

async function shareAiConversation(convId) {
  const conv = aiConversations.find(c => c.id === convId);
  if (!conv) return;
  activeShareConvId = convId;

  let shareId = conv.share_id;
  if (!shareId || !conv.is_shared) {
    shareId = shareId || generateShareId();
    const { error } = await sb
      .from('ai_conversations')
      .update({ share_id: shareId, is_shared: true })
      .eq('id', convId)
      .eq('user_id', currentUser.id);
    if (error) return showToast('Gagal membuat tautan berbagi: ' + error.message, true);
    conv.share_id = shareId;
    conv.is_shared = true;
  }

  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const fullLink = `${baseUrl}?share=${shareId}`;
  document.getElementById('share-link-input').value = fullLink;
  document.getElementById('share-overlay').classList.remove('hidden');
}

function closeShareModal() {
  document.getElementById('share-overlay')?.classList.add('hidden');
  activeShareConvId = null;
}

async function copyShareLink() {
  const inp = document.getElementById('share-link-input');
  if (!inp) return;
  try {
    await navigator.clipboard.writeText(inp.value);
    showToast(currentLang === 'en' ? 'Link copied!' : 'Tautan disalin!');
  } catch (_) {
    inp.select();
    document.execCommand('copy');
    showToast(currentLang === 'en' ? 'Link copied!' : 'Tautan disalin!');
  }
}

async function disableShareLink() {
  if (!activeShareConvId) return;
  const { error } = await sb
    .from('ai_conversations')
    .update({ is_shared: false })
    .eq('id', activeShareConvId)
    .eq('user_id', currentUser.id);

  if (error) return showToast('Gagal menghentikan berbagi', true);
  const conv = aiConversations.find(c => c.id === activeShareConvId);
  if (conv) conv.is_shared = false;
  closeShareModal();
  showToast(currentLang === 'en' ? 'Sharing disabled' : 'Berbagi tautan dihentikan');
}

function openRenameModal(convId) {
  const conv = aiConversations.find(c => c.id === convId);
  if (!conv) return;
  activeRenameConvId = convId;
  const inp = document.getElementById('rename-chat-input');
  if (!inp) return;
  inp.value = conv.title || '';
  document.getElementById('rename-overlay').classList.remove('hidden');
  setTimeout(() => { inp.focus(); inp.select(); }, 50);
}

function closeRenameModal() {
  document.getElementById('rename-overlay')?.classList.add('hidden');
  activeRenameConvId = null;
}

async function confirmRenameChat() {
  if (!activeRenameConvId) return;
  const newTitle = (document.getElementById('rename-chat-input')?.value || '').trim();
  if (!newTitle) return;

  const { error } = await sb
    .from('ai_conversations')
    .update({ title: newTitle })
    .eq('id', activeRenameConvId)
    .eq('user_id', currentUser.id);

  if (error) return showToast('Gagal mengganti nama', true);
  const conv = aiConversations.find(c => c.id === activeRenameConvId);
  if (conv) conv.title = newTitle;
  closeRenameModal();
  updateAiActiveBar();
  renderAiHistoryList();
  showToast(currentLang === 'en' ? 'Chat renamed' : 'Nama obrolan diubah');
}

async function deleteAiConversation(convId) {
  const conv = aiConversations.find(c => c.id === convId);
  const label = conv?.title || 'obrolan ini';
  const ok = await showConfirmDialog(
    currentLang === 'en' ? `Delete "${label}"?` : `Hapus "${label}"?`,
    t('confirm_delete_title'),
    'OK'
  );
  if (!ok) return;

  const { error } = await sb
    .from('ai_conversations')
    .delete()
    .eq('id', convId)
    .eq('user_id', currentUser.id);

  if (error) return showToast('Gagal menghapus obrolan', true);

  aiConversations = aiConversations.filter(c => c.id !== convId);
  if (currentConversationId === convId) {
    currentConversationId = null;
    aiMessages = [];
    clearAiAttachments();
    updateAiActiveBar();
    renderAiMessages();
  }
  renderAiHistoryList();
  showToast(currentLang === 'en' ? 'Chat deleted' : 'Obrolan dihapus');
}

async function selectAiConversation(convId) {
  if (aiLoading) return;
  if (aiStreamTimer) { clearInterval(aiStreamTimer); aiStreamTimer = null; }
  currentConversationId = convId;
  clearAiAttachments();
  closeSideDrawer();
  navigate('ai');
  updateAiActiveBar();
  renderAiHistoryList();

  const box = document.getElementById('ai-messages');
  if (box) {
    box.innerHTML = `
      <div class="h-full flex items-center justify-center">
        <div class="flex items-center gap-1.5">
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted inline-block"></span>
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted inline-block"></span>
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted inline-block"></span>
        </div>
      </div>
    `;
  }

  const { data, error } = await sb
    .from('ai_messages')
    .select('id, role, content, is_error, created_at')
    .eq('conversation_id', convId)
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: true });

  if (error) {
    showToast('Gagal memuat obrolan', true);
    aiMessages = [];
  } else {
    aiMessages = (data || []).map(row => ({
      id: row.id,
      role: row.role,
      text: row.content,
      isError: Boolean(row.is_error)
    }));
  }
  renderAiMessages();
}

function startNewAiChat(fromDrawer = false) {
  if (aiLoading) return;
  if (aiStreamTimer) { clearInterval(aiStreamTimer); aiStreamTimer = null; }
  currentConversationId = null;
  aiMessages = [];
  clearAiAttachments();
  if (fromDrawer) closeSideDrawer();
  navigate('ai');
  updateAiActiveBar();
  renderAiHistoryList();
  renderAiMessages();
  document.getElementById('ai-input')?.focus();
}

async function ensureConversationForQuestion(question) {
  if (currentConversationId) {
    const idx = aiConversations.findIndex(c => c.id === currentConversationId);
    if (idx >= 0) {
      const updated = { ...aiConversations[idx], updated_at: new Date().toISOString() };
      aiConversations.splice(idx, 1);
      aiConversations.unshift(updated);
      renderAiHistoryList();
    }
    return currentConversationId;
  }

  const title = makeChatTitle(question);
  const { data, error } = await sb
    .from('ai_conversations')
    .insert([{ user_id: currentUser.id, title, semester: null, matkul_id: null }])
    .select('id, title, share_id, is_shared, created_at, updated_at')
    .single();

  if (error || !data) return null;
  currentConversationId = data.id;
  aiConversations.unshift(data);
  updateAiActiveBar();
  renderAiHistoryList();
  return data.id;
}

async function saveAiMessageToDb(convId, role, content, isError = false) {
  if (!convId || !currentUser) return;
  await sb.from('ai_messages').insert([{
    conversation_id: convId,
    user_id: currentUser.id,
    role,
    content,
    sources: [],
    web_sources: [],
    is_error: Boolean(isError)
  }]);
}

// =====================================================
// 4. RENDER CHAT AI & PENGIRIMAN PESAN (SMOOTH STREAMING)
// =====================================================
function handleAiKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    document.getElementById('ai-form')?.requestSubmit();
  }
}

function renderAiMessages() {
  const box = document.getElementById('ai-messages');
  if (!box) return;
  updateAiActiveBar();

  // Layar awal bersih ala Gemini: icon-ai.png transparan + sapaan "Hai, (nama)"
  if (aiMessages.length === 0 && !aiLoading) {
    box.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-center px-4 select-none">
        <div class="no-save-wrap w-14 h-14 flex items-center justify-center mb-4">
          <img src="icon-ai.png" alt="Dossiq" draggable="false" oncontextmenu="return false;" class="no-save-img w-14 h-14 object-contain" />
        </div>
        <h2 class="text-[28px] sm:text-[32px] font-medium tracking-tight text-apple-ink dark:text-apple-darkInk">
          ${escapeHtml(t('ai_greeting'))}, ${escapeHtml(getFirstName())}
        </h2>
      </div>
    `;
    return;
  }

  let html = aiMessages.map((msg, idx) => {
    if (msg.role === 'user') {
      const attMeta = Array.isArray(msg.attachmentsMeta) ? msg.attachmentsMeta : [];
      const attHtml = attMeta.length > 0 ? `
        <div class="flex flex-wrap gap-1.5 ${msg.text ? 'mb-2' : ''}">
          ${attMeta.map(att => (
            att.type === 'image' && att.previewUrl
              ? `<div class="flex items-center gap-1.5 bg-black/[0.06] dark:bg-white/15 rounded-[10px] p-1 pr-2.5 max-w-full"><img src="${att.previewUrl}" alt="${escapeHtml(att.name)}" class="w-8 h-8 rounded-[7px] object-cover shrink-0" /><span class="text-[11.5px] font-medium truncate max-w-[160px]">${escapeHtml(att.name)}</span></div>`
              : `<div class="flex items-center gap-1.5 bg-black/[0.06] dark:bg-white/15 rounded-[10px] px-2.5 py-1.5 max-w-full"><i class="ph-fill ph-paperclip text-xs shrink-0"></i><span class="text-[11.5px] font-medium truncate max-w-[180px]">${escapeHtml(att.name)}</span></div>`
          )).join('')}
        </div>
      ` : '';

      return `
        <div class="flex justify-end w-full min-w-0 msg-appear">
          <div class="max-w-[85%] sm:max-w-[75%] min-w-0 px-4 py-2.5 rounded-[22px] rounded-br-[6px] bg-[#E9EEF6] dark:bg-[#28292C] text-apple-ink dark:text-apple-darkInk text-[15px] leading-relaxed">
            ${attHtml}
            ${msg.text ? `<div class="whitespace-pre-line break-words [overflow-wrap:anywhere]">${escapeHtml(msg.text)}</div>` : ''}
          </div>
        </div>
      `;
    }

    return `
      <div class="flex justify-start w-full min-w-0 msg-appear">
        <div class="w-full min-w-0 px-1 py-1 ${msg.isError ? 'px-4 py-3 rounded-[16px] bg-apple-red/[0.08] dark:bg-apple-red/[0.15] text-apple-red border border-apple-red/20 text-[14px]' : 'text-apple-ink dark:text-apple-darkInk text-[15px]'}">
          <div id="ai-msg-body-${idx}" class="${msg.isError ? 'leading-relaxed break-words' : 'ai-prose'}">${msg.isError ? escapeHtml(msg.text) : renderSafeMarkdown(msg.displayText !== undefined ? msg.displayText : msg.text)}</div>
        </div>
      </div>
    `;
  }).join('');

  // Indikator tunggu: titik tiga saja tanpa teks tambahan
  if (aiLoading) {
    html += `
      <div class="flex justify-start px-1 py-2">
        <div class="flex items-center gap-1.5">
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted dark:bg-apple-darkSub inline-block"></span>
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted dark:bg-apple-darkSub inline-block"></span>
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted dark:bg-apple-darkSub inline-block"></span>
        </div>
      </div>
    `;
  }

  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
}

function streamAiReplySmoothly(msgIdx, fullText) {
  if (aiStreamTimer) { clearInterval(aiStreamTimer); aiStreamTimer = null; }
  const box = document.getElementById('ai-messages');
  const total = fullText.length;

  if (total <= 18) {
    if (aiMessages[msgIdx]) delete aiMessages[msgIdx].displayText;
    renderAiMessages();
    return;
  }

  const stepChars = Math.max(4, Math.min(18, Math.ceil(total / 75)));
  let pos = 0;

  aiStreamTimer = setInterval(() => {
    pos = Math.min(total, pos + stepChars);
    if (pos < total) {
      const nextSpace = fullText.indexOf(' ', pos);
      if (nextSpace !== -1 && nextSpace - pos < 10) pos = nextSpace;
    }

    if (!aiMessages[msgIdx]) {
      clearInterval(aiStreamTimer);
      aiStreamTimer = null;
      return;
    }

    const chunk = fullText.slice(0, pos);
    aiMessages[msgIdx].displayText = chunk;

    const bodyEl = document.getElementById(`ai-msg-body-${msgIdx}`);
    if (bodyEl) {
      bodyEl.innerHTML = renderSafeMarkdown(chunk);
      if (box) {
        const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
        if (nearBottom) box.scrollTop = box.scrollHeight;
      }
    }

    if (pos >= total) {
      delete aiMessages[msgIdx].displayText;
      clearInterval(aiStreamTimer);
      aiStreamTimer = null;
    }
  }, 22);
}

async function handleAiSubmit(e) {
  e.preventDefault();
  if (aiLoading || aiProcessingFiles) return;
  if (aiStreamTimer) { clearInterval(aiStreamTimer); aiStreamTimer = null; }

  const input = document.getElementById('ai-input');
  const sendBtn = document.getElementById('ai-send-btn');
  const attachBtn = document.getElementById('ai-attach-btn');
  const question = (input?.value || '').trim();

  if (!question && aiPendingAttachments.length === 0) return;

  const currentAttachments = [...aiPendingAttachments];
  const attachmentsPayload = currentAttachments.map(a => ({
    name: a.name,
    mime_type: a.mime_type,
    type: a.type,
    ...(a.data_url ? { data_url: a.data_url } : {}),
    ...(a.text_content ? { text_content: a.text_content } : {})
  }));
  const attachmentsMeta = currentAttachments.map(a => ({
    name: a.name,
    type: a.type,
    previewUrl: a.type === 'image' ? a.data_url : null
  }));

  const historyPayload = aiMessages
    .filter(m => !m.isError)
    .slice(-6)
    .map(m => ({ role: m.role, text: m.text }));

  const attNamesLabel = currentAttachments.map(a => a.name).join(', ');
  const savedUserText = question
    ? (attNamesLabel ? `${question}\n\n[Lampiran: ${attNamesLabel}]` : question)
    : `[Lampiran: ${attNamesLabel}]`;

  aiMessages.push({ role: 'user', text: question, attachmentsMeta });

  if (input) {
    input.value = '';
    autoResizeTextarea(input);
  }
  clearAiAttachments();

  aiLoading = true;
  if (sendBtn) sendBtn.disabled = true;
  if (attachBtn) attachBtn.disabled = true;
  renderAiMessages();

  const convTitleSeed = question || (currentAttachments[0]?.name ? `Lampiran: ${currentAttachments[0].name}` : 'Lampiran Tugas');
  const convId = await ensureConversationForQuestion(convTitleSeed);
  await saveAiMessageToDb(convId, 'user', savedUserText, false);

  try {
    const res = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`
      },
      body: JSON.stringify({
        question,
        semester: null,
        matkul_id: null,
        history: historyPayload,
        attachments: attachmentsPayload
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `Status ${res.status}`);

    const answerText = data.answer || 'Tidak ada jawaban yang diterima.';
    aiLoading = false;
    const msgIdx = aiMessages.push({ role: 'model', text: answerText, displayText: '' }) - 1;
    renderAiMessages();
    streamAiReplySmoothly(msgIdx, answerText);

    await saveAiMessageToDb(convId, 'model', answerText, false);
  } catch (err) {
    aiLoading = false;
    aiMessages.push({
      role: 'model',
      text: err?.message || 'Gagal terhubung ke server AI.',
      isError: true
    });
    renderAiMessages();
  } finally {
    aiLoading = false;
    if (sendBtn) sendBtn.disabled = false;
    if (attachBtn) attachBtn.disabled = false;
  }
}

// =====================================================
// 5. HALAMAN PERCAKAPAN DIBAGIKAN (?share=...)
// =====================================================
async function openSharedChatView(shareId) {
  document.getElementById('auth-view')?.classList.add('hidden');
  document.getElementById('app-view')?.classList.add('hidden');
  document.getElementById('shared-view')?.classList.remove('hidden');

  const box = document.getElementById('shared-chat-messages');
  if (box) {
    box.innerHTML = `<div class="py-16 text-center text-apple-muted text-sm"><i class="ph ph-spinner-gap animate-spin text-2xl"></i></div>`;
  }

  const { data: conv, error: cErr } = await sb
    .from('ai_conversations')
    .select('id, title')
    .eq('share_id', shareId)
    .eq('is_shared', true)
    .maybeSingle();

  if (cErr || !conv) {
    document.getElementById('shared-chat-title').textContent = 'Dossiq';
    if (box) {
      box.innerHTML = `<div class="apple-card rounded-[20px] p-10 text-center text-apple-sub dark:text-apple-darkSub text-[14px]">${
        currentLang === 'en'
          ? 'Shared conversation not found or link has expired.'
          : 'Percakapan tidak ditemukan atau tautan sudah dinonaktifkan.'
      }</div>`;
    }
    return;
  }

  document.getElementById('shared-chat-title').textContent = conv.title || 'Dossiq';

  const { data: msgs } = await sb
    .from('ai_messages')
    .select('role, content, is_error')
    .eq('conversation_id', conv.id)
    .order('created_at', { ascending: true });

  if (!msgs || msgs.length === 0) {
    if (box) box.innerHTML = `<div class="text-center text-apple-muted py-12 text-sm">Belum ada pesan.</div>`;
    return;
  }

  if (box) {
    box.innerHTML = msgs.map(m => {
      if (m.role === 'user') {
        return `
          <div class="flex justify-end">
            <div class="max-w-[85%] px-4 py-2.5 rounded-[22px] rounded-br-[6px] bg-[#E9EEF6] dark:bg-[#28292C] text-apple-ink dark:text-apple-darkInk text-[15px] whitespace-pre-line break-words">${escapeHtml(m.content)}</div>
          </div>
        `;
      }
      return `
        <div class="flex justify-start">
          <div class="w-full text-apple-ink dark:text-apple-darkInk text-[15px] ai-prose">${renderSafeMarkdown(m.content)}</div>
        </div>
      `;
    }).join('');
  }
}

function exitSharedView() {
  const cleanUrl = `${window.location.origin}${window.location.pathname}`;
  window.history.replaceState({}, '', cleanUrl);
  document.getElementById('shared-view')?.classList.add('hidden');
  if (currentUser) enterApp();
  else document.getElementById('auth-view')?.classList.remove('hidden');
}

// Enter untuk simpan saat Rename Chat
document.addEventListener('DOMContentLoaded', () => {
  const renameInp = document.getElementById('rename-chat-input');
  if (renameInp) {
    renameInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmRenameChat();
      }
    });
  }
});

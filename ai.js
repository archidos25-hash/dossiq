/* =====================================================
   DOSSIQ V2 — AI.JS
   Asisten AI Dossiq (Gemini & Claude Style),
   Penguncian Layar Keyboard HP (visualViewport),
   Edit Pesan & Regenerate, Hapus Pesan (Satuan & Pilih Banyak),
   Lampiran Multi-Format, Riwayat Chat, Rename, & Share.
   ===================================================== */

// =====================================================
// 1. STATE AI GLOBAL
// =====================================================
let aiConversations = [];
let activeAiConversationId = null;
let aiMessages = [];
let aiPendingAttachments = [];
let isAiSending = false;
let activePopoverConvId = null;
let activeShareConvId = null;
let activeRenameConvId = null;

// State Edit & Pilih Banyak Pesan
let aiEditingIdx = null;
let aiSelectMode = false;
let aiSelectedIndices = new Set();

// State Viewport Keyboard HP
let aiBaseViewportHeight = window.innerHeight;
let aiViewportInitialized = false;

const AI_MAX_ATTACHMENTS = 4;
const AI_MAX_PDF_BYTES = 4.5 * 1024 * 1024;
const AI_MAX_TEXT_CHARS = 24000;

// =====================================================
// 2. PENGUNCIAN VIEWPORT KEYBOARD HP
// =====================================================
function isMobileScreen() {
  return window.innerWidth < 768;
}

function syncAiViewport() {
  const isAiTab = typeof currentSection !== 'undefined' && currentSection === 'ai';
  const mobile = isMobileScreen();
  const root = document.documentElement;
  const body = document.body;

  if (!mobile || !isAiTab) {
    root.classList.remove('ai-locked');
    body.classList.remove('kb-open');
    root.style.setProperty('--app-vh', '100dvh');
    return;
  }

  root.classList.add('ai-locked');

  const vv = window.visualViewport;
  const currentH = vv ? vv.height : window.innerHeight;

  if (!aiBaseViewportHeight || currentH > aiBaseViewportHeight) {
    aiBaseViewportHeight = currentH;
  }

  const heightDrop = aiBaseViewportHeight - currentH;
  const aiInput = document.getElementById('ai-input');
  const aiEditInput = document.getElementById('ai-edit-textarea');
  const inputFocused = document.activeElement === aiInput || document.activeElement === aiEditInput;
  const kbOpen = heightDrop > 105 || (inputFocused && heightDrop > 55);

  root.style.setProperty('--app-vh', `${Math.round(currentH)}px`);
  body.classList.toggle('kb-open', kbOpen);

  if (window.scrollY !== 0 || (vv && vv.offsetTop > 0)) {
    window.scrollTo(0, 0);
  }

  if (kbOpen && aiEditingIdx === null) {
    requestAnimationFrame(() => scrollAiMessagesToBottom(false));
  }
}

function initAiViewportGuard() {
  if (aiViewportInitialized) return;
  aiViewportInitialized = true;

  const onViewportChange = () => {
    syncAiViewport();
    if (typeof currentSection !== 'undefined' && currentSection === 'ai' && isMobileScreen()) {
      requestAnimationFrame(() => {
        if (window.scrollY !== 0) window.scrollTo(0, 0);
      });
    }
  };

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onViewportChange);
    window.visualViewport.addEventListener('scroll', onViewportChange);
  }

  window.addEventListener('resize', () => {
    if (!document.body.classList.contains('kb-open')) {
      aiBaseViewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    }
    syncAiViewport();
  });

  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      aiBaseViewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      syncAiViewport();
    }, 260);
  });

  const aiInput = document.getElementById('ai-input');
  if (aiInput) {
    aiInput.addEventListener('focus', () => {
      setTimeout(syncAiViewport, 60);
      setTimeout(syncAiViewport, 260);
    });
    aiInput.addEventListener('blur', () => {
      setTimeout(() => {
        syncAiViewport();
        if (window.scrollY !== 0) window.scrollTo(0, 0);
      }, 120);
    });
  }
}

function scrollAiMessagesToBottom(smooth = true) {
  const box = document.getElementById('ai-messages');
  if (!box) return;
  try {
    box.scrollTo({
      top: box.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto'
    });
  } catch (_) {
    box.scrollTop = box.scrollHeight;
  }
}

// =====================================================
// 3. RESET STATE SAAT LOGOUT
// =====================================================
function resetAiStateOnLogout() {
  aiConversations = [];
  activeAiConversationId = null;
  aiMessages = [];
  aiPendingAttachments = [];
  isAiSending = false;
  activePopoverConvId = null;
  activeShareConvId = null;
  activeRenameConvId = null;
  aiEditingIdx = null;
  aiSelectMode = false;
  aiSelectedIndices.clear();
  closeChatActionPopover();
  closeShareModal();
  closeRenameModal();
  renderAiAttachmentPreview();
  renderAiHistoryList();
  renderAiMessages();
}

// =====================================================
// 4. RIWAYAT PERCAKAPAN (SUPABASE)
// =====================================================
async function loadAiConversations(showFeedback = false) {
  if (!currentUser) return;
  const { data, error } = await sb
    .from('ai_conversations')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('[Dossiq AI] loadAiConversations error:', error);
    if (showFeedback) {
      showToast(
        (currentLang === 'en' ? 'Failed to sync chats: ' : 'Gagal menyinkronkan riwayat: ') + error.message,
        true
      );
    }
    return;
  }

  aiConversations = data || [];
  renderAiHistoryList();
  updateAiActiveBar();

  if (showFeedback) {
    showToast(currentLang === 'en' ? 'Chats synced' : 'Riwayat chat disinkronkan');
  }
}

function ensureAiSelectControlsDom() {
  const activeBar = document.getElementById('ai-active-bar');
  if (!activeBar) return;

  // Pastikan tombol "Pilih" ada di bar atas obrolan
  const btnWrap = activeBar.querySelector('div.flex.items-center');
  if (btnWrap && !document.getElementById('ai-select-toggle-btn')) {
    const selBtn = document.createElement('button');
    selBtn.id = 'ai-select-toggle-btn';
    selBtn.type = 'button';
    selBtn.setAttribute('onclick', 'toggleAiSelectMode()');
    selBtn.className = 'px-2.5 py-1 rounded-full text-[12px] font-medium text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-1 transition';
    selBtn.innerHTML = `<i class="ph ph-check-square text-[14px]"></i> <span id="ai-select-toggle-label"></span>`;
    btnWrap.insertBefore(selBtn, btnWrap.firstChild);
  }

  // Pastikan bar aksi hapus massal ada tepat di bawah #ai-active-bar
  const secAi = document.getElementById('sec-ai');
  if (secAi && !document.getElementById('ai-select-bar')) {
    const bar = document.createElement('div');
    bar.id = 'ai-select-bar';
    bar.className = 'hidden items-center justify-between gap-2 px-3 py-2 mb-1.5 rounded-[14px] bg-apple-blue/10 dark:bg-apple-darkBlue/15 border border-apple-blue/20 shrink-0';
    activeBar.insertAdjacentElement('afterend', bar);
  }
}

function updateAiActiveBar() {
  ensureAiSelectControlsDom();
  const bar = document.getElementById('ai-active-bar');
  const titleEl = document.getElementById('ai-active-title');
  const selectBar = document.getElementById('ai-select-bar');
  const selectLbl = document.getElementById('ai-select-toggle-label');
  const selectBtn = document.getElementById('ai-select-toggle-btn');

  const hasChat = aiMessages.length > 0;

  if (bar && titleEl) {
    const showNormalBar = hasChat && !aiSelectMode;
    bar.classList.toggle('hidden', !showNormalBar);
    bar.classList.toggle('flex', showNormalBar);

    if (hasChat) {
      const conv = aiConversations.find(c => String(c.id) === String(activeAiConversationId));
      titleEl.textContent = conv?.title || makeChatTitle(aiMessages[0]?.content || '');
    }
  }

  if (selectLbl) {
    selectLbl.textContent = currentLang === 'en' ? 'Select' : 'Pilih';
  }
  if (selectBtn) {
    selectBtn.disabled = isAiSending;
  }

  if (selectBar) {
    const showSelectBar = hasChat && aiSelectMode;
    selectBar.classList.toggle('hidden', !showSelectBar);
    selectBar.classList.toggle('flex', showSelectBar);

    if (showSelectBar) {
      const count = aiSelectedIndices.size;
      const allSelected = count > 0 && count === aiMessages.length;
      const countText = currentLang === 'en' ? `${count} selected` : `${count} dipilih`;
      const allLabel = allSelected
        ? (currentLang === 'en' ? 'Clear' : 'Batal pilih')
        : (currentLang === 'en' ? 'Select all' : 'Pilih semua');
      const delLabel = currentLang === 'en' ? `Delete (${count})` : `Hapus (${count})`;

      selectBar.innerHTML = `
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-[12.5px] font-semibold text-apple-blue dark:text-apple-darkBlue truncate">${escapeHtml(countText)}</span>
          <button type="button" onclick="toggleSelectAllAiMessages()"
            class="px-2.5 py-1 rounded-full bg-white/80 dark:bg-white/10 text-[11.5px] font-semibold text-apple-ink dark:text-apple-darkInk hover:bg-white dark:hover:bg-white/20 transition shrink-0">
            ${escapeHtml(allLabel)}
          </button>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="toggleAiSelectMode(false)"
            class="px-2.5 py-1 rounded-full text-[12px] font-medium text-apple-sub dark:text-apple-darkSub hover:bg-black/[0.06] dark:hover:bg-white/[0.10] transition">
            ${t('cancel')}
          </button>
          <button type="button" onclick="deleteSelectedAiMessages()" ${count === 0 ? 'disabled' : ''}
            class="px-3 py-1 rounded-full bg-apple-red hover:bg-[#E02D24] disabled:opacity-40 text-white text-[12px] font-semibold flex items-center gap-1 transition">
            <i class="ph-bold ph-trash text-[13px]"></i>
            <span>${escapeHtml(delLabel)}</span>
          </button>
        </div>
      `;
    }
  }
}

function renderAiHistoryList() {
  const list = document.getElementById('ai-history-list');
  if (!list) return;

  if (!aiConversations || aiConversations.length === 0) {
    list.innerHTML = `<div class="px-3 py-6 text-center text-[12.5px] text-apple-muted dark:text-apple-darkMuted">${t('no_chats')}</div>`;
    return;
  }

  list.innerHTML = aiConversations.map(conv => {
    const active = String(conv.id) === String(activeAiConversationId);
    const shared = Boolean(conv.share_id);
    const rowCls = active
      ? 'bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue'
      : 'text-apple-ink dark:text-apple-darkInk hover:bg-apple-bg dark:hover:bg-apple-darkSurface';

    return `
      <div class="group flex items-center gap-1 rounded-[12px] px-2.5 py-2 transition ${rowCls}">
        <button type="button" onclick="openAiConversation('${escapeHtml(conv.id)}')" class="flex-1 min-w-0 text-left">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-[13px] ${active ? 'font-semibold' : 'font-medium'} truncate">${escapeHtml(conv.title || t('new_chat'))}</span>
            ${shared ? `<i class="ph-fill ph-link-simple text-[11px] opacity-75 shrink-0" title="${t('shared_subtitle')}"></i>` : ''}
          </div>
          <div class="text-[10.5px] text-apple-muted dark:text-apple-darkMuted mt-0.5">${escapeHtml(formatRelativeChatTime(conv.updated_at || conv.created_at))}</div>
        </button>
        <button type="button" onclick="openChatActionPopover('${escapeHtml(conv.id)}', event)" aria-label="Opsi"
          class="w-7 h-7 rounded-full hover:bg-black/[0.08] dark:hover:bg-white/[0.12] text-apple-sub dark:text-apple-darkSub flex items-center justify-center shrink-0 transition">
          <i class="ph-bold ph-dots-three-vertical text-[14px]"></i>
        </button>
      </div>
    `;
  }).join('');
}

async function openAiConversation(convId) {
  closeChatActionPopover();
  closeSideDrawer();
  aiEditingIdx = null;
  aiSelectMode = false;
  aiSelectedIndices.clear();
  activeAiConversationId = convId;
  navigate('ai');

  const box = document.getElementById('ai-messages');
  if (box) {
    box.innerHTML = `
      <div class="h-full flex items-center justify-center text-[13px] text-apple-muted dark:text-apple-darkMuted gap-2">
        <i class="ph ph-spinner-gap animate-spin text-lg text-apple-blue dark:text-apple-darkBlue"></i>
        <span>${currentLang === 'en' ? 'Loading chat...' : 'Memuat percakapan...'}</span>
      </div>
    `;
  }

  const { data, error } = await sb
    .from('ai_messages')
    .select('*')
    .eq('conversation_id', convId)
    .order('created_at', { ascending: true });

  if (error) {
    showToast((currentLang === 'en' ? 'Failed to open chat: ' : 'Gagal membuka percakapan: ') + error.message, true);
    aiMessages = [];
  } else {
    aiMessages = (data || []).map(row => ({
      id: row.id,
      role: row.role === 'user' ? 'user' : 'assistant',
      content: row.content || '',
      sources: Array.isArray(row.sources) ? row.sources : [],
      attachments: Array.isArray(row.attachments) ? row.attachments : [],
      created_at: row.created_at
    }));
  }

  renderAiHistoryList();
  renderAiMessages();
  scrollAiMessagesToBottom(false);
}

function startNewAiChat(fromDrawer = false) {
  if (fromDrawer) closeSideDrawer();
  closeChatActionPopover();
  aiEditingIdx = null;
  aiSelectMode = false;
  aiSelectedIndices.clear();
  activeAiConversationId = null;
  aiMessages = [];
  aiPendingAttachments = [];
  renderAiAttachmentPreview();
  renderAiHistoryList();
  if (currentSection !== 'ai') {
    navigate('ai');
  } else {
    renderAiMessages();
  }
  const input = document.getElementById('ai-input');
  if (input && !isMobileScreen()) input.focus();
}

// =====================================================
// 5. POPOVER AKSI, SHARE LINK, RENAME, & DELETE CHAT
// =====================================================
function openChatActionPopover(convId, event) {
  if (event) event.stopPropagation();
  const pop = document.getElementById('chat-action-popover');
  if (!pop) return;

  if (!pop.classList.contains('hidden') && String(activePopoverConvId) === String(convId)) {
    closeChatActionPopover();
    return;
  }

  activePopoverConvId = convId;
  pop.classList.remove('hidden');

  const btnRect = event?.currentTarget?.getBoundingClientRect();
  const popW = 192;
  const popH = 148;
  let left = btnRect ? btnRect.right - popW : 24;
  let top = btnRect ? btnRect.bottom + 6 : 80;

  if (left < 12) left = 12;
  if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
  if (top + popH > window.innerHeight - 16) top = Math.max(16, (btnRect ? btnRect.top : window.innerHeight) - popH - 6);

  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function closeChatActionPopover() {
  const pop = document.getElementById('chat-action-popover');
  if (pop) pop.classList.add('hidden');
  activePopoverConvId = null;
}

async function handleChatAction(action) {
  const convId = activePopoverConvId;
  closeChatActionPopover();
  if (!convId) return;

  if (action === 'share') {
    await openShareModalForConversation(convId);
  } else if (action === 'rename') {
    openRenameModalForConversation(convId);
  } else if (action === 'delete') {
    await deleteAiConversation(convId);
  }
}

async function shareActiveAiConversation() {
  if (!activeAiConversationId) {
    showToast(currentLang === 'en' ? 'Send a message first to share.' : 'Kirim pesan dulu untuk dibagikan.', true);
    return;
  }
  await openShareModalForConversation(activeAiConversationId);
}

async function openShareModalForConversation(convId) {
  const conv = aiConversations.find(c => String(c.id) === String(convId));
  if (!conv) return;

  let shareId = conv.share_id;
  if (!shareId) {
    shareId = generateShareId();
    const { error } = await sb
      .from('ai_conversations')
      .update({ share_id: shareId })
      .eq('id', convId);

    if (error) {
      showToast((currentLang === 'en' ? 'Failed to create share link: ' : 'Gagal membuat tautan: ') + error.message, true);
      return;
    }
    conv.share_id = shareId;
    renderAiHistoryList();
  }

  activeShareConvId = convId;
  const shareUrl = `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(shareId)}`;
  const inp = document.getElementById('share-link-input');
  if (inp) inp.value = shareUrl;
  document.getElementById('share-overlay')?.classList.remove('hidden');
}

function closeShareModal() {
  document.getElementById('share-overlay')?.classList.add('hidden');
  activeShareConvId = null;
}

async function copyShareLink() {
  const inp = document.getElementById('share-link-input');
  if (!inp || !inp.value) return;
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
    .update({ share_id: null })
    .eq('id', activeShareConvId);

  if (error) {
    showToast(error.message || 'Gagal menghentikan berbagi', true);
    return;
  }

  const conv = aiConversations.find(c => String(c.id) === String(activeShareConvId));
  if (conv) conv.share_id = null;
  renderAiHistoryList();
  closeShareModal();
  showToast(currentLang === 'en' ? 'Sharing disabled' : 'Tautan berbagi dinonaktifkan');
}

function openRenameModalForConversation(convId) {
  const conv = aiConversations.find(c => String(c.id) === String(convId));
  if (!conv) return;
  activeRenameConvId = convId;
  const inp = document.getElementById('rename-chat-input');
  if (inp) {
    inp.value = conv.title || '';
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
  }
  document.getElementById('rename-overlay')?.classList.remove('hidden');
}

function closeRenameModal() {
  document.getElementById('rename-overlay')?.classList.add('hidden');
  activeRenameConvId = null;
}

async function confirmRenameChat() {
  if (!activeRenameConvId) return;
  const inp = document.getElementById('rename-chat-input');
  const nextTitle = (inp?.value || '').trim();
  if (!nextTitle) return;

  const { error } = await sb
    .from('ai_conversations')
    .update({ title: nextTitle, updated_at: new Date().toISOString() })
    .eq('id', activeRenameConvId);

  if (error) {
    showToast(error.message || 'Gagal mengganti nama', true);
    return;
  }

  const conv = aiConversations.find(c => String(c.id) === String(activeRenameConvId));
  if (conv) conv.title = nextTitle;
  closeRenameModal();
  renderAiHistoryList();
  updateAiActiveBar();
  showToast(currentLang === 'en' ? 'Chat renamed' : 'Nama obrolan diperbarui');
}

async function deleteAiConversation(convId) {
  const conv = aiConversations.find(c => String(c.id) === String(convId));
  const label = conv?.title || t('new_chat');
  const msg = currentLang === 'en'
    ? `Delete conversation "${label}"?`
    : `Hapus obrolan "${label}"?`;
  const ok = await showConfirmDialog(msg, t('confirm_delete_title'), 'OK');
  if (!ok) return;

  await sb.from('ai_messages').delete().eq('conversation_id', convId);
  const { error } = await sb.from('ai_conversations').delete().eq('id', convId);
  if (error) {
    showToast(error.message || 'Gagal menghapus obrolan', true);
    return;
  }

  aiConversations = aiConversations.filter(c => String(c.id) !== String(convId));
  if (String(activeAiConversationId) === String(convId)) {
    activeAiConversationId = null;
    aiMessages = [];
    aiEditingIdx = null;
    aiSelectMode = false;
    aiSelectedIndices.clear();
  }
  renderAiHistoryList();
  renderAiMessages();
  showToast(currentLang === 'en' ? 'Conversation deleted' : 'Obrolan dihapus');
}

// =====================================================
// 6. HALAMAN PERCAKAPAN DIBAGIKAN (?share=...)
// =====================================================
async function openSharedChatView(shareCode) {
  document.getElementById('auth-view')?.classList.add('hidden');
  document.getElementById('app-view')?.classList.add('hidden');
  const sharedView = document.getElementById('shared-view');
  const titleEl = document.getElementById('shared-chat-title');
  const msgEl = document.getElementById('shared-chat-messages');
  if (!sharedView || !msgEl) return;

  sharedView.classList.remove('hidden');
  msgEl.innerHTML = `
    <div class="py-16 text-center text-[13.5px] text-apple-muted dark:text-apple-darkMuted flex items-center justify-center gap-2">
      <i class="ph ph-spinner-gap animate-spin text-lg text-apple-blue dark:text-apple-darkBlue"></i>
      <span>${currentLang === 'en' ? 'Loading shared conversation...' : 'Memuat percakapan...'}</span>
    </div>
  `;

  const { data: conv, error } = await sb
    .from('ai_conversations')
    .select('id, title, created_at')
    .eq('share_id', shareCode)
    .maybeSingle();

  if (error || !conv) {
    if (titleEl) titleEl.textContent = 'Dossiq';
    msgEl.innerHTML = `
      <div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">
        ${currentLang === 'en' ? 'This shared link is invalid or has been revoked.' : 'Tautan percakapan tidak ditemukan atau sudah dinonaktifkan.'}
      </div>
    `;
    return;
  }

  if (titleEl) titleEl.textContent = conv.title || 'Dossiq';

  const { data: msgs } = await sb
    .from('ai_messages')
    .select('*')
    .eq('conversation_id', conv.id)
    .order('created_at', { ascending: true });

  const list = msgs || [];
  if (list.length === 0) {
    msgEl.innerHTML = `<div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted">${t('no_chats')}</div>`;
    return;
  }

  msgEl.innerHTML = list.map((m, idx) => buildAiMessageHtml(m, idx, true)).join('');
}

async function exitSharedView() {
  try {
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch (_) {}

  document.getElementById('shared-view')?.classList.add('hidden');
  if (currentUser) {
    await enterApp();
  } else {
    document.getElementById('auth-view')?.classList.remove('hidden');
  }
}

// =====================================================
// 7. LAMPIRAN FILE (GAMBAR, PDF, DOCX, XLSX, TEKS)
// =====================================================
function triggerAiFilePicker() {
  if (isAiSending) return;
  const input = document.getElementById('ai-file-input');
  if (input) input.click();
}

async function handleAiFileSelect(e) {
  const files = Array.from(e?.target?.files || []);
  if (e?.target) e.target.value = '';
  if (files.length === 0) return;
  await addAiAttachmentFiles(files);
}

async function handleAiPaste(e) {
  const items = Array.from(e?.clipboardData?.items || []);
  const imageFiles = items
    .filter(it => it.kind === 'file' && it.type.startsWith('image/'))
    .map(it => it.getAsFile())
    .filter(Boolean);
  if (imageFiles.length > 0) {
    e.preventDefault();
    await addAiAttachmentFiles(imageFiles);
  }
}

async function addAiAttachmentFiles(files) {
  for (const file of files) {
    if (aiPendingAttachments.length >= AI_MAX_ATTACHMENTS) {
      showToast(
        currentLang === 'en'
          ? `Maximum ${AI_MAX_ATTACHMENTS} files per message`
          : `Maksimal ${AI_MAX_ATTACHMENTS} file per pesan`,
        true
      );
      break;
    }

    try {
      const parsed = await processSingleAiFile(file);
      if (parsed) aiPendingAttachments.push(parsed);
    } catch (err) {
      showToast(err.message || `Gagal membaca ${file.name}`, true);
    }
  }
  renderAiAttachmentPreview();
}

async function processSingleAiFile(file) {
  const name = file.name || 'file';
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = (file.type || '').toLowerCase();

  if (mime.startsWith('image/')) {
    const { dataUrl, base64, outMime } = await compressImageForAi(file);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      size: file.size,
      kind: 'image',
      mimeType: outMime,
      data: base64,
      previewUrl: dataUrl
    };
  }

  if (mime === 'application/pdf' || ext === 'pdf') {
    if (file.size > AI_MAX_PDF_BYTES) {
      throw new Error(currentLang === 'en' ? 'PDF must be under 4.5 MB' : 'Ukuran PDF maksimal 4,5 MB');
    }
    const base64 = await readFileAsBase64(file);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      size: file.size,
      kind: 'pdf',
      mimeType: 'application/pdf',
      data: base64
    };
  }

  if (ext === 'docx') {
    if (typeof window.mammoth === 'undefined') {
      throw new Error('Pembaca DOCX belum siap. Muat ulang halaman.');
    }
    const buf = await file.arrayBuffer();
    const res = await window.mammoth.extractRawText({ arrayBuffer: buf });
    const text = (res?.value || '').trim().slice(0, AI_MAX_TEXT_CHARS);
    if (!text) throw new Error(`File ${name} kosong atau tidak bisa dibaca.`);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      size: file.size,
      kind: 'text',
      mimeType: 'text/plain',
      text
    };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    if (typeof window.XLSX === 'undefined') {
      throw new Error('Pembaca Excel belum siap. Muat ulang halaman.');
    }
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: 'array' });
    const parts = wb.SheetNames.slice(0, 6).map(sheetName => {
      const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
      return `=== Sheet: ${sheetName} ===\n${csv}`;
    });
    const text = parts.join('\n\n').trim().slice(0, AI_MAX_TEXT_CHARS);
    if (!text) throw new Error(`File ${name} kosong.`);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      size: file.size,
      kind: 'text',
      mimeType: 'text/plain',
      text
    };
  }

  if (mime.startsWith('text/') || ['txt', 'csv', 'md', 'json', 'sql', 'js', 'html', 'css'].includes(ext)) {
    const raw = await file.text();
    const text = raw.trim().slice(0, AI_MAX_TEXT_CHARS);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      size: file.size,
      kind: 'text',
      mimeType: 'text/plain',
      text
    };
  }

  throw new Error(
    currentLang === 'en'
      ? `Unsupported file format: ${name}`
      : `Format file tidak didukung: ${name}`
  );
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function compressImageForAi(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gambar tidak valid'));
      img.onload = () => {
        const maxDim = 1400;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const outMime = 'image/jpeg';
        const dataUrl = canvas.toDataURL(outMime, 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64, outMime });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function removeAiAttachment(id) {
  aiPendingAttachments = aiPendingAttachments.filter(a => a.id !== id);
  renderAiAttachmentPreview();
}

function renderAiAttachmentPreview() {
  const wrap = document.getElementById('ai-attachment-preview');
  if (!wrap) return;

  if (aiPendingAttachments.length === 0) {
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    return;
  }

  wrap.classList.remove('hidden');
  wrap.innerHTML = aiPendingAttachments.map(att => {
    const thumb = att.kind === 'image' && att.previewUrl
      ? `<img src="${att.previewUrl}" alt="${escapeHtml(att.name)}" class="w-9 h-9 rounded-[9px] object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.12]" />`
      : `<div class="w-9 h-9 rounded-[9px] bg-apple-blue/12 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0">
           <i class="ph-fill ${att.kind === 'pdf' ? 'ph-file-pdf' : 'ph-file-text'} text-[18px]"></i>
         </div>`;

    return `
      <div class="flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-[13px] bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] shrink-0 max-w-[210px] shadow-sm">
        ${thumb}
        <div class="min-w-0 flex-1">
          <div class="text-[12px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(att.name)}</div>
          <div class="text-[10.5px] text-apple-muted dark:text-apple-darkMuted">${formatFileSize(att.size)}</div>
        </div>
        <button type="button" onclick="removeAiAttachment('${escapeHtml(att.id)}')" aria-label="Hapus lampiran"
          class="w-5 h-5 rounded-full bg-black/[0.07] dark:bg-white/[0.12] hover:bg-apple-red hover:text-white text-apple-sub dark:text-apple-darkSub flex items-center justify-center shrink-0 transition">
          <i class="ph-bold ph-x text-[10px]"></i>
        </button>
      </div>
    `;
  }).join('');
}

// =====================================================
// 8. RENDER PESAN AI, EDIT INLINE, & MODE PILIH BANYAK
// =====================================================
function renderAiMessages() {
  const box = document.getElementById('ai-messages');
  if (!box) return;

  updateAiActiveBar();

  if (aiMessages.length === 0 && !isAiSending) {
    box.innerHTML = `
      <div class="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 select-none">
        <div class="no-save-wrap w-14 h-14 mb-4 flex items-center justify-center">
          <img src="icon-ai.png" alt="Dossiq" draggable="false"
            onerror="this.onerror=null; this.src='icon.png';"
            oncontextmenu="return false;"
            class="no-save-img w-14 h-14 object-contain" />
        </div>
        <h2 class="text-[28px] sm:text-[32px] font-semibold tracking-tight text-apple-ink dark:text-apple-darkInk leading-tight">
          ${t('ai_greeting')}, ${escapeHtml(getFirstName())}
        </h2>
      </div>
    `;
    return;
  }

  let html = aiMessages.map((msg, idx) => buildAiMessageHtml(msg, idx, false)).join('');

  if (isAiSending) {
    html += `
      <div class="flex items-start gap-3">
        <div class="no-save-wrap w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5">
          <img src="icon-ai.png" alt="Dossiq" draggable="false"
            onerror="this.onerror=null; this.src='icon.png';"
            oncontextmenu="return false;"
            class="no-save-img w-6 h-6 object-contain" />
        </div>
        <div class="flex items-center gap-1.5 py-2.5 px-1">
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted dark:bg-apple-darkMuted"></span>
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted dark:bg-apple-darkMuted"></span>
          <span class="typing-dot w-2 h-2 rounded-full bg-apple-muted dark:bg-apple-darkMuted"></span>
        </div>
      </div>
    `;
  }

  box.innerHTML = html;

  if (aiEditingIdx !== null) {
    const editEl = document.getElementById('ai-edit-textarea');
    if (editEl) {
      autoResizeTextarea(editEl);
      editEl.focus();
      const end = editEl.value.length;
      try { editEl.setSelectionRange(end, end); } catch (_) {}
    }
  } else if (!aiSelectMode) {
    requestAnimationFrame(() => scrollAiMessagesToBottom(false));
  }
}

function buildAiMessageHtml(msg, idx, readOnly = false) {
  const selectable = !readOnly && aiSelectMode;
  const isSelected = selectable && aiSelectedIndices.has(idx);

  const selectWrapCls = selectable
    ? `rounded-[18px] p-2 -mx-2 cursor-pointer transition border ${
        isSelected
          ? 'bg-apple-blue/10 dark:bg-apple-darkBlue/15 border-apple-blue/35'
          : 'border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
      }`
    : '';

  const checkDot = selectable
    ? `<div class="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-1.5 transition ${
        isSelected
          ? 'bg-apple-blue dark:bg-apple-darkBlue text-white'
          : 'border-2 border-black/25 dark:border-white/30 bg-transparent'
      }">
        ${isSelected ? '<i class="ph-bold ph-check text-[11px]"></i>' : ''}
      </div>`
    : '';

  // Pesan Pengguna
  if (msg.role === 'user') {
    if (!readOnly && aiEditingIdx === idx) {
      const saveSendLbl = currentLang === 'en' ? 'Save & Send' : 'Simpan & Kirim';
      return `
        <div class="flex flex-col items-end w-full">
          <div class="w-full sm:max-w-[85%] rounded-[20px] p-3 bg-white dark:bg-apple-darkCard border border-apple-blue/50 shadow-md space-y-2.5">
            <textarea id="ai-edit-textarea" rows="2"
              oninput="autoResizeTextarea(this)"
              onkeydown="handleAiEditKeydown(event, ${idx})"
              class="w-full bg-transparent border-0 outline-none focus:ring-0 text-[15px] text-apple-ink dark:text-apple-darkInk resize-none max-h-44 leading-relaxed">${escapeHtml(msg.content || '')}</textarea>
            <div class="flex items-center justify-end gap-2 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
              <button type="button" onclick="cancelEditAiMessage()"
                class="px-3 py-1.5 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk text-[12.5px] font-medium hover:opacity-85 transition">
                ${t('cancel')}
              </button>
              <button type="button" onclick="saveEditedAiMessage(${idx})"
                class="px-3.5 py-1.5 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[12.5px] font-semibold flex items-center gap-1.5 transition">
                <i class="ph-bold ph-paper-plane-right text-[13px]"></i>
                <span>${escapeHtml(saveSendLbl)}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const attList = Array.isArray(msg.attachments) ? msg.attachments : [];
    const attHtml = attList.length > 0
      ? `<div class="flex flex-wrap justify-end gap-1.5 mb-2">
          ${attList.map(a => `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.06] dark:bg-white/[0.12] text-[11.5px] font-medium text-apple-ink dark:text-apple-darkInk max-w-[200px]">
              <i class="ph ${a.kind === 'image' ? 'ph-image' : (a.kind === 'pdf' ? 'ph-file-pdf' : 'ph-file-text')} text-[13px] shrink-0"></i>
              <span class="truncate">${escapeHtml(a.name || 'File')}</span>
            </span>
          `).join('')}
        </div>`
      : '';

    const editLbl = currentLang === 'en' ? 'Edit' : 'Edit';
    const userActions = (!readOnly && !selectable && !isAiSending)
      ? `<div class="flex items-center justify-end gap-1 mt-1.5">
          <button type="button" onclick="startEditAiMessage(${idx})" title="${editLbl}"
            class="px-2 py-1 rounded-lg text-[11.5px] text-apple-muted dark:text-apple-darkMuted hover:text-apple-blue dark:hover:text-apple-darkBlue hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-1 transition">
            <i class="ph ph-pencil-simple text-[13.5px]"></i> <span>${editLbl}</span>
          </button>
          <button type="button" onclick="copyAiMessage(${idx})" title="${t('copy')}"
            class="px-2 py-1 rounded-lg text-[11.5px] text-apple-muted dark:text-apple-darkMuted hover:text-apple-ink dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-1 transition">
            <i class="ph ph-copy text-[13.5px]"></i>
          </button>
          <button type="button" onclick="deleteSingleAiMessage(${idx})" title="${t('delete')}"
            class="px-2 py-1 rounded-lg text-[11.5px] text-apple-muted dark:text-apple-darkMuted hover:text-apple-red hover:bg-apple-red/10 flex items-center gap-1 transition">
            <i class="ph ph-trash text-[13.5px]"></i>
          </button>
        </div>`
      : '';

    return `
      <div ${selectable ? `onclick="toggleAiMessageSelection(${idx})"` : ''} class="flex items-start gap-2.5 ${selectWrapCls}">
        ${checkDot}
        <div class="flex-1 flex flex-col items-end min-w-0">
          ${attHtml}
          <div class="max-w-[85%] sm:max-w-[78%] rounded-[20px] rounded-br-[6px] px-4 py-2.5 bg-[#E9EEF6] dark:bg-[#2A2C32] text-apple-ink dark:text-apple-darkInk text-[15px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${escapeHtml(msg.content || '')}</div>
          ${userActions}
        </div>
      </div>
    `;
  }

  // Pesan dari Dossiq AI
  const sources = Array.isArray(msg.sources) ? msg.sources : [];
  const sourcesHtml = sources.length > 0
    ? `<div class="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08]">
        ${sources.map(src => {
          const label = src.judul || src.title || 'Materi';
          const matId = src.materi_id || src.id;
          if (!readOnly && !selectable && matId && typeof openReaderByMateriId === 'function') {
            return `<button type="button" onclick="openReaderByMateriId(${Number(matId)})"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 hover:bg-apple-blue/20 text-apple-blue dark:text-apple-darkBlue text-[11.5px] font-medium transition max-w-[240px]">
              <i class="ph ph-book-open text-[13px] shrink-0"></i>
              <span class="truncate">${escapeHtml(label)}</span>
            </button>`;
          }
          return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.09] text-apple-sub dark:text-apple-darkSub text-[11.5px] font-medium max-w-[240px]">
            <i class="ph ph-book-open text-[13px] shrink-0"></i>
            <span class="truncate">${escapeHtml(label)}</span>
          </span>`;
        }).join('')}
      </div>`
    : '';

  const aiActions = (!readOnly && !selectable && !isAiSending)
    ? `<div class="flex items-center gap-1 mt-2">
        <button type="button" onclick="copyAiMessage(${idx})" title="${t('copy')}"
          class="px-2 py-1 rounded-lg text-[11.5px] text-apple-muted dark:text-apple-darkMuted hover:text-apple-ink dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-1 transition">
          <i class="ph ph-copy text-[14px]"></i> <span>${t('copy')}</span>
        </button>
        <button type="button" onclick="deleteSingleAiMessage(${idx})" title="${t('delete')}"
          class="px-2 py-1 rounded-lg text-[11.5px] text-apple-muted dark:text-apple-darkMuted hover:text-apple-red hover:bg-apple-red/10 flex items-center gap-1 transition">
          <i class="ph ph-trash text-[14px]"></i> <span>${t('delete')}</span>
        </button>
      </div>`
    : '';

  return `
    <div ${selectable ? `onclick="toggleAiMessageSelection(${idx})"` : ''} class="flex items-start gap-2.5 min-w-0 ${selectWrapCls}">
      ${checkDot}
      <div class="no-save-wrap w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5">
        <img src="icon-ai.png" alt="Dossiq" draggable="false"
          onerror="this.onerror=null; this.src='icon.png';"
          oncontextmenu="return false;"
          class="no-save-img w-6 h-6 object-contain" />
      </div>
      <div class="flex-1 min-w-0">
        <div class="ai-markdown text-[15px] text-apple-ink dark:text-apple-darkInk">${renderSafeMarkdown(msg.content || '')}</div>
        ${sourcesHtml}
        ${aiActions}
      </div>
    </div>
  `;
}

async function copyAiMessage(idx) {
  const msg = aiMessages[idx];
  if (!msg || !msg.content) return;
  try {
    await navigator.clipboard.writeText(msg.content);
    showToast(currentLang === 'en' ? 'Copied!' : 'Pesan disalin!');
  } catch (_) {
    showToast(currentLang === 'en' ? 'Copy failed' : 'Gagal menyalin', true);
  }
}

// =====================================================
// 8B. EDIT PESAN PENGGUNA & REGENERATE JAWABAN AI
// =====================================================
function startEditAiMessage(idx) {
  if (isAiSending) return;
  const msg = aiMessages[idx];
  if (!msg || msg.role !== 'user') return;
  aiSelectMode = false;
  aiSelectedIndices.clear();
  aiEditingIdx = idx;
  renderAiMessages();
}

function cancelEditAiMessage() {
  aiEditingIdx = null;
  renderAiMessages();
}

function handleAiEditKeydown(e, idx) {
  if (e.key === 'Escape') {
    e.preventDefault();
    cancelEditAiMessage();
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey && !isMobileScreen()) {
    e.preventDefault();
    saveEditedAiMessage(idx);
  }
}

async function saveEditedAiMessage(idx) {
  if (isAiSending) return;
  const editEl = document.getElementById('ai-edit-textarea');
  const newText = (editEl?.value || '').trim();
  const targetMsg = aiMessages[idx];

  if (!targetMsg || targetMsg.role !== 'user') {
    aiEditingIdx = null;
    renderAiMessages();
    return;
  }
  if (!newText) {
    showToast(currentLang === 'en' ? 'Message cannot be empty' : 'Pesan tidak boleh kosong', true);
    return;
  }

  const removedAfter = aiMessages.slice(idx + 1);
  const removedIds = removedAfter.map(m => m.id).filter(Boolean);

  targetMsg.content = newText;
  aiMessages = aiMessages.slice(0, idx + 1);
  aiEditingIdx = null;

  const sendBtn = document.getElementById('ai-send-btn');
  const attachBtn = document.getElementById('ai-attach-btn');
  isAiSending = true;
  if (sendBtn) sendBtn.disabled = true;
  if (attachBtn) attachBtn.disabled = true;
  renderAiMessages();
  scrollAiMessagesToBottom(true);

  try {
    // Sinkronkan perubahan ke database
    if (activeAiConversationId) {
      if (targetMsg.id) {
        const { error: updErr } = await sb
          .from('ai_messages')
          .update({ content: newText })
          .eq('id', targetMsg.id);
        if (updErr) {
          showToast((currentLang === 'en' ? 'Failed to update message: ' : 'Gagal memperbarui pesan: ') + updErr.message, true);
        }
      } else {
        const savedUser = await persistAiMessageRow(activeAiConversationId, 'user', newText, [], targetMsg.attachments || []);
        if (savedUser?.id) {
          targetMsg.id = savedUser.id;
          targetMsg.created_at = savedUser.created_at || targetMsg.created_at;
        }
      }

      if (removedIds.length > 0) {
        const { error: delErr } = await sb.from('ai_messages').delete().in('id', removedIds);
        if (delErr) {
          console.error('[Dossiq AI] delete trailing messages error:', delErr);
        }
      }

      // Jika pesan pertama diedit, ikut perbarui judul obrolan di riwayat
      if (idx === 0) {
        const nextTitle = makeChatTitle(newText);
        const { error: titleErr } = await sb
          .from('ai_conversations')
          .update({ title: nextTitle, updated_at: new Date().toISOString() })
          .eq('id', activeAiConversationId);
        if (!titleErr) {
          const conv = aiConversations.find(c => String(c.id) === String(activeAiConversationId));
          if (conv) conv.title = nextTitle;
          renderAiHistoryList();
        }
      }
    }

    // Minta jawaban ulang dari AI berdasarkan pertanyaan yang sudah direvisi
    const historyForApi = aiMessages
      .slice(0, idx)
      .slice(-10)
      .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));

    const data = await callDossiqAiEndpoint({
      question: newText,
      messages: historyForApi,
      attachments: [],
      lang: currentLang,
      user: currentMahasiswa
        ? { nama: currentMahasiswa.nama, nim: currentMahasiswa.nim }
        : { nama: getFirstName() }
    });

    const answerText = String(data?.answer || data?.reply || data?.text || '').trim()
      || (currentLang === 'en' ? 'Sorry, I did not receive a response.' : 'Maaf, tidak ada jawaban dari AI.');
    const sources = Array.isArray(data?.sources) ? data.sources : [];

    const aiMsgObj = {
      id: null,
      role: 'assistant',
      content: answerText,
      sources,
      created_at: new Date().toISOString()
    };
    aiMessages.push(aiMsgObj);

    if (activeAiConversationId) {
      const savedAi = await persistAiMessageRow(activeAiConversationId, 'assistant', answerText, sources, []);
      if (savedAi?.id) {
        aiMsgObj.id = savedAi.id;
        aiMsgObj.created_at = savedAi.created_at || aiMsgObj.created_at;
      }
      await touchAiConversationTimestamp(activeAiConversationId);
    }
  } catch (err) {
    const errMsg = err?.message || 'Gagal menghubungi Dossiq AI.';
    aiMessages.push({
      id: null,
      role: 'assistant',
      content: `**Error:** ${errMsg}`,
      sources: [],
      created_at: new Date().toISOString()
    });
    showToast(errMsg, true);
  } finally {
    isAiSending = false;
    if (sendBtn) sendBtn.disabled = false;
    if (attachBtn) attachBtn.disabled = false;
    renderAiMessages();
    scrollAiMessagesToBottom(true);
  }
}

// =====================================================
// 8C. HAPUS PESAN SATUAN & PILIH BANYAK SEKALIGUS
// =====================================================
function toggleAiSelectMode(forceVal = null) {
  if (isAiSending) return;
  const next = forceVal === null ? !aiSelectMode : Boolean(forceVal);
  aiSelectMode = next;
  aiEditingIdx = null;
  aiSelectedIndices.clear();
  renderAiMessages();
}

function toggleAiMessageSelection(idx) {
  if (!aiSelectMode) return;
  if (aiSelectedIndices.has(idx)) {
    aiSelectedIndices.delete(idx);
  } else {
    aiSelectedIndices.add(idx);
  }
  renderAiMessages();
}

function toggleSelectAllAiMessages() {
  if (!aiSelectMode) return;
  if (aiSelectedIndices.size === aiMessages.length) {
    aiSelectedIndices.clear();
  } else {
    aiSelectedIndices = new Set(aiMessages.map((_, i) => i));
  }
  renderAiMessages();
}

async function cleanupEmptyConversationIfNeeded() {
  if (aiMessages.length > 0 || !activeAiConversationId) return;
  const emptyConvId = activeAiConversationId;
  await sb.from('ai_conversations').delete().eq('id', emptyConvId);
  aiConversations = aiConversations.filter(c => String(c.id) !== String(emptyConvId));
  activeAiConversationId = null;
  renderAiHistoryList();
}

async function deleteSingleAiMessage(idx) {
  if (isAiSending) return;
  const msg = aiMessages[idx];
  if (!msg) return;

  const confirmText = currentLang === 'en'
    ? 'Delete this message from the conversation?'
    : 'Hapus pesan ini dari percakapan?';
  const ok = await showConfirmDialog(confirmText, t('confirm_delete_title'), 'OK');
  if (!ok) return;

  if (msg.id) {
    const { error } = await sb.from('ai_messages').delete().eq('id', msg.id);
    if (error) {
      showToast((currentLang === 'en' ? 'Failed to delete message: ' : 'Gagal menghapus pesan: ') + error.message, true);
      return;
    }
  }

  aiMessages.splice(idx, 1);
  if (aiEditingIdx === idx) aiEditingIdx = null;
  await cleanupEmptyConversationIfNeeded();
  renderAiMessages();
  showToast(currentLang === 'en' ? 'Message deleted' : 'Pesan dihapus');
}

async function deleteSelectedAiMessages() {
  if (isAiSending || aiSelectedIndices.size === 0) return;
  const count = aiSelectedIndices.size;
  const confirmText = currentLang === 'en'
    ? `Delete ${count} selected message${count > 1 ? 's' : ''}?`
    : `Hapus ${count} pesan yang dipilih?`;
  const ok = await showConfirmDialog(confirmText, t('confirm_delete_title'), 'OK');
  if (!ok) return;

  const idsToDelete = [...aiSelectedIndices]
    .map(i => aiMessages[i]?.id)
    .filter(Boolean);

  if (idsToDelete.length > 0) {
    const { error } = await sb.from('ai_messages').delete().in('id', idsToDelete);
    if (error) {
      showToast((currentLang === 'en' ? 'Failed to delete messages: ' : 'Gagal menghapus pesan: ') + error.message, true);
      return;
    }
  }

  aiMessages = aiMessages.filter((_, i) => !aiSelectedIndices.has(i));
  aiSelectedIndices.clear();
  aiSelectMode = false;
  await cleanupEmptyConversationIfNeeded();
  renderAiMessages();
  showToast(currentLang === 'en' ? `${count} message(s) deleted` : `${count} pesan dihapus`);
}

// =====================================================
// 9. KIRIM PESAN KE EDGE FUNCTION `tanya-dossiq`
// =====================================================
function handleAiKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey && !isMobileScreen()) {
    e.preventDefault();
    const form = document.getElementById('ai-form');
    if (form) form.requestSubmit();
  }
}

async function callDossiqAiEndpoint(payload) {
  const { data: { session } } = await sb.auth.getSession();
  const headers = {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_KEY
  };
  if (session?.access_token) {
    headers['Authorization'] = `Bearer ${session.access_token}`;
  }

  const res = await fetch(AI_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
  }
  return data;
}

async function persistAiMessageRow(conversationId, role, content, sources = [], attachments = [], isError = false) {
  let userId = currentUser?.id || null;
  if (!userId) {
    const { data: { session } } = await sb.auth.getSession();
    userId = session?.user?.id || null;
  }
  if (!userId) return null;

  const cleanSources = Array.isArray(sources) ? sources : [];
  const cleanAttachments = Array.isArray(attachments)
    ? attachments.map(a => ({ name: a.name, kind: a.kind, size: a.size }))
    : [];

  // Sesuai constraint ai_messages_role_check di Supabase: hanya 'user' atau 'model'
  const dbRole = role === 'user' ? 'user' : 'model';

  const fullRow = {
    conversation_id: conversationId,
    user_id: userId,
    role: dbRole,
    content,
    sources: cleanSources,
    web_sources: [],
    attachments: cleanAttachments,
    is_error: Boolean(isError)
  };

  let res = await sb.from('ai_messages').insert([fullRow]).select().single();
  if (res.error && /column|schema cache/i.test(res.error.message || '')) {
    res = await sb.from('ai_messages').insert([{
      conversation_id: conversationId,
      user_id: userId,
      role: dbRole,
      content,
      sources: cleanSources
    }]).select().single();
  }

  if (res.error) {
    console.error('[Dossiq AI] persistAiMessageRow error:', res.error);
    showToast(
      (currentLang === 'en' ? 'Failed to save message: ' : 'Gagal menyimpan pesan ke riwayat: ') + res.error.message,
      true
    );
    return null;
  }
  return res.data || null;
}

async function touchAiConversationTimestamp(conversationId) {
  const nowIso = new Date().toISOString();
  await sb.from('ai_conversations').update({ updated_at: nowIso }).eq('id', conversationId);
  const conv = aiConversations.find(c => String(c.id) === String(conversationId));
  if (conv) {
    conv.updated_at = nowIso;
    aiConversations.sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at));
    renderAiHistoryList();
  }
}

async function handleAiSubmit(e) {
  e.preventDefault();
  if (isAiSending) return;

  if (aiSelectMode) {
    aiSelectMode = false;
    aiSelectedIndices.clear();
  }
  aiEditingIdx = null;

  const input = document.getElementById('ai-input');
  const sendBtn = document.getElementById('ai-send-btn');
  const attachBtn = document.getElementById('ai-attach-btn');
  const rawText = (input?.value || '').trim();
  const attachmentsToSend = [...aiPendingAttachments];

  if (!rawText && attachmentsToSend.length === 0) return;

  const questionText = rawText || (
    currentLang === 'en'
      ? 'Please analyze the attached file(s).'
      : 'Tolong analisis file yang saya lampirkan.'
  );

  if (input) {
    input.value = '';
    input.style.height = 'auto';
  }
  aiPendingAttachments = [];
  renderAiAttachmentPreview();

  const userMsgObj = {
    id: null,
    role: 'user',
    content: questionText,
    attachments: attachmentsToSend.map(a => ({ name: a.name, kind: a.kind, size: a.size })),
    created_at: new Date().toISOString()
  };
  aiMessages.push(userMsgObj);

  isAiSending = true;
  if (sendBtn) sendBtn.disabled = true;
  if (attachBtn) attachBtn.disabled = true;
  renderAiMessages();
  scrollAiMessagesToBottom(true);

  try {
    // Buat baris percakapan baru jika belum ada
    if (!activeAiConversationId && currentUser) {
      const title = makeChatTitle(questionText);
      const nowIso = new Date().toISOString();
      const { data: created, error: convErr } = await sb
        .from('ai_conversations')
        .insert([{
          user_id: currentUser.id,
          title,
          updated_at: nowIso
        }])
        .select()
        .single();

      if (convErr) {
        console.error('[Dossiq AI] create conversation error:', convErr);
        showToast(
          (currentLang === 'en' ? 'Chat history could not be saved: ' : 'Riwayat chat gagal disimpan: ') + convErr.message,
          true
        );
      } else if (created) {
        activeAiConversationId = created.id;
        aiConversations.unshift(created);
        renderAiHistoryList();
        updateAiActiveBar();
      }
    }

    if (activeAiConversationId) {
      const savedUser = await persistAiMessageRow(activeAiConversationId, 'user', questionText, [], attachmentsToSend);
      if (savedUser?.id) {
        userMsgObj.id = savedUser.id;
        userMsgObj.created_at = savedUser.created_at || userMsgObj.created_at;
      }
    }

    // Siapkan riwayat ringkas (10 pesan terakhir) untuk konteks
    const historyForApi = aiMessages
      .slice(-11, -1)
      .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));

    const apiAttachments = attachmentsToSend.map(a => ({
      name: a.name,
      kind: a.kind,
      mimeType: a.mimeType,
      data: a.data || null,
      text: a.text || null
    }));

    const data = await callDossiqAiEndpoint({
      question: questionText,
      messages: historyForApi,
      attachments: apiAttachments,
      lang: currentLang,
      user: currentMahasiswa
        ? { nama: currentMahasiswa.nama, nim: currentMahasiswa.nim }
        : { nama: getFirstName() }
    });

    const answerText = String(data?.answer || data?.reply || data?.text || '').trim()
      || (currentLang === 'en' ? 'Sorry, I did not receive a response.' : 'Maaf, tidak ada jawaban dari AI.');
    const sources = Array.isArray(data?.sources) ? data.sources : [];

    const aiMsgObj = {
      id: null,
      role: 'assistant',
      content: answerText,
      sources,
      created_at: new Date().toISOString()
    };
    aiMessages.push(aiMsgObj);

    if (activeAiConversationId) {
      const savedAi = await persistAiMessageRow(activeAiConversationId, 'assistant', answerText, sources, []);
      if (savedAi?.id) {
        aiMsgObj.id = savedAi.id;
        aiMsgObj.created_at = savedAi.created_at || aiMsgObj.created_at;
      }
      await touchAiConversationTimestamp(activeAiConversationId);
    }
  } catch (err) {
    const errMsg = err?.message || 'Gagal menghubungi Dossiq AI.';
    aiMessages.push({
      id: null,
      role: 'assistant',
      content: `**Error:** ${errMsg}`,
      sources: [],
      created_at: new Date().toISOString()
    });
    showToast(errMsg, true);
  } finally {
    isAiSending = false;
    if (sendBtn) sendBtn.disabled = false;
    if (attachBtn) attachBtn.disabled = false;
    renderAiMessages();
    scrollAiMessagesToBottom(true);
  }
}

// =====================================================
// 10. INIT SAAT DOM SIAP
// =====================================================
document.addEventListener('DOMContentLoaded', () => {
  initAiViewportGuard();
  syncAiViewport();
});

/* =====================================================
   DOSSIQ V2 — CORE.JS
   Supabase, Auth, Reset Password, Hapus Akun, I18N,
   Theme, Navigasi & Drawer, Pengumuman, Matkul, Materi,
   Reader PDF, Angkatan 2025, Modal Admin, & Bootstrap.
   ===================================================== */

// =====================================================
// 1. KONFIGURASI SUPABASE & KONSTANTA
// =====================================================
const SUPABASE_URL = 'https://kfozbyzzevtxsarwjjee.supabase.co';
const SUPABASE_KEY = 'sb_publishable_fcPg1GHggL1GlyjCJstzEA_wyRdKGye';
const AI_ENDPOINT = `${SUPABASE_URL}/functions/v1/tanya-dossiq`;
const ACCOUNT_ENDPOINT = `${SUPABASE_URL}/functions/v1/dossiq-account`;
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// 76 kode 2-digit NIM terakhir yang sah (Angkatan 2025)
const VALID_NIMS = [
  '01','02','03','04','05','06','07','08','09','10','11','12','13','14','15','16','17','18','19',
  '21','22','23','24','25','26','27','28','29','30','31','32','33','34','36','37','38','39','40',
  '42','43','44','45','46','47','48','49','51','52','54','55','56','57','58','59','60','61','62',
  '63','64','65','66','67','68','69','70','71','72','73','74','75','76','77','78','79','80','81'
];

const MONTH_NAMES = {
  id: ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'],
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
};

const MONTH_FULL = {
  id: ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'],
  en: ['January','February','March','April','May','June','July','August','September','October','November','December']
};

// =====================================================
// 2. KAMUS BAHASA (INDONESIA & ENGLISH)
// =====================================================
const I18N = {
  id: {
    login: 'Masuk', register: 'Daftar',
    nim_label: '2 Digit NIM Terakhir', nim_placeholder: 'Contoh: 74',
    password_label: 'Password', password_placeholder: 'Minimal 6 karakter',
    forgot_password: 'Lupa password?',
    nav_info: 'Info', nav_matkul: 'Matkul', nav_materi: 'Materi', nav_ai: 'AI', nav_tugas: 'Tugas',
    title_pengumuman: 'Pengumuman', title_matkul: 'Mata Kuliah', title_materi: 'Materi',
    title_tugas: 'Tugas', title_kelompok: 'Kelompok', title_a25: 'Angkatan 2025',
    add: 'Tambah', save: 'Simpan', cancel: 'Batal', delete: 'Hapus', rename: 'Ganti nama',
    share: 'Bagikan', copy: 'Salin', download: 'Unduh', read: 'Baca',
    search_materi: 'Cari judul materi dan mata kuliah...',
    search_a25: 'Cari nama dan NIM...',
    load_more: 'Tampilkan lebih banyak',
    all: 'Semua', all_courses: 'Semua Mata Kuliah', semester: 'Semester',
    new_chat: 'Obrolan Baru', recent_chats: 'Riwayat Chat',
    ai_greeting: 'Hai', ai_placeholder: 'Tulis pesan...',
    ai_disclaimer: 'Dossiq adalah AI dan bisa membuat kesalahan.',
    tugas_belum: 'Belum', tugas_selesai: 'Selesai',
    individu: 'Individu', kelompok: 'Kelompok',
    settings: 'Pengaturan', language: 'Bahasa', appearance: 'Tampilan',
    light_mode: 'Terang', dark_mode: 'Gelap',
    access_mode: 'Mode Tampilan', mode_admin: 'Mode Admin', mode_user: 'Mode Pengguna',
    mode_hint: 'Gunakan Mode Pengguna untuk melihat tampilan persis seperti mahasiswa biasa.',
    delete_account: 'Hapus Akun',
    delete_account_hint: 'Menghapus akun, riwayat chat AI, dan progres tugas Anda secara permanen.',
    reset_password_title: 'Reset Password',
    birth_date_label: 'Tanggal Lahir (Verifikasi)',
    new_password_label: 'Password Baru',
    confirm_password_label: 'Ulangi Password Baru',
    confirm_password_placeholder: 'Ketik ulang password baru',
    reset_password_btn: 'Simpan Password Baru',
    share_chat_title: 'Bagikan Percakapan',
    share_chat_desc: 'Siapa pun yang memiliki tautan ini dapat membaca percakapan ini.',
    stop_sharing: 'Hentikan berbagi',
    rename_chat_title: 'Ganti Nama Obrolan',
    shared_subtitle: 'Percakapan dibagikan',
    open_dossiq: 'Buka Dossiq',
    loading_preview: 'Memuat dokumen...',
    no_pengumuman: 'Belum ada pengumuman.',
    no_matkul: 'Belum ada data mata kuliah.',
    no_materi: 'Belum ada materi untuk pilihan ini.',
    no_tugas_belum: 'Semua tugas sudah selesai.',
    no_tugas_selesai: 'Belum ada tugas yang selesai.',
    no_a25: 'Tidak ditemukan.',
    no_chats: 'Belum ada percakapan tersimpan.',
    students_count: 'mahasiswa',
    pj_label: 'PJ Mata Kuliah', chat_pj: 'Chat PJ',
    no_deadline: 'Tanpa deadline',
    submitted_by: 'Dikumpulkan oleh',
    i_submitted: 'Saya yang Mengumpulkan',
    mark_done: 'Tandai Selesai',
    mark_undone: 'Tandai Belum Selesai',
    confirm_delete_title: 'Hapus Data',
    confirm_delete_account_title: 'Hapus Akun Permanen?',
    confirm_delete_account_msg: 'Semua riwayat chat AI, progres tugas, dan akun login kamu akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.',
    tab_detail: 'Detail', tab_group: 'Kelompok', tab_chat: 'Diskusi',
    leader: 'Ketua', set_leader: 'Jadikan Ketua',
    swipe_done: 'Selesai', swipe_undone: 'Belum',
    create_group: 'Buat Kelompok', join_group: 'Gabung Kelompok'
  },
  en: {
    login: 'Sign In', register: 'Sign Up',
    nim_label: 'Last 2 Digits of Student ID (NIM)', nim_placeholder: 'Example: 74',
    password_label: 'Password', password_placeholder: 'At least 6 characters',
    forgot_password: 'Forgot password?',
    nav_info: 'Info', nav_matkul: 'Courses', nav_materi: 'Materials', nav_ai: 'AI', nav_tugas: 'Tasks',
    title_pengumuman: 'Announcements', title_matkul: 'Courses', title_materi: 'Materials',
    title_tugas: 'Tasks', title_kelompok: 'Groups', title_a25: 'Class of 2025',
    add: 'Add', save: 'Save', cancel: 'Cancel', delete: 'Delete', rename: 'Rename',
    share: 'Share', copy: 'Copy', download: 'Download', read: 'Read',
    search_materi: 'Search materials or courses...',
    search_a25: 'Search name or NIM...',
    load_more: 'Show more',
    all: 'All', all_courses: 'All Courses', semester: 'Semester',
    new_chat: 'New chat', recent_chats: 'Recent chats',
    ai_greeting: 'Hi', ai_placeholder: 'Write a message...',
    ai_disclaimer: 'Dossiq is AI and can make mistakes.',
    tugas_belum: 'To Do', tugas_selesai: 'Completed',
    individu: 'Individual', kelompok: 'Group',
    settings: 'Settings', language: 'Language', appearance: 'Appearance',
    light_mode: 'Light', dark_mode: 'Dark',
    access_mode: 'View Mode', mode_admin: 'Admin Mode', mode_user: 'User Mode',
    mode_hint: 'Switch to User Mode to preview the exact view seen by regular students.',
    delete_account: 'Delete Account',
    delete_account_hint: 'Permanently deletes your account, AI chat history, and task progress.',
    reset_password_title: 'Reset Password',
    birth_date_label: 'Date of Birth (Verification)',
    new_password_label: 'New Password',
    confirm_password_label: 'Confirm New Password',
    confirm_password_placeholder: 'Re-enter new password',
    reset_password_btn: 'Save New Password',
    share_chat_title: 'Share Conversation',
    share_chat_desc: 'Anyone with this link can view this conversation.',
    stop_sharing: 'Stop sharing',
    rename_chat_title: 'Rename Chat',
    shared_subtitle: 'Shared conversation',
    open_dossiq: 'Open Dossiq',
    loading_preview: 'Loading document...',
    no_pengumuman: 'No announcements yet.',
    no_matkul: 'No courses available.',
    no_materi: 'No materials found.',
    no_tugas_belum: 'All tasks are completed.',
    no_tugas_selesai: 'No completed tasks yet.',
    no_a25: 'No results found.',
    no_chats: 'No saved conversations yet.',
    students_count: 'students',
    pj_label: 'Course Coordinator', chat_pj: 'Chat PJ',
    no_deadline: 'No deadline',
    submitted_by: 'Submitted by',
    i_submitted: 'I Submitted This',
    mark_done: 'Mark as Completed',
    mark_undone: 'Mark as Incomplete',
    confirm_delete_title: 'Delete Item',
    confirm_delete_account_title: 'Delete Account Permanently?',
    confirm_delete_account_msg: 'Your login account, AI chat history, and task progress will be permanently erased. This cannot be undone.',
    tab_detail: 'Details', tab_group: 'Group', tab_chat: 'Discussion',
    leader: 'Leader', set_leader: 'Make Leader',
    swipe_done: 'Done', swipe_undone: 'Undo',
    create_group: 'Create Group', join_group: 'Join Group'
  }
};

let currentLang = 'id';
try {
  const savedLang = localStorage.getItem('dossiq_lang');
  if (savedLang === 'en' || savedLang === 'id') currentLang = savedLang;
} catch (_) {}

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.id[key] || key;
}

// =====================================================
// 3. STATE GLOBAL (DIPAKAI BERSAMA core.js, ai.js, tugas.js)
// =====================================================
let authMode = 'login';
let currentUser = null;
let currentMahasiswa = null;
let hasAdminAccess = false;
let adminViewEnabled = true;
try {
  if (localStorage.getItem('dossiq_admin_mode') === 'user') adminViewEnabled = false;
} catch (_) {}
let isAdmin = false;
let currentSection = 'pengumuman';
let tugasFilter = 'belum';
let matkulSemesterFilter = '1';
let materiSemesterFilter = '1';
let materiVisibleLimit = 30;
let modalType = null;

// Data Tabel Supabase
let dataMatkul = [];
let dataMateri = [];
let dataTugas = [];
let dataProgres = [];
let dataPengumuman = [];
let dataMahasiswa = [];
let dataKelompok = [];
let dataKelompokAnggota = [];

// Resolver Dialog Konfirmasi Hapus
let confirmResolver = null;

// =====================================================
// 4. BAHASA & TEMA
// =====================================================
function applyLanguageUI() {
  document.documentElement.lang = currentLang;

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.placeholder = t(key);
  });

  const authLangBtn = document.getElementById('auth-lang-btn');
  if (authLangBtn) authLangBtn.textContent = currentLang.toUpperCase();

  const idBtn = document.getElementById('lang-opt-id');
  const enBtn = document.getElementById('lang-opt-en');
  const activeCls = 'py-2 rounded-[9px] text-[13px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition';
  const inactiveCls = 'py-2 rounded-[9px] text-[13px] font-medium text-apple-sub dark:text-apple-darkSub transition';
  if (idBtn && enBtn) {
    idBtn.className = currentLang === 'id' ? activeCls : inactiveCls;
    enBtn.className = currentLang === 'en' ? activeCls : inactiveCls;
  }

  populateResetDateSelects();
  switchAuthTab(authMode);

  if (currentUser) {
    applyAdminModeUI();
    renderSemesterPills();
    populateMatkulFilter();
    renderAll();
    if (typeof renderAiHistoryList === 'function') renderAiHistoryList();
    if (typeof renderAiMessages === 'function') renderAiMessages();
    if (typeof activeDetailTugasId !== 'undefined' && activeDetailTugasId && typeof renderTugasDetailBody === 'function') {
      renderTugasDetailBody();
    }
  }
}

function setLanguage(lang) {
  if (lang !== 'id' && lang !== 'en') return;
  currentLang = lang;
  try { localStorage.setItem('dossiq_lang', lang); } catch (_) {}
  applyLanguageUI();
  showToast(lang === 'id' ? 'Bahasa Indonesia aktif' : 'English language active');
}

function toggleLanguageQuick() {
  setLanguage(currentLang === 'id' ? 'en' : 'id');
}

function applyThemeUI() {
  const isDark = document.documentElement.classList.contains('dark');
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', isDark ? '#000000' : '#F5F5F7');

  document.querySelectorAll('.theme-icon').forEach(icon => {
    icon.className = isDark
      ? 'theme-icon ph-fill ph-sun text-[18px] text-[#FF9F0A]'
      : 'theme-icon ph ph-moon text-[18px]';
  });

  const lightBtn = document.getElementById('theme-opt-light');
  const darkBtn = document.getElementById('theme-opt-dark');
  const activeCls = 'py-2 rounded-[9px] text-[13px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition';
  const inactiveCls = 'py-2 rounded-[9px] text-[13px] font-medium text-apple-sub dark:text-apple-darkSub transition';
  if (lightBtn && darkBtn) {
    lightBtn.className = !isDark ? activeCls : inactiveCls;
    darkBtn.className = isDark ? activeCls : inactiveCls;
  }
}

function setThemeExplicit(mode) {
  const nextDark = mode === 'dark';
  document.documentElement.classList.toggle('dark', nextDark);
  try { localStorage.setItem('dossiq_theme', nextDark ? 'dark' : 'light'); } catch (_) {}
  applyThemeUI();
}

function toggleTheme() {
  const nextDark = !document.documentElement.classList.contains('dark');
  setThemeExplicit(nextDark ? 'dark' : 'light');
  showToast(
    nextDark
      ? (currentLang === 'id' ? 'Mode Gelap aktif' : 'Dark Mode on')
      : (currentLang === 'id' ? 'Mode Terang aktif' : 'Light Mode on')
  );
}

function applyAdminModeUI() {
  isAdmin = Boolean(hasAdminAccess && adminViewEnabled);

  document.getElementById('admin-badge')?.classList.toggle('hidden', !isAdmin);
  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin));

  const drawerSwitch = document.getElementById('drawer-admin-switch');
  if (drawerSwitch) {
    drawerSwitch.classList.toggle('hidden', !hasAdminAccess);
    const label = drawerSwitch.querySelector('[data-admin-switch-label]');
    if (label) {
      label.textContent = isAdmin
        ? (currentLang === 'en' ? 'Admin Mode' : 'Mode Admin')
        : (currentLang === 'en' ? 'User Mode' : 'Mode Pengguna');
    }
  }

  const section = document.getElementById('settings-admin-section');
  if (section) section.classList.toggle('hidden', !hasAdminAccess);

  const adminBtn = document.getElementById('mode-opt-admin');
  const userBtn = document.getElementById('mode-opt-user');
  const activeCls = 'py-2 rounded-[9px] text-[13px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition';
  const inactiveCls = 'py-2 rounded-[9px] text-[13px] font-medium text-apple-sub dark:text-apple-darkSub transition';
  if (adminBtn && userBtn) {
    adminBtn.className = adminViewEnabled ? activeCls : inactiveCls;
    userBtn.className = !adminViewEnabled ? activeCls : inactiveCls;
  }
}

function setAdminMode(mode) {
  if (!hasAdminAccess) return;
  const nextAdmin = mode !== 'user';
  if (adminViewEnabled === nextAdmin) return;
  adminViewEnabled = nextAdmin;
  try {
    localStorage.setItem('dossiq_admin_mode', nextAdmin ? 'admin' : 'user');
  } catch (_) {}
  applyAdminModeUI();
  renderAll();
  showToast(
    nextAdmin
      ? (currentLang === 'en' ? 'Admin Mode active' : 'Mode Admin aktif')
      : (currentLang === 'en' ? 'User Mode active' : 'Mode Pengguna aktif')
  );
}

function toggleAdminModeQuick() {
  if (!hasAdminAccess) return;
  setAdminMode(adminViewEnabled ? 'user' : 'admin');
}

// =====================================================
// 5. DIALOG KONFIRMASI (TOMBOL OK MERAH) & TOAST
// =====================================================
function showConfirmDialog(message, title = null, okLabel = 'OK') {
  return new Promise(resolve => {
    confirmResolver = resolve;
    document.getElementById('confirm-title').textContent = title || t('confirm_delete_title');
    document.getElementById('confirm-message').textContent = message;
    document.getElementById('confirm-cancel-btn').textContent = t('cancel');
    document.getElementById('confirm-ok-btn').textContent = okLabel;
    document.getElementById('confirm-overlay').classList.remove('hidden');
  });
}

function closeConfirmDialog(accepted) {
  document.getElementById('confirm-overlay').classList.add('hidden');
  if (confirmResolver) {
    const fn = confirmResolver;
    confirmResolver = null;
    fn(Boolean(accepted));
  }
}

function showToast(msg, isError = false) {
  const el = document.getElementById('toast');
  const icon = document.getElementById('toast-icon');
  const textEl = document.getElementById('toast-msg');
  if (!el || !icon || !textEl) return;

  textEl.textContent = msg;
  icon.className = isError
    ? 'ph-fill ph-warning-circle text-apple-red text-base shrink-0'
    : 'ph-fill ph-check-circle text-apple-green text-base shrink-0';
  el.classList.remove('hidden');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 2700);
}

// =====================================================
// 6. UTILITAS & MARKDOWN PARSER AMAN
// =====================================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, s => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[s]));
}

function linkifyHtml(raw) {
  const safe = escapeHtml(raw);
  return safe.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-apple-blue dark:text-apple-darkBlue underline break-all">$1</a>'
  );
}

function formatWaLink(phone) {
  if (!phone) return null;
  let clean = phone.replace(/[^0-9]/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  return `https://wa.me/${clean}`;
}

function formatTanggal(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString(currentLang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function formatRelativeChatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return currentLang === 'en' ? 'Just now' : 'Baru saja';
  if (diffMin < 60) return currentLang === 'en' ? `${diffMin}m ago` : `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24 && d.getDate() === now.getDate()) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  const diffDay = Math.floor(diffMs / 86400000);
  if (diffDay < 7) return currentLang === 'en' ? `${diffDay}d ago` : `${diffDay} hari lalu`;
  return d.toLocaleDateString(currentLang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'short'
  });
}

function formatDeadline(iso) {
  if (!iso) return t('no_deadline');
  const d = new Date(iso);
  return d.toLocaleDateString(currentLang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatBirthdayReadable(mmdd) {
  if (!mmdd || !mmdd.includes('-')) return mmdd || '';
  const [m, d] = mmdd.split('-').map(Number);
  if (!m || !d || m < 1 || m > 12) return mmdd;
  return `${d} ${MONTH_NAMES[currentLang][m - 1]}`;
}

function getTodayMMDD() {
  const now = new Date();
  return `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getAvailableSemesters() {
  const sems = new Set();
  dataMatkul.forEach(m => {
    if (m.semester !== null && m.semester !== undefined && m.semester !== '') {
      const n = Number(m.semester);
      if (!Number.isNaN(n) && n > 0) sems.add(n);
    }
  });
  if (sems.size === 0) return [1, 2, 3];
  return [...sems].sort((a, b) => a - b);
}

function extractDriveFileId(url) {
  if (!url) return null;
  const str = String(url).trim();
  const m1 = str.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = str.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return null;
}

function getDrivePreviewUrl(url) {
  if (!url) return '';
  const str = String(url).trim();
  const fid = extractDriveFileId(str);
  if (fid) return `https://drive.google.com/file/d/${fid}/preview`;
  const docsMatch = str.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/);
  if (docsMatch) return `https://docs.google.com/${docsMatch[1]}/d/${docsMatch[2]}/preview`;
  return str;
}

function getDriveDownloadUrl(linkDownload, linkBaca) {
  if (linkDownload) return linkDownload;
  const fid = extractDriveFileId(linkBaca);
  if (fid) return `https://drive.google.com/uc?export=download&id=${fid}`;
  return linkBaca || '#';
}

function generateShareId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function makeChatTitle(question) {
  const clean = String(question || '').replace(/\s+/g, ' ').trim();
  if (!clean) return t('new_chat');
  return clean.length > 56 ? clean.slice(0, 55).trimEnd() + '…' : clean;
}

function getFirstName() {
  if (currentMahasiswa) {
    const nick = String(currentMahasiswa.nama_panggilan || '').trim();
    if (nick) return nick;
    if (currentMahasiswa.nama) {
      return currentMahasiswa.nama.trim().split(/\s+/)[0];
    }
  }
  return currentLang === 'en' ? 'Friend' : 'Teman';
}

function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 128) + 'px';
}

function formatInlineMarkdown(escapedText) {
  let s = escapedText;
  const codeTokens = [];
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `@@CODE_${idx}@@`;
  });
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => (
    `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
  ));
  s = s.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*\n]*?[^*\s]|[^*\s])\*(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
  s = s.replace(/\*\*/g, '');
  s = s.replace(/@@CODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] || '');
  return s;
}

function renderSafeMarkdown(rawText) {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  let html = '';
  let listMode = null;
  let inCodeBlock = false;
  let codeLines = [];

  const closeList = () => {
    if (listMode === 'ul') { html += '</ul>'; listMode = null; }
    else if (listMode === 'ol') { html += '</ol>'; listMode = null; }
  };

  const peekNextNonEmpty = (startIdx) => {
    for (let j = startIdx + 1; j < lines.length; j++) {
      const tr = lines[j].trim();
      if (tr) return { raw: lines[j], trimmed: tr };
    }
    return null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      closeList();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
      } else {
        html += `<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`;
        inCodeBlock = false;
        codeLines = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      if (listMode) {
        const next = peekNextNonEmpty(i);
        const continuesOl = listMode === 'ol' && next && /^\d+[.)]\s+/.test(next.trimmed);
        const continuesUl = listMode === 'ul' && next && /^[-*•]\s+/.test(next.trimmed);
        if (!continuesOl && !continuesUl) closeList();
      }
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    const quoteMatch = trimmed.match(/^>\s+(.*)$/);
    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    const ulMatch = trimmed.match(/^[-*•]\s+(.*)$/);

    if (headingMatch) {
      closeList();
      const tag = headingMatch[1].length <= 2 ? 'h3' : 'h4';
      html += `<${tag}>${formatInlineMarkdown(escapeHtml(headingMatch[2]))}</${tag}>`;
    } else if (quoteMatch) {
      closeList();
      html += `<blockquote>${formatInlineMarkdown(escapeHtml(quoteMatch[1]))}</blockquote>`;
    } else if (olMatch) {
      const startNum = Number(olMatch[1]);
      if (listMode === 'ul') closeList();
      if (listMode !== 'ol') {
        html += startNum > 1 ? `<ol start="${startNum}">` : '<ol>';
        listMode = 'ol';
      }
      html += `<li>${formatInlineMarkdown(escapeHtml(olMatch[2]))}</li>`;
    } else if (ulMatch) {
      if (listMode === 'ol' && /^\s{2,}[-*•]\s+/.test(rawLine)) {
        html += `<div class="ml-3 my-1 flex items-start gap-2 text-[13.5px] leading-relaxed"><span class="mt-2 w-1.5 h-1.5 rounded-full bg-apple-muted dark:bg-apple-darkMuted shrink-0"></span><span>${formatInlineMarkdown(escapeHtml(ulMatch[1]))}</span></div>`;
      } else {
        if (listMode === 'ol') closeList();
        if (listMode !== 'ul') {
          html += '<ul>';
          listMode = 'ul';
        }
        html += `<li>${formatInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`;
      }
    } else {
      closeList();
      html += `<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`;
    }
  }

  if (inCodeBlock && codeLines.length > 0) {
    html += `<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`;
  }
  closeList();
  return html || '<p></p>';
}

// =====================================================
// 7. AUTHENTICATION, RESET PASSWORD & HAPUS AKUN
// =====================================================
function switchAuthTab(mode) {
  authMode = mode;
  const loginBtn = document.getElementById('tab-login');
  const regBtn = document.getElementById('tab-register');
  const submitBtn = document.getElementById('auth-submit-btn');
  const forgotBtn = document.getElementById('forgot-password-btn');
  const errEl = document.getElementById('auth-error');
  if (errEl) errEl.classList.add('hidden');
  if (!loginBtn || !regBtn || !submitBtn) return;

  const submitSpan = submitBtn.querySelector('span');
  const activeCls = 'py-1.5 text-[13px] font-semibold rounded-[9px] bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition';
  const inactiveCls = 'py-1.5 text-[13px] font-medium rounded-[9px] text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white transition';

  if (mode === 'login') {
    loginBtn.className = activeCls;
    regBtn.className = inactiveCls;
    if (submitSpan) submitSpan.textContent = t('login');
    if (forgotBtn) forgotBtn.classList.remove('hidden');
  } else {
    regBtn.className = activeCls;
    loginBtn.className = inactiveCls;
    if (submitSpan) submitSpan.textContent = t('register');
    if (forgotBtn) forgotBtn.classList.add('hidden');
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const rawNim = document.getElementById('auth-nim').value.replace(/\D/g, '');
  const password = document.getElementById('auth-password').value;
  const errBox = document.getElementById('auth-error');
  const btn = document.getElementById('auth-submit-btn');

  errBox.classList.add('hidden');

  if (!rawNim || rawNim.length > 2) {
    errBox.textContent = currentLang === 'en'
      ? 'Enter the last 2 digits of your NIM (e.g. 74).'
      : 'Masukkan 2 digit terakhir NIM kamu (contoh: 01, 74).';
    errBox.classList.remove('hidden');
    return;
  }

  const nim2 = rawNim.padStart(2, '0');
  if (!VALID_NIMS.includes(nim2)) {
    errBox.textContent = currentLang === 'en'
      ? `NIM ending "${nim2}" is not registered in Class of 2025.`
      : `NIM akhiran "${nim2}" tidak terdaftar di Angkatan 2025.`;
    errBox.classList.remove('hidden');
    return;
  }

  const email = `${nim2}@dossiq.app`;
  btn.disabled = true;

  try {
    if (authMode === 'login') {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        throw new Error(
          currentLang === 'en'
            ? 'Invalid NIM or password. If you are new, choose Sign Up first.'
            : 'NIM dan password tidak cocok. Jika belum pernah membuat password, pilih tab Daftar dulu.'
        );
      }
      currentUser = data.user;
      await enterApp();
    } else {
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) {
        if (error.message.toLowerCase().includes('already registered')) {
          throw new Error(
            currentLang === 'en'
              ? `NIM ${nim2} is already registered. Please sign in.`
              : `NIM akhiran ${nim2} sudah terdaftar. Silakan masuk di tab Masuk.`
          );
        }
        throw error;
      }
      if (data.session) {
        currentUser = data.user;
        showToast(currentLang === 'en' ? 'Account created!' : 'Akun berhasil dibuat!');
        await enterApp();
      } else {
        errBox.textContent = 'Matikan "Confirm email" di Supabase Auth agar bisa langsung masuk.';
        errBox.classList.remove('hidden');
      }
    }
  } catch (err) {
    errBox.textContent = err.message || 'Terjadi kesalahan. Coba lagi.';
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}

function populateResetDateSelects() {
  const mSel = document.getElementById('reset-month');
  const dSel = document.getElementById('reset-day');
  if (!mSel || !dSel) return;

  const prevM = mSel.value;
  const prevD = dSel.value;
  const mLabel = currentLang === 'en' ? 'Month' : 'Bulan';
  const dLabel = currentLang === 'en' ? 'Day' : 'Tanggal';

  mSel.innerHTML = `<option value="">${mLabel}</option>` + MONTH_FULL[currentLang].map((name, i) => (
    `<option value="${String(i + 1).padStart(2, '0')}">${name}</option>`
  )).join('');

  dSel.innerHTML = `<option value="">${dLabel}</option>` + Array.from({ length: 31 }, (_, i) => {
    const v = String(i + 1).padStart(2, '0');
    return `<option value="${v}">${i + 1}</option>`;
  }).join('');

  if (prevM) mSel.value = prevM;
  if (prevD) dSel.value = prevD;
}

function openResetPasswordModal() {
  populateResetDateSelects();
  const loginNim = document.getElementById('auth-nim')?.value.trim() || '';
  document.getElementById('reset-nim').value = loginNim;
  document.getElementById('reset-pass').value = '';
  document.getElementById('reset-pass-confirm').value = '';
  document.getElementById('reset-error').classList.add('hidden');
  document.getElementById('reset-overlay').classList.remove('hidden');
}

function closeResetPasswordModal() {
  document.getElementById('reset-overlay')?.classList.add('hidden');
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const nim2 = document.getElementById('reset-nim').value.replace(/\D/g, '').padStart(2, '0');
  const mm = document.getElementById('reset-month').value;
  const dd = document.getElementById('reset-day').value;
  const pass = document.getElementById('reset-pass').value;
  const pass2 = document.getElementById('reset-pass-confirm').value;
  const errEl = document.getElementById('reset-error');
  const btn = document.getElementById('reset-submit-btn');

  errEl.classList.add('hidden');

  if (!/^\d{2}$/.test(nim2) || !VALID_NIMS.includes(nim2)) {
    errEl.textContent = currentLang === 'en' ? 'Invalid 2-digit NIM.' : '2 digit NIM tidak terdaftar di Angkatan 2025.';
    errEl.classList.remove('hidden');
    return;
  }
  if (!mm || !dd) {
    errEl.textContent = currentLang === 'en' ? 'Select your birth month and day.' : 'Pilih bulan dan tanggal lahir.';
    errEl.classList.remove('hidden');
    return;
  }
  if (pass !== pass2) {
    errEl.textContent = currentLang === 'en' ? 'Passwords do not match.' : 'Konfirmasi password tidak sama.';
    errEl.classList.remove('hidden');
    return;
  }

  btn.disabled = true;
  try {
    const res = await fetch(ACCOUNT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY
      },
      body: JSON.stringify({
        action: 'reset_password',
        nim2,
        tanggal_lahir: `${mm}-${dd}`,
        new_password: pass
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Gagal mereset password.');

    closeResetPasswordModal();
    document.getElementById('auth-nim').value = nim2;
    document.getElementById('auth-password').value = '';
    showToast(data.message || (currentLang === 'en' ? 'Password updated! Please sign in.' : 'Password berhasil direset!'));
  } catch (err) {
    errEl.textContent = err.message || 'Gagal mereset password.';
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}

function openSettingsModal() {
  closeSideDrawer();
  applyLanguageUI();
  applyThemeUI();
  applyAdminModeUI();
  document.getElementById('settings-overlay')?.classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-overlay')?.classList.add('hidden');
}

async function requestDeleteAccount() {
  const ok = await showConfirmDialog(t('confirm_delete_account_msg'), t('confirm_delete_account_title'), 'OK');
  if (!ok) return;

  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) throw new Error('Sesi login tidak ditemukan.');

    const res = await fetch(ACCOUNT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ action: 'delete_account' })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Gagal menghapus akun.');

    closeSettingsModal();
    await handleLogout(true);
    showToast(currentLang === 'en' ? 'Account deleted.' : 'Akun berhasil dihapus.');
  } catch (err) {
    showToast(err.message || 'Gagal menghapus akun.', true);
  }
}

async function handleLogout(silent = false) {
  if (typeof cleanupKelompokRealtime === 'function') cleanupKelompokRealtime();
  if (typeof resetAiStateOnLogout === 'function') resetAiStateOnLogout();
  if (typeof closeTugasDetailModal === 'function') closeTugasDetailModal();

  await sb.auth.signOut();
  currentUser = null;
  currentMahasiswa = null;
  hasAdminAccess = false;
  isAdmin = false;
  applyAdminModeUI();

  closeSideDrawer();
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('auth-password').value = '';
  if (!silent) showToast(currentLang === 'en' ? 'Signed out' : 'Berhasil keluar');
}

// =====================================================
// 8. LOAD DATA & ENTER APP
// =====================================================
async function enterApp() {
  document.getElementById('shared-view')?.classList.add('hidden');
  document.getElementById('auth-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');
  navigate(currentSection);
  if (typeof renderAiMessages === 'function') renderAiMessages();
  await loadAllData();
}

async function fetchAllMateriRows() {
  const pageSize = 1000;
  let from = 0;
  let all = [];
  while (true) {
    const { data, error } = await sb
      .from('materi')
      .select('*')
      .order('pertemuan', { ascending: true, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

async function loadAllData() {
  const [mhsRes, mkRes, allMateri, tgsRes, prgRes, pgmRes, klpRes, angRes] = await Promise.all([
    sb.from('mahasiswa').select('*').order('nim', { ascending: true }),
    sb.from('mata_kuliah').select('*').order('semester', { ascending: true, nullsFirst: false }).order('nama_matkul', { ascending: true }),
    fetchAllMateriRows(),
    sb.from('tugas').select('*').order('deadline', { ascending: true }),
    sb.from('progres_tugas').select('*').eq('user_id', currentUser.id),
    sb.from('pengumuman').select('*').order('created_at', { ascending: false }),
    sb.from('tugas_kelompok').select('*').order('created_at', { ascending: true }),
    sb.from('tugas_kelompok_anggota').select('*').order('added_at', { ascending: true })
  ]);

  dataMahasiswa = mhsRes.data || [];
  dataMatkul = mkRes.data || [];
  dataMateri = allMateri || [];
  dataTugas = tgsRes.data || [];
  dataProgres = prgRes.data || [];
  dataPengumuman = pgmRes.data || [];
  dataKelompok = klpRes.data || [];
  dataKelompokAnggota = angRes.data || [];

  currentMahasiswa = dataMahasiswa.find(
    m => m.email && currentUser.email && m.email.toLowerCase() === currentUser.email.toLowerCase()
  ) || null;
  hasAdminAccess = Boolean(currentMahasiswa && currentMahasiswa.is_admin);

  if (typeof refreshCurrentUserProfileUi === 'function') {
    refreshCurrentUserProfileUi();
  } else {
    const userPill = document.getElementById('user-pill');
    const drawerName = document.getElementById('drawer-user-name');
    const drawerNim = document.getElementById('drawer-user-nim');
    const drawerInit = document.getElementById('drawer-user-initials');
    if (currentMahasiswa) {
      const firstName = getFirstName();
      if (userPill) {
        userPill.textContent = `${firstName} · ${String(currentMahasiswa.nim || '').slice(-2)}`;
        userPill.classList.remove('hidden');
      }
      if (drawerName) drawerName.textContent = currentMahasiswa.nama_panggilan || currentMahasiswa.nama;
      if (drawerNim) drawerNim.textContent = currentMahasiswa.nim || '';
      if (drawerInit) drawerInit.textContent = (currentMahasiswa.nama_panggilan || currentMahasiswa.nama || 'D').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();
    } else {
      if (userPill) userPill.classList.add('hidden');
      if (drawerName) drawerName.textContent = currentUser?.email || 'Mahasiswa';
      if (drawerNim) drawerNim.textContent = 'Angkatan 2025';
      if (drawerInit) drawerInit.textContent = 'D';
    }
  }

  applyAdminModeUI();

  renderSemesterPills();
  populateMatkulFilter();
  renderAll();

  if (typeof renderAiMessages === 'function') renderAiMessages();
  if (typeof loadAiConversations === 'function') await loadAiConversations(false);
}

function renderAll() {
  renderPengumuman();
  renderMatkul();
  renderMateri();
  if (typeof renderTugas === 'function') renderTugas();
  if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
  renderMahasiswa();
}

// =====================================================
// 9. NAVIGASI & SIDE DRAWER ALA GEMINI
// =====================================================
function navigate(sec) {
  currentSection = sec;
  if (typeof closeChatActionPopover === 'function') closeChatActionPopover();

  document.querySelectorAll('.app-section').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById(`sec-${sec}`);
  if (target) target.classList.remove('hidden');

  const mainEl = document.getElementById('app-main');
  if (mainEl) {
    if (sec === 'ai') {
      mainEl.classList.remove('safe-pb', 'pt-5', 'sm:pt-6', 'md:pb-12');
      mainEl.classList.add('pt-2', 'pb-0');
    } else {
      mainEl.classList.add('safe-pb', 'pt-5', 'sm:pt-6', 'md:pb-12');
      mainEl.classList.remove('pt-2', 'pb-0');
    }
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.dataset.nav === sec;
    btn.className = active
      ? 'nav-btn px-3.5 py-1.5 rounded-[9px] text-[13px] font-semibold bg-white dark:bg-[#3A3A3C] text-apple-ink dark:text-white shadow-sm transition'
      : 'nav-btn px-3.5 py-1.5 rounded-[9px] text-[13px] font-medium text-apple-sub dark:text-apple-darkSub hover:text-apple-ink dark:hover:text-white transition';
  });

  document.querySelectorAll('.mnav-btn').forEach(btn => {
    const active = btn.dataset.nav === sec;
    btn.className = active
      ? 'mnav-btn flex flex-col items-center justify-center gap-1 py-1 rounded-2xl text-[11px] font-semibold text-apple-blue dark:text-apple-darkBlue transition active:scale-95'
      : 'mnav-btn flex flex-col items-center justify-center gap-1 py-1 rounded-2xl text-[11px] font-medium text-apple-muted dark:text-apple-darkMuted transition active:scale-95';
    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = icon.className.replace(/\bph-fill\b|\bph\b/g, active ? 'ph-fill' : 'ph');
    }
  });

  const a25Btn = document.getElementById('drawer-a25-btn');
  if (a25Btn) {
    a25Btn.classList.toggle('bg-apple-blue/10', sec === 'mahasiswa');
    a25Btn.classList.toggle('dark:bg-apple-darkBlue/20', sec === 'mahasiswa');
    a25Btn.classList.toggle('text-apple-blue', sec === 'mahasiswa');
    a25Btn.classList.toggle('dark:text-apple-darkBlue', sec === 'mahasiswa');
  }

  const klpBtn = document.getElementById('drawer-kelompok-btn');
  if (klpBtn) {
    klpBtn.classList.toggle('bg-apple-blue/10', sec === 'kelompok');
    klpBtn.classList.toggle('dark:bg-apple-darkBlue/20', sec === 'kelompok');
    klpBtn.classList.toggle('text-apple-blue', sec === 'kelompok');
    klpBtn.classList.toggle('dark:text-apple-darkBlue', sec === 'kelompok');
  }

  document.body.classList.toggle('ai-tab-active', sec === 'ai');
  if (typeof syncAiViewport === 'function') syncAiViewport();

  if (sec === 'ai') {
    if (typeof renderAiMessages === 'function') renderAiMessages();
    if (currentUser && typeof aiConversations !== 'undefined' && aiConversations.length === 0 && typeof loadAiConversations === 'function') {
      loadAiConversations(false);
    }
  }
}

function openSideDrawer() {
  const overlay = document.getElementById('side-drawer-overlay');
  const panel = document.getElementById('side-drawer-panel');
  if (!overlay || !panel) return;
  overlay.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  requestAnimationFrame(() => panel.classList.remove('-translate-x-full'));
  if (typeof renderAiHistoryList === 'function') renderAiHistoryList();
  if (currentUser && typeof loadAiConversations === 'function') loadAiConversations(false);
}

function closeSideDrawer() {
  if (typeof closeChatActionPopover === 'function') closeChatActionPopover();
  const overlay = document.getElementById('side-drawer-overlay');
  const panel = document.getElementById('side-drawer-panel');
  if (!overlay || !panel || overlay.classList.contains('hidden')) return;
  panel.classList.add('-translate-x-full');
  setTimeout(() => {
    overlay.classList.add('hidden');
    const readerHidden = document.getElementById('reader-overlay')?.classList.contains('hidden') !== false;
    const tugasHidden = document.getElementById('tugas-detail-overlay')?.classList.contains('hidden') !== false;
    if (readerHidden && tugasHidden) {
      document.body.classList.remove('overflow-hidden');
    }
  }, 190);
}

function openA25FromDrawer() {
  closeSideDrawer();
  navigate('mahasiswa');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openKelompokFromDrawer() {
  closeSideDrawer();
  navigate('kelompok');
  if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openMateriForMatkul(matkulId, semester) {
  const sems = getAvailableSemesters();
  materiSemesterFilter = semester ? String(semester) : String(sems[0] || 1);
  renderSemesterPills();
  populateMatkulFilter();
  const sel = document.getElementById('filter-materi-matkul');
  if (sel) sel.value = String(matkulId);
  const search = document.getElementById('search-materi');
  if (search) search.value = '';
  resetMateriLimit();
  renderMateri();
  navigate('materi');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =====================================================
// 10. ADMIN HAPUS DATA (KONFIRMASI OK MERAH)
// =====================================================
async function deleteItem(table, id, event) {
  if (event) event.stopPropagation();
  if (!isAdmin) return;
  const sourceMap = {
    pengumuman: dataPengumuman,
    mata_kuliah: dataMatkul,
    materi: dataMateri,
    tugas: dataTugas,
    mahasiswa: dataMahasiswa
  };
  const found = (sourceMap[table] || []).find(item => item.id === id);
  const label = found?.judul || found?.nama_matkul || found?.nama || 'data ini';
  const msg = currentLang === 'en' ? `Delete "${label}"?` : `Yakin ingin menghapus "${label}"?`;
  const ok = await showConfirmDialog(msg, t('confirm_delete_title'), 'OK');
  if (!ok) return;

  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) return showToast('Gagal menghapus: ' + error.message, true);
  showToast(currentLang === 'en' ? 'Deleted' : 'Data dihapus');
  await loadAllData();
}

// =====================================================
// 11. RENDER: PENGUMUMAN
// =====================================================
function renderPengumuman() {
  if (typeof renderBirthdayBanner === 'function') {
    renderBirthdayBanner();
  } else {
    const today = getTodayMMDD();
    const birthdayPeople = dataMahasiswa.filter(m => (m.tanggal_lahir || '').trim() === today);
    const bdayBox = document.getElementById('birthday-container');
    if (bdayBox) {
      if (birthdayPeople.length > 0) {
        bdayBox.classList.remove('hidden');
        bdayBox.innerHTML = birthdayPeople.map(p => `
          <div class="rounded-[20px] p-4 bg-gradient-to-r from-[#FF9500] to-[#FF3B30] text-white shadow-sm flex items-center gap-3.5">
            <div class="w-11 h-11 rounded-full bg-white/20 flex items-center justify-center shrink-0 text-xl">🎉</div>
            <div class="min-w-0">
              <div class="text-[16px] font-semibold leading-snug break-words">${currentLang === 'en' ? 'Happy Birthday' : 'Selamat Ulang Tahun'}, ${escapeHtml(p.nama_panggilan || p.nama)}!</div>
            </div>
          </div>
        `).join('');
      } else {
        bdayBox.classList.add('hidden');
        bdayBox.innerHTML = '';
      }
    }
  }

  const list = document.getElementById('list-pengumuman');
  if (!list) return;

  if (dataPengumuman.length === 0) {
    list.innerHTML = `<div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">${t('no_pengumuman')}</div>`;
    return;
  }

  list.innerHTML = dataPengumuman.map(p => {
    const mk = dataMatkul.find(m => m.id === p.matkul_id);
    return `
      <article class="apple-card rounded-[20px] p-5 ${p.penting ? 'border-apple-red/35 dark:border-apple-red/40' : ''}">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap min-w-0">
            ${p.penting ? `<span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-apple-red/10 dark:bg-apple-red/20 text-apple-red">${currentLang === 'en' ? 'Important' : 'Penting'}</span>` : ''}
            ${mk ? `<span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue">${escapeHtml(mk.nama_matkul)}</span>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-[12px] text-apple-muted dark:text-apple-darkMuted">${formatTanggal(p.created_at)}</span>
            ${isAdmin ? `<button onclick="deleteItem('pengumuman', ${p.id}, event)" aria-label="Hapus" class="text-apple-muted dark:text-apple-darkMuted hover:text-apple-red transition"><i class="ph ph-trash text-[15px]"></i></button>` : ''}
          </div>
        </div>
        <h3 class="font-semibold text-apple-ink dark:text-apple-darkInk mt-2.5 text-[16px] tracking-tight break-words">${escapeHtml(p.judul)}</h3>
        <p class="text-[14px] text-apple-sub dark:text-apple-darkSub mt-1 whitespace-pre-line leading-relaxed break-words">${linkifyHtml(p.isi)}</p>
      </article>
    `;
  }).join('');
}

// =====================================================
// 12. FILTER SEMESTER & RENDER MATA KULIAH
// =====================================================
function renderSemesterPills() {
  const sems = getAvailableSemesters();
  const semStrs = sems.map(String);
  if (!semStrs.includes(String(matkulSemesterFilter))) {
    matkulSemesterFilter = semStrs[0] || '1';
  }
  if (!semStrs.includes(String(materiSemesterFilter))) {
    materiSemesterFilter = semStrs[0] || '1';
  }

  const buildPills = (activeVal, handlerName) => {
    const activeCls = 'bg-apple-ink dark:bg-white text-white dark:text-apple-ink shadow-sm';
    const inactiveCls = 'bg-white dark:bg-apple-darkCard text-apple-sub dark:text-apple-darkSub border border-black/[0.08] dark:border-white/[0.10] hover:text-apple-ink dark:hover:text-white';
    return sems.map(s => {
      const isAct = String(activeVal) === String(s);
      return `<button type="button" onclick="${handlerName}('${s}')" class="px-3.5 py-1.5 rounded-full text-[12px] font-semibold shrink-0 transition ${isAct ? activeCls : inactiveCls}">${t('semester')} ${s}</button>`;
    }).join('');
  };

  const mkEl = document.getElementById('filter-matkul-semester');
  const mtEl = document.getElementById('filter-materi-semester');
  if (mkEl) mkEl.innerHTML = buildPills(matkulSemesterFilter, 'setMatkulSemester');
  if (mtEl) mtEl.innerHTML = buildPills(materiSemesterFilter, 'setMateriSemester');
}

function setMatkulSemester(val) {
  matkulSemesterFilter = val;
  renderSemesterPills();
  renderMatkul();
}

function setMateriSemester(val) {
  materiSemesterFilter = val;
  renderSemesterPills();
  populateMatkulFilter();
  resetMateriLimit();
  renderMateri();
}

function renderMatkul() {
  const list = document.getElementById('list-matkul');
  if (!list) return;

  const items = matkulSemesterFilter === 'all'
    ? dataMatkul
    : dataMatkul.filter(m => String(m.semester) === String(matkulSemesterFilter));

  if (items.length === 0) {
    list.innerHTML = `<div class="sm:col-span-2 apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">${t('no_matkul')}</div>`;
    return;
  }

  list.innerHTML = items.map(m => {
    const wa = formatWaLink(m.no_telp_pj);
    const materiTotal = dataMateri.filter(mt => mt.matkul_id === m.id).length;
    return `
      <div class="apple-card rounded-[20px] p-5 flex flex-col justify-between gap-4 min-w-0">
        <div class="min-w-0">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              ${m.semester ? `<span class="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 text-apple-blue dark:text-apple-darkBlue mb-1.5">${t('semester')} ${escapeHtml(m.semester)}</span>` : ''}
              <h3 class="font-semibold text-apple-ink dark:text-apple-darkInk text-[16px] tracking-tight break-words">${escapeHtml(m.nama_matkul)}</h3>
            </div>
            ${isAdmin ? `<button onclick="deleteItem('mata_kuliah', ${m.id}, event)" aria-label="Hapus" class="text-apple-muted dark:text-apple-darkMuted hover:text-apple-red transition shrink-0"><i class="ph ph-trash text-[15px]"></i></button>` : ''}
          </div>
          ${m.nama_dosen ? `
            <p class="text-[13px] text-apple-sub dark:text-apple-darkSub mt-1 flex items-center gap-1.5">
              <i class="ph ph-user text-apple-muted dark:text-apple-darkMuted shrink-0"></i>
              <span class="truncate">${escapeHtml(m.nama_dosen)}</span>
            </p>
          ` : ''}
          <div class="flex flex-wrap gap-1.5 mt-3 text-[12px] text-apple-ink dark:text-apple-darkInk">
            ${m.hari ? `<span class="px-2.5 py-1 rounded-[8px] bg-apple-bg dark:bg-apple-darkSurface font-medium">${escapeHtml(m.hari)}</span>` : ''}
            ${m.jam ? `<span class="px-2.5 py-1 rounded-[8px] bg-apple-bg dark:bg-apple-darkSurface font-medium">${escapeHtml(m.jam)}</span>` : ''}
            ${m.ruang ? `<span class="px-2.5 py-1 rounded-[8px] bg-apple-bg dark:bg-apple-darkSurface font-medium">${escapeHtml(m.ruang)}</span>` : ''}
            ${materiTotal > 0 ? `
              <button type="button" onclick="openMateriForMatkul(${m.id}, ${m.semester || 'null'})"
                class="px-2.5 py-1 rounded-[8px] bg-apple-blue/10 dark:bg-apple-darkBlue/20 hover:bg-apple-blue/[0.18] text-apple-blue dark:text-apple-darkBlue font-semibold transition flex items-center gap-1">
                <i class="ph ph-book-open text-xs"></i> ${materiTotal} ${t('nav_materi')}
              </button>
            ` : ''}
          </div>
        </div>
        ${m.nama_pj ? `
          <div class="pt-3.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div class="text-[12px] min-w-0">
              <div class="text-apple-muted dark:text-apple-darkMuted">${t('pj_label')}</div>
              <div class="font-semibold text-apple-ink dark:text-apple-darkInk mt-0.5 truncate">${escapeHtml(m.nama_pj)}</div>
            </div>
            ${wa ? `
              <a href="${wa}" target="_blank" rel="noopener"
                class="px-3.5 py-1.5 rounded-full bg-apple-green/[0.12] dark:bg-apple-green/20 hover:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158] text-[12px] font-semibold flex items-center gap-1.5 transition shrink-0">
                <i class="ph-fill ph-whatsapp-logo text-sm"></i> ${t('chat_pj')}
              </a>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

// =====================================================
// 13. RENDER: MATERI & READER PDF (1 TOMBOL POPOUT + UNDUH ATAS)
// =====================================================
function resetMateriLimit() { materiVisibleLimit = 30; }
function loadMoreMateri() { materiVisibleLimit += 30; renderMateri(); }

function populateMatkulFilter() {
  const sel = document.getElementById('filter-materi-matkul');
  if (!sel) return;
  const prev = sel.value;
  const filteredMk = materiSemesterFilter === 'all'
    ? dataMatkul
    : dataMatkul.filter(m => String(m.semester) === String(materiSemesterFilter));

  sel.innerHTML = `<option value="all">${t('all_courses')} (${filteredMk.length})</option>` +
    filteredMk.map(m => {
      const semPrefix = materiSemesterFilter === 'all' && m.semester ? `[S${m.semester}] ` : '';
      return `<option value="${m.id}">${escapeHtml(semPrefix + m.nama_matkul)}</option>`;
    }).join('');

  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
  else sel.value = 'all';
}

function renderMateri() {
  const sel = document.getElementById('filter-materi-matkul');
  const searchEl = document.getElementById('search-materi');
  const list = document.getElementById('list-materi');
  const loadMoreWrap = document.getElementById('materi-load-more');
  if (!sel || !list) return;

  const matkulFilter = sel.value;
  const q = (searchEl?.value || '').trim().toLowerCase();
  const matkulMap = new Map(dataMatkul.map(m => [m.id, m]));

  const items = dataMateri.filter(item => {
    const mk = matkulMap.get(item.matkul_id);
    if (materiSemesterFilter !== 'all' && (!mk || String(mk.semester) !== String(materiSemesterFilter))) return false;
    if (matkulFilter !== 'all' && String(item.matkul_id) !== matkulFilter) return false;
    if (q) {
      const hay = `${item.judul || ''} ${item.deskripsi || ''} ${mk?.nama_matkul || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (items.length === 0) {
    loadMoreWrap?.classList.add('hidden');
    list.innerHTML = `<div class="apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">${t('no_materi')}</div>`;
    return;
  }

  const visible = items.slice(0, materiVisibleLimit);
  loadMoreWrap?.classList.toggle('hidden', items.length <= materiVisibleLimit);

  list.innerHTML = visible.map(item => {
    const mk = matkulMap.get(item.matkul_id);
    const semNum = mk?.semester ? Number(mk.semester) : null;
    return `
      <div class="apple-card rounded-[18px] p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${semNum ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-apple-bg dark:bg-apple-darkSurface text-apple-sub dark:text-apple-darkSub">Sem ${semNum}</span>` : ''}
            ${item.pertemuan ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-apple-ink dark:bg-white text-white dark:text-apple-ink">P${item.pertemuan}</span>` : ''}
            ${mk ? `<span class="text-[12px] font-medium text-apple-blue dark:text-apple-darkBlue">${escapeHtml(mk.nama_matkul)}</span>` : ''}
          </div>
          <h3 class="font-semibold text-apple-ink dark:text-apple-darkInk text-[15px] mt-1 break-words [overflow-wrap:anywhere]">${escapeHtml(item.judul)}</h3>
          ${item.deskripsi ? `<p class="text-[13px] text-apple-sub dark:text-apple-darkSub mt-0.5 break-words">${escapeHtml(item.deskripsi)}</p>` : ''}
        </div>
        <div class="flex items-center gap-2 shrink-0 flex-wrap">
          ${item.link_baca ? `
            <button type="button" onclick="openReaderByMateriId(${item.id})"
              class="px-3.5 py-2 rounded-full bg-apple-blue/10 dark:bg-apple-darkBlue/20 hover:bg-apple-blue/[0.18] text-apple-blue dark:text-apple-darkBlue text-[12px] font-semibold flex items-center gap-1.5 transition">
              <i class="ph ph-book-open"></i> ${t('read')}
            </button>
          ` : ''}
          ${item.link_download ? `
            <a href="${escapeHtml(item.link_download)}" target="_blank" rel="noopener"
              class="px-3.5 py-2 rounded-full bg-apple-ink dark:bg-white hover:bg-black dark:hover:bg-[#E5E5EA] text-white dark:text-apple-ink text-[12px] font-semibold flex items-center gap-1.5 transition">
              <i class="ph ph-download-simple"></i> ${t('download')}
            </a>
          ` : ''}
          ${isAdmin ? `<button onclick="deleteItem('materi', ${item.id}, event)" aria-label="Hapus" class="p-2 text-apple-muted dark:text-apple-darkMuted hover:text-apple-red transition"><i class="ph ph-trash text-[16px]"></i></button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function openReaderByMateriId(materiId) {
  const item = dataMateri.find(m => m.id === materiId);
  if (!item || !item.link_baca) return showToast('Tautan baca belum tersedia', true);
  const mk = dataMatkul.find(m => m.id === item.matkul_id);
  openReaderModal(
    item.judul || 'Dokumen Materi',
    mk?.nama_matkul || t('title_materi'),
    mk?.semester ? Number(mk.semester) : null,
    item.link_baca,
    item.link_download || ''
  );
}

function openReaderModal(title, subtitle, semester, url, downloadUrl = '') {
  if (!url) return showToast('Tautan belum tersedia', true);

  const metaParts = [];
  if (semester) metaParts.push(`${t('semester')} ${semester}`);
  if (subtitle) metaParts.push(subtitle);

  document.getElementById('reader-meta').textContent = metaParts.join(' · ') || 'Dossiq';
  document.getElementById('reader-title').textContent = title || 'Dokumen';
  document.getElementById('reader-external').href = url;
  document.getElementById('reader-download-btn').href = getDriveDownloadUrl(downloadUrl, url);

  const isDrive = /drive\.google\.com|docs\.google\.com/i.test(url);
  document.getElementById('reader-drive-shield')?.classList.toggle('hidden', !isDrive);

  document.getElementById('reader-loading').classList.remove('hidden');
  document.getElementById('reader-iframe').src = getDrivePreviewUrl(url);
  document.getElementById('reader-overlay').classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function handleReaderLoaded() {
  const iframe = document.getElementById('reader-iframe');
  if (iframe && iframe.src !== 'about:blank') {
    document.getElementById('reader-loading')?.classList.add('hidden');
  }
}

function closeReaderModal() {
  document.getElementById('reader-overlay')?.classList.add('hidden');
  const iframe = document.getElementById('reader-iframe');
  if (iframe) iframe.src = 'about:blank';
  const tugasHidden = document.getElementById('tugas-detail-overlay')?.classList.contains('hidden') !== false;
  if (tugasHidden) document.body.classList.remove('overflow-hidden');
}

// =====================================================
// 14. RENDER: ANGKATAN 2025
// =====================================================
function renderMahasiswa() {
  const q = (document.getElementById('search-mahasiswa')?.value || '').trim().toLowerCase();
  const countEl = document.getElementById('mahasiswa-count');
  const list = document.getElementById('list-mahasiswa');
  if (!list) return;

  const items = dataMahasiswa.filter(m =>
    (m.nama || '').toLowerCase().includes(q) ||
    (m.nama_panggilan || '').toLowerCase().includes(q) ||
    (m.nim || '').toLowerCase().includes(q) ||
    (m.bio || '').toLowerCase().includes(q)
  );

  if (countEl) countEl.textContent = `${dataMahasiswa.length} ${t('students_count')}`;

  if (items.length === 0) {
    list.innerHTML = `<div class="sm:col-span-2 lg:col-span-3 apple-card rounded-[20px] p-10 text-center text-[14px] text-apple-muted dark:text-apple-darkMuted">${t('no_a25')}</div>`;
    return;
  }

  list.innerHTML = items.map(m => {
    const wa = formatWaLink(m.no_wa);
    const displayName = String(m.nama_panggilan || '').trim() || m.nama || 'Mahasiswa';
    const hasNick = Boolean(String(m.nama_panggilan || '').trim() && String(m.nama_panggilan).trim() !== String(m.nama || '').trim());
    const bioPreview = String(m.bio || '').trim();
    const initials = displayName.split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
    return `
      <div onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal(${Number(m.id)})"
        class="apple-card rounded-[18px] p-3.5 flex items-center gap-3 min-w-0 cursor-pointer hover:border-apple-blue/35 active:scale-[0.99] transition">
        ${m.foto_url
          ? `<img src="${escapeHtml(m.foto_url)}" alt="${escapeHtml(displayName)}" class="w-11 h-11 rounded-full object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.12]" />`
          : `<div class="w-11 h-11 rounded-full bg-[#EFEFF4] dark:bg-apple-darkSurface text-apple-ink dark:text-apple-darkInk font-semibold text-[13px] flex items-center justify-center shrink-0">${escapeHtml(initials)}</div>`
        }
        <div class="min-w-0 flex-1">
          <div class="font-semibold text-apple-ink dark:text-apple-darkInk text-[14px] truncate">${escapeHtml(displayName)}</div>
          <div class="text-[11.5px] text-apple-sub dark:text-apple-darkSub truncate">${hasNick ? `${escapeHtml(m.nama)} · ` : ''}${escapeHtml(m.nim || '-')}</div>
          ${bioPreview
            ? `<div class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted mt-0.5 truncate">${escapeHtml(bioPreview)}</div>`
            : (m.tanggal_lahir ? `<div class="text-[11px] text-apple-muted dark:text-apple-darkMuted mt-0.5 flex items-center gap-1"><i class="ph ph-cake"></i> ${escapeHtml(formatBirthdayReadable(m.tanggal_lahir))}</div>` : '')
          }
        </div>
        ${wa ? `
          <a href="${wa}" target="_blank" rel="noopener" title="Chat WA" onclick="event.stopPropagation()"
            class="w-9 h-9 rounded-full bg-apple-green/[0.12] dark:bg-apple-green/20 hover:bg-apple-green/20 text-[#248A3D] dark:text-[#30D158] flex items-center justify-center transition shrink-0">
            <i class="ph-fill ph-whatsapp-logo text-[18px]"></i>
          </a>
        ` : ''}
      </div>
    `;
  }).join('');
}

// =====================================================
// 15. MODAL ADMIN (TERMASUK FORM TUGAS AUTOCOMPLETE + UPLOAD FILE)
// =====================================================
function matkulOptionsHtml(allowEmpty = false) {
  return (allowEmpty ? `<option value="">Umum (Tanpa Matkul)</option>` : '') +
    dataMatkul.map(m => `<option value="${m.id}">${escapeHtml((m.semester ? `[S${m.semester}] ` : '') + m.nama_matkul)}</option>`).join('');
}

function openModal(type) {
  if (!isAdmin) return;
  modalType = type;
  const title = document.getElementById('modal-title');
  const form = document.getElementById('modal-form');
  const lbl = 'text-[12px] font-medium text-apple-sub dark:text-apple-darkSub';

  if (type === 'pengumuman') {
    title.textContent = currentLang === 'en' ? 'Add Announcement' : 'Tambah Pengumuman';
    form.innerHTML = `
      <div><label class="${lbl}">Judul</label><input name="judul" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <div><label class="${lbl}">Mata Kuliah (Opsional)</label><select name="matkul_id" class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]">${matkulOptionsHtml(true)}</select></div>
      <div><label class="${lbl}">Isi Pengumuman</label><textarea name="isi" required rows="3" class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]"></textarea></div>
      <label class="flex items-center gap-2 text-[14px] text-apple-ink dark:text-apple-darkInk"><input type="checkbox" name="penting" class="rounded accent-apple-blue" /> Tandai sebagai Penting</label>
      <button id="modal-submit-btn" type="submit" class="w-full py-3 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[15px] transition">${t('save')}</button>
    `;
  } else if (type === 'matkul') {
    title.textContent = currentLang === 'en' ? 'Add Course' : 'Tambah Mata Kuliah';
    form.innerHTML = `
      <div class="grid grid-cols-4 gap-2">
        <div><label class="${lbl}">Sem.</label><input name="semester" type="number" min="1" max="8" value="4" required class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
        <div class="col-span-3"><label class="${lbl}">Nama Mata Kuliah</label><input name="nama_matkul" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      </div>
      <div><label class="${lbl}">Nama Dosen</label><input name="nama_dosen" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <div class="grid grid-cols-3 gap-2">
        <div><label class="${lbl}">Hari</label><input name="hari" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
        <div><label class="${lbl}">Jam</label><input name="jam" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
        <div><label class="${lbl}">Ruang</label><input name="ruang" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="${lbl}">Nama PJ</label><input name="nama_pj" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
        <div><label class="${lbl}">No. Telp PJ</label><input name="no_telp_pj" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
      </div>
      <button id="modal-submit-btn" type="submit" class="w-full py-3 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[15px] transition">${t('save')}</button>
    `;
  } else if (type === 'materi') {
    title.textContent = currentLang === 'en' ? 'Add Material' : 'Tambah Materi';
    form.innerHTML = `
      <div><label class="${lbl}">Mata Kuliah</label><select name="matkul_id" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]">${matkulOptionsHtml(false)}</select></div>
      <div class="grid grid-cols-4 gap-2">
        <div><label class="${lbl}">Pert.</label><input name="pertemuan" type="number" min="1" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
        <div class="col-span-3"><label class="${lbl}">Judul Materi</label><input name="judul" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      </div>
      <div><label class="${lbl}">Deskripsi Singkat</label><input name="deskripsi" class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <div><label class="${lbl}">Link Baca (Google Drive)</label><input name="link_baca" type="url" class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <div><label class="${lbl}">Link Download</label><input name="link_download" type="url" class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <button id="modal-submit-btn" type="submit" class="w-full py-3 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[15px] transition">${t('save')}</button>
    `;
  } else if (type === 'tugas') {
    title.textContent = currentLang === 'en' ? 'Add Task' : 'Tambah Tugas';
    form.innerHTML = `
      <div class="relative">
        <label class="${lbl}">Mata Kuliah</label>
        <input type="hidden" name="matkul_id" id="tugas-matkul-id" />
        <input type="text" id="tugas-matkul-search" autocomplete="off" required
          oninput="handleTugasMatkulAutocomplete(this.value)"
          onfocus="handleTugasMatkulAutocomplete(this.value)"
          class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" />
        <div id="tugas-matkul-dropdown" class="hidden absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-[14px] bg-white dark:bg-[#252528] border border-black/[0.10] dark:border-white/[0.12] shadow-xl p-1"></div>
      </div>
      <div>
        <label class="${lbl}">Judul Tugas</label>
        <input name="judul" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" />
      </div>
      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label class="${lbl}">Tipe</label>
          <select name="tipe" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]">
            <option value="individu">Individu</option>
            <option value="kelompok">Kelompok</option>
          </select>
        </div>
        <div>
          <label class="${lbl}">Deadline</label>
          <input name="deadline" type="datetime-local" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[13.5px]" />
        </div>
      </div>
      <div>
        <label class="${lbl}">Deskripsi (Opsional)</label>
        <textarea name="deskripsi" rows="2" class="apple-input mt-1 w-full px-3.5 py-2 rounded-[12px] text-[14px]"></textarea>
      </div>
      <div>
        <label class="${lbl}">Lampiran File Soal (Semua format, opsional)</label>
        <input id="tugas-file-input" type="file" onchange="handleTugasFileChange(this)"
          class="mt-1 block w-full text-[13px] text-apple-sub dark:text-apple-darkSub file:mr-3 file:py-2 file:px-3.5 file:rounded-full file:border-0 file:text-[12px] file:font-semibold file:bg-apple-blue/12 file:text-apple-blue dark:file:bg-apple-darkBlue/25 dark:file:text-apple-darkBlue hover:file:bg-apple-blue/20 cursor-pointer" />
        <div id="tugas-file-preview" class="hidden mt-2"></div>
      </div>
      <button id="modal-submit-btn" type="submit" class="w-full py-3 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[15px] transition disabled:opacity-60">${t('save')}</button>
    `;
  } else if (type === 'mahasiswa') {
    title.textContent = currentLang === 'en' ? 'Add Student' : 'Tambah Mahasiswa';
    form.innerHTML = `
      <div><label class="${lbl}">Nama Lengkap</label><input name="nama" required class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="${lbl}">NIM</label><input name="nim" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
        <div><label class="${lbl}">Tgl Lahir (MM-DD)</label><input name="tanggal_lahir" class="apple-input mt-1 w-full px-3 py-2.5 rounded-[12px] text-[14px]" /></div>
      </div>
      <div><label class="${lbl}">No. WhatsApp (Opsional)</label><input name="no_wa" class="apple-input mt-1 w-full px-3.5 py-2.5 rounded-[12px] text-[14px]" /></div>
      <button id="modal-submit-btn" type="submit" class="w-full py-3 rounded-[12px] bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white font-semibold text-[15px] transition">${t('save')}</button>
    `;
  }

  document.getElementById('modal-overlay').classList.remove('hidden');
}

function handleTugasMatkulAutocomplete(query) {
  const dd = document.getElementById('tugas-matkul-dropdown');
  const hiddenId = document.getElementById('tugas-matkul-id');
  if (!dd || !hiddenId) return;

  const q = String(query || '').trim().toLowerCase();
  hiddenId.value = '';

  const matches = dataMatkul.filter(m => !q || (m.nama_matkul || '').toLowerCase().includes(q)).slice(0, 12);

  if (matches.length === 0) {
    dd.innerHTML = `<div class="px-3 py-2 text-[12.5px] text-apple-muted">Mata kuliah tidak ditemukan</div>`;
  } else {
    dd.innerHTML = matches.map(m => `
      <button type="button" data-mk-id="${m.id}" onclick="selectTugasMatkul(${m.id})"
        class="w-full px-3 py-2 rounded-[10px] hover:bg-apple-blue/10 text-left flex items-center justify-between gap-2 transition">
        <span class="text-[13.5px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(m.nama_matkul)}</span>
        ${m.semester ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.10] text-apple-sub shrink-0">S${m.semester}</span>` : ''}
      </button>
    `).join('');
  }
  dd.classList.remove('hidden');
}

function selectTugasMatkul(id) {
  const mk = dataMatkul.find(m => m.id === id);
  const hiddenId = document.getElementById('tugas-matkul-id');
  const searchEl = document.getElementById('tugas-matkul-search');
  const dd = document.getElementById('tugas-matkul-dropdown');
  if (hiddenId) hiddenId.value = String(id);
  if (searchEl && mk) searchEl.value = mk.nama_matkul;
  if (dd) dd.classList.add('hidden');
}

function handleTugasFileChange(input) {
  const preview = document.getElementById('tugas-file-preview');
  if (!preview) return;
  const file = input?.files?.[0];
  if (!file) {
    preview.classList.add('hidden');
    preview.innerHTML = '';
    return;
  }
  preview.classList.remove('hidden');
  preview.innerHTML = `
    <div class="relative flex items-center gap-2.5 pl-3 pr-9 py-2.5 rounded-[12px] bg-apple-bg dark:bg-apple-darkSurface border border-black/[0.08] dark:border-white/[0.10]">
      <i class="ph-fill ph-file-text text-[18px] text-apple-blue dark:text-apple-darkBlue shrink-0"></i>
      <div class="min-w-0 flex-1">
        <div class="text-[13px] font-medium text-apple-ink dark:text-apple-darkInk truncate">${escapeHtml(file.name)}</div>
        <div class="text-[11px] text-apple-muted dark:text-apple-darkMuted">${formatFileSize(file.size)}</div>
      </div>
      <button type="button" onclick="clearTugasFileInput()" aria-label="Hapus file"
        class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/[0.08] dark:bg-white/[0.14] hover:bg-apple-red hover:text-white text-apple-sub dark:text-apple-darkSub flex items-center justify-center transition">
        <i class="ph-bold ph-x text-[11px]"></i>
      </button>
    </div>
  `;
}

function clearTugasFileInput() {
  const input = document.getElementById('tugas-file-input');
  if (input) input.value = '';
  const preview = document.getElementById('tugas-file-preview');
  if (preview) {
    preview.classList.add('hidden');
    preview.innerHTML = '';
  }
}

function closeModal() {
  document.getElementById('modal-overlay')?.classList.add('hidden');
}

async function handleModalSubmit(e) {
  e.preventDefault();
  const submitBtn = document.getElementById('modal-submit-btn');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const fd = new FormData(e.target);
    const obj = Object.fromEntries(fd.entries());

    if (modalType === 'pengumuman') {
      obj.matkul_id = obj.matkul_id ? Number(obj.matkul_id) : null;
      obj.penting = fd.get('penting') === 'on';
    } else if (modalType === 'matkul') {
      obj.semester = obj.semester ? Number(obj.semester) : null;
    } else if (modalType === 'materi') {
      obj.matkul_id = Number(obj.matkul_id);
      obj.pertemuan = obj.pertemuan ? Number(obj.pertemuan) : null;
    } else if (modalType === 'tugas') {
      if (!obj.matkul_id) {
        const typed = (document.getElementById('tugas-matkul-search')?.value || '').trim().toLowerCase();
        const exact = dataMatkul.find(m => m.nama_matkul.toLowerCase() === typed)
          || dataMatkul.find(m => m.nama_matkul.toLowerCase().includes(typed));
        if (exact) obj.matkul_id = exact.id;
        else throw new Error('Pilih mata kuliah dari daftar pilihan.');
      } else {
        obj.matkul_id = Number(obj.matkul_id);
      }
      obj.deadline = obj.deadline ? new Date(obj.deadline).toISOString() : null;

      // Upload file soal ke Supabase Storage bucket "tugas-files" jika dipilih
      const fileInput = document.getElementById('tugas-file-input');
      const file = fileInput?.files?.[0];
      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${Date.now()}_${safeName}`;
        const { error: upErr } = await sb.storage.from('tugas-files').upload(path, file, { upsert: false });
        if (upErr) throw new Error('Gagal mengunggah file: ' + upErr.message);
        const { data: pub } = sb.storage.from('tugas-files').getPublicUrl(path);
        obj.file_url = pub?.publicUrl || null;
        obj.file_name = file.name;
        obj.file_size = file.size;
      }
    } else if (modalType === 'mahasiswa') {
      obj.nim = obj.nim || null;
      obj.email = obj.nim ? `${obj.nim.slice(-2)}@dossiq.app` : null;
    }

    const tableMap = {
      pengumuman: 'pengumuman',
      matkul: 'mata_kuliah',
      materi: 'materi',
      tugas: 'tugas',
      mahasiswa: 'mahasiswa'
    };

    const { error } = await sb.from(tableMap[modalType]).insert([obj]);
    if (error) throw new Error(error.message);

    closeModal();
    showToast(currentLang === 'en' ? 'Added successfully' : 'Berhasil ditambahkan');
    await loadAllData();
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan', true);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

// =====================================================
// 16. GLOBAL LISTENERS & BOOTSTRAP
// =====================================================
document.addEventListener('click', (e) => {
  const pop = document.getElementById('chat-action-popover');
  if (pop && !pop.classList.contains('hidden') && !pop.contains(e.target)) {
    if (typeof closeChatActionPopover === 'function') closeChatActionPopover();
  }

  const mkDd = document.getElementById('tugas-matkul-dropdown');
  const mkInp = document.getElementById('tugas-matkul-search');
  if (mkDd && !mkDd.classList.contains('hidden') && !mkDd.contains(e.target) && e.target !== mkInp) {
    mkDd.classList.add('hidden');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!document.getElementById('chat-view-once-overlay')?.classList.contains('hidden') && typeof closeViewOnceModal === 'function') closeViewOnceModal();
  else if (!document.getElementById('chat-media-lightbox')?.classList.contains('hidden') && typeof closeChatMediaLightbox === 'function') closeChatMediaLightbox();
  else if (!document.getElementById('chat-sticker-maker-overlay')?.classList.contains('hidden') && typeof closeStickerMakerModal === 'function') closeStickerMakerModal();
  else if (!document.getElementById('chat-sticker-preview-overlay')?.classList.contains('hidden') && typeof closeStickerPreviewSheet === 'function') closeStickerPreviewSheet();
  else if (!document.getElementById('avatar-lightbox-overlay')?.classList.contains('hidden') && typeof closeAvatarLightbox === 'function') closeAvatarLightbox();
  else if (!document.getElementById('chat-delete-overlay')?.classList.contains('hidden') && typeof closeChatDeleteModal === 'function') closeChatDeleteModal();
  else if (!document.getElementById('chat-action-sheet-overlay')?.classList.contains('hidden') && typeof closeChatActionSheet === 'function') closeChatActionSheet();
  else if (!document.getElementById('chat-poll-voters-overlay')?.classList.contains('hidden') && typeof closePollVotersModal === 'function') closePollVotersModal();
  else if (!document.getElementById('chat-poll-overlay')?.classList.contains('hidden') && typeof closeCreatePollModal === 'function') closeCreatePollModal();
  else if (!document.getElementById('confirm-overlay')?.classList.contains('hidden')) closeConfirmDialog(false);
  else if (!document.getElementById('birthday-story-overlay')?.classList.contains('hidden') && typeof closeBirthdayStoryModal === 'function') closeBirthdayStoryModal();
  else if (!document.getElementById('edit-profile-overlay')?.classList.contains('hidden') && typeof closeEditMyProfileModal === 'function') closeEditMyProfileModal();
  else if (!document.getElementById('edit-group-overlay')?.classList.contains('hidden') && typeof closeEditGroupModal === 'function') closeEditGroupModal();
  else if (!document.getElementById('user-profile-overlay')?.classList.contains('hidden') && typeof closeUserProfileModal === 'function') closeUserProfileModal();
  else if (!document.getElementById('submitter-overlay')?.classList.contains('hidden') && typeof closeSubmitterModal === 'function') closeSubmitterModal();
  else if (!document.getElementById('rename-overlay')?.classList.contains('hidden') && typeof closeRenameModal === 'function') closeRenameModal();
  else if (!document.getElementById('share-overlay')?.classList.contains('hidden') && typeof closeShareModal === 'function') closeShareModal();
  else if (!document.getElementById('settings-overlay')?.classList.contains('hidden')) closeSettingsModal();
  else if (!document.getElementById('reset-overlay')?.classList.contains('hidden')) closeResetPasswordModal();
  else if (!document.getElementById('reader-overlay')?.classList.contains('hidden')) closeReaderModal();
  else if (!document.getElementById('tugas-detail-overlay')?.classList.contains('hidden') && typeof closeTugasDetailModal === 'function') closeTugasDetailModal();
  else if (!document.getElementById('side-drawer-overlay')?.classList.contains('hidden')) closeSideDrawer();
  else if (!document.getElementById('modal-overlay')?.classList.contains('hidden')) closeModal();
});

document.addEventListener('DOMContentLoaded', async () => {
  applyThemeUI();
  applyLanguageUI();

  const { data: { session } } = await sb.auth.getSession();
  if (session?.user) {
    currentUser = session.user;
  }

  const params = new URLSearchParams(window.location.search);
  const shareCode = params.get('share');
  if (shareCode && typeof openSharedChatView === 'function') {
    await openSharedChatView(shareCode);
    return;
  }

  if (currentUser) {
    await enterApp();
  }
});

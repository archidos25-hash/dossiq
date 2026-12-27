/* =====================================================
   DOSSIQ V2 — NOTIF.JS
   - Web Push Notification (iOS PWA, Android, Desktop)
   - Notifikasi Real-Time Tugas, Materi, Pengumuman, & Diskusi Kelompok
   - Efek Suara Chat ala WA (Web Audio API, tanpa file eksternal)
   - Panel Kontrol Notifikasi & Tombol Tes di Modal Pengaturan
   ===================================================== */

const DOSSIQ_VAPID_PUBLIC_KEY = 'BCD9dDm3u0w3LA1ephQaU7xxtE4SPWQpJN2ZUhdXnjdKsOmgsXudn1gV2h6pDB5N9hBTo7-grhNAenRBZxounKs';
const DOSSIQ_SOUND_KEY = 'dossiq_notif_sound';

let notifSwReg = null;
let notifGlobalChannel = null;
let notifAudioCtx = null;
let notifBannerTimer = null;
let lastAdminModalSubmitAt = 0;
let notifSeenEvents = new Set();
let notifDeepLinkHandled = false;

// =====================================================
// 1. HELPER ENDPOINT & DETEKSI PERANGKAT (iOS PWA)
// =====================================================
function getNotifEndpoint() {
  if (typeof AI_ENDPOINT !== 'undefined' && AI_ENDPOINT) {
    return String(AI_ENDPOINT).replace(/\/tanya-dossiq\/?$/i, '/kirim-notif');
  }
  if (typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL) {
    return String(SUPABASE_URL).replace(/\/+$/, '') + '/functions/v1/kirim-notif';
  }
  if (typeof sb !== 'undefined' && sb && sb.supabaseUrl) {
    return String(sb.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/kirim-notif';
  }
  return '';
}

function isIosDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandalonePwa() {
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );
}

function isPushSupported() {
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const out = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    out[i] = rawData.charCodeAt(i);
  }
  return out;
}

function isNotifSoundEnabled() {
  try {
    return localStorage.getItem(DOSSIQ_SOUND_KEY) !== 'off';
  } catch (_) {
    return true;
  }
}

function setNotifSoundEnabled(enabled) {
  try {
    localStorage.setItem(DOSSIQ_SOUND_KEY, enabled ? 'on' : 'off');
  } catch (_) {}
  updateNotifSettingsUi();
  if (enabled) {
    playDossiqNotifSound('chat');
  }
}

// =====================================================
// 2. EFEK SUARA CHAT ALA WA (WEB AUDIO API)
// =====================================================
function unlockNotifAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!notifAudioCtx) {
      notifAudioCtx = new AudioCtx();
    }
    if (notifAudioCtx.state === 'suspended') {
      notifAudioCtx.resume().catch(() => {});
    }
  } catch (_) {}
}

function playDossiqNotifSound(kind = 'chat') {
  if (!isNotifSoundEnabled()) return;
  try {
    unlockNotifAudio();
    if (!notifAudioCtx) return;

    const ctx = notifAudioCtx;
    const now = ctx.currentTime;

    if (kind === 'chat_soft') {
      // Nada lembut saat sedang membuka ruang diskusi (seperti pop pesan masuk WA)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.08);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      return;
    }

    if (kind === 'info') {
      // Nada cerah untuk tugas / materi / pengumuman baru
      const notes = [
        { freq: 659.25, start: 0, dur: 0.18, vol: 0.15 },
        { freq: 987.77, start: 0.09, dur: 0.28, vol: 0.17 }
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.vol, now + n.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
      if (navigator.vibrate) {
        try { navigator.vibrate([70, 40, 70]); } catch (_) {}
      }
      return;
    }

    // Default 'chat': Nada 2 ketukan khas pesan masuk WA ("ting-ting" jernih)
    const notes = [
      { freq: 880, start: 0, dur: 0.14, vol: 0.18 },
      { freq: 1174.66, start: 0.11, dur: 0.24, vol: 0.20 }
    ];
    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.linearRampToValueAtTime(n.vol, now + n.start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    });

    if (navigator.vibrate) {
      try { navigator.vibrate([90, 50, 90]); } catch (_) {}
    }
  } catch (_) {}
}

// =====================================================
// 3. SERVICE WORKER & LANGGANAN WEB PUSH (SUPABASE)
// =====================================================
async function registerDossiqServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    notifSwReg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    notifSwReg.update().catch(() => {});
    return notifSwReg;
  } catch (err) {
    console.error('[Dossiq Notif] SW register error:', err);
    return null;
  }
}

async function getCurrentPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const reg = notifSwReg || (await navigator.serviceWorker.ready);
    notifSwReg = reg;
    return await reg.pushManager.getSubscription();
  } catch (_) {
    return null;
  }
}

async function savePushSubscriptionToDb(subscription) {
  if (!subscription || typeof sb === 'undefined') return false;
  let user = typeof currentUser !== 'undefined' ? currentUser : null;
  if (!user) {
    const { data: { session } } = await sb.auth.getSession();
    user = session?.user || null;
  }
  if (!user) return false;

  const subJson = subscription.toJSON();
  const endpoint = subJson?.endpoint;
  const p256dh = subJson?.keys?.p256dh;
  const auth = subJson?.keys?.auth;
  if (!endpoint || !p256dh || !auth) return false;

  const email = String(
    (typeof currentMahasiswa !== 'undefined' && currentMahasiswa?.email) ||
    user.email ||
    ''
  ).trim().toLowerCase();

  const { error } = await sb
    .from('push_subscriptions')
    .upsert([{
      user_id: user.id,
      email,
      endpoint,
      p256dh,
      auth,
      user_agent: (navigator.userAgent || '').slice(0, 240),
      updated_at: new Date().toISOString()
    }], { onConflict: 'endpoint' });

  if (error) {
    console.error('[Dossiq Notif] savePushSubscriptionToDb error:', error);
    window.__dossiqLastSubError = error.message || 'DB error';
    return false;
  }
  window.__dossiqLastSubError = '';
  return true;
}

async function syncExistingPushSubscription() {
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  const sub = await getCurrentPushSubscription();
  if (sub) {
    await savePushSubscriptionToDb(sub);
  }
}

async function enableDossiqPushNotifications() {
  const isEn = typeof currentLang !== 'undefined' && currentLang === 'en';
  unlockNotifAudio();

  if (isIosDevice() && !isStandalonePwa()) {
    showToast(
      isEn
        ? 'On iPhone, tap Share -> Add to Home Screen first, then open Dossiq from that icon.'
        : 'Khusus iPhone: ketuk Bagikan -> Tambah ke Layar Utama dulu, lalu buka Dossiq dari ikonnya.',
      true
    );
    updateNotifSettingsUi();
    return;
  }

  if (!isPushSupported()) {
    showToast(
      isEn
        ? 'Push notifications are not supported in this browser.'
        : 'Browser ini belum mendukung notifikasi push.',
      true
    );
    return;
  }

  const btn = document.getElementById('notif-toggle-btn');
  if (btn) btn.disabled = true;

  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      showToast(
        isEn
          ? 'Notification permission was denied.'
          : 'Izin notifikasi ditolak. Aktifkan lewat pengaturan browser/HP.',
        true
      );
      updateNotifSettingsUi();
      return;
    }

    const reg = notifSwReg || (await registerDossiqServiceWorker()) || (await navigator.serviceWorker.ready);
    notifSwReg = reg;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(DOSSIQ_VAPID_PUBLIC_KEY)
      });
    }

    const saved = await savePushSubscriptionToDb(sub);
    if (!saved) {
      throw new Error(isEn ? 'Failed to save device subscription.' : 'Gagal menyimpan perangkat ke server.');
    }

    playDossiqNotifSound('info');
    showToast(isEn ? 'Notifications enabled!' : 'Notifikasi HP berhasil diaktifkan!');
  } catch (err) {
    console.error('[Dossiq Notif] enable error:', err);
    showToast(
      (isEn ? 'Failed to enable notifications: ' : 'Gagal mengaktifkan notifikasi: ') + (err?.message || ''),
      true
    );
  } finally {
    if (btn) btn.disabled = false;
    updateNotifSettingsUi();
  }
}

async function disableDossiqPushNotifications() {
  const isEn = typeof currentLang !== 'undefined' && currentLang === 'en';
  const btn = document.getElementById('notif-toggle-btn');
  if (btn) btn.disabled = true;

  try {
    const sub = await getCurrentPushSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
      if (typeof sb !== 'undefined' && endpoint) {
        await sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
      }
    }
    showToast(isEn ? 'Notifications disabled' : 'Notifikasi HP dinonaktifkan');
  } catch (err) {
    showToast(err?.message || 'Gagal mematikan notifikasi', true);
  } finally {
    if (btn) btn.disabled = false;
    updateNotifSettingsUi();
  }
}

async function toggleDossiqPushNotifications() {
  const sub = await getCurrentPushSubscription();
  if (sub && Notification.permission === 'granted') {
    await disableDossiqPushNotifications();
  } else {
    await enableDossiqPushNotifications();
  }
}

async function sendTestSelfNotification() {
  const isEn = typeof currentLang !== 'undefined' && currentLang === 'en';
  unlockNotifAudio();

  const sub = await getCurrentPushSubscription();
  if (!sub || Notification.permission !== 'granted') {
    showToast(
      isEn ? 'Enable notifications first.' : 'Aktifkan notifikasi HP terlebih dahulu.',
      true
    );
    return;
  }

  const btn = document.getElementById('notif-test-btn');
  if (btn) btn.disabled = true;

  try {
    await savePushSubscriptionToDb(sub);
    const res = await sendPushViaEdge('test_self', {
      title: 'Dossiq',
      body: isEn
        ? 'Push notifications are active on this device!'
        : 'Notifikasi Dossiq sudah aktif di perangkat ini!',
      url: './?notif_sec=pengumuman',
      tag: 'dossiq-test'
    });
    playDossiqNotifSound('chat');
    if (res?.sent > 0) {
      showToast(isEn ? 'Test notification sent!' : 'Notifikasi tes terkirim! Cek bar notifikasi HP.');
    } else {
      const detail = res?.failed_detail
        ? res.failed_detail
        : (res?.error || `sent=${res?.sent ?? '?'}, total=${res?.total ?? '?'}`);
      showToast(
        (isEn ? 'Push failed: ' : 'Push gagal: ') + detail,
        true
      );
    }
  } catch (err) {
    showToast((isEn ? 'Test failed: ' : 'Tes gagal: ') + (err?.message || ''), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

// =====================================================
// 4. PEMANGGIL EDGE FUNCTION `kirim-notif`
// =====================================================
async function sendPushViaEdge(type, payload = {}) {
  const endpoint = getNotifEndpoint();
  if (!endpoint || typeof sb === 'undefined') return null;

  const { data: { session } } = await sb.auth.getSession();
  if (!session?.access_token) return null;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${session.access_token}`
    },
    body: JSON.stringify({ type, ...payload })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
  }
  return data;
}

// Dipanggil dari tugas.js setiap kali pesan baru dikirim di Diskusi Kelompok
async function notifyGroupChatSent({ kelompokId, tugasId, groupName, senderName, messageText }) {
  if (!kelompokId || !messageText) return;
  try {
    const shortBody = `${senderName || 'Teman'}: ${String(messageText).trim().slice(0, 140)}`;
    const targetUrl = tugasId
      ? `./?notif_sec=tugas&notif_tugas=${encodeURIComponent(tugasId)}&notif_tab=diskusi`
      : './?notif_sec=tugas';

    await sendPushViaEdge('group_chat', {
      kelompok_id: Number(kelompokId),
      tugas_id: tugasId ? Number(tugasId) : null,
      title: groupName ? `Diskusi · ${groupName}` : 'Diskusi Kelompok Dossiq',
      body: shortBody,
      url: targetUrl,
      tag: `dossiq-chat-${kelompokId}`
    });
  } catch (err) {
    console.warn('[Dossiq Notif] notifyGroupChatSent skipped:', err?.message || err);
  }
}

// Dipanggil dari tugas.js saat membuat kelompok / mengundang anggota / ada yang bergabung
async function notifyGroupEvent({ kelompokId, tugasId, targetEmails = [], title, body }) {
  if (!kelompokId || !Array.isArray(targetEmails) || targetEmails.length === 0) return;
  try {
    const targetUrl = tugasId
      ? `./?notif_sec=tugas&notif_tugas=${encodeURIComponent(tugasId)}&notif_tab=kelompok`
      : './?notif_sec=kelompok';

    await sendPushViaEdge('group_event', {
      kelompok_id: Number(kelompokId),
      tugas_id: tugasId ? Number(tugasId) : null,
      target_emails: targetEmails,
      title: title || 'Kelompok Dossiq',
      body: body || 'Ada pembaruan di kelompokmu.',
      url: targetUrl,
      tag: `dossiq-group-${kelompokId}`
    });
  } catch (err) {
    console.warn('[Dossiq Notif] notifyGroupEvent skipped:', err?.message || err);
  }
}

// =====================================================
// 5. BANNER NOTIFIKASI DALAM APLIKASI (GAYA APPLE)
// =====================================================
function ensureInAppNotifBanner() {
  let el = document.getElementById('dossiq-notif-banner');
  if (el) return el;

  el = document.createElement('button');
  el.id = 'dossiq-notif-banner';
  el.type = 'button';
  el.className = 'fixed left-1/2 -translate-x-1/2 z-[115] hidden w-[92vw] max-w-md px-3.5 py-3 rounded-[18px] bg-white/95 dark:bg-[#1E1E22]/95 border border-black/[0.08] dark:border-white/[0.14] shadow-2xl backdrop-blur-xl text-left flex items-center gap-3 transition-all duration-200 active:scale-[0.98]';
  el.style.top = 'max(1rem, calc(env(safe-area-inset-top, 0px) + 0.6rem))';
  document.body.appendChild(el);
  return el;
}

function showInAppNotifBanner({ title, body, icon = 'ph-bell-ringing', onClick = null }) {
  const el = ensureInAppNotifBanner();
  const safeTitle = typeof escapeHtml === 'function' ? escapeHtml(title || 'Dossiq') : String(title || 'Dossiq');
  const safeBody = typeof escapeHtml === 'function' ? escapeHtml(body || '') : String(body || '');

  el.innerHTML = `
    <div class="w-9 h-9 rounded-[11px] bg-apple-blue/12 dark:bg-apple-darkBlue/25 text-apple-blue dark:text-apple-darkBlue flex items-center justify-center shrink-0">
      <i class="ph-fill ${icon} text-[19px]"></i>
    </div>
    <div class="min-w-0 flex-1">
      <div class="text-[12.5px] font-bold text-apple-ink dark:text-apple-darkInk truncate">${safeTitle}</div>
      <div class="text-[12px] text-apple-sub dark:text-apple-darkSub line-clamp-2 leading-snug mt-0.5">${safeBody}</div>
    </div>
    <i class="ph-bold ph-caret-right text-[14px] text-apple-muted shrink-0"></i>
  `;

  el.onclick = () => {
    el.classList.add('hidden');
    if (notifBannerTimer) clearTimeout(notifBannerTimer);
    if (typeof onClick === 'function') onClick();
  };

  el.classList.remove('hidden');
  if (notifBannerTimer) clearTimeout(notifBannerTimer);
  notifBannerTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 5500);
}

// =====================================================
// 6. REALTIME GLOBAL (TUGAS, MATERI, PENGUMUMAN, CHAT)
// =====================================================
function stopDossiqNotifRealtime() {
  if (notifGlobalChannel && typeof sb !== 'undefined') {
    try { sb.removeChannel(notifGlobalChannel); } catch (_) {}
  }
  notifGlobalChannel = null;
}

function startDossiqNotifRealtime() {
  if (typeof sb === 'undefined') return;
  stopDossiqNotifRealtime();

  notifGlobalChannel = sb
    .channel('dossiq-global-notifications')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'tugas' },
      (payload) => handleRealtimeAcademicInsert('tugas', payload?.new)
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'materi' },
      (payload) => handleRealtimeAcademicInsert('materi', payload?.new)
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'pengumuman' },
      (payload) => handleRealtimeAcademicInsert('pengumuman', payload?.new)
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'tugas_kelompok_chat' },
      (payload) => handleRealtimeGroupChatInsert(payload?.new)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tugas_kelompok' },
      () => handleRealtimeKelompokSync()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tugas_kelompok_anggota' },
      (payload) => handleRealtimeKelompokMemberChange(payload)
    )
    .subscribe();
}

async function handleRealtimeAcademicInsert(table, row) {
  if (!row) return;
  const eventKey = `${table}:${row.id || ''}`;
  if (notifSeenEvents.has(eventKey)) return;
  notifSeenEvents.add(eventKey);

  const mk = (typeof dataMatkul !== 'undefined' && row.matkul_id)
    ? dataMatkul.find(m => String(m.id) === String(row.matkul_id))
    : null;
  const mkPrefix = mk?.nama_matkul ? `[${mk.nama_matkul}] ` : '';

  let title = 'Dossiq';
  let body = '';
  let targetSec = table;
  let icon = 'ph-bell-ringing';

  if (table === 'tugas') {
    title = 'Tugas Baru';
    body = `${mkPrefix}${row.judul || 'Tugas baru ditambahkan'}`;
    icon = 'ph-check-circle';
  } else if (table === 'materi') {
    title = 'Materi Baru';
    const pert = row.pertemuan ? `P${row.pertemuan} · ` : '';
    body = `${mkPrefix}${pert}${row.judul || 'Materi baru diunggah'}`;
    icon = 'ph-book-open';
  } else if (table === 'pengumuman') {
    title = row.penting ? 'Pengumuman Penting' : 'Pengumuman Baru';
    body = row.judul || String(row.isi || '').slice(0, 120);
    icon = 'ph-megaphone';
  }

  const isRecentAdminUpload =
    typeof isAdmin !== 'undefined' &&
    isAdmin &&
    (Date.now() - lastAdminModalSubmitAt < 20000);

  if (isRecentAdminUpload) {
    // Admin baru saja mengunggah data -> kirim push ke semua mahasiswa yang mengaktifkan notif
    try {
      const url = `./?notif_sec=${encodeURIComponent(targetSec)}`;
      const res = await sendPushViaEdge('broadcast_admin', {
        title,
        body,
        url,
        tag: `dossiq-${table}-${row.id || Date.now()}`,
        tugas_id: table === 'tugas' ? row.id : null
      });
      if (res && res.sent > 0 && typeof showToast === 'function') {
        const isEn = typeof currentLang !== 'undefined' && currentLang === 'en';
        showToast(
          isEn
            ? `Notification sent to ${res.sent} device(s)`
            : `Notifikasi terkirim ke ${res.sent} perangkat`
        );
      }
    } catch (err) {
      console.warn('[Dossiq Notif] broadcast_admin error:', err?.message || err);
    }
    return;
  }

  // Untuk mahasiswa lain yang sedang membuka Dossiq: bunyikan nada + tampilkan banner + muat ulang data
  playDossiqNotifSound('info');
  showInAppNotifBanner({
    title,
    body,
    icon,
    onClick: () => {
      if (typeof navigate === 'function') navigate(targetSec);
      if (table === 'tugas' && row.id && typeof openTugasDetail === 'function') {
        setTimeout(() => openTugasDetail(row.id, 'detail'), 250);
      }
    }
  });

  if (typeof loadAllData === 'function') {
    loadAllData().catch(() => {});
  }
}

function handleRealtimeGroupChatInsert(row) {
  if (!row || !row.kelompok_id) return;
  const eventKey = `chat:${row.id || ''}`;
  if (notifSeenEvents.has(eventKey)) return;
  notifSeenEvents.add(eventKey);

  // Abaikan pesan yang dikirim sendiri oleh pengguna ini
  const myUid = typeof currentUser !== 'undefined' && currentUser?.id ? String(currentUser.id) : '';
  if (myUid && row.sender_user_id && String(row.sender_user_id) === myUid) {
    return;
  }

  // Pastikan pengguna ini memang anggota kelompok tersebut
  const myEmail = typeof getMyEmailLower === 'function'
    ? getMyEmailLower()
    : String((typeof currentMahasiswa !== 'undefined' && currentMahasiswa?.email) || (typeof currentUser !== 'undefined' && currentUser?.email) || '').trim().toLowerCase();
  const myMhsId = typeof getMyMahasiswaId === 'function' ? getMyMahasiswaId() : null;

  const members = (typeof dataKelompokAnggota !== 'undefined' ? dataKelompokAnggota : [])
    .filter(a => String(a.kelompok_id) === String(row.kelompok_id));

  const isMyGroup = members.some(a =>
    (myEmail && String(a.email || '').trim().toLowerCase() === myEmail) ||
    (myMhsId != null && a.mahasiswa_id != null && String(a.mahasiswa_id) === String(myMhsId))
  );
  if (!isMyGroup) return;

  const groupObj = (typeof dataKelompok !== 'undefined' ? dataKelompok : [])
    .find(g => String(g.id) === String(row.kelompok_id));

  const isViewingThisChat =
    typeof activeChatGroupId !== 'undefined' &&
    String(activeChatGroupId) === String(row.kelompok_id) &&
    typeof activeTugasTab !== 'undefined' &&
    activeTugasTab === 'diskusi' &&
    document.getElementById('tugas-detail-overlay')?.classList.contains('hidden') === false;

  if (isViewingThisChat) {
    // Sedang di dalam ruang chat yang sama: cukup bunyi "pop" lembut seperti WA
    playDossiqNotifSound('chat_soft');
    return;
  }

  // Sedang di tab lain / modal tertutup: bunyikan nada dering chat ala WA + tampilkan banner
  playDossiqNotifSound('chat');
  const sender = row.sender_name || (row.is_ai ? 'Dossiq AI' : 'Teman');
  const rawText = String(row.content ?? row.message ?? row.pesan ?? '').trim();
  const text = (typeof getChatMsgPreviewForNotif === 'function')
    ? getChatMsgPreviewForNotif(row.msg_type || 'text', rawText, row.media_name, row.poll_data?.question, Boolean(row.view_once))
    : (rawText || 'Pesan baru');
  const title = groupObj?.nama_kelompok ? `Diskusi · ${groupObj.nama_kelompok}` : 'Diskusi Kelompok';

  showInAppNotifBanner({
    title,
    body: `${sender}: ${text}`,
    icon: 'ph-chats-circle',
    onClick: () => {
      if (typeof navigate === 'function') navigate('tugas');
      if (groupObj?.tugas_id && typeof openTugasDetail === 'function') {
        setTimeout(() => openTugasDetail(groupObj.tugas_id, 'diskusi'), 120);
      }
    }
  });
}

// =====================================================
// 7. NAVIGASI DARI KLIK NOTIFIKASI (DEEP LINK & POSTMESSAGE)
// =====================================================
function navigateFromNotifPayload(payload) {
  if (!payload) return;
  let sec = '';
  let tugasId = payload.tugas_id ? Number(payload.tugas_id) : null;
  let tab = payload.type === 'group_chat' ? 'diskusi' : 'detail';

  if (payload.url) {
    try {
      const u = new URL(payload.url, window.location.href);
      sec = u.searchParams.get('notif_sec') || sec;
      const tParam = u.searchParams.get('notif_tugas');
      if (tParam) tugasId = Number(tParam);
      const tabParam = u.searchParams.get('notif_tab');
      if (tabParam) tab = tabParam;
    } catch (_) {}
  }

  if (!sec && tugasId) sec = 'tugas';
  if (sec && typeof navigate === 'function') {
    navigate(sec);
  }
  if (tugasId && typeof openTugasDetail === 'function') {
    const tryOpen = (tries = 0) => {
      const ready = typeof dataTugas !== 'undefined' && dataTugas.some(t => Number(t.id) === tugasId);
      if (ready) {
        openTugasDetail(tugasId, tab);
      } else if (tries < 15) {
        setTimeout(() => tryOpen(tries + 1), 300);
      }
    };
    tryOpen();
  }
}

function checkInitialNotifDeepLink() {
  if (notifDeepLinkHandled) return;
  try {
    const params = new URLSearchParams(window.location.search);
    const sec = params.get('notif_sec');
    const tugasId = params.get('notif_tugas');
    const tab = params.get('notif_tab');
    if (!sec && !tugasId) return;

    notifDeepLinkHandled = true;
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);

    setTimeout(() => {
      navigateFromNotifPayload({
        url: `?notif_sec=${encodeURIComponent(sec || 'tugas')}${tugasId ? `&notif_tugas=${encodeURIComponent(tugasId)}` : ''}${tab ? `&notif_tab=${encodeURIComponent(tab)}` : ''}`
      });
    }, 650);
  } catch (_) {}
}

// =====================================================
// 8. PANEL PENGATURAN NOTIFIKASI & SUARA (INJEKSI RAPI)
// =====================================================
function injectNotifSettingsPanel() {
  const overlay = document.getElementById('settings-overlay');
  if (!overlay || document.getElementById('settings-notif-section')) return;

  const container = overlay.querySelector('.p-5.space-y-5');
  if (!container) return;

  const deleteBlock = container.querySelector('.border-t');
  const section = document.createElement('div');
  section.id = 'settings-notif-section';
  section.className = 'pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3';
  section.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <label class="block text-[12px] font-semibold uppercase tracking-wider text-apple-muted dark:text-apple-darkMuted" id="notif-sec-title">Notifikasi &amp; Suara</label>
      <span id="notif-status-pill" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-apple-sub dark:text-apple-darkSub">Memeriksa...</span>
    </div>

    <div class="rounded-[14px] p-3.5 bg-apple-bg dark:bg-apple-darkSurface space-y-3">
      <div class="flex items-center justify-between gap-2.5">
        <div class="min-w-0">
          <div id="notif-push-label" class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk">Notifikasi HP</div>
          <div id="notif-push-desc" class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted leading-snug mt-0.5">Tugas, materi, pengumuman &amp; chat kelompok.</div>
        </div>
        <button id="notif-toggle-btn" type="button" onclick="toggleDossiqPushNotifications()"
          class="px-3.5 py-1.5 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[12px] font-semibold shrink-0 transition disabled:opacity-50">
          Aktifkan
        </button>
      </div>

      <p id="notif-ios-hint" class="hidden text-[11.5px] text-[#C96A00] dark:text-[#FFB340] bg-apple-orange/12 rounded-[10px] px-3 py-2 leading-relaxed">
        Khusus iPhone: ketuk tombol <strong>Bagikan (↑)</strong> di Safari lalu pilih <strong>Tambah ke Layar Utama</strong>, kemudian buka Dossiq dari ikon tersebut untuk menyalakan notifikasi HP.
      </p>

      <div class="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2.5">
        <div class="min-w-0">
          <div id="notif-sound-label" class="text-[13.5px] font-semibold text-apple-ink dark:text-apple-darkInk">Nada Dering Chat</div>
          <div id="notif-sound-desc" class="text-[11.5px] text-apple-muted dark:text-apple-darkMuted">Bunyi notifikasi saat pesan masuk.</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="playDossiqNotifSound('chat')" title="Tes suara"
            class="w-8 h-8 rounded-full bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] text-apple-sub dark:text-apple-darkSub hover:text-apple-blue flex items-center justify-center transition">
            <i class="ph-fill ph-speaker-high text-[15px]"></i>
          </button>
          <button id="notif-sound-btn" type="button" onclick="setNotifSoundEnabled(!isNotifSoundEnabled())"
            class="px-3 py-1.5 rounded-full text-[12px] font-semibold transition">
            Aktif
          </button>
        </div>
      </div>

      <button id="notif-test-btn" type="button" onclick="sendTestSelfNotification()"
        class="hidden w-full py-2 rounded-[10px] bg-white dark:bg-apple-darkCard border border-black/[0.08] dark:border-white/[0.10] hover:border-apple-blue/40 text-[12.5px] font-semibold text-apple-ink dark:text-apple-darkInk flex items-center justify-center gap-1.5 transition disabled:opacity-50">
        <i class="ph-bold ph-paper-plane-tilt text-[14px] text-apple-blue dark:text-apple-darkBlue"></i>
        <span id="notif-test-label">Kirim Notifikasi Tes ke Perangkat Ini</span>
      </button>
    </div>
  `;

  if (deleteBlock) {
    container.insertBefore(section, deleteBlock);
  } else {
    container.appendChild(section);
  }
}

async function updateNotifSettingsUi() {
  injectNotifSettingsPanel();
  const isEn = typeof currentLang !== 'undefined' && currentLang === 'en';

  const statusPill = document.getElementById('notif-status-pill');
  const toggleBtn = document.getElementById('notif-toggle-btn');
  const iosHint = document.getElementById('notif-ios-hint');
  const soundBtn = document.getElementById('notif-sound-btn');
  const testBtn = document.getElementById('notif-test-btn');

  const secTitle = document.getElementById('notif-sec-title');
  const pushLabel = document.getElementById('notif-push-label');
  const pushDesc = document.getElementById('notif-push-desc');
  const soundLabel = document.getElementById('notif-sound-label');
  const soundDesc = document.getElementById('notif-sound-desc');
  const testLabel = document.getElementById('notif-test-label');

  if (secTitle) secTitle.textContent = isEn ? 'Notifications & Sound' : 'Notifikasi & Suara';
  if (pushLabel) pushLabel.textContent = isEn ? 'Push Notifications' : 'Notifikasi HP';
  if (pushDesc) pushDesc.textContent = isEn ? 'Tasks, materials, announcements & group chat.' : 'Tugas, materi, pengumuman & chat kelompok.';
  if (soundLabel) soundLabel.textContent = isEn ? 'Chat Ringtone' : 'Nada Dering Chat';
  if (soundDesc) soundDesc.textContent = isEn ? 'Play chime when new messages arrive.' : 'Bunyi notifikasi saat pesan masuk.';
  if (testLabel) testLabel.textContent = isEn ? 'Send Test Notification to This Device' : 'Kirim Notifikasi Tes ke Perangkat Ini';

  // Update sakelar suara
  const soundOn = isNotifSoundEnabled();
  if (soundBtn) {
    soundBtn.textContent = soundOn ? (isEn ? 'On' : 'Aktif') : (isEn ? 'Off' : 'Mati');
    soundBtn.className = soundOn
      ? 'px-3 py-1.5 rounded-full bg-apple-green/15 text-[#248A3D] dark:text-[#30D158] text-[12px] font-semibold transition'
      : 'px-3 py-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.12] text-apple-sub dark:text-apple-darkSub text-[12px] font-semibold transition';
  }

  // Cek iOS Safari non-PWA
  const needIosPwa = isIosDevice() && !isStandalonePwa();
  if (iosHint) iosHint.classList.toggle('hidden', !needIosPwa);

  if (needIosPwa) {
    if (statusPill) {
      statusPill.textContent = isEn ? 'Add to Home Screen' : 'Perlu Layar Utama';
      statusPill.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-apple-orange/15 text-[#C96A00] dark:text-[#FFB340]';
    }
    if (toggleBtn) {
      toggleBtn.textContent = isEn ? 'How to Enable' : 'Cara Aktifkan';
      toggleBtn.className = 'px-3.5 py-1.5 rounded-full bg-apple-orange text-white text-[12px] font-semibold shrink-0 transition';
    }
    if (testBtn) testBtn.classList.add('hidden');
    return;
  }

  if (!isPushSupported()) {
    if (statusPill) statusPill.textContent = isEn ? 'Unsupported' : 'Tidak Didukung';
    if (toggleBtn) toggleBtn.classList.add('hidden');
    if (testBtn) testBtn.classList.add('hidden');
    return;
  }

  const perm = Notification.permission;
  const sub = perm === 'granted' ? await getCurrentPushSubscription() : null;

  if (perm === 'denied') {
    if (statusPill) {
      statusPill.textContent = isEn ? 'Blocked' : 'Diblokir';
      statusPill.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-apple-red/15 text-apple-red';
    }
    if (toggleBtn) {
      toggleBtn.textContent = isEn ? 'Blocked' : 'Diblokir';
      toggleBtn.className = 'px-3.5 py-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.12] text-apple-muted text-[12px] font-semibold shrink-0';
    }
    if (testBtn) testBtn.classList.add('hidden');
  } else if (sub) {
    if (statusPill) {
      statusPill.textContent = isEn ? 'Active' : 'Aktif';
      statusPill.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-apple-green/15 text-[#248A3D] dark:text-[#30D158]';
    }
    if (toggleBtn) {
      toggleBtn.textContent = isEn ? 'Disable' : 'Matikan';
      toggleBtn.className = 'px-3.5 py-1.5 rounded-full bg-apple-red/12 hover:bg-apple-red/20 text-apple-red text-[12px] font-semibold shrink-0 transition';
    }
    if (testBtn) testBtn.classList.remove('hidden');
  } else {
    if (statusPill) {
      statusPill.textContent = isEn ? 'Off' : 'Nonaktif';
      statusPill.className = 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-apple-sub dark:text-apple-darkSub';
    }
    if (toggleBtn) {
      toggleBtn.textContent = isEn ? 'Enable' : 'Aktifkan';
      toggleBtn.className = 'px-3.5 py-1.5 rounded-full bg-apple-blue dark:bg-apple-darkBlue hover:bg-apple-blueHover text-white text-[12px] font-semibold shrink-0 transition';
    }
    if (testBtn) testBtn.classList.add('hidden');
  }
}

// =====================================================
// 9. INISIALISASI OTOMATIS SAAT HALAMAN SIAP
// =====================================================
document.addEventListener('DOMContentLoaded', () => {
  // Buka kunci AudioContext pada sentuhan/klik pertama pengguna (aturan iOS & Chrome)
  const unlockOnce = () => {
    unlockNotifAudio();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // Tangkap waktu saat Admin menyimpan form tambah Tugas / Materi / Pengumuman
  const modalForm = document.getElementById('modal-form');
  if (modalForm) {
    modalForm.addEventListener('submit', () => {
      if (typeof isAdmin !== 'undefined' && isAdmin) {
        lastAdminModalSubmitAt = Date.now();
      }
    }, true);
  }

  // Segarkan tampilan status notifikasi setiap kali modal Pengaturan dibuka
  const origOpenSettings = window.openSettingsModal;
  if (typeof origOpenSettings === 'function') {
    window.openSettingsModal = function (...args) {
      const res = origOpenSettings.apply(this, args);
      updateNotifSettingsUi();
      return res;
    };
  }
  injectNotifSettingsPanel();
  updateNotifSettingsUi();

  // Daftarkan Service Worker & dengarkan klik notifikasi dari SW
  registerDossiqServiceWorker().then(() => {
    syncExistingPushSubscription();
    updateNotifSettingsUi();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event?.data?.type === 'DOSSIQ_NOTIF_CLICK') {
        navigateFromNotifPayload(event.data.payload);
      }
    });
  }

  // Aktifkan Realtime & sinkronkan perangkat begitu pengguna masuk
  if (typeof sb !== 'undefined' && sb.auth) {
    sb.auth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        startDossiqNotifRealtime();
        syncExistingPushSubscription();
        checkInitialNotifDeepLink();
      }
    });

    sb.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        startDossiqNotifRealtime();
        syncExistingPushSubscription();
        checkInitialNotifDeepLink();
      } else if (event === 'SIGNED_OUT') {
        stopDossiqNotifRealtime();
      }
    });
  }
});

async function handleRealtimeKelompokSync() {
  if (typeof reloadKelompokTablesOnly !== 'function') return;
  try {
    await reloadKelompokTablesOnly();
    if (typeof renderTugas === 'function') renderTugas();
    if (typeof renderMyGroupsPage === 'function') renderMyGroupsPage();
    if (typeof activeDetailTugasId !== 'undefined' && activeDetailTugasId && typeof renderTugasDetailBody === 'function') {
      renderTugasDetailBody();
    }
  } catch (_) {}
}

async function handleRealtimeKelompokMemberChange(payload) {
  await handleRealtimeKelompokSync();
  if (payload?.eventType !== 'INSERT' || !payload?.new) return;

  const row = payload.new;
  const myEmail = typeof getMyEmailLower === 'function' ? getMyEmailLower() : '';
  const rowEmail = String(row.email || '').trim().toLowerCase();
  const grp = (typeof dataKelompok !== 'undefined' ? dataKelompok : []).find(g => String(g.id) === String(row.kelompok_id));
  if (!grp) return;

  if (myEmail && rowEmail === myEmail) {
    // Saya baru saja ditambahkan ke sebuah kelompok oleh teman!
    playDossiqNotifSound('info');
    showInAppNotifBanner({
      title: `Kelompok · ${grp.nama_kelompok}`,
      body: `Kamu sekarang tergabung di kelompok "${grp.nama_kelompok}".`,
      icon: 'ph-users-three',
      onClick: () => {
        if (grp.tugas_id && typeof openTugasDetail === 'function') {
          openTugasDetail(grp.tugas_id, 'kelompok');
        }
      }
    });
  } else if (myEmail && rowEmail !== myEmail) {
    const myGrp = grp.tugas_id && typeof getMyGroupForTugas === 'function' ? getMyGroupForTugas(grp.tugas_id) : null;
    if (myGrp && String(myGrp.id) === String(grp.id)) {
      playDossiqNotifSound('info');
      showInAppNotifBanner({
        title: `Kelompok · ${grp.nama_kelompok}`,
        body: `${row.nama || 'Teman'} bergabung ke kelompokmu.`,
        icon: 'ph-user-plus',
        onClick: () => {
          if (grp.tugas_id && typeof openTugasDetail === 'function') {
            openTugasDetail(grp.tugas_id, 'kelompok');
          }
        }
      });
    }
  }
}

// ============================================================
// KONFIGURASI SUPABASE
// Ganti dua nilai ini dengan punya kamu:
// Supabase > Project Settings > API
// ============================================================
const SUPABASE_URL = 'https://kdblpkxxsrxfstkhfeiy.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtkYmxwa3h4c3J4ZnN0a2hmZWl5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg3ODAwMDksImV4cCI6MjExNDM1NjAwOX0._ThYNj4bQ96JbVb68HkR85jVs2z-PgJgScMG-Uc7kPU';

// Jangan beri nama variabel "supabase", karena itu nama global dari library-nya.
// Kalau bentrok, seluruh script mati dan website tidak berfungsi.
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let letters = [];
let currentFilter = 'all';
let searchQuery = '';
let activeDetailLetterId = null;
let isSubmitting = false;

// ============================================================
// DATA: semua surat diambil dari Supabase (tabel "letters")
// ============================================================

// Ubah baris dari database (snake_case) ke bentuk yang dipakai tampilan (camelCase)
function mapRow(row) {
  return {
    id: row.id,
    to: row.to_name,
    from: row.from_name,
    isAnonymous: row.is_anonymous,
    message: row.message,
    spotifyUrl: row.spotify_url,
    createdAt: row.created_at,
  };
}

async function fetchLetters() {
  const { data, error } = await db
    .from('sayangku')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Gagal memuat surat:', error);
    showToast(`Could not load letters: ${error.message}`);
    return [];
  }
  return data.map(mapRow);
}

async function insertLetter({ to, from, isAnonymous, message, spotifyUrl }) {
  const { data, error } = await db
    .from('sayangku')
    .insert({
      to_name: to,
      from_name: from,
      is_anonymous: isAnonymous,
      message,
      spotify_url: spotifyUrl,
    })
    .select()
    .single();

  if (error) throw error;
  return mapRow(data);
}

// Ubah timestamp ISO dari database jadi teks relatif, misalnya "2 hours ago"
function timeAgo(isoString) {
  const seconds = (Date.now() - new Date(isoString).getTime()) / 1000;
  if (seconds < 60) return 'Just now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;

  return new Date(isoString).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// ============================================================
// HELPER
// ============================================================

function extractSpotifyTrackId(url) {
  if (!url) return null;
  const match = url.match(/spotify\.com\/(?:intl-[a-z-]+\/)?track\/([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

function getSpotifyEmbedUrl(url) {
  const id = extractSpotifyTrackId(url);
  return id ? `https://open.spotify.com/embed/track/${id}?utm_source=generator` : null;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

let toastTimer;
function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toast-message').textContent = msg;
  toast.classList.remove('hidden');
  toast.classList.add('flex');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
    toast.classList.remove('flex');
  }, 3000);
}

let copyPopupTimer;
function showCopyPopup() {
  const popup = document.getElementById('copyPopup');
  popup.classList.remove('hidden');
  popup.classList.add('flex');
  clearTimeout(copyPopupTimer);
  copyPopupTimer = setTimeout(() => {
    popup.classList.add('hidden');
    popup.classList.remove('flex');
  }, 2500);
}

function copyLetterLink(letterId, buttonEl, linkIconEl, checkIconEl) {
  const url = `${window.location.origin}${window.location.pathname}?letter=${encodeURIComponent(letterId)}`;

  const onSuccess = () => {
    showCopyPopup();
    if (linkIconEl && checkIconEl) {
      linkIconEl.classList.add('hidden');
      checkIconEl.classList.remove('hidden');
      if (buttonEl) buttonEl.classList.add('bg-emerald-50', 'border-emerald-200');
      setTimeout(() => {
        linkIconEl.classList.remove('hidden');
        checkIconEl.classList.add('hidden');
        if (buttonEl) buttonEl.classList.remove('bg-emerald-50', 'border-emerald-200');
      }, 1800);
    }
  };

  const fallbackCopy = () => {
    const temp = document.createElement('textarea');
    temp.value = url;
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.appendChild(temp);
    temp.focus();
    temp.select();
    try {
      document.execCommand('copy');
      onSuccess();
    } catch (err) {
      showToast('Could not copy link.');
    }
    document.body.removeChild(temp);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(onSuccess).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
}

// ============================================================
// RENDER: daftar surat di grid
// ============================================================

function renderLetters() {
  const grid = document.getElementById('lettersGrid');
  const emptyState = document.getElementById('emptyState');
  const navCounterText = document.getElementById('navCounterText');

  navCounterText.textContent = `${letters.length} ${letters.length === 1 ? 'letter' : 'letters'} shared`;

  const q = searchQuery.toLowerCase().trim();
  const filtered = letters.filter((item) => {
    const matchFilter =
      currentFilter === 'all' ||
      (currentFilter === 'anonim' && item.isAnonymous) ||
      (currentFilter === 'bernama' && !item.isAnonymous);
    const matchSearch =
      !q ||
      item.to.toLowerCase().includes(q) ||
      item.from.toLowerCase().includes(q) ||
      item.message.toLowerCase().includes(q);
    return matchFilter && matchSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  grid.innerHTML = filtered
    .map((item, idx) => {
      const embedUrl = getSpotifyEmbedUrl(item.spotifyUrl);
      const senderLabel = item.isAnonymous ? 'From Anonymous' : `From ${item.from}`;
      const delay = Math.min(idx * 40, 240);

      return `
        <article
          data-id="${escapeHtml(item.id)}"
          style="animation-delay: ${delay}ms"
          class="letter-card opacity-0 animate-fade-up bg-white rounded-2xl hairline p-5 flex flex-col gap-3.5 shadow-[0_1px_3px_rgba(26,25,24,0.02)] hover:shadow-[0_10px_28px_rgba(26,25,24,0.06)] hover:border-ink/20 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
        >
          <!-- Top row -->
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-ink truncate">
                To ${escapeHtml(item.to)}
              </h3>
            </div>
            <span class="shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-canvas text-ink-muted hairline">
              ${escapeHtml(senderLabel)}
            </span>
          </div>

          <!-- Message snippet -->
          <p class="text-[14px] text-ink-soft leading-relaxed line-clamp-4 flex-1">
            ${escapeHtml(item.message)}
          </p>

          <!-- Spotify Embed -->
          ${
            embedUrl
              ? `
            <div class="rounded-xl overflow-hidden hairline bg-black/[0.03]" onclick="event.stopPropagation()">
              <iframe
                src="${embedUrl}"
                width="100%"
                height="80"
                frameborder="0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              ></iframe>
            </div>
          `
              : ''
          }

          <!-- Bottom row: link icon (left) & timestamp (right) -->
          <div class="flex items-center justify-between pt-0.5">
            <button
              type="button"
              data-copy-id="${escapeHtml(item.id)}"
              title="Copy link"
              aria-label="Copy link"
              class="copy-link-btn inline-flex items-center justify-center w-8 h-8 rounded-full hairline text-ink-muted hover:text-ink hover:bg-canvas transition-all active:scale-95"
            >
              <svg class="link-icon w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
              </svg>
              <svg class="check-icon w-3.5 h-3.5 hidden text-spotify" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </button>
            <span class="text-[11px] text-ink-faint">${escapeHtml(timeAgo(item.createdAt))}</span>
          </div>
        </article>
      `;
    })
    .join('');

  if (window.lucide) lucide.createIcons();

  document.querySelectorAll('.copy-link-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const linkIcon = btn.querySelector('.link-icon');
      const checkIcon = btn.querySelector('.check-icon');
      copyLetterLink(btn.dataset.copyId, btn, linkIcon, checkIcon);
    });
  });

  document.querySelectorAll('.letter-card').forEach((card) => {
    card.addEventListener('click', () => {
      const item = letters.find((l) => l.id === card.dataset.id);
      if (item) openDetailModal(item);
    });
  });
}

// ============================================================
// MODAL
// ============================================================

const writeModal = document.getElementById('writeModal');
const detailModal = document.getElementById('detailModal');

function openWriteModal() {
  writeModal.classList.remove('hidden');
  writeModal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  document.getElementById('toName').focus();
}

function closeWriteModal() {
  writeModal.classList.add('hidden');
  writeModal.classList.remove('flex');
  document.body.style.overflow = '';
}

function openDetailModal(item) {
  activeDetailLetterId = item.id;
  document.getElementById('detailTo').textContent = item.to;
  document.getElementById('detailMessage').textContent = item.message;
  document.getElementById('detailFrom').textContent = item.isAnonymous ? 'From Anonymous' : `From ${item.from}`;
  document.getElementById('detailDate').textContent = timeAgo(item.createdAt);
  document.getElementById('detailSpotifyIframe').src = getSpotifyEmbedUrl(item.spotifyUrl) || '';

  detailModal.classList.remove('hidden');
  detailModal.classList.add('flex');
  document.body.style.overflow = 'hidden';
}

function closeDetailModal() {
  activeDetailLetterId = null;
  detailModal.classList.add('hidden');
  detailModal.classList.remove('flex');
  document.getElementById('detailSpotifyIframe').src = '';
  document.body.style.overflow = '';
}

// ============================================================
// INIT
// ============================================================

async function loadAndRender() {
  if (SUPABASE_URL.includes('YOUR-PROJECT') || SUPABASE_ANON_KEY.includes('YOUR-')) {
    showToast('SUPABASE_URL dan SUPABASE_ANON_KEY di app.js belum diisi.');
    return;
  }

  letters = await fetchLetters();
  renderLetters();

  // Buka surat langsung kalau link-nya berisi ?letter=<id>
  const params = new URLSearchParams(window.location.search);
  const sharedId = params.get('letter');
  if (sharedId) {
    const found = letters.find((l) => l.id === sharedId);
    if (found) openDetailModal(found);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();

  // Pasang semua event listener dulu, baru ambil data,
  // supaya tombol tetap responsif selagi data dimuat.
  document.getElementById('openWriteModalBtn').addEventListener('click', openWriteModal);
  document.getElementById('emptyWriteBtn').addEventListener('click', openWriteModal);
  document.getElementById('closeWriteModalBtn').addEventListener('click', closeWriteModal);
  document.getElementById('cancelWriteBtn').addEventListener('click', closeWriteModal);
  document.getElementById('closeDetailModalBtn').addEventListener('click', closeDetailModal);
  document.getElementById('detailCopyLinkBtn').addEventListener('click', () => {
    if (activeDetailLetterId) {
      copyLetterLink(
        activeDetailLetterId,
        document.getElementById('detailCopyLinkBtn'),
        document.getElementById('detailLinkIcon'),
        document.getElementById('detailCheckIcon')
      );
    }
  });

  writeModal.addEventListener('click', (e) => {
    if (e.target === writeModal) closeWriteModal();
  });
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) closeDetailModal();
  });

  const isAnonCheckbox = document.getElementById('isAnonymous');
  const fromWrapper = document.getElementById('fromNameWrapper');
  const fromInput = document.getElementById('fromName');
  isAnonCheckbox.addEventListener('change', () => {
    if (isAnonCheckbox.checked) {
      fromWrapper.classList.add('hidden');
      fromInput.value = '';
    } else {
      fromWrapper.classList.remove('hidden');
      fromInput.focus();
    }
  });

  const msgTextarea = document.getElementById('messageText');
  const charCount = document.getElementById('charCount');
  msgTextarea.addEventListener('input', () => {
    charCount.textContent = `${msgTextarea.value.length} / 400`;
  });

  const spotifyInput = document.getElementById('spotifyUrl');
  const previewBox = document.getElementById('spotifyPreviewBox');
  const previewIframe = document.getElementById('spotifyPreviewIframe');
  const spotifyHelper = document.getElementById('spotifyHelper');

  spotifyInput.addEventListener('input', () => {
    const val = spotifyInput.value.trim();
    const embedUrl = getSpotifyEmbedUrl(val);
    if (embedUrl) {
      previewIframe.src = embedUrl;
      previewBox.classList.remove('hidden');
      spotifyHelper.textContent = 'Valid Spotify track link — ready to embed.';
      spotifyHelper.className = 'text-[11px] text-emerald-600 font-medium mt-1.5';
    } else {
      previewBox.classList.add('hidden');
      previewIframe.src = '';
      if (val.length > 5) {
        spotifyHelper.textContent = 'Invalid format. Please use a link like https://open.spotify.com/track/...';
        spotifyHelper.className = 'text-[11px] text-rose-600 mt-1.5';
      } else {
        spotifyHelper.textContent = 'Paste a Spotify track URL to embed an automatic player.';
        spotifyHelper.className = 'text-[11px] text-ink-muted mt-1.5';
      }
    }
  });

  document.getElementById('letterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const to = document.getElementById('toName').value.trim();
    const isAnon = isAnonCheckbox.checked;
    const from = isAnon ? 'Anonymous' : fromInput.value.trim() || 'Anonymous';
    const message = msgTextarea.value.trim();
    const spotifyUrl = spotifyInput.value.trim();

    if (!extractSpotifyTrackId(spotifyUrl)) {
      showToast('Please enter a valid Spotify track link.');
      spotifyInput.focus();
      return;
    }

    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-60');

    try {
      const newLetter = await insertLetter({
        to,
        from,
        isAnonymous: isAnon,
        message,
        spotifyUrl,
      });

      letters.unshift(newLetter);
      renderLetters();

      form.reset();
      isAnonCheckbox.checked = true;
      fromWrapper.classList.add('hidden');
      charCount.textContent = '0 / 400';
      previewBox.classList.add('hidden');
      previewIframe.src = '';
      closeWriteModal();
      showToast('Letter published to the wall.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Gagal mengirim surat:', err);
      showToast(`Could not send the letter: ${err.message}`);
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
      submitBtn.classList.remove('opacity-60');
    }
  });

  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    clearSearchBtn.classList.toggle('hidden', !searchQuery);
    renderLetters();
  });
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    renderLetters();
  });

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-btn').forEach((b) => {
        b.className = 'filter-btn px-3.5 py-1.5 rounded-full text-xs font-medium transition-all text-ink-muted hover:text-ink hover:bg-canvas';
      });
      btn.className = 'filter-btn px-3.5 py-1.5 rounded-full text-xs font-medium transition-all bg-ink text-white';
      renderLetters();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeWriteModal();
      closeDetailModal();
    }
  });

  // Ambil data dari Supabase
  loadAndRender();
});

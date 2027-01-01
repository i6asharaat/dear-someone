// ==========================================
// 1. KONFIGURASI SUPABASE
// ==========================================
// Ganti dengan Project URL & anon/publishable key dari Dashboard Supabase kamu
const SUPABASE_URL = 'https://YOUR_PROJECT_REF.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_PUBLIC_ANON_KEY';

const sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ==========================================
// 2. STATE APLIKASI
// ==========================================
let letters = [];
let currentFilter = 'all'; // 'all' | 'anonymous' | 'named'
let currentSearch = '';
let toastTimer = null;

// ==========================================
// 3. UTILITAS (SPOTIFY, WAKTU, ESCAPE HTML)
// ==========================================
function extractSpotifyTrackId(url) {
  if (!url) return null;
  const match = url.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?track\/([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

function getSpotifyEmbedUrl(url) {
  const trackId = extractSpotifyTrackId(url);
  if (!trackId) return null;
  return `https://open.spotify.com/embed/track/${trackId}?utm_source=generator&theme=0`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTimeAgo(dateString) {
  const now = new Date();
  const date = new Date(dateString);
  const diffSec = Math.floor((now - date) / 1000);

  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}d ago`;

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// ==========================================
// 4. OPERASI DATABASE SUPABASE
// ==========================================
async function fetchLetters() {
  const { data, error } = await sbClient
    .from('letters')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to load letters:', error.message);
    showToast('Failed to load letters from database.');
    return [];
  }

  return data ?? [];
}

async function createLetter({ toName, fromName, isAnonymous, message, spotifyUrl }) {
  const payload = {
    to_name: toName.trim(),
    from_name: isAnonymous ? 'Anonymous' : (fromName.trim() || 'Anonymous'),
    is_anonymous: Boolean(isAnonymous),
    message: message.trim(),
    spotify_url: spotifyUrl.trim(),
  };

  const { data, error } = await sbClient
    .from('letters')
    .insert([payload])
    .select()
    .single();

  if (error) {
    console.error('Failed to send letter:', error.message);
    throw error;
  }

  return data;
}

function subscribeToNewLetters() {
  return sbClient
    .channel('public-letters-feed')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'letters' },
      (payload) => {
        const incoming = payload.new;
        if (!letters.some((l) => l.id === incoming.id)) {
          letters.unshift(incoming);
          renderLetters();
        }
      }
    )
    .subscribe();
}

// ==========================================
// 5. IKON SVG INLINE
// ==========================================
const LINK_ICON_SVG = `
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
`;

const CHECK_ICON_SVG = `
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="#1DB954" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
`;

// ==========================================
// 6. POP-UP / TOAST NOTIFIKASI
// ==========================================
function showToast(title, subtitle = '') {
  let toast = document.getElementById('copyToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'copyToast';
    toast.className =
      'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#1A1918] text-[#FAF9F6] shadow-xl transition-all duration-300 opacity-0 translate-y-4 pointer-events-none';
    document.body.appendChild(toast);
  }

  toast.innerHTML = `
    <span class="shrink-0">${CHECK_ICON_SVG}</span>
    <div class="text-left">
      <p class="text-sm font-medium leading-tight">${escapeHtml(title)}</p>
      ${subtitle ? `<p class="text-xs text-[#EAE6DF]/70 mt-0.5">${escapeHtml(subtitle)}</p>` : ''}
    </div>
  `;

  requestAnimationFrame(() => {
    toast.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
    toast.classList.add('opacity-100', 'translate-y-0');
  });

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
    toast.classList.remove('opacity-100', 'translate-y-0');
  }, 2500);
}

// ==========================================
// 7. SALIN LINK SURAT (?letter=<id>)
// ==========================================
async function copyLetterLink(letterId, buttonEl, event) {
  if (event) event.stopPropagation();

  const url = `${window.location.origin}${window.location.pathname}?letter=${encodeURIComponent(letterId)}`;

  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const input = document.createElement('input');
    input.value = url;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
  }

  if (buttonEl) {
    buttonEl.innerHTML = CHECK_ICON_SVG;
    setTimeout(() => {
      buttonEl.innerHTML = LINK_ICON_SVG;
    }, 1800);
  }

  showToast('Letter link copied!', 'You can now share it with anyone.');
}

// ==========================================
// 8. RENDER BERANDA KARTU SURAT
// ==========================================
function getFilteredLetters() {
  return letters.filter((letter) => {
    if (currentFilter === 'anonymous' && !letter.is_anonymous) return false;
    if (currentFilter === 'named' && letter.is_anonymous) return false;

    if (currentSearch.trim()) {
      const q = currentSearch.toLowerCase();
      const matchTo = (letter.to_name || '').toLowerCase().includes(q);
      const matchFrom = (letter.from_name || '').toLowerCase().includes(q);
      const matchMsg = (letter.message || '').toLowerCase().includes(q);
      if (!matchTo && !matchFrom && !matchMsg) return false;
    }

    return true;
  });
}

function renderLetters() {
  const grid = document.getElementById('lettersGrid');
  if (!grid) return;

  const filtered = getFilteredLetters();

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full text-center py-16 text-[#1A1918]/50">
        <p class="text-base font-medium">No letters found.</p>
        <p class="text-sm mt-1">Be the first to send an unspoken message with a song.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map((letter) => {
      const embedUrl = getSpotifyEmbedUrl(letter.spotify_url);
      const senderLabel = letter.is_anonymous ? 'Anonymous' : (letter.from_name || 'Anonymous');

      return `
        <article
          onclick="openReaderModal('${escapeHtml(letter.id)}')"
          class="cursor-pointer bg-white border border-[#EAE6DF] rounded-2xl p-5 flex flex-col justify-between transition hover:border-[#1A1918]/30 hover:shadow-sm"
        >
          <div>
            <div class="flex items-center justify-between gap-2 mb-3">
              <span class="text-xs font-medium text-[#1A1918]/60">
                To <span class="text-[#1A1918] font-semibold">${escapeHtml(letter.to_name)}</span>
              </span>
              <span class="text-[11px] px-2.5 py-0.5 rounded-full border border-[#EAE6DF] text-[#1A1918]/60">
                ${escapeHtml(senderLabel)}
              </span>
            </div>

            <p class="text-sm leading-relaxed text-[#1A1918]/85 line-clamp-4 whitespace-pre-line mb-4">
              ${escapeHtml(letter.message)}
            </p>
          </div>

          <div onclick="event.stopPropagation()">
            ${
              embedUrl
                ? `<iframe
                    style="border-radius:12px"
                    src="${embedUrl}"
                    width="100%"
                    height="80"
                    frameborder="0"
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                  ></iframe>`
                : `<p class="text-xs text-[#1A1918]/40 italic">Invalid Spotify link</p>`
            }

            <!-- Ikon Link di KIRI, Timestamp di KANAN -->
            <div class="flex items-center justify-between mt-3 pt-2 border-t border-[#EAE6DF]/70">
              <button
                type="button"
                title="Copy letter link"
                onclick="copyLetterLink('${escapeHtml(letter.id)}', this, event)"
                class="p-1.5 -ml-1.5 rounded-lg text-[#1A1918]/50 hover:text-[#1A1918] hover:bg-[#FAF9F6] transition"
              >
                ${LINK_ICON_SVG}
              </button>
              <span class="text-xs text-[#1A1918]/45">
                ${formatTimeAgo(letter.created_at)}
              </span>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

// ==========================================
// 9. MODAL BACA SURAT PENUH (READER)
// ==========================================
function openReaderModal(letterId) {
  const letter = letters.find((l) => l.id === letterId);
  if (!letter) return;

  const modal = document.getElementById('readerModal');
  if (!modal) return;

  const embedUrl = getSpotifyEmbedUrl(letter.spotify_url);
  const senderLabel = letter.is_anonymous ? 'Anonymous' : (letter.from_name || 'Anonymous');

  document.getElementById('readerTo').textContent = `To ${letter.to_name}`;
  document.getElementById('readerMessage').textContent = letter.message;
  document.getElementById('readerFrom').textContent = `From ${senderLabel}`;
  document.getElementById('readerTime').textContent = formatTimeAgo(letter.created_at);

  const playerContainer = document.getElementById('readerSpotify');
  playerContainer.innerHTML = embedUrl
    ? `<iframe
        style="border-radius:12px"
        src="${embedUrl}"
        width="100%"
        height="152"
        frameborder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
      ></iframe>`
    : `<p class="text-xs text-[#1A1918]/40 italic">Invalid Spotify link</p>`;

  const copyBtn = document.getElementById('readerCopyBtn');
  if (copyBtn) {
    copyBtn.innerHTML = LINK_ICON_SVG;
    copyBtn.onclick = (e) => copyLetterLink(letter.id, copyBtn, e);
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeReaderModal() {
  const modal = document.getElementById('readerModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  const url = new URL(window.location.href);
  url.searchParams.delete('letter');
  window.history.replaceState({}, '', url.toString());
}

// ==========================================
// 10. MODAL TULIS SURAT BARU (COMPOSE)
// ==========================================
function openWriteModal() {
  const modal = document.getElementById('writeModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeWriteModal() {
  const modal = document.getElementById('writeModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function setupComposeForm() {
  const form = document.getElementById('writeForm');
  const anonToggle = document.getElementById('isAnonymous');
  const fromInputWrap = document.getElementById('fromNameWrap');
  const fromInput = document.getElementById('fromName');
  const messageInput = document.getElementById('messageInput');
  const charCount = document.getElementById('charCount');
  const spotifyInput = document.getElementById('spotifyUrl');
  const spotifyPreview = document.getElementById('spotifyPreview');

  if (anonToggle && fromInputWrap) {
    anonToggle.addEventListener('change', () => {
      fromInputWrap.classList.toggle('hidden', anonToggle.checked);
      if (anonToggle.checked && fromInput) fromInput.value = '';
    });
  }

  if (messageInput && charCount) {
    messageInput.addEventListener('input', () => {
      charCount.textContent = `${messageInput.value.length}/400`;
    });
  }

  if (spotifyInput && spotifyPreview) {
    spotifyInput.addEventListener('input', () => {
      const embedUrl = getSpotifyEmbedUrl(spotifyInput.value.trim());
      if (embedUrl) {
        spotifyPreview.innerHTML = `<iframe style="border-radius:12px" src="${embedUrl}" width="100%" height="80" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
      } else {
        spotifyPreview.innerHTML = '';
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const toName = document.getElementById('toName').value.trim();
      const isAnonymous = anonToggle ? anonToggle.checked : true;
      const fromName = fromInput ? fromInput.value.trim() : 'Anonymous';
      const message = messageInput.value.trim();
      const spotifyUrl = spotifyInput.value.trim();

      if (!toName || !message) {
        showToast('Please fill in recipient name and message.');
        return;
      }

      if (!extractSpotifyTrackId(spotifyUrl)) {
        showToast('Please enter a valid Spotify track link.');
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
      }

      try {
        const newLetter = await createLetter({
          toName,
          fromName,
          isAnonymous,
          message,
          spotifyUrl,
        });

        if (!letters.some((l) => l.id === newLetter.id)) {
          letters.unshift(newLetter);
        }
        renderLetters();

        form.reset();
        if (charCount) charCount.textContent = '0/400';
        if (spotifyPreview) spotifyPreview.innerHTML = '';
        if (fromInputWrap && anonToggle) {
          fromInputWrap.classList.toggle('hidden', anonToggle.checked);
        }

        closeWriteModal();
        showToast('Letter sent!', 'Your message is now live on the feed.');
      } catch {
        showToast('Failed to send letter. Please try again.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send Letter';
        }
      }
    });
  }
}

// ==========================================
// 11. SEARCH, FILTER, & INISIALISASI
// ==========================================
function setupFilters() {
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      currentSearch = e.target.value;
      renderLetters();
    });
  }

  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.getAttribute('data-filter');
      document.querySelectorAll('[data-filter]').forEach((b) => {
        b.classList.remove('bg-[#1A1918]', 'text-[#FAF9F6]');
        b.classList.add('bg-white', 'text-[#1A1918]/70');
      });
      btn.classList.add('bg-[#1A1918]', 'text-[#FAF9F6]');
      btn.classList.remove('bg-white', 'text-[#1A1918]/70');
      renderLetters();
    });
  });
}

async function initApp() {
  setupComposeForm();
  setupFilters();

  letters = await fetchLetters();
  renderLetters();

  subscribeToNewLetters();

  const params = new URLSearchParams(window.location.search);
  const sharedLetterId = params.get('letter');
  if (sharedLetterId) {
    openReaderModal(sharedLetterId);
  }
}

document.addEventListener('DOMContentLoaded', initApp);

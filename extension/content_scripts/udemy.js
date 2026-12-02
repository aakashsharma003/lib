/**
 * Library Extension — Udemy Content Script
 * 
 * Detects Udemy course pages, hides native UI chrome,
 * and injects Library's navbar + floating sidebar.
 */

(() => {
  'use strict';

  // Prevent double-injection
  if (document.getElementById('library-navbar')) return;

  // ── SVG Icons ──────────────────────────────────────────────
  const ICONS = {
    search: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    moon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    bell: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    bookOpen: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
    edit3: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    clock: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    send: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
    save: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    messageCircle: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    fileText: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`,
    info: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    play: `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
    user: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    video: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`
  };

  // ── Helpers ────────────────────────────────────────────────
  function getVideoTitle() {
    const el =
      document.querySelector('[data-purpose="course-header-title"]') ||
      document.querySelector('h1[class*="clp-lead__title"]') ||
      document.querySelector('[class*="video-viewer--title"]') ||
      document.querySelector('title');
    return el ? el.textContent.trim().replace(' | Udemy', '') : document.title;
  }

  function getCurrentTimestamp() {
    const video = document.querySelector('video');
    if (!video) return '0:00';
    const secs = Math.floor(video.currentTime);
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function seekTo(timeStr) {
    const video = document.querySelector('video');
    if (!video) return;
    const parts = timeStr.split(':').map(Number);
    let seconds = 0;
    if (parts.length === 3) seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2) seconds = parts[0] * 60 + parts[1];
    else seconds = parts[0];
    video.currentTime = seconds;
    video.play().catch(() => {});
  }

  // ── Toast ──────────────────────────────────────────────────
  function showToast(message, type = 'info') {
    let toast = document.getElementById('library-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'library-toast';
      toast.className = 'lib-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.className = `lib-toast ${type}`;
    requestAnimationFrame(() => toast.classList.add('show'));
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => toast.classList.remove('show'), 3000);
  }

  // ── Inject Navbar ──────────────────────────────────────────
  function injectNavbar() {
    const navbar = document.createElement('div');
    navbar.id = 'library-navbar';
    navbar.innerHTML = `
      <a class="lib-logo" href="https://your-library-app.com" target="_blank" title="Go to Library">
        <div class="lib-logo-icon">L</div>
        <span class="lib-logo-text">Library</span>
      </a>
      <div class="lib-search">
        <span class="lib-search-icon">${ICONS.search}</span>
        <input type="text" placeholder="Search your courses, notes, and more…" />
      </div>
      <div class="lib-actions">
        <button class="lib-action-btn" title="Toggle theme">${ICONS.moon}</button>
        <button class="lib-action-btn" title="Notifications">
          ${ICONS.bell}
          <span class="notif-dot"></span>
        </button>
        <div class="lib-avatar" title="Profile">A</div>
      </div>
    `;
    document.body.prepend(navbar);
    document.body.classList.add('library-ext-active');
  }

  // ── Inject Sidebar Panel ───────────────────────────────────
  function injectSidebar() {
    // Floating toggle button
    const toggle = document.createElement('button');
    toggle.id = 'library-sidebar-toggle';
    toggle.innerHTML = ICONS.bookOpen;
    toggle.title = 'Open Library Panel';
    document.body.appendChild(toggle);

    // Sidebar panel
    const panel = document.createElement('div');
    panel.id = 'library-sidebar-panel';
    panel.innerHTML = `
      <div class="lib-sidebar-tabs">
        <button class="lib-sidebar-tab active" data-tab="notes">
          ${ICONS.edit3} Notes
        </button>
        <button class="lib-sidebar-tab" data-tab="qa">
          ${ICONS.messageCircle} Q&A
        </button>
        <button class="lib-sidebar-tab" data-tab="overview">
          ${ICONS.info} Overview
        </button>
      </div>

      <!-- NOTES TAB -->
      <div class="lib-tab-content active" id="lib-tab-notes">
        <div class="lib-notes-input">
          <textarea id="lib-note-input" placeholder="Write a note at the current timestamp…" rows="3"></textarea>
          <div class="lib-notes-input-footer">
            <span class="lib-timestamp-badge" id="lib-current-ts">
              ${ICONS.clock} <span>0:00</span>
            </span>
            <button class="lib-save-btn" id="lib-save-note">
              ${ICONS.save} Save Note
            </button>
          </div>
        </div>
        <div class="lib-notes-list" id="lib-notes-list">
          <div class="lib-empty-state">
            <div class="lib-empty-state-icon">📝</div>
            <h3>No notes yet</h3>
            <p>Start taking notes while watching. They'll be saved with the video timestamp.</p>
          </div>
        </div>
      </div>

      <!-- Q&A TAB -->
      <div class="lib-tab-content" id="lib-tab-qa">
        <div class="lib-empty-state">
          <div class="lib-empty-state-icon">💬</div>
          <h3>Ask Questions</h3>
          <p>Ask AI-powered questions about this lecture and get instant answers.</p>
        </div>
        <div class="lib-qa-input-row">
          <input class="lib-qa-input" type="text" placeholder="Ask a question about this video…" />
          <button class="lib-qa-send-btn">${ICONS.send}</button>
        </div>
      </div>

      <!-- OVERVIEW TAB -->
      <div class="lib-tab-content" id="lib-tab-overview">
        <div class="lib-overview-section">
          <h3>Current Lecture</h3>
          <div class="lib-overview-meta">
            <div class="lib-overview-meta-item">
              <div class="lib-overview-meta-icon">${ICONS.video}</div>
              <span id="lib-overview-title">Loading…</span>
            </div>
            <div class="lib-overview-meta-item">
              <div class="lib-overview-meta-icon">${ICONS.fileText}</div>
              <span>Platform: Udemy</span>
            </div>
            <div class="lib-overview-meta-item">
              <div class="lib-overview-meta-icon">${ICONS.user}</div>
              <span id="lib-overview-instructor">Instructor info</span>
            </div>
          </div>
        </div>
        <div class="lib-overview-section">
          <h3>Quick Stats</h3>
          <div class="lib-overview-meta">
            <div class="lib-overview-meta-item">
              <div class="lib-overview-meta-icon">${ICONS.edit3}</div>
              <span id="lib-overview-note-count">0 notes taken</span>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(panel);

    // ─ Toggle sidebar open/close
    toggle.addEventListener('click', () => {
      const isOpen = panel.classList.toggle('open');
      toggle.classList.toggle('active', isOpen);
      toggle.title = isOpen ? 'Close Library Panel' : 'Open Library Panel';
    });

    // ─ Tab switching
    panel.querySelectorAll('.lib-sidebar-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        panel.querySelectorAll('.lib-sidebar-tab').forEach((t) => t.classList.remove('active'));
        panel.querySelectorAll('.lib-tab-content').forEach((c) => c.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById(`lib-tab-${tab.dataset.tab}`).classList.add('active');
      });
    });

    // ─ Populate overview
    setTimeout(() => {
      const titleEl = document.getElementById('lib-overview-title');
      if (titleEl) titleEl.textContent = getVideoTitle();

      const instructorEl = document.getElementById('lib-overview-instructor');
      const instrSource =
        document.querySelector('[class*="instructor-links"] a') ||
        document.querySelector('[data-purpose="instructor-name"]');
      if (instructorEl && instrSource) {
        instructorEl.textContent = `Instructor: ${instrSource.textContent.trim()}`;
      }
    }, 1500);
  }

  // ── Notes Logic ────────────────────────────────────────────
  let localNotes = [];

  function renderNotes() {
    const list = document.getElementById('lib-notes-list');
    if (!list) return;

    if (localNotes.length === 0) {
      list.innerHTML = `
        <div class="lib-empty-state">
          <div class="lib-empty-state-icon">📝</div>
          <h3>No notes yet</h3>
          <p>Start taking notes while watching. They'll be saved with the video timestamp.</p>
        </div>
      `;
      return;
    }

    list.innerHTML = localNotes
      .slice()
      .reverse()
      .map(
        (note, idx) => `
      <div class="lib-note-card" data-id="${note.id || idx}">
        <div class="lib-note-card-header">
          <span class="lib-note-timestamp" data-time="${note.timestamp}">
            ${ICONS.play} ${note.timestamp}
          </span>
          <button class="lib-note-delete" data-idx="${localNotes.length - 1 - idx}" title="Delete note">
            ${ICONS.trash}
          </button>
        </div>
        <div class="lib-note-content">${escapeHtml(note.content)}</div>
      </div>
    `
      )
      .join('');

    // Click timestamp to seek
    list.querySelectorAll('.lib-note-timestamp').forEach((el) => {
      el.addEventListener('click', () => seekTo(el.dataset.time));
    });

    // Delete note
    list.querySelectorAll('.lib-note-delete').forEach((el) => {
      el.addEventListener('click', async () => {
        const idx = parseInt(el.dataset.idx);
        const note = localNotes[idx];
        if (note?.id) {
          try {
            await LibraryAPI.deleteNote(note.id);
          } catch (e) {
            // Still remove locally
          }
        }
        localNotes.splice(idx, 1);
        renderNotes();
        updateNoteCount();
        showToast('Note deleted', 'info');
      });
    });
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function updateNoteCount() {
    const el = document.getElementById('lib-overview-note-count');
    if (el) el.textContent = `${localNotes.length} note${localNotes.length !== 1 ? 's' : ''} taken`;
  }

  // Update timestamp badge every second
  function startTimestampUpdater() {
    setInterval(() => {
      const badge = document.querySelector('#lib-current-ts span');
      if (badge) badge.textContent = getCurrentTimestamp();
    }, 1000);
  }

  // ── Initialize ────────────────────────────────────────────
  async function init() {
    injectNavbar();
    injectSidebar();
    startTimestampUpdater();

    // Load existing notes from API
    try {
      const data = await LibraryAPI.fetchNotes(window.location.href);
      if (data && Array.isArray(data.notes)) {
        localNotes = data.notes;
      } else if (Array.isArray(data)) {
        localNotes = data;
      }
      renderNotes();
      updateNoteCount();
    } catch (err) {
      console.log('[Library Extension] Could not fetch notes:', err.message);
      // Load from local storage fallback
      try {
        const stored = localStorage.getItem(`library_notes_${window.location.pathname}`);
        if (stored) {
          localNotes = JSON.parse(stored);
          renderNotes();
          updateNoteCount();
        }
      } catch (_) {}
    }

    // ─ Save note handler
    document.getElementById('lib-save-note')?.addEventListener('click', async () => {
      const input = document.getElementById('lib-note-input');
      const content = input?.value?.trim();
      if (!content) return;

      const btn = document.getElementById('lib-save-note');
      btn.disabled = true;
      btn.innerHTML = `<span class="lib-spinner"></span> Saving…`;

      const noteData = {
        content,
        timestamp: getCurrentTimestamp(),
        sourceUrl: window.location.href,
        videoTitle: getVideoTitle()
      };

      try {
        const saved = await LibraryAPI.saveNote(noteData);
        localNotes.push({
          id: saved?.id || Date.now(),
          content: noteData.content,
          timestamp: noteData.timestamp,
          created_at: new Date().toISOString()
        });
        showToast('Note saved successfully!', 'success');
      } catch (err) {
        // Save locally as fallback
        localNotes.push({
          id: Date.now(),
          content: noteData.content,
          timestamp: noteData.timestamp,
          created_at: new Date().toISOString()
        });
        // Persist to localStorage
        try {
          localStorage.setItem(
            `library_notes_${window.location.pathname}`,
            JSON.stringify(localNotes)
          );
        } catch (_) {}
        showToast('Saved locally (API unavailable)', 'info');
      }

      input.value = '';
      btn.disabled = false;
      btn.innerHTML = `${ICONS.save} Save Note`;
      renderNotes();
      updateNoteCount();
    });

    // ─ Keyboard shortcut: Ctrl+Shift+L to toggle sidebar
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'L') {
        e.preventDefault();
        document.getElementById('library-sidebar-toggle')?.click();
      }
    });

    console.log('[Library Extension] ✅ Injected on:', window.location.href);
  }

  // Wait for page to be ready, then initialize
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ── Message Listener (for sidebar panel communication) ────
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'GET_TIMESTAMP') {
      sendResponse({ timestamp: getCurrentTimestamp() });
      return;
    }
    if (message.action === 'SEEK_VIDEO') {
      seekTo(message.time);
      sendResponse({ success: true });
      return;
    }
    if (message.action === 'INJECT_LIBRARY_UI') {
      if (!document.getElementById('library-navbar')) {
        init();
      }
      sendResponse({ success: true });
      return;
    }
  });

  // Re-inject if Udemy does a SPA navigation
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (/\/course\//.test(location.href) && !document.getElementById('library-navbar')) {
        init();
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
})();

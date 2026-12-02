/**
 * Library Extension — Sidebar Panel Script
 * 
 * Handles standalone sidebar logic when rendered as a popup or side panel.
 * Communicates with the background service worker and content scripts.
 */

(() => {
  'use strict';

  // ── Tab Switching ──────────────────────────────────────
  const tabs = document.querySelectorAll('.sidebar-tab');
  const contents = document.querySelectorAll('.sidebar-content');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      contents.forEach((c) => c.classList.remove('active'));

      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      const target = document.getElementById(`tab-${tab.dataset.tab}`);
      if (target) target.classList.add('active');
    });
  });

  // ── Notes Management ───────────────────────────────────
  let notes = [];

  function renderNotes() {
    const list = document.getElementById('notes-list');
    const empty = document.getElementById('notes-empty');
    const countEl = document.getElementById('overview-note-count');

    if (!list) return;

    if (notes.length === 0) {
      list.innerHTML = '';
      if (empty) empty.style.display = 'block';
      if (countEl) countEl.textContent = '0';
      return;
    }

    if (empty) empty.style.display = 'none';
    if (countEl) countEl.textContent = notes.length.toString();

    list.innerHTML = notes
      .slice()
      .reverse()
      .map(
        (note, i) => `
        <div class="note-card" data-index="${notes.length - 1 - i}">
          <div class="note-card-header">
            <span class="note-timestamp" data-time="${note.timestamp}">
              ▶ ${note.timestamp}
            </span>
            <button class="note-delete-btn" data-index="${notes.length - 1 - i}" title="Delete">
              ✕
            </button>
          </div>
          <div class="note-text">${escapeHtml(note.content)}</div>
        </div>
      `
      )
      .join('');

    // Delete handlers
    list.querySelectorAll('.note-delete-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        notes.splice(idx, 1);
        saveNotesToStorage();
        renderNotes();
      });
    });

    // Timestamp click — send message to content script to seek
    list.querySelectorAll('.note-timestamp').forEach((el) => {
      el.addEventListener('click', () => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, {
              action: 'SEEK_VIDEO',
              time: el.dataset.time
            }).catch(() => {});
          }
        });
      });
    });
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ── Storage ────────────────────────────────────────────
  function saveNotesToStorage() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      const key = `library_notes_${new URL(tabs[0].url).pathname}`;
      chrome.storage.local.set({ [key]: notes });
    });
  }

  function loadNotesFromStorage() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      const key = `library_notes_${new URL(tabs[0].url).pathname}`;
      chrome.storage.local.get([key], (result) => {
        notes = result[key] || [];
        renderNotes();
      });

      // Populate overview title
      const titleEl = document.getElementById('overview-title');
      if (titleEl) {
        titleEl.textContent = tabs[0].title?.replace(' | Udemy', '') || '—';
      }
    });
  }

  // ── Save Note ──────────────────────────────────────────
  const saveBtn = document.getElementById('save-note-btn');
  const noteInput = document.getElementById('note-input');

  if (saveBtn && noteInput) {
    saveBtn.addEventListener('click', () => {
      const content = noteInput.value.trim();
      if (!content) return;

      // Get current timestamp from content script
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs[0]) return;

        chrome.tabs.sendMessage(
          tabs[0].id,
          { action: 'GET_TIMESTAMP' },
          (response) => {
            const timestamp = response?.timestamp || '0:00';

            notes.push({
              id: Date.now(),
              content,
              timestamp,
              created_at: new Date().toISOString()
            });

            noteInput.value = '';
            saveNotesToStorage();
            renderNotes();
          }
        );
      });
    });
  }

  // ── Update Timestamp Display ───────────────────────────
  function updateTimestamp() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      chrome.tabs.sendMessage(
        tabs[0].id,
        { action: 'GET_TIMESTAMP' },
        (response) => {
          const tsEl = document.querySelector('#current-timestamp span');
          if (tsEl && response?.timestamp) {
            tsEl.textContent = response.timestamp;
          }
        }
      );
    });
  }

  // ── Initialize ─────────────────────────────────────────
  loadNotesFromStorage();
  updateTimestamp();
  setInterval(updateTimestamp, 1000);
})();

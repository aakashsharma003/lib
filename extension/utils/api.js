/**
 * Library Extension — API Utilities
 * 
 * Handles all communication with the Library backend API.
 * Reads JWT from localStorage (key: "library_token") and
 * falls back to chrome.storage if unavailable.
 */

const LibraryAPI = (() => {
  const BASE_URL = 'https://your-library-api.com';

  /**
   * Retrieve the JWT auth token.
   * Priority: localStorage → chrome.storage
   */
  async function getToken() {
    // Try localStorage first (set by Library web app)
    const localToken = localStorage.getItem('library_token');
    if (localToken) return localToken;

    // Fallback to extension storage
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'GET_TOKEN' }, (response) => {
        resolve(response?.token || null);
      });
    });
  }

  /**
   * Make an authenticated request to the Library API.
   */
  async function request(endpoint, options = {}) {
    const token = await getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers
    };

    try {
      const response = await fetch(`${BASE_URL}${endpoint}`, {
        ...options,
        headers
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || `API error: ${response.status}`);
      }

      return response.json();
    } catch (err) {
      console.error('[Library Extension] API Error:', err);
      throw err;
    }
  }

  /**
   * Fetch notes for a given URL.
   */
  async function fetchNotes(sourceUrl) {
    return request(`/api/notes?url=${encodeURIComponent(sourceUrl)}`);
  }

  /**
   * Save a new note.
   */
  async function saveNote({ content, timestamp, sourceUrl, videoTitle }) {
    return request('/api/notes', {
      method: 'POST',
      body: JSON.stringify({
        content,
        timestamp,
        source_url: sourceUrl,
        platform: 'udemy',
        video_title: videoTitle
      })
    });
  }

  /**
   * Delete a note by ID.
   */
  async function deleteNote(noteId) {
    return request(`/api/notes/${noteId}`, {
      method: 'DELETE'
    });
  }

  return { getToken, fetchNotes, saveNote, deleteNote };
})();

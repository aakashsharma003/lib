# Library Chrome Extension

> Overlay Library's learning UI on top of Udemy course pages — take timestamped notes, ask questions, and track progress without leaving the video.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-7C3AED?style=flat-square)
![Platform](https://img.shields.io/badge/Platform-Chrome-4285F4?style=flat-square)

---

## ✨ Features

| Feature | Description |
|---|---|
| **Navbar Injection** | Replaces Udemy's header with Library's dark-purple branded navbar |
| **Floating Sidebar** | Notes, Q&A, and Overview tabs — always accessible via FAB button |
| **Timestamped Notes** | Auto-captures video timestamp; click to jump back |
| **API Sync** | Notes sync with Library backend via JWT auth |
| **Local Fallback** | Works offline — notes saved to `localStorage` when API is unavailable |
| **Theme Matching** | Udemy's course sidebar restyled to match Library's purple theme |
| **SPA Aware** | Detects Udemy navigation without full page reloads |

## 📁 File Structure

```
extension/
├── manifest.json              # MV3 manifest: permissions, content scripts
├── background.js              # Service worker: tab detection, token management
├── content_scripts/
│   └── udemy.js               # DOM injection: navbar, sidebar, notes logic
├── sidebar/
│   ├── sidebar.html           # Standalone sidebar (popup/panel)
│   ├── sidebar.css            # Sidebar styles
│   └── sidebar.js             # Sidebar panel logic
├── styles/
│   └── inject.css             # Injected CSS: navbar, sidebar, theme override
├── utils/
│   └── api.js                 # API client: JWT auth, notes CRUD
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

## 🚀 Installation (Development)

1. Open Chrome → `chrome://extensions/`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `extension/` directory
5. Navigate to any Udemy course page → the Library UI will appear

## ⚙️ Configuration

### API Endpoint
Update the `BASE_URL` in `utils/api.js`:
```js
const BASE_URL = 'https://your-library-api.com';
```

### JWT Token
The extension reads the JWT from:
1. `localStorage.getItem('library_token')` (set by Library web app)
2. `chrome.storage.local` (fallback)

### Host Permissions
Update `manifest.json` to point to your actual API domain:
```json
"host_permissions": [
  "*://*.udemy.com/*",
  "https://your-actual-api.com/*"
]
```

## 🎨 Design Tokens

| Token | Value |
|---|---|
| Primary Purple | `#7C3AED` |
| Dark Background | `#0f0b1a` |
| Accent Purple | `#a855f7` |
| Text Primary | `#e2e0e9` |
| Text Muted | `#c4b5fd` |
| Font | Inter (Google Fonts) |

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + Shift + L` | Toggle Library sidebar |

## 📡 API Endpoints

### Save Note
```http
POST /api/notes
Authorization: Bearer <jwt>
Content-Type: application/json

{
  "content": "note text",
  "timestamp": "4:32",
  "source_url": "https://udemy.com/course/...",
  "platform": "udemy",
  "video_title": "Lecture Title"
}
```

### Fetch Notes
```http
GET /api/notes?url=<encoded_url>
Authorization: Bearer <jwt>
```

### Delete Note
```http
DELETE /api/notes/<note_id>
Authorization: Bearer <jwt>
```

## ⚠️ Important Notes

- The extension **does NOT** touch Udemy's video player or DRM content
- It **does NOT** re-render or fetch Udemy's course content
- User must be logged into Udemy in their browser — the extension only overlays UI
- Notes are stored locally when the API is unavailable

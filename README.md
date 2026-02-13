# 🛡️ SafePrompt — PII Masking for ChatGPT

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7-646cff.svg)](https://vitejs.dev/)

**SafePrompt** is a privacy-focused Chrome extension that automatically detects and masks Personally Identifiable Information (PII) before sending prompts to ChatGPT. Your sensitive data is replaced with placeholders during transmission, and seamlessly restored when the AI responds — all without storing any data permanently.

---

## 🚀 Features

### 🔍 **Hybrid PII Detection Engine**
- **Layer 1 (Regex):** Detects structured PII with post-validation:
  - ✉️ **Email addresses**
  - 📞 **Phone numbers** (international formats, 7-15 digit validation)
  - 💳 **Credit card numbers** (Luhn algorithm validation)
  - 🔑 **API keys** (known prefixes: `sk-`, `ghp_`, `AKIA`, and context-aware generic keys)
  - 🌐 **IP addresses** (IPv4)
  - 🆔 **Social Security Numbers**
  
- **Layer 2 (Heuristic):** Keyword-proximity detection:
  - 📍 **Physical addresses** (US-style street addresses)
  - Context-aware SSN detection
  - Extensible for future NLP integration

### 🎯 **Smart Interception**
- **Secure Send Button:** A floating shield button appears next to ChatGPT's send button when PII is detected
- **Live PII Counter:** Badge shows number of detected items in real-time
- **Enter Key Hijacking:** Optionally intercepts `Enter` when PII is present (Shift+Enter for newlines still works)
- **Zero False Triggers:** When no PII is detected, the native ChatGPT experience is completely unaffected

### 🔄 **Automatic Round-Trip**
- **Response Observer:** MutationObserver watches ChatGPT's responses in real-time
- **Placeholder Unmasking:** When the AI echoes back `[EMAIL_1]` or similar placeholders, they're instantly replaced with original values
- **Streaming Support:** Handles ChatGPT's token-by-token streaming with 100ms debounced scanning

### 🎨 **Modern UI**
- **Floating Widget:** Draggable, collapsible shield icon with glassmorphism aesthetic
- **Stats Dashboard:** Real-time breakdown of protected items per type
- **Dark Mode Native:** Designed to blend seamlessly with ChatGPT's interface
- **Shadow DOM Isolation:** Tailwind CSS styles are fully isolated from the host page

### 🔒 **Privacy-First Architecture**
- **Session-Only Storage:** All mappings are in-memory only (Zustand store)
- **Zero Persistence:** No `localStorage`, no `chrome.storage`, no server communication
- **Tab Close = Data Gone:** When you close the tab, all PII mappings are permanently deleted
- **No Tracking:** No analytics, no telemetry, no data collection

---

## 📦 Installation

### Development Build

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/safeprompt.git
   cd safeprompt
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build the extension**
   ```bash
   npm run build
   ```
   This creates a production-ready extension in the `dist/` folder.

4. **Load in Chrome**
   - Open `chrome://extensions/`
   - Enable **Developer mode** (top-right toggle)
   - Click **Load unpacked**
   - Select the `dist/` folder

5. **Navigate to ChatGPT**
   - Go to [https://chatgpt.com](https://chatgpt.com)
   - The shield icon should appear in the bottom-right corner

### Development Mode (Hot Reload)

```bash
npm run dev
```
This starts Vite's dev server with HMR. Load the extension from the dev build output (check console for the path).

---

## 🏗️ Architecture

### Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Build** | Vite 7 + TypeScript 5.9 | Fast HMR, type safety, modern bundling |
| **Framework** | React 19 (Functional) | UI components with hooks |
| **Extension SDK** | CRXJS 2.3 | Manifest V3 Chrome extension bundler |
| **State** | Zustand 5 | Lightweight, in-memory session store |
| **Styling** | Tailwind CSS v4 | Utility-first CSS with Shadow DOM isolation |
| **Types** | @types/chrome | Full Chrome Extension API typing |

### Project Structure

```
safeprompt/
├── manifest.json              # MV3 manifest (auto-transformed by CRXJS)
├── vite.config.ts            # Vite + CRXJS + Tailwind config
├── tsconfig.json             # TypeScript config with path aliases
├── src/
│   ├── assets/               # Extension icons (16/48/128 PNG)
│   ├── background/
│   │   └── index.ts          # Service worker (minimal)
│   ├── content/
│   │   ├── index.tsx         # Content script entry (Shadow DOM mount)
│   │   ├── App.tsx           # Root component
│   │   ├── components/
│   │   │   ├── FloatingWidget.tsx      # Draggable shield widget
│   │   │   ├── StatsPanel.tsx          # Stats dashboard UI
│   │   │   └── SecureSendButton.tsx    # Secure send button portal
│   │   ├── hooks/
│   │   │   ├── useInterceptor.ts       # DOM watcher + send logic
│   │   │   └── useResponseObserver.ts  # Response unmasking hook
│   │   └── services/
│   │       ├── Interceptor.ts          # ChatGPT DOM manipulation
│   │       └── ResponseObserver.ts     # MutationObserver for responses
│   ├── core/
│   │   ├── PIIDetector.ts    # Hybrid detection engine
│   │   ├── SessionStore.ts   # Zustand in-memory store
│   │   └── index.ts          # Barrel exports
│   └── styles/
│       └── globals.css       # Tailwind v4 entry (`@import "tailwindcss";`)
└── dist/                     # Build output (load as unpacked extension)
```

---

## 🔧 How It Works

### 1. **Detection Phase**
```typescript
const detector = new PIIDetector();
const matches = detector.detect("My email is user@example.com");
// matches => [{ type: "EMAIL", value: "user@example.com", start: 12, end: 31 }]
```

### 2. **Masking Phase**
```typescript
const counters = new Map(); // Session-unique counters per type
const { masked, newMappings } = detector.mask(text, counters);
// masked => "My email is [EMAIL_1]"
// newMappings => Map { "[EMAIL_1]" => "user@example.com" }
```

### 3. **Interception Phase**
- User types in ChatGPT's textarea
- `useInterceptor` hook polls the textarea via `requestAnimationFrame`
- When PII is detected, `SecureSendButton` appears
- User clicks the shield button (or presses `Enter`)
- `secureSend()` grabs text → masks it → injects masked text → clicks native send button

### 4. **Round-Trip Phase**
- ChatGPT processes the masked prompt and generates a response
- `ResponseObserver` watches for new assistant messages via `MutationObserver`
- When `[EMAIL_1]` appears in a text node, it's replaced with `user@example.com`
- User sees their original data seamlessly restored

### Data Flow Diagram

```mermaid
flowchart LR
    A[User types in ChatGPT] --> B{PII Detected?}
    B -->|No| C[Native Send]
    B -->|Yes| D[Secure Send Button appears]
    D --> E[PIIDetector.mask]
    E --> F[SessionStore\nplaceHolder ↔ real]
    E --> G[Inject masked text\ninto textarea]
    G --> H[Click native send]
    H --> I[ChatGPT processes\nmasked prompt]
    I --> J[AI Response arrives]
    J --> K[ResponseObserver\nMutationObserver]
    K --> L{Contains\nplaceholders?}
    L -->|Yes| M[Replace with\nreal values]
    L -->|No| N[No action]
    M --> O[User sees\noriginal data]
```

---

## ⚙️ Configuration

### Customizing Detection Patterns

Edit [src/core/PIIDetector.ts](src/core/PIIDetector.ts):

```typescript
const PATTERNS: Record<string, { type: PIIType; regex: RegExp }> = {
  email: {
    type: "EMAIL",
    regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  },
  // Add your custom pattern:
  customKey: {
    type: "API_KEY",
    regex: /mycompany_[A-Z0-9]{32}/g,
  },
};
```

### Adding New PII Types

1. Update the `PIIType` union in `PIIDetector.ts`:
   ```typescript
   export type PIIType =
     | "EMAIL"
     | "PHONE"
     | "YOUR_NEW_TYPE"; // Add here
   ```

2. Update `PIIStats` in `SessionStore.ts`:
   ```typescript
   export interface PIIStats {
     EMAIL: number;
     PHONE: number;
     YOUR_NEW_TYPE: number; // Add here
   }
   ```

3. Update `STAT_LABELS` in `StatsPanel.tsx`:
   ```typescript
   { key: "YOUR_NEW_TYPE", icon: "🔐", label: "Your Label" },
   ```

### Manifest Permissions

Currently uses minimal permissions:
- `activeTab` — Access the current tab only
- `scripting` — Inject the content script programmatically

**No host permissions** — the extension only activates on `chatgpt.com/*` and `chat.openai.com/*` via `content_scripts` matches in [manifest.json](manifest.json).

---

## 🧪 Testing

### Manual Testing Checklist

1. **Email Detection**  
   Type: `"My email is test@example.com"` → Shield button should appear

2. **Phone Detection**  
   Type: `"Call me at +1-555-123-4567"` → Badge should show 1

3. **Credit Card Detection**  
   Type: `"My card is 4111-1111-1111-1111"` → Detected (passes Luhn check)

4. **API Key Detection**  
   Type: `"My OpenAI key is sk-proj-abc123..."` → Detected

5. **Round-Trip**  
   - Send a prompt with an email
   - Ask ChatGPT to repeat your email
   - Verify it appears as the real email, not `[EMAIL_1]`

6. **Toggle Disable**  
   - Open the stats panel (click the shield)
   - Toggle masking OFF
   - Send a prompt with PII — should send unmasked

7. **Clear Session**  
   - Mask some PII
   - Click **Clear** in the stats panel
   - Badge should reset to 0

### Automated Testing (Future)

```bash
# Unit tests (to be added)
npm test

# E2E tests with Playwright (to be added)
npm run test:e2e
```

---

## 🎨 UI Components

### FloatingWidget

- **Location:** Bottom-right corner (24px margin)
- **Draggable:** Click and drag to reposition
- **Collapsible:** Click to toggle stats panel
- **Keyboard:** `Alt+Shift+S` to toggle
- **Badge:** Red pill shows total protected items

### StatsPanel

- **Glassmorphism:** `bg-gray-900/80 backdrop-blur-xl`
- **Toggle Switch:** Enable/disable masking
- **Per-Type Breakdown:** Only shows active PII types
- **Round-Trip Indicator:** Green "🔄 X items unmasked in responses"
- **Clear Session:** Red destructive button

### SecureSendButton

- **Appearance:** Only visible when PII is detected
- **Position:** Fixed, 44px left of ChatGPT's native send button
- **Badge:** Shows live PII count
- **Flash Feedback:** Turns green briefly on successful send

---

## 🔐 Security Considerations

### What SafePrompt Does

✅ **Masks PII before sending to ChatGPT**  
✅ **Stores mappings only in memory**  
✅ **Clears all data on tab close**  
✅ **Runs entirely client-side (no server)**  
✅ **Uses Shadow DOM to isolate styles**  
✅ **Respects user's enable/disable toggle**

### What SafePrompt Does NOT Do

❌ **Does NOT prevent OpenAI from logging the masked placeholders**  
❌ **Does NOT protect against shoulder-surfing attacks**  
❌ **Does NOT work if the user copies/pastes PII manually**  
❌ **Does NOT retroactively mask existing conversation history**  
❌ **Does NOT mask PII in file uploads or images**

### Threat Model

**SafePrompt protects against:**
- Accidental PII leakage when sharing ChatGPT conversation links
- Persistent storage of sensitive data in OpenAI's logs (masked form only)
- Browser history/cache containing raw PII in URLs

**SafePrompt does NOT protect against:**
- Determined attackers with access to your machine
- OpenAI's internal data retention policies (placeholders may still be logged)
- Man-in-the-middle attacks (HTTPS handles this separately)

---

## 🛠️ Development

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview production build locally |

### Code Style

- **TypeScript Strict Mode:** All files use `strict: true`
- **Functional React:** No class components
- **Hooks Over HOCs:** Prefer custom hooks for logic reuse
- **No `any`:** All types are explicit or inferred

### Adding Dependencies

When adding new dependencies:
1. Install as `devDependencies` if build-time only
   ```bash
   npm install -D some-build-tool
   ```
2. Install as `dependencies` if runtime (bundled)
   ```bash
   npm install some-library
   ```

### Hot Reload Caveats

- **Content scripts:** Full page reload required after edit (Chrome limitation)
- **Background worker:** Auto-reloads on file change (CRXJS handles this)
- **UI components:** Full HMR support via Vite + React Fast Refresh

---

## 📝 Roadmap

### v0.2.0 (Upcoming)
- [ ] NLP-based PII detection (replace heuristic layer)
- [ ] Firefox extension support
- [ ] Customizable placeholder format (e.g., `<EMAIL_1>` vs `[EMAIL_1]`)
- [ ] Export/import PII mappings (encrypted JSON)

### v0.3.0
- [ ] Multi-language support (i18n)
- [ ] Address detection (international formats)
- [ ] GDPR/CCPA compliance audit
- [ ] Automated E2E tests (Playwright)

### v1.0.0
- [ ] Published to Chrome Web Store
- [ ] Stable API for third-party integrations
- [ ] Comprehensive documentation site

---

## 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

1. **Fork the repository**
2. **Create a feature branch** (`git checkout -b feature/amazing-detection`)
3. **Commit your changes** (`git commit -m 'Add SSN format X'`)
4. **Push to the branch** (`git push origin feature/amazing-detection`)
5. **Open a Pull Request**

### Pull Request Checklist

- [ ] Code passes `npm run build` without errors
- [ ] TypeScript types are explicit (no `any`)
- [ ] New PII types include test prompts in PR description
- [ ] UI changes include before/after screenshots
- [ ] Updated README if adding new features

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- **CRXJS Team** — Seamless Chrome extension development with Vite
- **Tailwind CSS** — Rapid UI prototyping with utility classes
- **Zustand** — Simple, performant state management
- **ChatGPT Community** — Feature requests and feedback

---

## 📧 Contact

**Project Maintainer:** [Your Name](https://github.com/yourusername)  
**Issues:** [GitHub Issues](https://github.com/yourusername/safeprompt/issues)  
**Discussions:** [GitHub Discussions](https://github.com/yourusername/safeprompt/discussions)

---

<div align="center">
  <strong>Built with ❤️ for privacy-conscious AI users</strong><br>
  <sub>If this project helped you, consider giving it a ⭐ on GitHub!</sub>
</div>

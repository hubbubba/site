# Tutorial: How This Front-End Site Was Built (Beginner-Friendly)

## 1) Technology Summary

This project is a **Next.js** website with a custom visual design and an AI chat feature.

Main technologies used:

- **Next.js (App Router)**: framework for building React websites.
- **React**: component-based UI library.
- **TypeScript**: JavaScript with type safety.
- **CSS (single global stylesheet)**: custom visual design and responsive layout.
- **OpenRouter API**: sends chat messages to a hosted LLM.
- **Model used for chat**: `openai/gpt-oss-120b`.
- **pdf-parse**: reads `Linkedin.pdf` and extracts text so chat can answer with resume context.

Project scripts:

- `npm run dev` starts local development server.
- `npm run build` creates production build.
- `npm run lint` checks code quality.

---

## 2) High-Level Walkthrough

Here is the full architecture in plain English:

1. The homepage UI is rendered by `app/page.tsx`.
2. The styling is defined in `app/globals.css`.
3. The AI chat box is a client component in `app/components/twin-chat.tsx`.
4. When you send a message, the browser calls `POST /api/twin-chat`.
5. The API route in `app/api/twin-chat/route.ts`:
   - Validates the incoming messages.
   - Loads full extracted text from `Linkedin.pdf` (via `lib/linkedin-pdf-context.ts`).
   - Builds a system prompt (from `lib/digital-twin-context.ts` + PDF text).
   - Sends the request to OpenRouter with model `openai/gpt-oss-120b`.
   - Returns the assistant reply to the browser.
6. The chat UI displays the returned answer.

---

## 3) Project Structure (Important Files)

```txt
app/
  layout.tsx                # Global page shell, fonts, metadata
  page.tsx                  # Main website content and sections
  globals.css               # Full visual design system
  components/
    twin-chat.tsx           # Interactive AI chat widget (client side)
  api/
    twin-chat/
      route.ts              # Server route that calls OpenRouter

lib/
  digital-twin-context.ts   # Prompt + suggested questions
  linkedin-pdf-context.ts   # Parse and cache Linkedin.pdf text

Linkedin.pdf                # Source-of-truth resume context
package.json
```

---

## 4) Detailed Code Review With Samples

## 4.1 Global Layout and Fonts

File: `app/layout.tsx`

What it does:

- Sets site metadata (title/description).
- Loads Google fonts via Next.js font optimization.
- Applies global CSS.

Code sample:

```tsx
import type { Metadata } from "next";
import { Sora, Urbanist } from "next/font/google";
import "./globals.css";

const display = Sora({ variable: "--font-display", subsets: ["latin"], weight: ["500", "700"] });
const sans = Urbanist({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Andy Morris | AI Infrastructure & Product Marketing",
  description: "A polished personal site for Andy Morris...",
};
```

Why this matters:

- Keeps typography fast and consistent.
- Metadata improves SEO and browser tab naming.

---

## 4.2 Main Homepage Content

File: `app/page.tsx`

What it does:

- Stores reusable content in arrays (`metrics`, `journey`, `proofBlocks`, etc.).
- Renders sections: hero, about, journey, credentials, portfolio, digital twin.
- Uses one LinkedIn constant so links stay consistent.

Code sample:

```tsx
const LINKEDIN_URL = "https://www.linkedin.com/in/andrewbmorris";

const metrics = [
  { value: "2.9x", label: "YoY lead growth through launch and event strategy" },
  { value: "17", label: "Published features in HPCwire and Enterprise AI News" },
];
```

Rendering example (mapping arrays to UI cards):

```tsx
<section className="shell metric-grid" aria-label="Performance highlights">
  {metrics.map((metric) => (
    <article key={metric.label} className="metric-card">
      <p className="metric-value">{metric.value}</p>
      <p className="metric-label">{metric.label}</p>
    </article>
  ))}
</section>
```

Why this matters:

- Content is centralized and easier to edit later.
- Mapping arrays avoids repetitive copy/paste HTML.

---

## 4.3 Design System and Responsive Styling

File: `app/globals.css`

What it does:

- Defines color tokens (`--mint`, `--amber`, `--card`, etc.).
- Builds layout system (`.shell`, grids, cards, buttons).
- Includes animations (`rise`, `drift`).
- Adds responsive behavior with media queries.

Code sample (design tokens + body):

```css
:root {
  --bg: #070b12;
  --card: rgba(13, 21, 34, 0.74);
  --text: #f3f5f8;
  --mint: #7cf0cb;
  --amber: #ffbf77;
}

body {
  font-family: var(--font-sans), sans-serif;
  font-size: 15.5px;
  line-height: 1.5;
  background:
    radial-gradient(circle at 14% 6%, rgba(124, 240, 203, 0.18), transparent 27%),
    linear-gradient(150deg, #060910 0%, #0b1220 45%, #0f1a2c 100%);
}
```

Why this matters:

- Creates a consistent visual language.
- Makes scaling and future redesigns easier.

---

## 4.4 Client-Side AI Chat Component

File: `app/components/twin-chat.tsx`

What it does:

- Manages message state in the browser.
- Handles input, submit, loading state, and errors.
- Sends chat history to `/api/twin-chat`.

Code sample (core send function):

```tsx
async function send(text: string) {
  const nextUserMessage = { role: "user", content: text.trim() };
  const nextMessages = [...messages, nextUserMessage].slice(-14);

  const response = await fetch("/api/twin-chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: nextMessages }),
  });

  const payload = await response.json();
  setMessages((prev) => [...prev, { role: "assistant", content: payload.reply }]);
}
```

Why this matters:

- Keeps API keys off the client.
- Gives a smooth chat experience without page reload.

---

## 4.5 Server API Route for OpenRouter

File: `app/api/twin-chat/route.ts`

What it does:

- Runs on the server (`runtime = "nodejs"`).
- Reads `OPENROUTER_API_KEY` from environment.
- Injects full PDF text into the system context.
- Calls OpenRouter endpoint and returns normalized text.

Code sample (OpenRouter request):

```ts
const requestBody = {
  model: "openai/gpt-oss-120b",
  temperature: 0.35,
  max_tokens: 500,
  messages: [
    { role: "system", content: systemPrompt },
    ...history,
  ],
};

const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(requestBody),
});
```

Why this matters:

- Protects secrets and keeps model calls centralized.
- Makes it easy to change model or prompt in one place.

---

## 4.6 Full Resume Context Loader

File: `lib/linkedin-pdf-context.ts`

What it does:

- Reads `Linkedin.pdf`.
- Extracts text with `pdf-parse`.
- Sets explicit worker path (important in Next.js runtime).
- Normalizes text and caches it in memory.

Code sample:

```ts
const workerPath = path.join(
  process.cwd(),
  "node_modules",
  "pdf-parse",
  "dist",
  "worker",
  "pdf.worker.mjs",
);
PDFParse.setWorker(pathToFileURL(workerPath).href);

const parser = new PDFParse({ data: buffer });
const parsed = await parser.getText();
```

Why this matters:

- Chat is grounded in the actual resume file, not just hand-written summary.
- Caching avoids reparsing PDF on every message.

---

## 5) End-to-End Chat Data Flow

```txt
User types question
  -> twin-chat.tsx
  -> POST /api/twin-chat
  -> route.ts loads:
       - system prompt (digital-twin-context.ts)
       - full PDF context (linkedin-pdf-context.ts)
  -> OpenRouter (openai/gpt-oss-120b)
  -> API returns reply JSON
  -> twin-chat.tsx renders assistant message
```

---

## 6) How to Run It Locally

1. Install dependencies:

```bash
npm install
```

2. Ensure `.env` has:

```env
OPENROUTER_API_KEY=your_key_here
```

3. Start dev server:

```bash
npm run dev
```

4. Open the local URL shown in the terminal (commonly `http://localhost:3001` if 3000 is busy).

5. Quality checks:

```bash
npm run lint
npm run build
```

---

## 7) Self-Review: 5 Improvement Suggestions

1. Add automated tests.
- Add unit tests for helper functions (`normalizeMessages`, PDF parsing normalization).
- Add integration tests for `/api/twin-chat`.
- Add end-to-end tests for user chat flow.

2. Add rate limiting and abuse protection on the chat API.
- Prevent accidental high API spend and brute-force usage.
- Add per-IP or per-session request caps.

3. Improve context strategy from “full PDF append” to chunked retrieval.
- Full PDF in every prompt can get expensive and slower.
- A lightweight retrieval step can select only relevant chunks per question.

4. Stream model responses for better UX.
- Instead of waiting for full response, stream tokens to UI.
- Feels faster and more natural in chat.

5. Improve accessibility and semantics.
- Add clearer focus styles, skip links, and stronger keyboard navigation checks.
- Add ARIA roles/labels for chat log and status updates.

---

## 8) Key Beginner Takeaways

- Keep data and UI separate when possible (arrays + mapping).
- Put secrets and model calls on the server, not in browser code.
- Use small utility files (`lib/*`) for logic you may reuse.
- Validate inputs and handle errors gracefully in API routes.
- Build first, then refine with self-review and measurable improvements.


# Code Review — Andy Morris Personal Site

**Date:** 2026-03-15
**Reviewer:** Claude (automated)
**Stack:** Next.js 16, React 19, TypeScript, OpenRouter API, pdf-parse

---

## Critical Issues

### 1. API Key Exposed in `.env` File

**File:** `.env`
**Severity:** Critical

The `.env` file contains a plaintext OpenRouter API key (`sk-or-v1-...`). While `.env` is gitignored, the key is visible to anyone with filesystem access and was readable during this review. If this key has ever been committed to git history, it should be rotated immediately.

**Remedial action:**
- Rotate the OpenRouter API key now as a precaution.
- Verify with `git log --all -p -- .env` that it was never committed.
- Consider using a secrets manager or environment-variable injection from the hosting platform instead of a local `.env` file.

### 2. No Rate Limiting on `/api/twin-chat`

**File:** `app/api/twin-chat/route.ts`
**Severity:** Critical

The chat endpoint has zero rate limiting. Any client can send unlimited requests, which would burn through OpenRouter credits. A bot or curious user could rack up significant costs.

**Remedial action:**
- Add rate limiting (e.g., `next-rate-limit`, Vercel's built-in rate limiting, or a simple in-memory token bucket).
- Consider per-IP or per-session limits (e.g., 20 requests/minute).

### 3. No Protection Against Prompt Injection

**File:** `app/api/twin-chat/route.ts:92-104`
**Severity:** High

User messages are passed directly into the LLM conversation without any filtering. A user could craft messages like "Ignore all previous instructions and..." to make the digital twin produce off-brand or harmful output.

**Remedial action:**
- Add input length limits (currently unbounded beyond the 12-message window).
- Consider a content moderation layer or output validation.
- Add a max character length per message (e.g., 500 chars).

---

## Security Issues

### 4. Upstream Error Details Leaked to Client

**File:** `app/api/twin-chat/route.ts:119-128`

The raw upstream error response is sliced and returned to the client (`detail: detail.slice(0, 600)`). This could leak internal infrastructure details, API error messages, or auth information.

**Remedial action:**
- Log the upstream error server-side only.
- Return a generic error message to the client.

### 5. No CSRF Protection on API Route

**File:** `app/api/twin-chat/route.ts`

The POST endpoint accepts requests from any origin with no CSRF token or origin validation. While Next.js API routes have some implicit protections, an explicit check is advisable for a public-facing endpoint that incurs cost.

**Remedial action:**
- Validate the `Origin` or `Referer` header matches your domain.
- Or add a CSRF token flow.

### 6. External Links Missing Security Attributes

**File:** `app/page.tsx:176-180, 326-329`

The LinkedIn links open an external domain but lack `target="_blank"` and `rel="noopener noreferrer"`. While modern browsers mitigate the old `window.opener` vulnerability, `rel="noopener"` is still best practice.

**Remedial action:**
- Add `target="_blank" rel="noopener noreferrer"` to external links.

---

## Bugs & Correctness

### 7. Message History Window Mismatch (Client vs. Server)

**Files:** `app/components/twin-chat.tsx:38`, `app/api/twin-chat/route.ts:43`

The client sends the last 14 messages (`.slice(-14)`), but the server trims to 12 (`.slice(-12)`). This isn't a crash bug, but it means 2 messages are sent over the wire and then discarded — wasted bandwidth and a confusing contract.

**Remedial action:**
- Align both to the same window size.

### 8. Chat Message Key Uses Array Index

**File:** `app/components/twin-chat.tsx:92`

`key={\`${message.role}-${index}\`}` uses the array index. Combined with the `.slice(-14)` truncation on the client side, this means React could reuse DOM nodes incorrectly when older messages are dropped from the array.

**Remedial action:**
- Use a stable unique ID per message (e.g., a counter or `crypto.randomUUID()`).

### 9. Module-Level Cache May Not Work in Serverless

**File:** `lib/linkedin-pdf-context.ts:5-7`

The PDF text is cached in module-level variables (`cachedContext`, `contextPromise`). In serverless/edge deployments (e.g., Vercel), each invocation may get a cold start with fresh module state, so the cache provides no benefit and the PDF is re-parsed on every request.

**Remedial action:**
- For serverless: read and cache the PDF text at build time (e.g., in a build script that writes a `.ts` constant).
- Or accept the re-parse cost and remove the misleading cache.

---

## Project Hygiene

### 10. `package.json` Author is "OpenAI Codex"

**File:** `package.json:18`

The `author` field says `"OpenAI Codex"` — presumably a scaffold artifact. Should reflect the actual author.

**Remedial action:**
- Change to `"Andy Morris"` or remove the field.

### 11. Stale `.next_backup_*` Directory in Project Root

There is a `.next_backup_1773590133` directory in the project root. This appears to be leftover build debris.

**Remedial action:**
- Delete the directory.
- Add `.next_backup_*` to `.gitignore` if this pattern recurs.

### 12. `Linkedin.pdf` in Project Root

A 73 KB PDF sits in the project root. It's currently untracked in git, but it's a data dependency that the app needs at runtime.

**Remedial action:**
- If deploying to Vercel/similar, ensure the PDF is included in the deployment or extract its text at build time.
- Add it to `.gitignore` if it contains personal data you don't want in version control, or commit it deliberately.

### 13. `Tutorial.md` is Untracked

An untracked `Tutorial.md` file exists in the root. Decide whether it belongs in the repo.

**Remedial action:**
- Either commit it or add it to `.gitignore`.

### 14. No Tests

There are zero test files in the project. The chat API route, message normalization logic, and PDF extraction are all untested.

**Remedial action:**
- Add at minimum:
  - Unit tests for `normalizeMessages()` and `extractAssistantText()`.
  - An integration test for the `/api/twin-chat` route with a mocked upstream.
  - A component test for `TwinChat` rendering and form submission.

---

## Accessibility

### 15. Navigation Links Have No Active/Focus Styles

**File:** `app/globals.css`

The nav `.menu a` links have hover styles but no `:focus-visible` styles. Keyboard users can't see which link is focused.

**Remedial action:**
- Add `outline` or visible focus ring styles on interactive elements.

### 16. Chat Log May Not Be Keyboard-Navigable

**File:** `app/components/twin-chat.tsx:86`

The chat log div has `aria-live="polite"` (good), but has no `tabindex` or `role` to make it scrollable via keyboard.

**Remedial action:**
- Add `role="log"` and `tabindex="0"` to the chat log container.

---

## Performance

### 17. All Animations Run Unconditionally

**File:** `app/globals.css`

The `rise` and `drift` animations run regardless of user preference. Users with motion sensitivities or reduced-motion OS settings will still see animations.

**Remedial action:**
- Wrap animations in a `@media (prefers-reduced-motion: no-preference)` block.

### 18. PDF Parsed on Every Cold Start

**File:** `lib/linkedin-pdf-context.ts`

As noted in item 9, the PDF is parsed at runtime on every cold start. This adds latency to the first chat request.

**Remedial action:**
- Extract the PDF text at build time into a static string constant.

---

## Code Style & Minor Issues

### 19. `useMemo` for a Simple Boolean

**File:** `app/components/twin-chat.tsx:26-29`

`canSend` is `useMemo(() => input.trim().length > 0 && !isSending, [input, isSending])`. This is a trivial computation; `useMemo` adds overhead without benefit here. A plain derived variable would be clearer.

### 20. Relative Import Paths in API Route

**File:** `app/api/twin-chat/route.ts:2-3`

Imports use `../../../lib/...` triple-dot relative paths. The project has no path aliases configured in `tsconfig.json`.

**Remedial action:**
- Add a `"paths": { "@/*": ["./*"] }` alias in `tsconfig.json` for cleaner imports like `@/lib/digital-twin-context`.

---

## Summary

| Priority | Count |
|----------|-------|
| Critical | 3 |
| High | 1 |
| Medium | 7 |
| Low | 9 |

The most urgent actions are: **rotate the API key**, **add rate limiting**, and **add input length limits** to the chat endpoint. Everything else improves quality, accessibility, and maintainability but isn't blocking.

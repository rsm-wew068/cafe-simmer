# Meow Café

A bilingual (**English / 中文**) AI culinary companion and recipe app designed in a **Parisian Brasserie** letterpress aesthetic — built as a standalone **native iOS app** (React Native + Expo + Xcode) backed by a **Vercel Serverless API** powered by **OpenAI's Responses API** (`gpt-6-luna` / `gpt-6.1-terra`) with native live web search.

**Live Web / API:** https://cafe-simmer.vercel.app

---

## Highlights

- **Single-Call Grounded Culinary Agent (`Ask`)**: Ask for any dish or café drink in English or Chinese; uses OpenAI Responses API (`reasoning: low`, strict JSON output, native `web_search` tool) to generate beginner-friendly recipes with verified web citations and real food photos.
- **Flexible Personalization & Taste Memory (`For You`)**: Records structured taste events (`chat_ask`, `recipe_save`, `recipe_like`, `recipe_edit`, `recipe_dismiss`) plus inline `memoryUpdate` notes; manually triggered discovery curates 3 cohesive recipes tailored to your palate without repeating dismissed or shown dishes.
- **Liked/Saved Favorite Consistency**: Avoids rigid regex locks — only recipes you explicitly **Like** or **Save** are forwarded as trusted favorites (`matchedFavoriteRecipeId`), leaving unliked dishes free for fresh styles and exploration.
- **Dual-Process Food-Science Decision Harness (`System 1 + System 2`)**: Every newly drafted or edited recipe passes through a zero-output-token **OpenAI Decisions API** (`POST /v1/decisions` on `gpt-6-luna`, ~150ms, ~$0.00004/check) gate scoring `chemistry_valid`, `equipment_safe`, `sycophantic_swap`, `missing_doneness_cue`, and `verdict` (`pass` / `revise` / `reject_swap`). Only flagged drafts trigger a targeted repair or honest refusal — preventing sycophantic 1:1 bad swaps (e.g., milk for heavy cream) and air-fryer scorching traps without brittle hardcoded rules.
- **Live Multimodal Cook Mode Photo Coach (`拍照检查 / Check My Dish`)**: Snap before/after photos of your dish mid-cook (`expo-image-picker`), run a System-1 visual decision check + System-2 vision comparison (`gpt-6.1-terra` with `input_image`), start **1-tap Rescue Timers** with real iOS background alerts (`expo-notifications`), auto-save appliance constraints (e.g., *"Air fryer min temp 300°F"*) into Kitchen Memory, and patch the saved recipe step for next time.
- **Hands-Free Cook Mode**: Keeps the screen awake (`expo-keep-awake`), auto-detects English & Chinese durations directly from step text (including multi-timer steps like `30–60 分钟` and `5–10 秒`), tracks countdown via wall-clock timestamps across app backgrounding/lock screen, and schedules real iOS local notifications with sound (`expo-notifications`) plus triple haptic feedback.
- **Built-In Token Cost Telemetry & Spend Guard**: Calculates per-request cost from OpenAI `usage` tokens (`gpt-6-luna`: $0.10 / $0.50 per 1M tokens; `gpt-6.1-terra`: $1.00 / $5.00 per 1M tokens) and enforces an editable **$1.00** spending limit on both client and server (`HTTP 402`).
- **Seamless EN ↔ 中文 Switching**: Translates saved chats, Cookbook recipes, recommendations, and Taste Notes on demand when switching languages.
- **Cookbook & Market Groceries Ledger**: Save, like, edit via chat or manual editor, and send ingredients directly into an aisle-grouped shopping ledger.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Mobile & Web Client (React Native + Expo + TypeScript)"]
        UI["4 Tabs: Ask · For You · Cookbook · Groceries"]
        Cook["Cook Mode (Wall-Clock Timers + iOS Notifications)"]
        Store["Local-First AsyncStorage (Recipes, Events, Spend Guard)"]
        ClientSvc["llmRecipeService.ts + foodImageService.ts"]
        UI --> ClientSvc
        UI --> Cook
        UI <--> Store
    end

    subgraph Backend["Vercel Serverless API (Node.js · api/index.mjs -> server/index.mjs)"]
        API["/api/chat · /api/recommend · /api/edit-recipe · /api/cook-coach · /api/translate"]
        Gate["System-1 Food-Science & Visual Decision Gate (POST /v1/decisions)"]
        Budget["Token Cost Estimator & Spend Limit Guard (HTTP 402)"]
        API --> Gate
        API --> Budget
    end

    subgraph External["External APIs"]
        Decisions["OpenAI Decisions API (/v1/decisions · gpt-6-luna · 0 output tokens)"]
        OpenAI["OpenAI Responses API (/v1/responses · gpt-6-luna / gpt-6.1-terra + web_search + vision)"]
        Photos["Food Photos (Wikipedia EN/ZH · Wikimedia Commons · TheMealDB)"]
    end

    ClientSvc -->|"HTTPS JSON + Base64 Photos"| API
    Gate -->|"Calibrated probabilities"| Decisions
    API -->|"reasoning: low · json_object"| OpenAI
    API --> Photos
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React Native `0.88`, React `19.3`, TypeScript `6.0`, Expo SDK `58` |
| **Native iOS** | `expo prebuild`, CocoaPods (`MeowCafe.xcworkspace`), Xcode Release standalone build, `Didot` serif typography |
| **Device APIs** | `expo-notifications` (local background alarms), `expo-haptics`, `expo-keep-awake`, `expo-web-browser`, `@react-native-async-storage/async-storage` |
| **Web / PWA** | `expo export --platform web` + custom PWA HTML/manifest patcher (`scripts/patch-web-html.mjs`) |
| **Backend & Deploy** | Zero-dependency Node.js HTTP server (`server/index.mjs`), Vercel Serverless Functions (`api/index.mjs`, `vercel.json`), GitHub → Vercel CI/CD |
| **AI / LLM** | OpenAI Responses API (`/v1/responses`), `gpt-6-luna` (default) & `gpt-6.1-terra`, `reasoning.effort = "low"`, `text.format = "json_object"`, built-in `web_search` tool |
| **Media & Parsing** | Wikipedia EN/ZH PageImages, Wikimedia Commons, TheMealDB, custom bilingual EN/中文 duration & cooking glossary parser (`src/data/cookingGlossary.ts`) |
| **Testing** | Automated Node.js test harness (`tests/harness.mjs`) + TypeScript typechecking (`tsc --noEmit`) |

---

## Core Workflows

### 1. Ask Chat (`POST /api/chat`)
1. Client checks the local **$1.00** spending guard and sends the user query, last 10 turns, Taste Notes, structured Taste Events, and **Liked/Saved** recipes.
2. Backend calls OpenAI's `/v1/responses` with `reasoning: { effort: 'low' }`, `tools: [{ type: 'web_search' }]`, and `text: { format: { type: 'json_object' } }`.
3. If the model matches an existing Liked/Saved favorite (and no tweak or new style was requested), it returns `matchedFavoriteRecipeId` so the exact saved recipe is reused; otherwise it generates a fresh recipe, extracts cited web sources, resolves a real food photo, and optionally returns an inline `memoryUpdate`.

### 2. Personalized Discovery (`POST /api/recommend`)
- Manually triggered from the **For You** tab to avoid unnecessary inference calls.
- Passes weighted user signals (**Likes > Saves > Edits > Asks**, excluding Dismisses and already-shown titles) into a single grounded OpenAI Responses API call, returning a palate insight + 3 cohesive recipes + parallel photo lookups.

### 3. Recipe Edits & Bilingual Sync (`POST /api/edit-recipe`, `POST /api/translate`)
- Runs with `web_search` disabled for faster, lower-cost substitutions (e.g., oat milk, half sugar) and live EN ↔ 中文 translation when toggling the header language control.

### 4. Hands-Free Cook Mode (`src/components/CookModeModal.tsx`)
- Auto-parses English and Chinese durations (`30–60 分钟`, `5–10 秒`, `半小时`, `2 小时`, `12 minutes`) with quick-switch pills when a step mentions multiple times.
- Tracks active countdowns with wall-clock timestamps (`endTimeMsRef` + `AppState` resume sync) and schedules/cancels native iOS local notifications with sound via `expo-notifications`, plus a foreground alert & triple haptic buzz on completion.

---

## Key Engineering & Product Tradeoffs

- **Collapsed 3-stage RAG into 1 grounded call:** Migrated from a multi-stage open-source LLM + DuckDuckGo HTML scraping pipeline to OpenAI Responses API with native `web_search`, eliminating brittle scraping, removing background memory-consolidation churn, and cutting recommendation latency in half.
- **Removed rule-based recipe locking:** Replaced rigid client-side string matching with LLM-driven matching scoped strictly to Liked & Saved favorites, so users can effortlessly explore alternate styles (e.g., Basque vs. no-bake vs. classic cheesecake) when they haven't favorited a dish.
- **Cost-conscious model architecture:** Defaulted to `gpt-6-luna` (~1,500+ recipe chats per $1) with `reasoning.effort = "low"`, `gpt-6.1-terra` as a 1-tap mid-tier upgrade, manual-only recommendations, and a hard $1.00 spend guard.

---

## Project Structure

```text
├── App.tsx                          # Root state, navigation, bilingual sync & spend tracking
├── api/index.mjs                    # Vercel serverless entrypoint
├── server/index.mjs                 # OpenAI Responses API proxy, food-image resolver & budget guard
├── src/
│   ├── screens/
│   │   ├── ChatScreen.tsx           # Ask tab (brasserie menu + chat + quick connect)
│   │   ├── ForYouScreen.tsx         # Manually triggered personalized recipe curation
│   │   ├── CookbookScreen.tsx       # Saved, Liked & Cooked archive
│   │   └── GroceriesScreen.tsx      # Aisle-grouped market shopping ledger
│   ├── components/
│   │   ├── CookModeModal.tsx        # Step-by-step Cook Mode + wall-clock iOS notifications
│   │   ├── RecipeDetailModal.tsx    # Recipe view, AI swap chat & manual editor
│   │   ├── PreferencesModal.tsx     # Taste Diary, OpenAI key/model & $1 billing limit
│   │   ├── AppHeader.tsx            # Meow Café masthead & EN/中文 toggle
│   │   └── CafeOrnaments.tsx        # Parisian awning stripe & letterpress menu frames
│   ├── services/
│   │   ├── llmRecipeService.ts      # OpenAI client, spend tracking & direct fallback
│   │   ├── foodImageService.ts      # Wikipedia/Wikimedia/TheMealDB photo lookup
│   │   ├── tasteProfileService.ts   # Structured Taste Event Log & signal ranking
│   │   └── storageService.ts        # Local-first AsyncStorage persistence
│   ├── data/cookingGlossary.ts      # EN/中文 timer parser, tips & ingredient categorization
│   ├── i18n/translations.ts         # Full EN / 中文 UI translations
│   └── theme/theme.ts               # Parisian parchment, Bistro Bordeaux & Didot typography
├── scripts/patch-web-html.mjs       # PWA metadata & icon injector for web builds
├── tests/harness.mjs                # Automated regression test suite
└── vercel.json                      # Vercel build & /api/* rewrite configuration
```

---

## Getting Started

### Prerequisites
- Node.js 20+
- An OpenAI API key (`sk-...`) from https://platform.openai.com/api-keys
- *(Optional for standalone iPhone install)* macOS with Xcode & CocoaPods

### Run Locally (Web + Local Backend)
```bash
npm install

# Terminal 1: start the Node.js API server (port 3001)
npm run server

# Terminal 2: start Expo dev server
npm run web
```
Open the app, tap **Connect OpenAI API Key to Start**, and paste your `sk-...` key.

### Run Tests & Typecheck
```bash
npx tsc --noEmit
npm test
```

### Build & Install Standalone Native iOS App (Xcode)
```bash
npx expo prebuild --platform ios --no-install
cd ios && pod install
open MeowCafe.xcworkspace
```
In Xcode:
1. Select the **MeowCafe** target → **Signing & Capabilities** → check **Automatically manage signing** and pick your Apple ID (**Personal Team**).
2. Set the Run scheme Build Configuration to **Release** (embeds the JS bundle so the app runs standalone without Metro).
3. Select your plugged-in iPhone and press **`⌘R`**.

### Deploy to Vercel
Push to `main` (or run `vercel --prod`). Vercel runs `npm run build` for the web PWA and serves `/api/*` via [api/index.mjs](api/index.mjs). Optionally set `OPENAI_API_KEY` in Vercel project environment variables.

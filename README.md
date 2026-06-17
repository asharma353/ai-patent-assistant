# Patent Assist

**AI-powered patent drafting + prior-art analysis.** Draft a USPTO-style patent application through a guided conversation, automatically surface similar existing patents, pinpoint exact text overlaps with prior art, and rewrite the overlapping language — without losing technical meaning.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-Sonnet_4.5-D97757?logo=anthropic&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind-3-06B6D4?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

![Patent Assist demo](docs/demo.gif)

---

## Why

Drafting a patent is slow, expensive, and easy to get wrong: inventors don't know USPTO formatting, and — more dangerously — they can't easily tell whether their claims overlap with prior art. Patent Assist turns that into a guided loop: **describe your invention in plain English → get a structured draft → see how it compares to existing patents → fix the risky language in one click.**

## Features

- 🤖 **Conversational drafting** — Claude guides you section-by-section (Title, Field, Background, Summary, Detailed Description, Claims, Abstract), extracting structured content from a natural conversation and enforcing USPTO conventions (e.g. each claim as a single sentence).
- 📄 **Live preview & progress** — the draft and a section-completion tracker update in real time as you talk.
- 🔍 **Prior-art search** — finds similar US patents via Tavily web search over Google Patents / USPTO, then parses patent numbers, titles, and abstracts.
- 📊 **Transparent similarity scoring** — TF-IDF + cosine similarity with a weighted blend (**claims 60% · abstract 25% · title 15%**) and an optional transformer-embedding signal for semantic matches. Every score comes with a per-field breakdown, not a black box.
- ⚡ **Exact overlap detection** — n-gram matching (5–15 word phrases) plus longest-common-subsequence (LCS) to find verbatim overlaps with prior art, classified High / Medium / Low severity.
- 💡 **AI rewrite suggestions** — for each overlap, Claude proposes alternative phrasings, each scored for **technical-accuracy retention** and **overlap reduction**, with one-click apply and automatic re-analysis.
- 📥 **Export** — download the finished application as formatted text or PDF.
- 💾 **Save / load sessions** and a resilient backend: **Redis caching with automatic in-memory fallback**, configurable cache TTLs, and per-route rate limiting.

## Screenshots

| Conversational builder | Prior-art similarity |
|---|---|
| ![Builder](docs/screenshot-builder.jpg) | ![Similarity](docs/screenshot-similarity.jpg) |

| Claim-level risk analysis | AI differentiation suggestions |
|---|---|
| ![Claim analysis](docs/screenshot-claim-analysis.jpg) | ![Suggestions](docs/screenshot-suggestions.jpg) |

## Architecture

```mermaid
flowchart LR
    U([User]) --> FE["React + Vite SPA<br/>(chat · preview · panels)"]
    FE -->|REST / Axios| API["Express API"]

    subgraph Backend
      API --> CHAT["Chat &amp; drafting"]
      API --> SEARCH["Prior-art search"]
      API --> OVL["Overlap analysis"]
      API --> SESS["Session manager"]

      SEARCH --> SIM["Similarity scoring<br/>TF-IDF + cosine"]
      OVL --> NG["n-gram + LCS"]
      OVL --> SUG["Rewrite suggestions"]
    end

    CHAT --> CLAUDE["Anthropic Claude"]
    SUG --> CLAUDE
    SEARCH --> TAV["Tavily + Google Patents"]
    SIM -. optional .-> HF["HuggingFace embeddings"]
    SESS --> CACHE[("Redis / in-memory")]
```

## Tech Stack

**Frontend** — React 18, Vite, TailwindCSS, lucide-react, Axios
**Backend** — Node.js, Express, `@anthropic-ai/sdk` (Claude Sonnet 4.5), Tavily, PDFKit, Redis (optional)
**Algorithms** — TF-IDF / cosine similarity, n-gram + LCS overlap detection, optional sentence-transformer embeddings

## Getting Started

**Prerequisites:** Node.js 18+, an [Anthropic API key](https://console.anthropic.com/), and (recommended) a [Tavily API key](https://tavily.com).

```bash
git clone https://github.com/asharma353/ai-patent-assistant.git
cd ai-patent-assistant

# 1. Configure environment
cp .env.example backend/.env        # then edit backend/.env and add your keys

# 2. Backend  →  http://localhost:3001
cd backend && npm install && npm start

# 3. Frontend (new terminal)  →  http://localhost:3000
cd frontend && npm install && npm run dev
```

Open **http://localhost:3000** and start describing your invention.

### Configuration

Only two keys are needed to get going — everything else is optional and degrades gracefully:

| Variable | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | ✅ | Claude — drafting & rewrite suggestions |
| `TAVILY_API_KEY` | Recommended | Prior-art web search (no key → search returns no results) |
| `USE_SEMANTIC_SIMILARITY` / `HUGGINGFACE_API_KEY` | Optional | Blend transformer embeddings into similarity scoring |
| `REDIS_*` | Optional | Caching layer (falls back to in-memory if unset) |

See [`.env.example`](.env.example) for the full annotated list.

## Project Structure

```
ai-patent-assistant/
├── backend/
│   ├── routes/         # chat · patent · patentSearch · overlapAnalysis
│   ├── services/       # claude · tavily · similarity · overlap · suggestions · cache · redis · pdf
│   ├── middleware/     # rate limiting
│   └── server.js
├── frontend/
│   └── src/
│       ├── components/ # ChatInterface · PatentPreview · ProgressTracker
│       │               # SimilarPatentsPanel · OverlapAnalysisPanel · SuggestionCard · ...
│       └── services/   # api.js
├── samples/            # sample patent format + example output
├── docs/               # demo + screenshots
└── .env.example
```

## How It Works

1. **Session** — each user gets a server-side session tracking conversation + draft state.
2. **Draft** — Claude runs a USPTO-aware system prompt, asks clarifying questions, and incrementally fills the seven patent sections.
3. **Search** — once claims exist, Tavily searches patent databases; results are parsed and enriched from Google Patents.
4. **Score** — each candidate is scored by TF-IDF/cosine (claims/abstract/title weighted), optionally blended with embedding similarity, and ranked.
5. **Overlap** — your draft is diffed against top prior art via n-gram + LCS, with overlaps graded by severity.
6. **Revise** — Claude generates alternative phrasings per overlap, scored for meaning-retention and overlap reduction; applying one re-runs the analysis to show the improvement.

## Roadmap

- [x] Prior-art search & weighted similarity scoring
- [x] Overlap detection (n-gram + LCS) with AI rewrite suggestions
- [x] PDF export, session save/load, Redis caching
- [ ] Figure / diagram upload
- [ ] Database-backed persistence
- [ ] Collaborative editing

## License

[MIT](LICENSE) © 2025 Ayush Sharma

## Author

**Ayush Sharma** — Principal Data Scientist / ML & AI Engineer
🌐 [asharma353.github.io](https://asharma353.github.io/) · 💻 [github.com/asharma353](https://github.com/asharma353) · 💼 [linkedin.com/in/ayushsharma1](https://www.linkedin.com/in/ayushsharma1)

> ⚠️ Patent Assist is a drafting and prior-art *assistance* tool, not legal advice. Consult a registered patent attorney before filing.

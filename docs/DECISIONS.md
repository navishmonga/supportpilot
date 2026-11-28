# SupportPilot Decisions Log

- **2026-09-28 | Database Engine:** Use MongoDB Atlas (database `supportpilot`) with connection pooling and PyMongo instead of PostgreSQL + pgvector, as requested directly by the user with connection string credentials.
- **2026-09-28 | Design Theme & System:** Adopt the "FundView" aesthetic from the user's attached design reference: soft cyan/mint pastel canvas, ultra-rounded cards (`rounded-2xl` / `rounded-3xl`), crisp white and pitch-black card dualities, emerald/lime accents (`#10B981` / `#D4F867`), segmented pill controls, and vertical percentage indicator bars.
- **2026-09-28 | Execution Environment:** Run backend with Python 3.12 (FastAPI, PyMongo, Pydantic v2, Anthropic SDK with MockLLM fallback) and frontend with Vite + React 18 + Tailwind CSS + Lucide icons + Recharts, supporting both local dev and containerization.
- **2026-09-28 | Vector Retrieval / Embeddings:** Implement RAG chunk retrieval using cosine similarity over embeddings with high-speed deterministic normalized embedding vector calculation (supporting sentence-transformers when available, with fast built-in feature embedding fallback for offline/instant evaluation).

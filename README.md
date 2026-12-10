# LegalFlow AI

**LegalFlow AI** is a modular monolithic, AI-powered legal case management SaaS application built with **React, Node.js/Express, MongoDB Atlas, ChromaDB, Cloudinary, LangChain.js, LangGraph.js, and Groq**.

> **Disclaimer:** LegalFlow AI is an AI assistance tool, not a substitute for qualified legal advice. All AI-generated summaries, research answers, and legal drafts must be reviewed by a qualified lawyer before use.

---

## Core Features

1. **Authentication & Authorization** — User registration, login, `bcryptjs` password hashing, JWT authentication, protected routes, and role support (`ADMIN` and `LAWYER`) with record ownership checks.
2. **Client Management** — Full CRUD operations, search by name/email, client detail views, and linked cases.
3. **Case Management** — Full CRUD operations, client relationship validation, search, status filtering (`OPEN`, `IN_PROGRESS`, `PENDING`, `CLOSED`), and associated documents.
4. **Document Upload & Text Extraction** — Validates PDF and DOCX uploads (up to 10MB), stores files privately (`authenticated` mode) on Cloudinary, generates short-lived signed download URLs, and extracts text via `pdf-parse` and `mammoth`.
5. **RAG (Retrieval-Augmented Generation)** — Splits extracted text into configurable chunks (`RecursiveCharacterTextSplitter`), generates vector embeddings, stores vectors and metadata in **ChromaDB**, and queries relevant chunks scoped strictly to the authorized `caseId`.
6. **LangGraph Multi-Agent Workflow** — Stateful `StateGraph` orchestration routing user requests via an **Intent Classifier** to:
   - **Research Agent** (`LEGAL_RESEARCH`) — Answers strictly from retrieved document chunks with source citations.
   - **Summary Agent** (`CASE_SUMMARY`) — Extracts important facts, parties, dates, key points, and missing information.
   - **Drafting Agent** (`LEGAL_DRAFTING`) — Drafts legal notices, client letters, applications, and NDAs without fabricating missing facts.
   - **General Legal Assistant** (`GENERAL_QUERY`) — Handles general workflow questions.
7. **Persistent AI Chat History** — Stores `ChatSession` and `ChatMessage` records in MongoDB so conversations survive page refreshes and logouts, with automatic session titles and controlled conversation context.
8. **Real-Time Dashboard** — Displays database counts (clients, cases, open/closed cases, uploaded documents), case status breakdown, recent cases, and recent activity.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router DOM, Axios, Lucide React
- **Backend:** Node.js (ES Modules), Express 5, Mongoose, JWT, bcryptjs, Zod, Multer, Helmet, CORS, Express Rate Limit
- **AI & Parsing:** LangChain.js (`@langchain/core`, `@langchain/groq`, `@langchain/textsplitters`), LangGraph.js (`@langchain/langgraph`), `chromadb`, `pdf-parse`, `mammoth`
- **Storage & Database:** MongoDB Atlas (app data & chat history), ChromaDB (vector search), Cloudinary (documents)
- **Testing:** Vitest, Supertest

---

## Project Structure

```text
LegalAi/
├── backend/
│   ├── src/
│   │   ├── agents/          # LangGraph StateGraph & specialized legal agents
│   │   ├── config/          # Environment, MongoDB, and Cloudinary config
│   │   ├── controllers/     # Thin HTTP request/response handlers
│   │   ├── middleware/      # Auth (JWT), Zod validation, Multer upload, error handler
│   │   ├── models/          # Mongoose schemas (User, Client, Case, Document, DocumentChunk, ChatSession, ChatMessage)
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Business logic, document processing, RAG, chat, dashboard
│   │   ├── utils/           # ApiError and authorization helpers
│   │   ├── app.js           # Express app setup
│   │   └── server.js        # Server entrypoint
│   ├── tests/               # Vitest + Supertest automated tests
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios client & API endpoint wrappers
│   │   ├── components/      # Shared UI components (ProtectedRoute, StatusBadge)
│   │   ├── context/         # AuthContext
│   │   ├── layouts/         # Sidebar & topbar DashboardLayout
│   │   ├── pages/           # Login, Register, Dashboard, Clients, ClientDetails, Cases, CaseDetails, AiAssistant
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

---

## Prerequisites & External Credentials

1. **MongoDB Atlas** ([cloud.mongodb.com](https://cloud.mongodb.com))
   - Create a cluster and copy the connection string into `MONGODB_URI`.

2. **ChromaDB Vector Database**
   - Start ChromaDB locally using Docker:
     ```bash
     docker run -d -p 8000:8000 -v chroma_data:/data --name legalflow-chroma chromadb/chroma
     ```
   - Or using Python:
     ```bash
     pip install chromadb
     chroma run --path ./chroma_data --port 8000
     ```
   - Set `CHROMA_URL=http://localhost:8000` and `CHROMA_COLLECTION=legalflow_document_chunks` in `backend/.env` (or configure `CHROMA_API_KEY`, `CHROMA_TENANT`, and `CHROMA_DATABASE` for Chroma Cloud).
   > Note: If ChromaDB is unreachable, RAG queries return a clear connection error instead of silently falling back to an ungrounded LLM response.

3. **Groq API Key** ([console.groq.com](https://console.groq.com))
   - Set `GROQ_API_KEY` in `backend/.env` (default model: `openai/gpt-oss-120b`).

4. **Embeddings Key for RAG** (Groq does not offer an embeddings endpoint)
   - Recommended free option: get a `GEMINI_API_KEY` from [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
   - Alternative: `OPENAI_API_KEY` or local `@huggingface/transformers`.

5. **Cloudinary** ([cloudinary.com](https://cloudinary.com))
   - Copy Cloud Name, API Key, and API Secret into `backend/.env`.

---

## Local Development Setup

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Fill in MONGODB_URI, JWT_SECRET, GROQ_API_KEY, and CLOUDINARY_* in backend/.env
npm install
npm run dev
```

Backend runs at `http://localhost:5000`. Health check: `GET http://localhost:5000/api/health`.

### 2. Frontend Setup

```bash
cd frontend
cp .env.example .env
# Ensure VITE_API_URL=http://localhost:5000/api
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

---

## Testing

### Automated Tests (Vitest + Supertest)

OpenAI and Cloudinary are mocked in automated tests so no paid API calls are made:

```bash
cd backend
npm test
```

### Frontend Production Build Check

```bash
cd frontend
npm run build
```

### Manual API Testing Example

1. Health check:
   ```bash
   curl http://localhost:5000/api/health
   ```
2. Register a user:
   ```bash
   curl -X POST http://localhost:5000/api/auth/register \
     -H "Content-Type: application/json" \
     -d '{"name":"Aarav Sharma","email":"aarav@firm.com","password":"Password123!"}'
   ```
3. Use the returned JWT in `Authorization: Bearer <token>` for `/api/clients`, `/api/cases`, `/api/documents/upload`, `/api/ai/chat`, `/api/chat/sessions`, and `/api/dashboard/stats`.

---

## Deployment (Single-Service on Render — Zero CORS Issues)

A `render.yaml` Blueprint is included at the repository root so Express serves both `/api/*` and the built React frontend (`frontend/dist`) from the same origin.

1. In [Render Dashboard](https://dashboard.render.com), click **New +** → **Web Service** (or **Blueprint** to auto-read `render.yaml`) and connect `https://github.com/Bhaskar2810/legalAi`.
2. Leave **Root Directory** blank (repo root), and set:
   - **Build Command:** `npm --prefix backend install && npm --prefix frontend install && npm --prefix frontend run build`
   - **Start Command:** `npm --prefix backend start`
   - **Health Check Path:** `/api/health`
3. Add environment variables in Render:
   - `NODE_ENV=production`
   - `MONGODB_URI`, `JWT_SECRET`, `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-120b`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `GEMINI_API_KEY` + Chroma Cloud (`CHROMA_API_KEY`, `CHROMA_TENANT`, `CHROMA_DATABASE`, `CHROMA_COLLECTION=legalflow_document_chunks`) or a hosted `CHROMA_URL` for RAG document search
   - `CLIENT_URL=https://<your-render-service>.onrender.com`
4. Do **not** set `VITE_API_URL` when deploying as a single service so the frontend automatically calls same-origin `/api`.

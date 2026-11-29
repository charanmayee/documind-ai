# DocuMind AI

**DocuMind AI** is an AI-powered PDF question-answering web application. Upload a PDF, ask questions about its contents, and get clear answers generated with Google Gemini using the document text as context.

## Live Demo

- **Frontend:** [https://documind-ai-frontend-3lzd.onrender.com](https://documind-ai-frontend-3lzd.onrender.com)
- **Backend API:** [https://documind-ai-backend-lxyg.onrender.com](https://documind-ai-backend-lxyg.onrender.com)
- **Backend health check:** [https://documind-ai-backend-lxyg.onrender.com/health](https://documind-ai-backend-lxyg.onrender.com/health)

## Features

- Upload PDF documents (up to 10 MB).
- Extract and process text from PDF pages.
- Ask questions about the uploaded document and receive Gemini-generated answers grounded in its content.
- View and preview uploaded PDFs.
- Navigate PDF pages, zoom in and out, fit the page to the viewer, and download the PDF.
- Keep chat conversations and document details in the browser.
- Search and organize saved document conversations.
- Switch between dark and light themes.
- Download chat history as a PDF.
- Responsive interface for desktop and mobile screens.

## Tech Stack

**Frontend**
- React
- Vite
- JavaScript
- React PDF
- React Markdown
- jsPDF

**Backend**
- Python
- FastAPI
- Uvicorn
- pypdf
- Google Gemini API (Google Gen AI SDK)

**Deployment**
- Render (frontend static site and backend web service)

## Project Structure

```text
documind-ai/
├── backend/
│   ├── main.py
│   ├── pdf_processor.py
│   ├── gemini_service.py
│   └── requirements.txt
├── src/
│   ├── App.jsx
│   ├── App.css
│   └── ...
├── index.html
├── package.json
└── vite.config.js
```

## Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/charanmayee/documind-ai.git
cd documind-ai
```

### 2. Set up the backend

Open a terminal in the project folder and run:

**Windows (PowerShell)**

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux**

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

Create a file named `.env` inside the `backend` folder and add your Google Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Start the backend server from the `backend` folder:

```bash
uvicorn main:app --reload
```

The backend will run at [http://127.0.0.1:8000](http://127.0.0.1:8000). Interactive API documentation is available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

### 3. Set up the frontend

Open a second terminal in the project root (the folder containing `package.json`):

```bash
npm install
```

Create a `.env` file in the project root and set the backend URL:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Start the frontend:

```bash
npm run dev
```

Open the local URL printed by Vite (usually [http://localhost:5173](http://localhost:5173)).

## Environment Variables

| Variable | Location | Description |
|---|---|---|
| `GEMINI_API_KEY` | `backend/.env` | Your Google Gemini API key. |
| `VITE_API_URL` | Project-root `.env` | Base URL of the FastAPI backend. |

**Security:** Keep API keys in environment files or deployment environment settings. Never commit your real `.env` files or API keys to GitHub.

## How It Works

1. The user uploads a PDF through the React frontend.
2. The FastAPI backend validates the file and extracts text from its pages using pypdf.
3. The extracted document content is sent with the user's question to the backend.
4. The backend asks Google Gemini to answer using only the supplied document content.
5. The answer is returned to the frontend and displayed in the chat.

---

Made with React, FastAPI, and Google Gemini.

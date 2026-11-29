
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pdf_processor import extract_text_from_pdf
from pydantic import BaseModel
from gemini_service import generate_answer

import os
import uuid
import time

# Folder to store uploaded PDF documents
UPLOAD_DIR = os.path.join(
    os.path.dirname(__file__),
    "uploads"
)

os.makedirs(UPLOAD_DIR, exist_ok=True)

class QuestionRequest(BaseModel):
    context: str
    question: str


# Create FastAPI application
app = FastAPI(
    title="DocuMind AI API",
    description="AI-powered PDF Question Answering Chatbot",
    version="1.0.0"
)

# Allow local and deployed React frontend
allowed_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Welcome endpoint
@app.get("/")
def home():
    return {
        "message": "Welcome to DocuMind AI Backend!",
        "status": "Running"
    }

# Health check endpoint
@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "DocuMind AI"
    }

# PDF Upload and Text Extraction Endpoint

@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    saved_path = None

    try:
        content = await file.read(10 * 1024 * 1024 + 1)

        if len(content) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="PDF must be smaller than 10 MB."
            )

        # Generate a unique ID for the PDF
        file_id = str(uuid.uuid4())

        # Save PDF permanently
        saved_path = os.path.join(
            UPLOAD_DIR,
            f"{file_id}.pdf"
        )

        with open(saved_path, "wb") as pdf_file:
            pdf_file.write(content)

        # Extract text from the saved PDF
        result = extract_text_from_pdf(saved_path)

        return {
            "message": "PDF uploaded and processed successfully!",
            "file_id": file_id,
            "filename": file.filename,
            "total_pages": result["total_pages"],
            "pages": result["pages"]
        }

    except HTTPException:
        raise

    except ValueError as e:
        if saved_path and os.path.exists(saved_path):
            os.remove(saved_path)

        raise HTTPException(status_code=400, detail=str(e))

    except Exception:
        if saved_path and os.path.exists(saved_path):
            os.remove(saved_path)

        raise HTTPException(
            status_code=500,
            detail="Something went wrong while processing the PDF."
        )

    finally:
        await file.close()


# Preview a stored PDF
@app.get("/preview-pdf/{file_id}")
async def preview_pdf(
    file_id: str,
    filename: str = "Document.pdf"
):

    try:
        # Validate the file ID
        uuid.UUID(file_id)

        pdf_path = os.path.join(
            UPLOAD_DIR,
            f"{file_id}.pdf"
        )

        if not os.path.isfile(pdf_path):
            raise HTTPException(
                status_code=404,
                detail="PDF document not found."
            )

        return FileResponse(
            path=pdf_path,
            media_type="application/pdf",
            filename=os.path.basename(filename),
            content_disposition_type="inline"
        )

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file ID."
        )


@app.delete("/delete-pdf/{file_id}")
async def delete_pdf(file_id: str):
    try:
        uuid.UUID(file_id)

        pdf_path = os.path.join(
            UPLOAD_DIR,
            f"{file_id}.pdf"
        )

        if not os.path.isfile(pdf_path):
            raise HTTPException(
                status_code=404,
                detail="PDF document not found."
            )

        os.remove(pdf_path)
        return {
            "message": "PDF deleted successfully."
        }

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file ID."
        )

    except OSError:
        raise HTTPException(
            status_code=500,
            detail="Unable to delete PDF file."
        )


# Ask questions about the uploaded PDF
@app.post("/ask-question")
async def ask_question(request: QuestionRequest):

    if not request.context.strip():
        raise HTTPException(
            status_code=400,
            detail="Document content is empty."
        )

    if not request.question.strip():
        raise HTTPException(
            status_code=400,
            detail="Please enter a question."
        )

    try:
        start_time = time.time()

        answer = generate_answer(
            request.context,
            request.question
        )

        end_time = time.time()

        print(
            f"Total backend processing time: "
            f"{end_time - start_time:.2f} seconds"
        )

        return {
            "question": request.question,
            "answer": answer
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate answer: {str(e)}"
        )

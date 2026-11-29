
import os
import time
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Load environment variables
load_dotenv()

# Get Gemini API key
api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY is missing from the .env file")

# Configure automatic retries for temporary API errors
retry_options = types.HttpRetryOptions(
    attempts=5,
    initial_delay=2.0,
    max_delay=8.0,
    http_status_codes=[408, 429, 500, 502, 503, 504]
)

# Create Gemini client
client = genai.Client(
    api_key=api_key,
    http_options=types.HttpOptions(
        retry_options=retry_options
    )
)

# Gemini model
MODEL_NAME = "gemini-3.5-flash-lite"


def generate_answer(context: str, question: str):

    prompt = f"""
You are DocuMind AI, an intelligent PDF question-answering assistant.

Answer the user's question using ONLY the document content
provided below.

If the answer is not available in the document,
clearly say that the information was not found.

DOCUMENT CONTENT:
{context}

USER QUESTION:
{question}

Give a clear, accurate and easy-to-understand answer.
"""

    try:
        start_time = time.time()
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=prompt
        )
        end_time = time.time()
        print(f"Gemini response time: {end_time - start_time:.2f} seconds")
        print(f"Document context length: {len(context)} characters")

        if not response.text:
            raise RuntimeError("Gemini returned an empty response.")

        return response.text

    except Exception as e:
        print(f"Gemini API error: {type(e).__name__}: {e}")
        raise

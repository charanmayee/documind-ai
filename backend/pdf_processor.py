
from pypdf import PdfReader
from pathlib import Path


def extract_text_from_pdf(file_path: str):

    try:
        reader = PdfReader(file_path)

        extracted_pages = []

        for page_number, page in enumerate(reader.pages, start=1):

            text = page.extract_text() or ""

            extracted_pages.append({
                "page": page_number,
                "content": text
            })

        return {
            "filename": Path(file_path).name,
            "total_pages": len(reader.pages),
            "pages": extracted_pages
        }

    except Exception as e:
        raise ValueError(f"PDF extraction failed: {str(e)}")

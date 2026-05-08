from server.database import SessionLocal
from server.models import StoredFile
import pypdf
import io

def test_pdf():
    db = SessionLocal()
    files = db.query(StoredFile).filter(StoredFile.filename.like("%.pdf")).all()
    for f in files:
        if f.data:
            print(f"Found PDF: {f.filename}, size: {len(f.data)}")
            try:
                reader = pypdf.PdfReader(io.BytesIO(f.data))
                text = ""
                for page in reader.pages:
                    extracted = page.extract_text()
                    if extracted: text += extracted + "\n"
                print(f"Extracted {len(text)} characters.")
            except Exception as e:
                print(f"Error parsing {f.filename}: {e}")
        else:
            print(f"PDF {f.filename} has NO data.")
test_pdf()

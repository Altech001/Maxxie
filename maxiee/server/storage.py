import os
from pathlib import Path
import uuid

UPLOAD_DIR = Path(__file__).parent / "data" / "images"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def upload_to_cloudary(file_content: bytes, filename: str) -> str:
    """
    Uploads a file directly into the SQLite database and returns the routed URL.
    Maintains function name for backwards compatibility.
    """
    ext = os.path.splitext(filename)[1].lower()
    unique_filename = f"{uuid.uuid4().hex}{ext}"

    from server.database import SessionLocal
    from server.models import StoredFile

    db = SessionLocal()
    try:
        secure_url = f"/blob/maxxie/{unique_filename}"
        new_file = StoredFile(filename=unique_filename, cloudinary_url=secure_url, data=file_content)
        db.add(new_file)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error saving file to db: {e}")
    finally:
        db.close()

    return f"/blob/maxxie/{unique_filename}"


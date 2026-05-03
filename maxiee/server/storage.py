import os
import cloudinary
import cloudinary.uploader

API_KEY = "218692324349372"
API_SECRET = "tsE80Lud87LLA02VDPETCPzFWd0"
CLOUD_NAME = "dn2iwtw3p"

cloudinary.config(
    cloud_name=CLOUD_NAME,
    api_key=API_KEY,
    api_secret=API_SECRET,
    secure=True
)

def upload_to_cloudary(file_content: bytes, filename: str) -> str:
    """
    Uploads a file to Cloudinary and returns the secure URL.
    Supports images, videos, and raw files (pdfs, docs, etc.).
    """
    ext = os.path.splitext(filename)[1].lower()
    
    # Identify resource_type
    if ext in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico"}:
        resource_type = "image"
    elif ext in {".mp4", ".mov", ".avi", ".mkv", ".webm", ".mp3", ".wav"}:
        resource_type = "video"
    else:
        resource_type = "raw"

    response = cloudinary.uploader.upload(
        file_content,
        resource_type=resource_type,
        use_filename=True,
        unique_filename=True,
        filename_override=filename
    )

    secure_url = response.get("secure_url")

    from server.database import SessionLocal
    from server.models import StoredFile

    db = SessionLocal()
    try:
        # Check if a file with this name already exists
        existing = db.query(StoredFile).filter(StoredFile.filename == filename).first()
        if existing:
            existing.cloudinary_url = secure_url
        else:
            new_file = StoredFile(filename=filename, cloudinary_url=secure_url)
            db.add(new_file)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error saving file to db: {e}")
    finally:
        db.close()

    # Return the predefined local routed URL
    return f"http://localhost:8000/blob/maxxie/{filename}"


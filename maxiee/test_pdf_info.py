from server.database import SessionLocal
from server.models import StoredFile
import pypdf
import io

db = SessionLocal()
f = db.query(StoredFile).filter(StoredFile.filename == "b700481e9d174cc9aa109e94fedf6d36.pdf").first()
reader = pypdf.PdfReader(io.BytesIO(f.data))
print("Num pages:", len(reader.pages))
for i, page in enumerate(reader.pages):
    print(f"Page {i} images:", len(page.images))

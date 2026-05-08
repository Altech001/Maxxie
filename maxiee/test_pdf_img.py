from server.database import SessionLocal
from server.models import StoredFile
import pypdf
import io

db = SessionLocal()
f = db.query(StoredFile).filter(StoredFile.filename == "b700481e9d174cc9aa109e94fedf6d36.pdf").first()
reader = pypdf.PdfReader(io.BytesIO(f.data))
for i, page in enumerate(reader.pages):
    print(f"Page {i}")
    for j, img in enumerate(page.images):
        print(f"  Img {j}: {img.name}, size: {len(img.data)}")

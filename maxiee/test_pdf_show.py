from server.database import SessionLocal
from server.models import StoredFile
import pypdf
import io

db = SessionLocal()
f = db.query(StoredFile).filter(StoredFile.filename == "b700481e9d174cc9aa109e94fedf6d36.pdf").first()
reader = pypdf.PdfReader(io.BytesIO(f.data))
text = ""
for page in reader.pages:
    extracted = page.extract_text()
    if extracted: text += extracted + "\n"
print("TEXT:", text)

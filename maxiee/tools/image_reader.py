# type: ignore

import os
from pathlib import Path

try:
    from PIL import Image
    from PIL.ExifTags import TAGS
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

try:
    import easyocr
    HAS_OCR = True
    _READER = None
except ImportError:
    HAS_OCR = False

def read_image_convex(image_path: str, extract_text: bool = True) -> str:
    """
    Reads an image and extracts a rich context (convex) for the AI agent.
    Includes: metadata, dimensions, EXIF data, and exact OCR text.
    """
    path = Path(image_path)
    if not path.exists() or not path.is_file():
        return f"Error: Image not found at {path}"

    output = []
    output.append(f"--- Image Convex Analysis: {path.name} ---")

    if not HAS_PIL:
        output.append("Pillow (PIL) is not installed. Minimal info available.")
        output.append(f"Size on disk: {path.stat().st_size} bytes")
    else:
        try:
            with Image.open(path) as img:
                output.append(f"Format: {img.format}")
                output.append(f"Mode: {img.mode}")
                output.append(f"Dimensions: {img.width}x{img.height} (Width x Height)")
                
                # EXIF extraction
                exif_data = img.getexif()
                if exif_data:
                    exif_dict = {}
                    for tag_id, value in exif_data.items():
                        tag = TAGS.get(tag_id, tag_id)
                        exif_dict[tag] = value
                    
                    if exif_dict:
                        output.append("\nEXIF Metadata:")
                        for k, v in list(exif_dict.items())[:10]: # Limit to 10
                            # Convert bytes or long structures to string safely
                            v_str = str(v)
                            if len(v_str) > 100:
                                v_str = v_str[:100] + "..."
                            output.append(f"  {k}: {v_str}")
                else:
                    output.append("No EXIF metadata found.")
                
        except Exception as e:
            output.append(f"Error reading image metadata: {e}")

    # OCR Extraction
    if extract_text:
        output.append("\n--- Text Extraction (OCR) ---")
        if not HAS_OCR:
            output.append("EasyOCR is not installed. Cannot perform exact text extraction.")
        else:
            global _READER
            if _READER is None:
                try:
                    # Lazy initialization of easyocr
                    _READER = easyocr.Reader(['en'])
                except Exception as e:
                    output.append(f"Error initializing OCR: {e}")
            
            if _READER is not None:
                try:
                    results = _READER.readtext(str(path))
                    if not results:
                        output.append("No text detected in the image.")
                    else:
                        output.append("Detected Text (with confidence):")
                        for (bbox, text, prob) in results:
                            output.append(f"  [{prob:.2f}] {text}")
                except Exception as e:
                    output.append(f"Error extracting text: {e}")

    return "\n".join(output)

# Image Analysis & Convex Reading

To provide an image analysis experience that surpasses standard Vision AI models (like Claude or default GPT-4V), you MUST combine two approaches: **Convex Reading** and **Vision Analysis**. 

Standard vision models often hallucinate exact numbers, struggle with dense text, and cannot read precise file metadata. Your "Convex" method fixes this.

## The "Convex" Image Workflow
When asked to deeply analyze, read, or process an image, follow this multi-step convex workflow:

1. **Extract Dense Context (The Convex)**
   Use the `image_convex_reader` tool FIRST. 
   This tool uses local OCR (EasyOCR) and EXIF extraction (Pillow) to generate a precise textual representation of the image. It gives you the EXACT dimensions, exact file type, hidden EXIF metadata (camera model, GPS if present), and crucially, the exact spelling and numbers present in the image.

2. **Extract Visual Context (The Vision)**
   After getting the precise textual convex, use the `vision_analyze` tool to get the semantic meaning, layout, colors, shapes, and overall visual description.

3. **Synthesize the Ultimate Report**
   Combine both sources of information in your final answer:
   - Use the `vision_analyze` output to describe *what* is happening or *where* things are.
   - Use the `image_convex_reader` output to quote the *exact text*, *numbers*, and *metadata*.
   
By blending the precise deterministic data (OCR/Metadata) with the generative semantic data (Vision), you will provide a flawless, hallucination-free reading of the image that standard models cannot achieve!

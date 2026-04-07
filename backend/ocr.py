import pytesseract
from PIL import Image
from pdf2image import convert_from_bytes
import io

# We support Thai, English, Lao
LANGUAGES = 'tha+eng+lao'

def extract_text_from_image(image_bytes: bytes) -> str:
    image = Image.open(io.BytesIO(image_bytes))
    text = pytesseract.image_to_string(image, lang=LANGUAGES)
    return text

def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    # Convert PDF pages to images
    images = convert_from_bytes(pdf_bytes)
    full_text = []
    for image in images:
        text = pytesseract.image_to_string(image, lang=LANGUAGES)
        full_text.append(text)
    return "\n".join(full_text)

def normalize_thai_text(text: str) -> str:
    # Tesseract often outputs Sara Am (ำ) as Nikhahit (ํ) + Sara Aa (า)
    # We replace it with the proper single character Sara Am (ำ) U+0E33
    return text.replace("ํา", "ำ")

def run_ocr(file_bytes: bytes, file_type: str) -> str:
    if "pdf" in file_type.lower():
        text = extract_text_from_pdf(file_bytes)
    else:  # Assume image like jpeg, tiff, png
        text = extract_text_from_image(file_bytes)
    return normalize_thai_text(text)

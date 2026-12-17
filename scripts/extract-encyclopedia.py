import json
import re
from pathlib import Path
from pypdf import PdfReader

pdf_path = Path(r"c:\Users\bruno.astemio\Desktop\Enciclopedia biblica.pdf")
out_path = Path(r"d:\Repository\ABible27\data\biblical_dictionary.json")

reader = PdfReader(str(pdf_path))
entries = []
current_term = None
current_lines = []

def flush_entry():
    global current_term, current_lines
    if current_term and current_lines:
        text = "\n".join(current_lines)
        # Rejoin soft-wrapped lines within paragraphs while keeping list bullets
        paragraphs = []
        buf = []
        for ln in text.splitlines():
            s = ln.strip()
            if not s:
                if buf:
                    paragraphs.append(" ".join(buf))
                    buf = []
            elif s.startswith("-") or re.match(r"^\d+\.", s):
                if buf:
                    paragraphs.append(" ".join(buf))
                    buf = []
                buf.append(s)
            else:
                if buf and buf[-1].endswith("-"):
                    buf[-1] = buf[-1][:-1] + s
                else:
                    buf.append(s)
        if buf:
            paragraphs.append(" ".join(buf))
        content = "\n".join(paragraphs).strip()
        if content:
            entries.append({"term": current_term, "content": content})
    current_term = None
    current_lines = []

def looks_like_headword(line: str, prev_blank: bool) -> bool:
    s = line.strip()
    if not s or len(s) > 65:
        return False
    # Headwords in this PDF have trailing double-space or sit after a blank line,
    # never end with sentence punctuation (. ; :) and don't start with lowercase/bullet unless single word
    if s.endswith((".", ";", ":", ",", "!", "?")):
        return False
    if s.startswith(("-", "(", "\"", "«")):
        return False
    if not prev_blank and not line.endswith("  "):
        return False
    # Must contain at least one letter
    return bool(re.search(r"[A-Za-zÀ-ÿ]", s))

for page_idx in range(2, len(reader.pages)):
    raw_lines = reader.pages[page_idx].extract_text().splitlines()
    # Skip page number line at top if it's purely digits
    if raw_lines and raw_lines[0].strip().isdigit():
        raw_lines = raw_lines[1:]

    prev_blank = False
    for line in raw_lines:
        s = line.strip()
        if not s:
            prev_blank = True
            continue
        if looks_like_headword(line, prev_blank):
            flush_entry()
            current_term = s
            current_lines = []
        else:
            if current_term is not None:
                current_lines.append(s)
        prev_blank = False

flush_entry()

out_path.write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
print(f"Estratte {len(entries)} voci in {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")
for sample in [entries[0], entries[2], entries[len(entries)//2], entries[-1]]:
    print("->", sample["term"], "|", sample["content"][:100])

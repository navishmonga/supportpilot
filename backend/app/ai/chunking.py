import re
from typing import List, Dict, Any
from app.core.config import settings


def split_text_into_chunks(document_title: str, text: str) -> List[Dict[str, Any]]:
    target_words = settings.CHUNK_SIZE_WORDS
    overlap_words = settings.CHUNK_OVERLAP_WORDS

    # Split into sections by markdown headings
    sections = []
    current_heading = ""
    current_lines = []

    for line in text.splitlines():
        heading_match = re.match(r"^(#{1,4})\s+(.+)$", line.strip())
        if heading_match:
            if current_lines:
                sections.append((current_heading, "\n".join(current_lines).strip()))
                current_lines = []
            current_heading = heading_match.group(2).strip()
        else:
            current_lines.append(line)

    if current_lines:
        sections.append((current_heading, "\n".join(current_lines).strip()))

    chunks = []
    chunk_index = 0

    for heading, section_text in sections:
        if not section_text.strip():
            continue

        paragraphs = [p.strip() for p in section_text.split("\n\n") if p.strip()]
        current_chunk_words: List[str] = []
        heading_prefix = f"{document_title} > {heading}\n\n" if heading else f"{document_title}\n\n"

        for p in paragraphs:
            p_words = p.split()
            if not p_words:
                continue

            if len(current_chunk_words) + len(p_words) <= target_words:
                current_chunk_words.extend(p_words)
            else:
                if current_chunk_words:
                    body = " ".join(current_chunk_words)
                    content = heading_prefix + body
                    token_est = int(len(content.split()) * 1.3)
                    chunks.append({
                        "chunk_index": chunk_index,
                        "content": content,
                        "token_estimate": token_est
                    })
                    chunk_index += 1
                    # retain overlap
                    current_chunk_words = current_chunk_words[-overlap_words:] if len(current_chunk_words) > overlap_words else []

                # If paragraph itself is huge, split by sentences
                if len(p_words) > target_words:
                    sentences = re.split(r"(?<=[.!?])\s+", p)
                    for sent in sentences:
                        s_words = sent.split()
                        if len(current_chunk_words) + len(s_words) <= target_words:
                            current_chunk_words.extend(s_words)
                        else:
                            if current_chunk_words:
                                body = " ".join(current_chunk_words)
                                content = heading_prefix + body
                                chunks.append({
                                    "chunk_index": chunk_index,
                                    "content": content,
                                    "token_estimate": int(len(content.split()) * 1.3)
                                })
                                chunk_index += 1
                                current_chunk_words = current_chunk_words[-overlap_words:] if len(current_chunk_words) > overlap_words else []
                            current_chunk_words.extend(s_words)
                else:
                    current_chunk_words.extend(p_words)

        if current_chunk_words:
            body = " ".join(current_chunk_words)
            content = heading_prefix + body
            chunks.append({
                "chunk_index": chunk_index,
                "content": content,
                "token_estimate": int(len(content.split()) * 1.3)
            })
            chunk_index += 1

    return chunks

import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from pymongo.database import Database
import pypdf
import io
from app.ai.chunking import split_text_into_chunks
from app.ai.embeddings import get_embedding_provider
from app.core.logging import logger


def ingest_document(
    db: Database,
    title: str,
    content: str,
    source_type: str = "manual",
    filename: Optional[str] = None,
    created_by: Optional[str] = None
) -> str:
    doc_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)

    doc_record = {
        "_id": doc_id,
        "title": title,
        "source_type": source_type,
        "filename": filename,
        "content": content,
        "status": "processing",
        "error": None,
        "chunk_count": 0,
        "created_by": created_by,
        "created_at": now
    }
    db.kb_documents.insert_one(doc_record)

    try:
        chunks = split_text_into_chunks(title, content)
        if not chunks:
            # If tiny content, treat as single chunk
            chunks = [{
                "chunk_index": 0,
                "content": f"{title}\n\n{content}",
                "token_estimate": int(len(content.split()) * 1.3)
            }]

        embedder = get_embedding_provider()
        chunk_docs = []
        for c in chunks:
            emb = embedder.embed_text(c["content"])
            chunk_docs.append({
                "_id": str(uuid.uuid4()),
                "document_id": doc_id,
                "chunk_index": c["chunk_index"],
                "content": c["content"],
                "token_estimate": c["token_estimate"],
                "embedding": emb
            })

        if chunk_docs:
            db.kb_chunks.insert_many(chunk_docs)

        db.kb_documents.update_one(
            {"_id": doc_id},
            {"$set": {"status": "ready", "chunk_count": len(chunk_docs)}}
        )
        logger.info(f"Ingested KB doc '{title}' ({doc_id}) with {len(chunk_docs)} chunks.")
        return doc_id

    except Exception as e:
        logger.exception(f"Failed ingesting KB document {doc_id}: {e}")
        db.kb_documents.update_one(
            {"_id": doc_id},
            {"$set": {"status": "failed", "error": str(e)}}
        )
        raise e


def parse_pdf(file_bytes: bytes) -> str:
    reader = pypdf.PdfReader(io.BytesIO(file_bytes))
    extracted = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            extracted.append(text)
    full_text = "\n\n".join(extracted).strip()
    if len(full_text) < 50:
        raise ValueError("No extractable text — scanned PDFs are not supported in this MVP")
    return full_text


def delete_document(db: Database, doc_id: str):
    db.kb_chunks.delete_many({"document_id": doc_id})
    db.kb_documents.delete_one({"_id": doc_id})

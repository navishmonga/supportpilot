from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from pymongo.database import Database
from app.core.db import get_db
from app.api.deps import get_current_user, require_admin
from app.schemas.models import (
    KBDocumentResponse, KBDocumentCreate, KBSearchRequest, KBSearchResultItem
)
from app.services.kb_service import ingest_document, parse_pdf, delete_document
from app.ai.retriever import retrieve_relevant_chunks

router = APIRouter(prefix="/kb", tags=["knowledge-base"])


@router.get("/documents", response_model=List[KBDocumentResponse])
def list_documents(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    docs = list(db.kb_documents.find().sort("created_at", -1))
    return [
        KBDocumentResponse(
            id=str(d["_id"]),
            title=d["title"],
            source_type=d.get("source_type", "manual"),
            filename=d.get("filename"),
            status=d.get("status", "ready"),
            error=d.get("error"),
            chunk_count=d.get("chunk_count", 0),
            created_at=d["created_at"]
        )
        for d in docs
    ]


@router.get("/documents/{id}", response_model=KBDocumentResponse)
def get_document(
    id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    d = db.kb_documents.find_one({"_id": id})
    if not d:
        raise HTTPException(status_code=404, detail="Document not found")
    return KBDocumentResponse(
        id=str(d["_id"]),
        title=d["title"],
        source_type=d.get("source_type", "manual"),
        filename=d.get("filename"),
        content=d.get("content"),
        status=d.get("status", "ready"),
        error=d.get("error"),
        chunk_count=d.get("chunk_count", 0),
        created_at=d["created_at"]
    )


@router.post("/documents", response_model=KBDocumentResponse)
async def create_document(
    title: Optional[str] = Form(None),
    content: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    current_user: Dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db)
):
    user_id = str(current_user["_id"])
    if file:
        filename = file.filename or "upload.txt"
        ext = filename.split(".")[-1].lower()
        if ext not in ["txt", "md", "pdf"]:
            raise HTTPException(status_code=415, detail="Unsupported file type. Use .txt, .md, or .pdf")

        file_bytes = await file.read()
        if len(file_bytes) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="File too large (max 5 MB)")

        if ext == "pdf":
            try:
                extracted_text = parse_pdf(file_bytes)
            except Exception as e:
                raise HTTPException(status_code=400, detail=str(e))
        else:
            extracted_text = file_bytes.decode("utf-8", errors="replace")

        doc_title = title or filename.rsplit(".", 1)[0]
        doc_id = ingest_document(
            db, title=doc_title, content=extracted_text,
            source_type="upload", filename=filename, created_by=user_id
        )
    elif title and content:
        doc_id = ingest_document(
            db, title=title, content=content,
            source_type="manual", filename=None, created_by=user_id
        )
    else:
        raise HTTPException(status_code=400, detail="Either file or title+content is required")

    d = db.kb_documents.find_one({"_id": doc_id})
    return KBDocumentResponse(
        id=str(d["_id"]),
        title=d["title"],
        source_type=d.get("source_type", "manual"),
        filename=d.get("filename"),
        content=d.get("content"),
        status=d.get("status", "ready"),
        error=d.get("error"),
        chunk_count=d.get("chunk_count", 0),
        created_at=d["created_at"]
    )


@router.delete("/documents/{id}", status_code=status.HTTP_200_OK)
def delete_document_endpoint(
    id: str,
    current_user: Dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db)
):
    doc = db.kb_documents.find_one({"_id": id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    delete_document(db, id)
    return {"message": "Document deleted"}


@router.post("/search", response_model=List[KBSearchResultItem])
def search_kb(
    payload: KBSearchRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    results = retrieve_relevant_chunks(db, payload.query)
    return [
        KBSearchResultItem(
            chunk_id=r["chunk_id"],
            document_id=r["document_id"],
            document_title=r["document_title"],
            content=r["content"],
            similarity=r["similarity"]
        )
        for r in results
    ]

from typing import List, Dict, Any
from pymongo.database import Database
from app.ai.embeddings import get_embedding_provider, cosine_similarity
from app.core.config import settings


def retrieve_relevant_chunks(db: Database, query_text: str, top_k: int = None, min_similarity: float = None) -> List[Dict[str, Any]]:
    if top_k is None:
        top_k = settings.RAG_TOP_K
    if min_similarity is None:
        min_similarity = settings.RAG_MIN_SIMILARITY

    embedder = get_embedding_provider()
    query_vec = embedder.embed_text(query_text)

    # Load ready documents mapping
    docs = {str(d["_id"]): d["title"] for d in db.kb_documents.find({"status": "ready"})}
    if not docs:
        return []

    # Scalability note: For demo/MVP scale (~40-100 chunks), in-memory cosine similarity
    # across ready chunks is sub-millisecond and avoids index provisioning dependencies.
    # Production migration path: Use MongoDB Atlas Vector Search ($vectorSearch aggregation)
    # with an Atlas Search index on the 'embedding' field.
    # Find all chunks belonging to ready documents
    chunks = list(db.kb_chunks.find({"document_id": {"$in": list(docs.keys())}}))
    if not chunks:
        return []

    scored_chunks = []
    for c in chunks:
        emb = c.get("embedding")
        if not emb:
            continue
        sim = cosine_similarity(query_vec, emb)
        if sim >= min_similarity:
            doc_id = c["document_id"]
            scored_chunks.append({
                "chunk_id": str(c["_id"]),
                "document_id": doc_id,
                "document_title": docs.get(doc_id, "Knowledge Base"),
                "content": c.get("content", ""),
                "similarity": round(float(sim), 4)
            })

    # Sort descending by similarity
    scored_chunks.sort(key=lambda x: x["similarity"], reverse=True)

    # De-duplicate: max 2 chunks per document
    doc_counts: Dict[str, int] = {}
    deduped = []
    for item in scored_chunks:
        doc_id = item["document_id"]
        count = doc_counts.get(doc_id, 0)
        if count < 2:
            deduped.append(item)
            doc_counts[doc_id] = count + 1
            if len(deduped) >= top_k:
                break

    return deduped

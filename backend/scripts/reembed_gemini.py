import os
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BASE_DIR)

from app.core.db import get_db
from app.ai.embeddings import get_embedding_provider
from app.core.logging import logger

def main():
    db = get_db()
    emb = get_embedding_provider()
    chunks = list(db.kb_chunks.find())
    logger.info(f"Re-embedding {len(chunks)} chunks with Gemini...")
    for i, c in enumerate(chunks):
        content = c.get("content", "")
        v = emb.embed_text(content)
        db.kb_chunks.update_one({"_id": c["_id"]}, {"$set": {"embedding": v}})
        if (i + 1) % 10 == 0 or (i + 1) == len(chunks):
            print(f"Processed {i + 1}/{len(chunks)} chunks")
    print("Done! All chunks re-embedded with 3072-dim Gemini vectors.")

if __name__ == "__main__":
    main()

import math
import re
import numpy as np
from typing import List, Protocol
from app.core.config import settings
from app.core.logging import logger

DIMENSION = 384


class EmbeddingProvider(Protocol):
    def embed_text(self, text: str) -> List[float]:
        ...

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        ...


class GeminiEmbeddingProvider:
    """
    Native Google Gemini vector embedding provider using gemini-embedding-001 (3072-dim or task-tuned).
    """
    def __init__(self, api_key: str, model_name: str = "gemini-embedding-001"):
        from google import genai
        self.client = genai.Client(api_key=api_key)
        self.model_name = model_name
        logger.info(f"GeminiEmbeddingProvider initialized with model {model_name}")

    def embed_text(self, text: str) -> List[float]:
        clean = text.strip()
        if not clean:
            clean = "empty"
        try:
            res = self.client.models.embed_content(
                model=self.model_name,
                contents=clean[:8000]
            )
            if res and res.embeddings:
                return res.embeddings[0].values
        except Exception as e:
            logger.warning(f"Gemini embed_text failed: {e}. Falling back to deterministic embedding.")
        return DeterministicFeatureEmbeddingProvider().embed_text(text)

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        return [self.embed_text(t) for t in texts]


class SentenceTransformerProvider:
    def __init__(self, model_name: str):
        from sentence_transformers import SentenceTransformer
        logger.info(f"Loading sentence-transformers model {model_name}...")
        self.model = SentenceTransformer(model_name)

    def embed_text(self, text: str) -> List[float]:
        vec = self.model.encode(text, normalize_embeddings=True)
        return vec.tolist()

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        vecs = self.model.encode(texts, normalize_embeddings=True)
        return vecs.tolist()


class DeterministicFeatureEmbeddingProvider:
    """
    High-speed, offline-safe 384-dimensional normalized embedding generator.
    Projects words, bigrams, and character trigrams into a 384-dim unit vector.
    Yields high cosine similarity for semantically and lexically related texts.
    """
    def __init__(self, dim: int = DIMENSION):
        self.dim = dim

    def embed_text(self, text: str) -> List[float]:
        vec = np.zeros(self.dim, dtype=np.float32)
        clean = re.sub(r"[^\w\s]", " ", text.lower())
        tokens = [t for t in clean.split() if t]

        if not tokens:
            vec[0] = 1.0
            return vec.tolist()

        # Word unigrams and hash-based frequency
        for i, word in enumerate(tokens):
            h = hash(word) % self.dim
            vec[h] += 1.5
            # Character trigrams for subword robustness
            for j in range(len(word) - 2):
                th = hash(word[j:j+3]) % self.dim
                vec[th] += 0.3

        # Bigrams
        for i in range(len(tokens) - 1):
            bh = hash(f"{tokens[i]}_{tokens[i+1]}") % self.dim
            vec[bh] += 1.2

        # L2 Normalize
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm
        else:
            vec[0] = 1.0

        return vec.tolist()

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        return [self.embed_text(t) for t in texts]


_embedding_instance = None


def get_embedding_provider() -> EmbeddingProvider:
    global _embedding_instance
    if _embedding_instance is None:
        if settings.EMBEDDING_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
            try:
                _embedding_instance = GeminiEmbeddingProvider(
                    api_key=settings.GEMINI_API_KEY,
                    model_name=settings.GEMINI_EMBEDDING_MODEL
                )
                return _embedding_instance
            except Exception as e:
                logger.warning(f"Could not initialize GeminiEmbeddingProvider: {e}")

        try:
            import sentence_transformers
            _embedding_instance = SentenceTransformerProvider(settings.EMBEDDING_MODEL)
            logger.info("SentenceTransformerProvider initialized successfully.")
        except Exception:
            _embedding_instance = DeterministicFeatureEmbeddingProvider()
            logger.info("Using DeterministicFeatureEmbeddingProvider.")

    return _embedding_instance


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    a = np.array(v1, dtype=np.float32)
    b = np.array(v2, dtype=np.float32)
    if len(a) != len(b):
        # Handle dimension mismatch safely
        min_len = min(len(a), len(b))
        a = a[:min_len]
        b = b[:min_len]

    dot = np.dot(a, b)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(dot / (norm_a * norm_b))

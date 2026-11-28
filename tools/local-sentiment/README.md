# Local Quantized Sentiment Sidecar (`ONNX INT8`)

Lightweight CPU sidecar synced from `Sentiment_Analysis` for BrandTracker's multi-layer pre-AI filtering pipeline:
- **Models**: `5CD-AI/Vietnamese-Sentiment-visobert` (VI) + `cardiffnlp/twitter-roberta-base-sentiment-latest` (EN), dynamically quantized to **ONNX INT8** (`~220 MB` total weights, zero PyTorch dependency at runtime).
- **Capabilities**:
  1. **2-Polarity Projection (`Negative` / `Positive`)** with normalized polarity confidence.
  2. **Confidence Dead-Zone (`Neutral` / `Unknown` + `needsReview`)** so informational questions and ambiguous short replies are never forced into false polarity.
  3. **Clause-Level `Mixed` Detection** for adversative social comments (*"Đồ uống ngon nhưng phục vụ quá chậm"*), preserving `maxNegativeScore` so downstream issue extraction never drops mixed complaints.
- **Security**: Loopback-only (`127.0.0.1:5192` in local dev and AWS ECS `awsvpc` task sidecar) protected by `X-Sentiment-Token` (`>= 32` characters, constant-time HMAC check).

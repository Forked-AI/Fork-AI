# Synthetic evaluation fixture

The chat route calls beginIdempotency before creating the SSE response.
Streaming chunk emission occurs later and is unrelated to initial idempotency
handling.

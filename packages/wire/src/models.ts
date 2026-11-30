/**
 * Model roles shared by the gateway and the web app: whether a model id names an embedding model. The gateway applies
 * it to a provider that states no `embedding_models`, and the provider editor pre-tags fetched or typed models with
 * it; both must agree, so the one rule lives here. It is only a first guess: an administrator's explicit
 * `embedding_models` list always wins over it.
 */

/**
 * Embedding model families by name: anything saying `embed` (`text-embedding-3-large`, `nomic-embed-text`,
 * `qwen3-vl-embedding-8b`, `mxbai-embed-large`, `snowflake-arctic-embed`), and the sentence-transformer families whose
 * names do not (`bge-m3`, `gte-large`, `multilingual-e5-large`, `all-MiniLM-L6-v2`, `all-mpnet-base-v2`) — matched as
 * a whole segment of the id, so `gemma-4-e4b-it` or a vendor prefix that merely contains the letters stays a chat model.
 */
const EMBEDDING_MODEL_PATTERN = /embed|(?:^|[/:._-])(?:bge|gte|e5|minilm|all-minilm|mpnet|all-mpnet)(?:[/:._-]|$)/i;

/** Whether `model` looks like an embedding model by its id (see {@linkcode EMBEDDING_MODEL_PATTERN}). */
export function looksLikeEmbeddingModel(model: string): boolean {
	return EMBEDDING_MODEL_PATTERN.test(model);
}

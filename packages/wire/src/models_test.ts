import { assertEquals } from '@std/assert';
import { looksLikeEmbeddingModel } from './models.ts';

Deno.test('models: embedding families are recognised by name, chat models are not', () => {
	for (
		const model of [
			'openai/text-embedding-3-large',
			'text-embedding-3-small',
			'TykoTech/qwen3-vl-embedding-8b',
			'nomic-embed-text',
			'mxbai-embed-large:latest',
			'snowflake-arctic-embed',
			'BAAI/bge-m3',
			'bge-large-en-v1.5',
			'thenlper/gte-large',
			'intfloat/multilingual-e5-large',
			'sentence-transformers/all-MiniLM-L6-v2',
			'all-mpnet-base-v2',
		]
	) assertEquals(looksLikeEmbeddingModel(model), true, model);
	for (
		const model of [
			'claude-sonnet-5-5',
			'anthropic/claude-haiku-5-5',
			'gpt-5',
			'TykoTech/gemma-4-e4b-it-qat-ud-q4_k_xl',
			'llama3.3:70b',
			'qwen3-coder',
			'deepseek-r1',
			'mistral-large-latest',
		]
	) assertEquals(looksLikeEmbeddingModel(model), false, model);
});

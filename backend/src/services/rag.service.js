import dns from 'node:dns';
import { ChromaClient, CloudClient } from 'chromadb';
import { OpenAIEmbeddings } from '@langchain/openai';
import { pipeline } from '@huggingface/transformers';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { splitDocumentText } from './documentProcessor.service.js';

dns.setDefaultResultOrder('ipv4first');

let extractorPromise = null;

const getLocalExtractor = () => {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', env.embeddingModel, {
      dtype: 'fp32',
    }).catch((err) => {
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
};

const embedWithGemini = async (texts) => {
  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent';

  const vectors = [];
  for (const text of texts) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.geminiApiKey,
      },
      body: JSON.stringify({
        model: 'models/gemini-embedding-001',
        content: { parts: [{ text }] },
        outputDimensionality: 1536,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new ApiError(502, `Gemini embeddings API error: ${errText}`);
    }

    const data = await response.json();
    const values = data?.embedding?.values;
    if (!Array.isArray(values)) {
      throw new ApiError(502, 'Gemini embeddings API returned an unexpected response');
    }
    vectors.push(values);
  }

  return vectors;
};

export const generateEmbeddings = async (texts) => {
  if (env.geminiApiKey) {
    return embedWithGemini(texts);
  }

  if (env.openaiApiKey) {
    const embeddingsClient = new OpenAIEmbeddings({
      apiKey: env.openaiApiKey,
      model: env.openaiEmbeddingModel,
    });
    return embeddingsClient.embedDocuments(texts);
  }

  try {
    const extractor = await getLocalExtractor();
    const output = await extractor(texts, { pooling: 'mean', normalize: true });
    return output.tolist();
  } catch (error) {
    throw new ApiError(
      500,
      `Embedding generation failed (${error.message}). Groq does not provide an embeddings API, and downloading the local model from Hugging Face failed. Add a free GEMINI_API_KEY (from https://aistudio.google.com/apikey) or OPENAI_API_KEY to backend/.env.`
    );
  }
};

const createChromaClient = () => {
  if (env.chromaApiKey && env.chromaTenant && env.chromaDatabase) {
    return new CloudClient({
      apiKey: env.chromaApiKey,
      tenant: env.chromaTenant,
      database: env.chromaDatabase,
    });
  }

  const parsedUrl = new URL(env.chromaUrl);
  return new ChromaClient({
    host: parsedUrl.hostname,
    port: Number(parsedUrl.port) || (parsedUrl.protocol === 'https:' ? 443 : 8000),
    ssl: parsedUrl.protocol === 'https:',
  });
};

const getChromaCollection = async () => {
  try {
    const client = createChromaClient();
    return await client.getOrCreateCollection({
      name: env.chromaCollection,
      embeddingFunction: null,
      metadata: { 'hnsw:space': 'cosine' },
    });
  } catch (error) {
    throw new ApiError(
      500,
      `ChromaDB is not reachable at "${env.chromaUrl}". Start ChromaDB locally using Docker ("docker run -d -p 8000:8000 -v chroma_data:/data chromadb/chroma") or Python ("pip install chromadb && chroma run --path ./chroma_data --port 8000"), or configure CHROMA_URL in backend/.env. Original error: ${error.message}`
    );
  }
};

export const ingestDocumentChunks = async ({
  documentId,
  caseId,
  userId,
  fileName,
  extractedText,
}) => {
  const chunks = await splitDocumentText(extractedText);
  if (chunks.length === 0) {
    return { chunkCount: 0 };
  }

  const vectors = await generateEmbeddings(chunks);
  const collection = await getChromaCollection();

  const docIdStr = documentId.toString();
  const caseIdStr = caseId.toString();
  const userIdStr = userId.toString();

  const ids = chunks.map((_, index) => `${docIdStr}_chunk_${index}`);
  const metadatas = chunks.map((_, index) => ({
    documentId: docIdStr,
    caseId: caseIdStr,
    userId: userIdStr,
    fileName,
    chunkIndex: index,
  }));

  await collection.add({
    ids,
    embeddings: vectors,
    documents: chunks,
    metadatas,
  });

  return { chunkCount: chunks.length };
};

export const retrieveRelevantChunks = async ({
  query,
  caseId,
  topK = env.ragTopK,
}) => {
  if (!caseId) {
    throw new ApiError(400, 'A caseId is required to retrieve case document context');
  }

  const [queryVector] = await generateEmbeddings([query]);
  const collection = await getChromaCollection();
  const limit = Math.max(1, Number(topK) || 5);

  try {
    const results = await collection.query({
      queryEmbeddings: [queryVector],
      nResults: limit,
      where: { caseId: caseId.toString() },
      include: ['documents', 'metadatas', 'distances'],
    });

    const ids = results?.ids?.[0] || [];
    const docs = results?.documents?.[0] || [];
    const metas = results?.metadatas?.[0] || [];
    const distances = results?.distances?.[0] || [];

    return ids.map((id, idx) => ({
      _id: id,
      documentId: metas[idx]?.documentId || null,
      caseId: metas[idx]?.caseId || caseId.toString(),
      fileName: metas[idx]?.fileName || 'Document',
      chunkIndex: metas[idx]?.chunkIndex ?? idx,
      content: docs[idx] || '',
      score: typeof distances[idx] === 'number' ? 1 - distances[idx] : null,
    }));
  } catch (error) {
    throw new ApiError(500, `ChromaDB vector search failed: ${error.message}`);
  }
};

export const deleteChunksByDocumentId = async (documentId) => {
  try {
    const collection = await getChromaCollection();
    await collection.delete({
      where: { documentId: documentId.toString() },
    });
  } catch {
    // Do not block document deletion if ChromaDB has no chunks or is offline
  }
};

export const deleteChunksByCaseId = async (caseId) => {
  try {
    const collection = await getChromaCollection();
    await collection.delete({
      where: { caseId: caseId.toString() },
    });
  } catch {
    // Do not block case deletion if ChromaDB has no chunks or is offline
  }
};

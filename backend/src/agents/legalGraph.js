import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';
import Case from '../models/Case.js';
import Document from '../models/Document.js';
import { retrieveRelevantChunks } from '../services/rag.service.js';
import { createChatModel, formatHistoryText } from './llm.js';

export const INTENTS = [
  'LEGAL_RESEARCH',
  'CASE_SUMMARY',
  'LEGAL_DRAFTING',
  'GENERAL_QUERY',
];

const intentSchema = z.object({
  intent: z.enum(INTENTS),
});

export const LegalGraphState = Annotation.Root({
  userQuery: Annotation({ reducer: (_prev, next) => next, default: () => '' }),
  userId: Annotation({ reducer: (_prev, next) => next, default: () => '' }),
  caseId: Annotation({ reducer: (_prev, next) => next, default: () => null }),
  conversationHistory: Annotation({ reducer: (_prev, next) => next, default: () => [] }),
  intent: Annotation({ reducer: (_prev, next) => next, default: () => 'GENERAL_QUERY' }),
  retrievedDocuments: Annotation({ reducer: (_prev, next) => next, default: () => [] }),
  agentOutput: Annotation({ reducer: (_prev, next) => next, default: () => '' }),
  citations: Annotation({ reducer: (_prev, next) => next, default: () => [] }),
  selectedAgent: Annotation({ reducer: (_prev, next) => next, default: () => '' }),
  error: Annotation({ reducer: (_prev, next) => next, default: () => null }),
});

const mapChunksToCitations = (chunks = []) =>
  chunks.map((chunk) => ({
    documentId: chunk.documentId,
    fileName: chunk.fileName,
    chunkIndex: chunk.chunkIndex,
    excerpt: (chunk.content || '').slice(0, 220),
  }));

const formatChunksContext = (chunks = []) =>
  chunks
    .map(
      (chunk, idx) =>
        `[Source ${idx + 1}: ${chunk.fileName}, Chunk #${chunk.chunkIndex}]\n${chunk.content}`
    )
    .join('\n\n---\n\n');

export const intentClassifierNode = async (state) => {
  const model = createChatModel(0);
  const structuredModel = model.withStructuredOutput(intentSchema);

  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      `You are an intent classifier for LegalFlow AI, a legal case management assistant.
Classify the user request into exactly one of these intents:
- LEGAL_RESEARCH: Questions asking about facts, clauses, obligations, dates, evidence, or answers from uploaded case documents.
- CASE_SUMMARY: Requests to summarize a case or uploaded legal documents, extract parties, dates, or key points.
- LEGAL_DRAFTING: Requests to draft or write a legal notice, client letter, NDA, legal application, or formal correspondence.
- GENERAL_QUERY: General questions about LegalFlow AI, legal workflow concepts, or conversational follow-ups not requiring document lookup or drafting.`,
    ],
    [
      'human',
      `Recent conversation:\n{history}\n\nSelected Case ID: {caseId}\nUser query: {query}`,
    ],
  ]);

  const chain = prompt.pipe(structuredModel);
  const result = await chain.invoke({
    history: formatHistoryText(state.conversationHistory),
    caseId: state.caseId || 'None',
    query: state.userQuery,
  });

  return { intent: result.intent };
};

export const researchAgentNode = async (state) => {
  if (!state.caseId) {
    return {
      selectedAgent: 'Research Agent',
      retrievedDocuments: [],
      citations: [],
      agentOutput:
        'Please select a case before asking document research questions so I can search the authorized case files using Retrieval-Augmented Generation (RAG).',
    };
  }

  const processedDocCount = await Document.countDocuments({
    caseId: state.caseId,
    processingStatus: 'COMPLETED',
  });

  if (processedDocCount === 0) {
    return {
      selectedAgent: 'Research Agent',
      retrievedDocuments: [],
      citations: [],
      agentOutput:
        'No processed documents were found for the selected case. Please upload a PDF or DOCX document to this case first.',
    };
  }

  const chunks = await retrieveRelevantChunks({
    query: state.userQuery,
    caseId: state.caseId,
  });

  if (!chunks || chunks.length === 0) {
    return {
      selectedAgent: 'Research Agent',
      retrievedDocuments: [],
      citations: [],
      agentOutput:
        'I searched the uploaded documents for this case, but there is insufficient evidence in the retrieved chunks to answer your question. Please verify whether the relevant document has been uploaded.',
    };
  }

  const model = createChatModel(0.1);
  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      `You are the LegalFlow AI Research Agent.
Answer the user's question strictly using the retrieved case document chunks below.
Rules:
1. Base your answer ONLY on the retrieved context and conversation history.
2. Cite the source document file names (e.g., [filename.pdf, Chunk #0]) when stating facts.
3. If the retrieved context does not contain enough information, state clearly what is missing or unavailable.
4. Never invent legal judgments, statutes, dates, or citations.
5. LegalFlow AI is an AI assistance tool, not a substitute for qualified legal advice.`,
    ],
    [
      'human',
      `Recent conversation:\n{history}\n\nRetrieved Case Document Context:\n{context}\n\nQuestion: {query}`,
    ],
  ]);

  const response = await prompt.pipe(model).invoke({
    history: formatHistoryText(state.conversationHistory),
    context: formatChunksContext(chunks),
    query: state.userQuery,
  });

  return {
    selectedAgent: 'Research Agent',
    retrievedDocuments: chunks,
    citations: mapChunksToCitations(chunks),
    agentOutput: typeof response.content === 'string' ? response.content : String(response.content),
  };
};

export const summaryAgentNode = async (state) => {
  if (!state.caseId) {
    return {
      selectedAgent: 'Summary Agent',
      retrievedDocuments: [],
      citations: [],
      agentOutput:
        'Please select a case to summarize. I need an authorized case and its uploaded documents to produce an accurate summary.',
    };
  }

  const legalCase = await Case.findById(state.caseId).populate('clientId', 'name email');
  if (!legalCase) {
    return {
      selectedAgent: 'Summary Agent',
      retrievedDocuments: [],
      citations: [],
      error: 'Selected case was not found.',
      agentOutput: 'The selected case could not be found.',
    };
  }

  const processedDocCount = await Document.countDocuments({
    caseId: state.caseId,
    processingStatus: 'COMPLETED',
  });

  if (processedDocCount === 0) {
    return {
      selectedAgent: 'Summary Agent',
      retrievedDocuments: [],
      citations: [],
      agentOutput: `Case "${legalCase.title}" (${legalCase.caseNumber}) currently has no processed documents. Upload PDF or DOCX files to this case so I can summarize the document contents.`,
    };
  }

  const summaryQuery = `${state.userQuery} parties involved important dates facts key obligations obligations terms`;
  const chunks = await retrieveRelevantChunks({
    query: summaryQuery,
    caseId: state.caseId,
    topK: 6,
  });

  if (!chunks || chunks.length === 0) {
    return {
      selectedAgent: 'Summary Agent',
      retrievedDocuments: [],
      citations: [],
      agentOutput:
        'I could not retrieve readable document chunks for this case summary. Please verify the uploaded documents.',
    };
  }

  const model = createChatModel(0.2);
  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      `You are the LegalFlow AI Summary Agent.
Provide a clear, structured summary using ONLY the case metadata and retrieved document chunks below.
Include these sections:
1. Important Facts
2. Parties Involved
3. Important Dates
4. Key Points & Obligations
5. Missing Information (explicitly note what is unclear or absent from the available excerpts)
Cite source document names where applicable. Never fabricate facts.`,
    ],
    [
      'human',
      `Case Metadata:
- Case Number: {caseNumber}
- Title: {caseTitle}
- Type: {caseType}
- Status: {caseStatus}
- Client: {clientName}
- Description: {caseDescription}

Retrieved Document Excerpts:
{context}

User Request: {query}`,
    ],
  ]);

  const response = await prompt.pipe(model).invoke({
    caseNumber: legalCase.caseNumber,
    caseTitle: legalCase.title,
    caseType: legalCase.caseType,
    caseStatus: legalCase.status,
    clientName: legalCase.clientId?.name || 'N/A',
    caseDescription: legalCase.description || 'N/A',
    context: formatChunksContext(chunks),
    query: state.userQuery,
  });

  return {
    selectedAgent: 'Summary Agent',
    retrievedDocuments: chunks,
    citations: mapChunksToCitations(chunks),
    agentOutput: typeof response.content === 'string' ? response.content : String(response.content),
  };
};

export const draftingAgentNode = async (state) => {
  let caseDetailsText = 'No specific case selected.';
  let retrievedChunks = [];

  if (state.caseId) {
    const legalCase = await Case.findById(state.caseId).populate('clientId', 'name email address');
    if (legalCase) {
      caseDetailsText = `Case ${legalCase.caseNumber}: ${legalCase.title} (${legalCase.caseType}, Status: ${legalCase.status}). Client: ${legalCase.clientId?.name || 'Unknown'}. Description: ${legalCase.description || 'None'}.`;

      const processedDocCount = await Document.countDocuments({
        caseId: state.caseId,
        processingStatus: 'COMPLETED',
      });
      if (processedDocCount > 0) {
        retrievedChunks = await retrieveRelevantChunks({
          query: state.userQuery,
          caseId: state.caseId,
          topK: 4,
        });
      }
    }
  }

  const model = createChatModel(0.3);
  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      `You are the LegalFlow AI Drafting Agent.
You draft basic legal notices, client letters, simple legal applications, and basic NDA drafts.
Rules:
1. Use any verified case context and retrieved document excerpts provided.
2. NEVER invent missing facts, dates, monetary amounts, addresses, or party names. Use clear placeholders like [PARTY_NAME] or [DATE] and explicitly list what missing information the user should provide.
3. End every draft with a brief note: "Disclaimer: This AI-generated draft is for assistance only and must be reviewed by a qualified lawyer before use."`,
    ],
    [
      'human',
      `Recent conversation:\n{history}\n\nCase Context:\n{caseDetails}\n\nRetrieved Document Excerpts:\n{context}\n\nDrafting Request: {query}`,
    ],
  ]);

  const response = await prompt.pipe(model).invoke({
    history: formatHistoryText(state.conversationHistory),
    caseDetails: caseDetailsText,
    context:
      retrievedChunks.length > 0
        ? formatChunksContext(retrievedChunks)
        : 'No document excerpts retrieved.',
    query: state.userQuery,
  });

  return {
    selectedAgent: 'Drafting Agent',
    retrievedDocuments: retrievedChunks,
    citations: mapChunksToCitations(retrievedChunks),
    agentOutput: typeof response.content === 'string' ? response.content : String(response.content),
  };
};

export const generalQueryNode = async (state) => {
  const model = createChatModel(0.3);
  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      `You are LegalFlow AI, a helpful assistant for lawyers managing clients, cases, and legal documents.
Answer general questions clearly and concisely. Do not claim to have read documents unless a case document search was run. Remind users when appropriate that LegalFlow AI is an assistance tool and not a substitute for qualified legal advice.`,
    ],
    ['human', `Recent conversation:\n{history}\n\nUser query: {query}`],
  ]);

  const response = await prompt.pipe(model).invoke({
    history: formatHistoryText(state.conversationHistory),
    query: state.userQuery,
  });

  return {
    selectedAgent: 'General Legal Assistant',
    retrievedDocuments: [],
    citations: [],
    agentOutput: typeof response.content === 'string' ? response.content : String(response.content),
  };
};

export const routeByIntent = (state) => {
  switch (state.intent) {
    case 'LEGAL_RESEARCH':
      return 'research_agent';
    case 'CASE_SUMMARY':
      return 'summary_agent';
    case 'LEGAL_DRAFTING':
      return 'drafting_agent';
    default:
      return 'general_query';
  }
};

export const buildLegalWorkflowGraph = () => {
  return new StateGraph(LegalGraphState)
    .addNode('intent_classifier', intentClassifierNode)
    .addNode('research_agent', researchAgentNode)
    .addNode('summary_agent', summaryAgentNode)
    .addNode('drafting_agent', draftingAgentNode)
    .addNode('general_query', generalQueryNode)
    .addEdge(START, 'intent_classifier')
    .addConditionalEdges('intent_classifier', routeByIntent, {
      research_agent: 'research_agent',
      summary_agent: 'summary_agent',
      drafting_agent: 'drafting_agent',
      general_query: 'general_query',
    })
    .addEdge('research_agent', END)
    .addEdge('summary_agent', END)
    .addEdge('drafting_agent', END)
    .addEdge('general_query', END)
    .compile();
};

export const legalWorkflowGraph = buildLegalWorkflowGraph();

export const runLegalWorkflow = async ({
  userQuery,
  userId,
  caseId = null,
  conversationHistory = [],
}) => {
  const result = await legalWorkflowGraph.invoke({
    userQuery,
    userId: userId?.toString() || '',
    caseId: caseId ? caseId.toString() : null,
    conversationHistory,
  });

  return {
    intent: result.intent,
    selectedAgent: result.selectedAgent,
    agentOutput: result.agentOutput,
    citations: result.citations || [],
    error: result.error || null,
  };
};

import ChatSession from '../models/ChatSession.js';
import ChatMessage from '../models/ChatMessage.js';
import Case from '../models/Case.js';
import { ApiError } from '../utils/ApiError.js';
import { canAccessCase, validateObjectId } from '../utils/authorization.js';
import { runLegalWorkflow } from '../agents/legalGraph.js';

const buildSessionTitle = (text) => {
  const cleaned = (text || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'New Legal Conversation';
  return cleaned.length > 60 ? `${cleaned.slice(0, 57)}...` : cleaned;
};

const verifyAuthorizedCase = async (caseId, user) => {
  if (!caseId) return null;
  validateObjectId(caseId, 'case ID');
  const legalCase = await Case.findById(caseId);
  if (!legalCase) {
    throw new ApiError(404, 'Selected case not found');
  }
  if (!canAccessCase(user, legalCase)) {
    throw new ApiError(403, 'You do not have permission to access this case');
  }
  return legalCase;
};

const getAuthorizedSession = async (sessionId, user) => {
  validateObjectId(sessionId, 'session ID');
  const session = await ChatSession.findById(sessionId).populate(
    'caseId',
    'caseNumber title status'
  );
  if (!session) {
    throw new ApiError(404, 'Chat session not found');
  }
  if (session.userId.toString() !== user._id.toString()) {
    throw new ApiError(403, 'You do not have permission to access this chat session');
  }
  return session;
};

export const createChatSession = async ({ title, caseId }, user) => {
  await verifyAuthorizedCase(caseId, user);

  const session = await ChatSession.create({
    userId: user._id,
    title: title?.trim() || 'New Legal Conversation',
    caseId: caseId || null,
  });

  return ChatSession.findById(session._id).populate('caseId', 'caseNumber title status');
};

export const listChatSessions = async (user) => {
  return ChatSession.find({ userId: user._id })
    .populate('caseId', 'caseNumber title status')
    .sort({ updatedAt: -1 });
};

export const getChatSessionById = async (sessionId, user) => {
  return getAuthorizedSession(sessionId, user);
};

export const getChatSessionMessages = async (sessionId, user) => {
  const session = await getAuthorizedSession(sessionId, user);
  const messages = await ChatMessage.find({ sessionId: session._id }).sort({
    createdAt: 1,
  });
  return { session, messages };
};

export const deleteChatSession = async (sessionId, user) => {
  const session = await getAuthorizedSession(sessionId, user);
  await ChatMessage.deleteMany({ sessionId: session._id });
  await session.deleteOne();
  return session;
};

export const sendAiChatMessage = async ({ message, sessionId, caseId }, user) => {
  let session = null;
  let effectiveCaseId = caseId || null;

  if (sessionId) {
    session = await getAuthorizedSession(sessionId, user);
    if (!effectiveCaseId && session.caseId) {
      effectiveCaseId = session.caseId._id || session.caseId;
    } else if (effectiveCaseId) {
      await verifyAuthorizedCase(effectiveCaseId, user);
      if (!session.caseId || session.caseId._id?.toString() !== effectiveCaseId.toString()) {
        session.caseId = effectiveCaseId;
      }
    }
  } else {
    await verifyAuthorizedCase(effectiveCaseId, user);
    session = await ChatSession.create({
      userId: user._id,
      title: buildSessionTitle(message),
      caseId: effectiveCaseId,
    });
  }

  if (effectiveCaseId) {
    await verifyAuthorizedCase(effectiveCaseId, user);
  }

  const previousMessages = await ChatMessage.find({ sessionId: session._id })
    .sort({ createdAt: -1 })
    .limit(8)
    .lean();

  const conversationHistory = previousMessages.reverse().map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const userMessage = await ChatMessage.create({
    sessionId: session._id,
    userId: user._id,
    role: 'user',
    content: message.trim(),
  });

  if (session.title === 'New Legal Conversation') {
    session.title = buildSessionTitle(message);
  }

  const aiResult = await runLegalWorkflow({
    userQuery: message.trim(),
    userId: user._id,
    caseId: effectiveCaseId,
    conversationHistory,
  });

  const assistantMessage = await ChatMessage.create({
    sessionId: session._id,
    userId: user._id,
    role: 'assistant',
    content: aiResult.agentOutput,
    selectedAgent: aiResult.selectedAgent,
    citations: aiResult.citations || [],
  });

  session.updatedAt = new Date();
  await session.save();

  const populatedSession = await ChatSession.findById(session._id).populate(
    'caseId',
    'caseNumber title status'
  );

  return {
    session: populatedSession,
    userMessage,
    assistantMessage,
    intent: aiResult.intent,
  };
};

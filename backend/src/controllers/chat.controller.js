import {
  createChatSession,
  listChatSessions,
  getChatSessionById,
  getChatSessionMessages,
  deleteChatSession,
} from '../services/chat.service.js';

export const createSession = async (req, res) => {
  const session = await createChatSession(req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'Chat session created successfully',
    data: { session },
  });
};

export const getSessions = async (req, res) => {
  const sessions = await listChatSessions(req.user);
  res.status(200).json({
    success: true,
    message: 'Chat sessions retrieved successfully',
    data: { sessions },
  });
};

export const getSession = async (req, res) => {
  const session = await getChatSessionById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Chat session retrieved successfully',
    data: { session },
  });
};

export const getSessionMessages = async (req, res) => {
  const result = await getChatSessionMessages(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Chat messages retrieved successfully',
    data: result,
  });
};

export const removeSession = async (req, res) => {
  await deleteChatSession(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Chat session deleted successfully',
  });
};

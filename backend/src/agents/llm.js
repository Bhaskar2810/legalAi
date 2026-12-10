import { ChatGroq } from '@langchain/groq';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const createChatModel = (temperature = 0.2) => {
  if (!env.groqApiKey) {
    throw new ApiError(
      500,
      'GROQ_API_KEY is not configured. Add it to backend/.env to use AI features.'
    );
  }

  return new ChatGroq({
    apiKey: env.groqApiKey,
    model: env.groqModel,
    temperature,
  });
};

export const formatHistoryText = (conversationHistory = []) => {
  if (!Array.isArray(conversationHistory) || conversationHistory.length === 0) {
    return 'No previous conversation history.';
  }

  return conversationHistory
    .slice(-8)
    .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
    .join('\n');
};

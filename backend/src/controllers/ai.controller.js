import { sendAiChatMessage } from '../services/chat.service.js';

export const chat = async (req, res) => {
  const result = await sendAiChatMessage(req.body, req.user);
  res.status(200).json({
    success: true,
    message: 'AI response generated successfully',
    data: result,
  });
};

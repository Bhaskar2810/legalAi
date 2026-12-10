import { Router } from 'express';
import { z } from 'zod';
import { chat } from '../controllers/ai.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const aiChatSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(4000),
  sessionId: z.string().trim().optional().nullable(),
  caseId: z.string().trim().optional().nullable(),
});

router.use(protect);
router.post('/chat', validate(aiChatSchema), chat);

export default router;

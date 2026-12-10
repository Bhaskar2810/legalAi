import { Router } from 'express';
import { z } from 'zod';
import {
  createSession,
  getSessions,
  getSession,
  getSessionMessages,
  removeSession,
} from '../controllers/chat.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createSessionSchema = z.object({
  title: z.string().trim().max(160).optional(),
  caseId: z.string().trim().optional().nullable(),
});

router.use(protect);

router.post('/sessions', validate(createSessionSchema), createSession);
router.get('/sessions', getSessions);
router.get('/sessions/:id', getSession);
router.get('/sessions/:id/messages', getSessionMessages);
router.delete('/sessions/:id', removeSession);

export default router;

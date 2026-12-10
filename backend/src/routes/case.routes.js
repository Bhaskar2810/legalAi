import { Router } from 'express';
import { z } from 'zod';
import { CASE_STATUSES } from '../models/Case.js';
import { create, getAll, getOne, update, remove } from '../controllers/case.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createCaseSchema = z.object({
  caseNumber: z.string().trim().max(50).optional(),
  title: z.string().trim().min(3, 'Case title must be at least 3 characters').max(200),
  description: z.string().trim().max(5000).optional().default(''),
  clientId: z.string().trim().min(1, 'Client ID is required'),
  assignedLawyerId: z.string().trim().optional(),
  caseType: z.string().trim().min(2, 'Case type is required').max(80),
  status: z.enum(CASE_STATUSES).optional().default('OPEN'),
});

const updateCaseSchema = createCaseSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'At least one field must be provided for update'
);

router.use(protect);

router.post('/', validate(createCaseSchema), create);
router.get('/', getAll);
router.get('/:id', getOne);
router.patch('/:id', validate(updateCaseSchema), update);
router.delete('/:id', remove);

export default router;

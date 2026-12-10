import { Router } from 'express';
import { z } from 'zod';
import { create, getAll, getOne, update, remove } from '../controllers/client.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createClientSchema = z.object({
  name: z.string().trim().min(2, 'Client name is required').max(120),
  email: z.string().trim().email('Valid client email is required'),
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  address: z.string().trim().max(300).optional().default(''),
});

const updateClientSchema = createClientSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'At least one field must be provided for update'
);

router.use(protect);

router.post('/', validate(createClientSchema), create);
router.get('/', getAll);
router.get('/:id', getOne);
router.patch('/:id', validate(updateClientSchema), update);
router.delete('/:id', remove);

export default router;

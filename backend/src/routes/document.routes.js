import { Router } from 'express';
import { upload, getAll, getOne, remove } from '../controllers/document.controller.js';
import { protect } from '../middleware/auth.js';
import { uploadDocumentMiddleware } from '../middleware/upload.js';

const router = Router();

router.use(protect);

router.post('/upload', uploadDocumentMiddleware.single('file'), upload);
router.get('/', getAll);
router.get('/:id', getOne);
router.delete('/:id', remove);

export default router;

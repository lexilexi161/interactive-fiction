import { Router } from 'express';
import { exportStory, importStory } from '../transfer.js';
import { toInt } from '../validate.js';

const router = Router();

router.get('/stories/:id/export', async (req, res) => {
  const id = toInt(req.params.id);
  const file = await exportStory(id);
  res.attachment(`story-${id}.json`).json(file);
});

// always arrives as a draft, it has to pass /publish like any other story
router.post('/stories/import', async (req, res) => {
  res.status(201).json(await importStory(req.body));
});

export default router;

import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { findProblems } from '../graph.js';
import { checkId, checkText, readStory, toInt } from '../validate.js';

const router = Router();

const MAX_PER_PAGE = 50;

router.get('/stories', async (req, res) => {
  const page = toInt(req.query.page ?? 1, 'page');
  const perPage = Math.min(toInt(req.query.perPage ?? 10, 'perPage'), MAX_PER_PAGE);

  const where = {};
  if (req.query.published !== undefined) {
    if (req.query.published !== 'true' && req.query.published !== 'false') {
      throw new HttpError(400, 'published must be true or false');
    }
    where.published = req.query.published === 'true';
  }
  if (typeof req.query.q === 'string' && req.query.q.trim() !== '') {
    where.title = { contains: req.query.q.trim() };
  }

  const total = await prisma.story.count({ where });
  const stories = await prisma.story.findMany({
    where,
    orderBy: { id: 'desc' },
    skip: (page - 1) * perPage,
    take: perPage,
    include: { _count: { select: { scenes: true } } },
  });

  res.json({ stories, total, page, perPage });
});

router.post('/stories', async (req, res) => {
  const body = req.body ?? {};
  checkText(body.title, 'title'); // required here, optional in PATCH
  const story = await prisma.story.create({ data: readStory(body) });
  res.status(201).json(story);
});

router.get('/stories/:id', async (req, res) => {
  const story = await prisma.story.findUniqueOrThrow({
    where: { id: toInt(req.params.id) },
    include: {
      scenes: { orderBy: { id: 'asc' }, include: { choices: true } },
    },
  });
  res.json(story);
});

router.patch('/stories/:id', async (req, res) => {
  const id = toInt(req.params.id);
  const body = req.body ?? {};
  const story = await prisma.story.findUniqueOrThrow({ where: { id } });

  // "published" is ignored on purpose, the only way to publish is POST /publish
  const data = readStory(body);

  if (body.startSceneId !== undefined && body.startSceneId !== story.startSceneId) {
    if (body.startSceneId !== null) {
      const sceneId = checkId(body.startSceneId, 'startSceneId');
      const scene = await prisma.scene.findUnique({ where: { id: sceneId } });
      if (!scene || scene.storyId !== id) {
        throw new HttpError(400, 'the start scene must be a scene of this story');
      }
    }
    data.startSceneId = body.startSceneId;
    data.published = false;
  }

  res.json(await prisma.story.update({ where: { id }, data }));
});

router.post('/stories/:id/publish', async (req, res) => {
  const id = toInt(req.params.id);
  const story = await prisma.story.findUniqueOrThrow({
    where: { id },
    include: { scenes: { orderBy: { id: 'asc' }, include: { choices: true } } },
  });

  const problems = findProblems(story);
  if (problems) {
    throw new HttpError(409, 'this story cannot be published', problems);
  }

  res.json(await prisma.story.update({ where: { id }, data: { published: true } }));
});

router.delete('/stories/:id', async (req, res) => {
  const id = toInt(req.params.id);
  // the choices go first, because of onDelete: Restrict on Choice.toScene
  await prisma.$transaction([
    prisma.choice.deleteMany({ where: { fromScene: { storyId: id } } }),
    prisma.story.delete({ where: { id } }),
  ]);
  res.status(204).end();
});

export default router;

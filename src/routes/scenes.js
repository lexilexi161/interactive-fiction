import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { checkText, readScene, toInt } from '../validate.js';

const router = Router();

router.get('/stories/:id/scenes', async (req, res) => {
  const storyId = toInt(req.params.id);
  await prisma.story.findUniqueOrThrow({ where: { id: storyId } });
  const scenes = await prisma.scene.findMany({ where: { storyId }, orderBy: { id: 'asc' } });
  res.json(scenes);
});

router.post('/stories/:id/scenes', async (req, res) => {
  const storyId = toInt(req.params.id);
  const body = req.body ?? {};
  checkText(body.title, 'title');
  const data = readScene(body);

  // a new scene has no choice leading to it yet, so the story can't stay published
  const [, scene] = await prisma.$transaction([
    prisma.story.update({ where: { id: storyId }, data: { published: false } }),
    prisma.scene.create({ data: { ...data, storyId } }),
  ]);
  res.status(201).json(scene);
});

router.get('/scenes/:id', async (req, res) => {
  const scene = await prisma.scene.findUniqueOrThrow({
    where: { id: toInt(req.params.id) },
    include: {
      story: { select: { id: true, title: true, startSceneId: true } },
      choices: {
        orderBy: { id: 'asc' },
        include: { toScene: { select: { id: true, title: true } } },
      },
    },
  });
  res.json(scene);
});

router.patch('/scenes/:id', async (req, res) => {
  const id = toInt(req.params.id);
  const data = readScene(req.body ?? {});
  const before = await prisma.scene.findUniqueOrThrow({ where: { id } });
  if (Object.keys(data).length === 0) return res.json(before);

  // fixing a typo is fine, but removing an ending can create a dead end
  const endingChanged = data.isEnding !== undefined && data.isEnding !== before.isEnding;
  const scene = endingChanged
    ? (
        await prisma.$transaction([
          prisma.scene.update({ where: { id }, data }),
          prisma.story.update({ where: { id: before.storyId }, data: { published: false } }),
        ])
      )[0]
    : await prisma.scene.update({ where: { id }, data });
  res.json(scene);
});

router.delete('/scenes/:id', async (req, res) => {
  const id = toInt(req.params.id);
  const scene = await prisma.scene.findUniqueOrThrow({ where: { id } });

  // We refuse instead of silently deleting choices the author wrote in other scenes.
  // A choice from the scene to itself doesn't count.
  const incoming = await prisma.choice.findMany({
    where: { toSceneId: id, fromSceneId: { not: id } },
    include: { fromScene: { select: { id: true, title: true } } },
  });
  if (incoming.length > 0) {
    throw new HttpError(409, 'other scenes still lead to this one', {
      incoming: incoming.map((c) => ({ id: c.id, label: c.label, fromScene: c.fromScene })),
    });
  }

  await prisma.$transaction([
    prisma.choice.deleteMany({ where: { fromSceneId: id } }),
    prisma.scene.delete({ where: { id } }),
    prisma.story.update({ where: { id: scene.storyId }, data: { published: false } }),
  ]);
  res.status(204).end();
});

export default router;

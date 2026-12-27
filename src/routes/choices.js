import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { checkId, checkText, toInt } from '../validate.js';

const router = Router();

// Rule 1: the database only checks that the scene exists, not whose story it is in
async function checkTarget(value, storyId) {
  const toSceneId = checkId(value, 'toSceneId');
  const target = await prisma.scene.findUnique({ where: { id: toSceneId } });
  if (!target || target.storyId !== storyId) {
    throw new HttpError(400, 'a choice must lead to a scene of the same story');
  }
  return toSceneId;
}

router.post('/scenes/:id/choices', async (req, res) => {
  const fromSceneId = toInt(req.params.id);
  const body = req.body ?? {};
  const scene = await prisma.scene.findUniqueOrThrow({ where: { id: fromSceneId } });

  const label = checkText(body.label, 'label');
  const toSceneId = await checkTarget(body.toSceneId, scene.storyId);

  const [choice] = await prisma.$transaction([
    prisma.choice.create({ data: { label, fromSceneId, toSceneId } }),
    prisma.story.update({ where: { id: scene.storyId }, data: { published: false } }),
  ]);
  res.status(201).json(choice);
});

router.patch('/choices/:id', async (req, res) => {
  const id = toInt(req.params.id);
  const body = req.body ?? {};
  const choice = await prisma.choice.findUniqueOrThrow({
    where: { id },
    include: { fromScene: true },
  });
  const storyId = choice.fromScene.storyId;

  const data = {};
  if (body.label !== undefined) data.label = checkText(body.label, 'label');
  if (body.toSceneId !== undefined) data.toSceneId = await checkTarget(body.toSceneId, storyId);

  if (Object.keys(data).length === 0) {
    const { fromScene, ...rest } = choice;
    return res.json(rest);
  }

  const targetChanged = data.toSceneId !== undefined && data.toSceneId !== choice.toSceneId;
  const updated = targetChanged
    ? (
        await prisma.$transaction([
          prisma.choice.update({ where: { id }, data }),
          prisma.story.update({ where: { id: storyId }, data: { published: false } }),
        ])
      )[0]
    : await prisma.choice.update({ where: { id }, data });
  res.json(updated);
});

router.delete('/choices/:id', async (req, res) => {
  const id = toInt(req.params.id);
  const choice = await prisma.choice.findUniqueOrThrow({
    where: { id },
    include: { fromScene: { select: { storyId: true } } },
  });
  await prisma.$transaction([
    prisma.choice.delete({ where: { id } }),
    prisma.story.update({ where: { id: choice.fromScene.storyId }, data: { published: false } }),
  ]);
  res.status(204).end();
});

export default router;

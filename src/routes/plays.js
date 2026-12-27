import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { checkId, toInt } from '../validate.js';

const router = Router();

// what the player screen needs: the current scene and the choices leaving it
async function getPlay(id) {
  const play = await prisma.playthrough.findUniqueOrThrow({
    where: { id },
    include: {
      story: { select: { id: true, title: true, published: true } },
      currentScene: {
        include: { choices: { select: { id: true, label: true }, orderBy: { id: 'asc' } } },
      },
    },
  });
  const { choices, ...scene } = play.currentScene;
  return { id: play.id, story: play.story, scene, choices };
}

router.post('/plays', async (req, res) => {
  const storyId = checkId(req.body?.storyId, 'storyId');
  const story = await prisma.story.findUniqueOrThrow({ where: { id: storyId } });

  // drafts can be played too, so the author can try them before publishing
  if (story.startSceneId === null) {
    throw new HttpError(409, 'this story has no start scene yet');
  }

  const play = await prisma.playthrough.create({
    data: { storyId, currentSceneId: story.startSceneId },
  });
  res.status(201).json(await getPlay(play.id));
});

router.get('/plays/:id', async (req, res) => {
  res.json(await getPlay(toInt(req.params.id)));
});

// Rule 2: the client only sends a choice. Where the player is comes from the database.
router.post('/plays/:id/choices', async (req, res) => {
  const id = toInt(req.params.id);
  const choiceId = checkId(req.body?.choiceId, 'choiceId');

  const play = await prisma.playthrough.findUniqueOrThrow({ where: { id } });
  const choice = await prisma.choice.findUnique({ where: { id: choiceId } });

  // also covers a choice from another story, or one that doesn't exist
  if (!choice || choice.fromSceneId !== play.currentSceneId) {
    throw new HttpError(409, 'this choice does not leave the current scene');
  }

  await prisma.playthrough.update({
    where: { id },
    data: { currentSceneId: choice.toSceneId },
  });
  res.json(await getPlay(id));
});

router.delete('/plays/:id', async (req, res) => {
  await prisma.playthrough.delete({ where: { id: toInt(req.params.id) } });
  res.status(204).end();
});

export default router;

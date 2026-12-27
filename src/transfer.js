import { prisma } from './db.js';
import { HttpError } from './errors.js';
import { checkText, readScene, readStory } from './validate.js';

// Database ids mean nothing in another database, so in the file a scene is
// identified by its position in the list.
export async function exportStory(id) {
  const story = await prisma.story.findUniqueOrThrow({
    where: { id },
    include: {
      scenes: {
        orderBy: { id: 'asc' },
        include: { choices: { orderBy: { id: 'asc' } } },
      },
    },
  });
  const position = (sceneId) => story.scenes.findIndex((scene) => scene.id === sceneId);

  return {
    title: story.title,
    summary: story.summary,
    start: story.startSceneId === null ? null : position(story.startSceneId),
    scenes: story.scenes.map((scene) => ({
      title: scene.title,
      body: scene.body,
      isEnding: scene.isEnding,
      choices: scene.choices.map((c) => ({ label: c.label, to: position(c.toSceneId) })),
    })),
  };
}

function checkFile(file) {
  if (!file || !Array.isArray(file.scenes)) {
    throw new HttpError(400, 'this is not an exported story');
  }
  checkText(file.title, 'title');

  const exists = (i) => Number.isInteger(i) && i >= 0 && i < file.scenes.length;

  if (file.start !== null && file.start !== undefined && !exists(file.start)) {
    throw new HttpError(400, 'start does not match any scene');
  }
  for (const scene of file.scenes) {
    checkText(scene?.title, 'scene title');
    if (scene.choices !== undefined && !Array.isArray(scene.choices)) {
      throw new HttpError(400, 'the choices of a scene must be a list');
    }
    for (const choice of scene.choices ?? []) {
      checkText(choice?.label, 'choice label');
      if (!exists(choice.to)) {
        throw new HttpError(400, `the choice "${choice.label}" leads to a scene that does not exist`);
      }
    }
  }
}

export async function importStory(file) {
  checkFile(file);

  // all or nothing: no half imported story if something fails in the middle
  return prisma.$transaction(async (tx) => {
    const story = await tx.story.create({ data: readStory(file) });

    // scenes first, since a choice needs the id of its target
    const ids = [];
    for (const scene of file.scenes) {
      const created = await tx.scene.create({ data: { ...readScene(scene), storyId: story.id } });
      ids.push(created.id);
    }

    for (const [i, scene] of file.scenes.entries()) {
      for (const choice of scene.choices ?? []) {
        const label = checkText(choice.label, 'choice label');
        await tx.choice.create({
          data: { label, fromSceneId: ids[i], toSceneId: ids[choice.to] },
        });
      }
    }

    return tx.story.update({
      where: { id: story.id },
      data: { startSceneId: ids[file.start] ?? null },
    });
  });
}

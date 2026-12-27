import { prisma } from './db.js';

// Called every time the graph of a story changes. Without it you could publish
// a valid story and then break it.
export function unpublish(storyId) {
  return prisma.story.update({ where: { id: storyId }, data: { published: false } });
}

import fs from 'node:fs';
import { prisma } from '../src/db.js';
import { importStory } from '../src/transfer.js';

function read(name) {
  return JSON.parse(fs.readFileSync(new URL(name, import.meta.url), 'utf8'));
}

// npm run setup can be run again without getting everything twice
if ((await prisma.story.count()) > 0) {
  console.log('The database already has stories, nothing to seed.');
} else {
  const story = await importStory(read('./seed/terminus.json'));
  await prisma.story.update({ where: { id: story.id }, data: { published: true } });

  // stays a draft: it has a dead end and a scene nobody can reach
  await importStory(read('./seed/lighthouse-draft.json'));
  console.log('Added 2 stories.');
}

await prisma.$disconnect();

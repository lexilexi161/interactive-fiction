import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { after, before, test } from 'node:test';

// The tests use their own database. This has to be set before db.js is loaded,
// that's why app.js is imported in before() and not at the top.
process.env.DATABASE_URL = 'file:./test.db';

let server;
let baseUrl;
let prisma;

before(async () => {
  fs.rmSync('test.db', { force: true });
  execSync('npx prisma migrate deploy', { stdio: 'pipe' });

  const { app } = await import('../src/app.js');
  ({ prisma } = await import('../src/db.js'));
  await new Promise((resolve) => {
    server = app.listen(0, resolve); // 0 = any free port
  });
  baseUrl = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  server.close();
  await prisma.$disconnect();
});

async function request(method, path, body) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text, data: text ? JSON.parse(text) : null };
}

async function create(path, body) {
  const { status, data } = await request('POST', path, body);
  assert.equal(status, 201);
  return data;
}

// hall -> garden (ending)
//      -> cellar -> hall
async function createStory(title = 'Test story') {
  const story = await create('/stories', { title });
  const addScene = (body) => create(`/stories/${story.id}/scenes`, body);
  const addChoice = (from, to) => create(`/scenes/${from.id}/choices`, { label: `to ${to.title}`, toSceneId: to.id });

  const hall = await addScene({ title: 'hall' });
  const garden = await addScene({ title: 'garden', isEnding: true });
  const cellar = await addScene({ title: 'cellar' });
  const toGarden = await addChoice(hall, garden);
  const toCellar = await addChoice(hall, cellar);
  const toHall = await addChoice(cellar, hall);

  await request('PATCH', `/stories/${story.id}`, { startSceneId: hall.id });
  return { story, hall, garden, cellar, toGarden, toCellar, toHall };
}

test('create, read, update and delete a story', async () => {
  const story = await create('/stories', { title: '  My story ' });
  assert.equal(story.title, 'My story');

  const patched = await request('PATCH', `/stories/${story.id}`, { summary: 'short' });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.title, 'My story');
  assert.equal(patched.data.summary, 'short');

  const deleted = await request('DELETE', `/stories/${story.id}`);
  assert.equal(deleted.status, 204);
  assert.equal(deleted.text, '');
  assert.equal((await request('GET', `/stories/${story.id}`)).status, 404);
  assert.equal((await request('DELETE', `/stories/${story.id}`)).status, 404);
});

test('bad input is a 400 with a message', async () => {
  const noTitle = await request('POST', '/stories', { title: '   ' });
  assert.equal(noTitle.status, 400);
  assert.equal(noTitle.data.error, 'title cannot be empty');

  assert.equal((await request('POST', '/stories')).status, 400);
  assert.equal((await request('GET', '/stories/abc')).status, 400);
  assert.equal((await request('GET', '/stories?page=0')).status, 400);
});

test('unknown paths are a 404 in JSON', async () => {
  const { status, data } = await request('GET', '/nope');
  assert.equal(status, 404);
  assert.ok(data.error);
});

test('perPage has an upper bound', async () => {
  const { data } = await request('GET', '/stories?perPage=100000');
  assert.equal(data.perPage, 50);
});

test('stories can be filtered by title', async () => {
  await create('/stories', { title: 'The purple submarine' });
  const { data } = await request('GET', '/stories?q=purple&published=false');
  assert.deepEqual(data.stories.map((s) => s.title), ['The purple submarine']);
});

test('rule 1: a choice cannot lead to another story', async () => {
  const a = await createStory('A');
  const b = await createStory('B');

  const body = { label: 'jump', toSceneId: b.hall.id };
  assert.equal((await request('POST', `/scenes/${a.hall.id}/choices`, body)).status, 400);
  assert.equal((await request('PATCH', `/choices/${a.toGarden.id}`, body)).status, 400);
  // same idea for the start scene
  const start = await request('PATCH', `/stories/${a.story.id}`, { startSceneId: b.hall.id });
  assert.equal(start.status, 400);
});

test('a story can be played from start to finish', async () => {
  const { story, hall, garden, toCellar, toHall, toGarden } = await createStory();
  const play = await create('/plays', { storyId: story.id });
  assert.equal(play.scene.id, hall.id);

  let last;
  for (const choice of [toCellar, toHall, toGarden]) {
    last = await request('POST', `/plays/${play.id}/choices`, { choiceId: choice.id });
    assert.equal(last.status, 200);
  }
  assert.equal(last.data.scene.id, garden.id);
  assert.equal(last.data.scene.isEnding, true);
});

test('rule 2: an illegal move is refused and the player does not move', async () => {
  const { story, hall, toHall } = await createStory();
  const other = await createStory('Other');
  const play = await create('/plays', { storyId: story.id });

  // another scene, another story, and a choice that doesn't exist
  for (const choiceId of [toHall.id, other.toGarden.id, 999999]) {
    const { status } = await request('POST', `/plays/${play.id}/choices`, { choiceId });
    assert.equal(status, 409);
  }

  const { data } = await request('GET', `/plays/${play.id}`);
  assert.equal(data.scene.id, hall.id);
});

test('rule 3: a broken story is refused, then published once fixed', async () => {
  const { story, hall } = await createStory();
  const attic = await create(`/stories/${story.id}/scenes`, { title: 'attic' });

  const refused = await request('POST', `/stories/${story.id}/publish`);
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.data.details, {
    missingStart: false,
    unreachable: [{ id: attic.id, title: 'attic' }],
    deadEnds: [{ id: attic.id, title: 'attic' }],
  });

  await create(`/scenes/${hall.id}/choices`, { label: 'climb', toSceneId: attic.id });
  await request('PATCH', `/scenes/${attic.id}`, { isEnding: true });

  const published = await request('POST', `/stories/${story.id}/publish`);
  assert.equal(published.status, 200);
  assert.equal(published.data.published, true);
});

test('published cannot be set by hand, and breaking the graph removes it', async () => {
  const { story, toCellar } = await createStory();
  const path = `/stories/${story.id}`;

  await request('PATCH', path, { published: true });
  assert.equal((await request('GET', path)).data.published, false);

  await request('POST', `${path}/publish`);
  assert.equal((await request('GET', path)).data.published, true);

  await request('DELETE', `/choices/${toCellar.id}`);
  assert.equal((await request('GET', path)).data.published, false);
});

test('a scene that is still a target cannot be deleted', async () => {
  const { garden, toGarden } = await createStory();

  const refused = await request('DELETE', `/scenes/${garden.id}`);
  assert.equal(refused.status, 409);
  assert.equal(refused.data.details.incoming[0].id, toGarden.id);

  await request('DELETE', `/choices/${toGarden.id}`);
  assert.equal((await request('DELETE', `/scenes/${garden.id}`)).status, 204);
});

test('deleting a story also deletes its scenes and games', async () => {
  const { story, hall } = await createStory();
  const play = await create('/plays', { storyId: story.id });

  assert.equal((await request('DELETE', `/stories/${story.id}`)).status, 204);
  assert.equal((await request('GET', `/scenes/${hall.id}`)).status, 404);
  assert.equal((await request('GET', `/plays/${play.id}`)).status, 404);
});

test('an exported story can be imported back', async () => {
  const { story } = await createStory('Copy me');
  const exported = await request('GET', `/stories/${story.id}/export`);
  const copy = await create('/stories/import', exported.data);

  assert.notEqual(copy.id, story.id);
  const again = await request('GET', `/stories/${copy.id}/export`);
  assert.deepEqual(again.data, exported.data);

  exported.data.scenes[0].choices[0].to = 99;
  assert.equal((await request('POST', '/stories/import', exported.data)).status, 400);
});

test('non-integer ids and query parameters are rejected with 400', async () => {
  for (const path of ['/stories/1.5', '/stories/0x10', '/stories/1e2', '/stories?page=1.5', '/stories?page=1&page=2']) {
    assert.equal((await request('GET', path)).status, 400, path);
  }
});

test('editing text keeps a story published while changing links or endings unpublishes it', async () => {
  const { story, hall, garden, cellar, toGarden } = await createStory();
  assert.equal((await request('POST', `/stories/${story.id}/publish`)).status, 200);

  await request('PATCH', `/choices/${toGarden.id}`, { label: 'step into the garden' });
  await request('PATCH', `/scenes/${hall.id}`, { body: 'A quiet hallway.' });
  assert.equal((await request('GET', `/stories/${story.id}`)).data.published, true);

  await request('PATCH', `/choices/${toGarden.id}`, { toSceneId: cellar.id });
  assert.equal((await request('GET', `/stories/${story.id}`)).data.published, false);

  await request('PATCH', `/choices/${toGarden.id}`, { toSceneId: garden.id });
  assert.equal((await request('POST', `/stories/${story.id}/publish`)).status, 200);

  await request('PATCH', `/scenes/${garden.id}`, { isEnding: false });
  assert.equal((await request('GET', `/stories/${story.id}`)).data.published, false);
});

test('a scene with only a self-loop can be deleted', async () => {
  const { story } = await createStory();
  const loop = await create(`/stories/${story.id}/scenes`, { title: 'loop' });
  await create(`/scenes/${loop.id}/choices`, { label: 'stay', toSceneId: loop.id });

  assert.equal((await request('DELETE', `/scenes/${loop.id}`)).status, 204);
  assert.equal((await request('GET', `/scenes/${loop.id}`)).status, 404);
});

test('playthrough creation checks start scene and supports deletion', async () => {
  const story = await create('/stories', { title: 'No start yet' });
  assert.equal((await request('POST', '/plays', { storyId: story.id })).status, 409);
  assert.equal((await request('POST', '/plays', { storyId: 999999 })).status, 404);

  const ready = await createStory('Playable');
  const play = await create('/plays', { storyId: ready.story.id });
  assert.equal((await request('POST', `/plays/${play.id}/choices`, { choiceId: 'bad' })).status, 400);

  assert.equal((await request('DELETE', `/plays/${play.id}`)).status, 204);
  assert.equal((await request('GET', `/plays/${play.id}`)).status, 404);
  assert.equal((await request('DELETE', `/plays/${play.id}`)).status, 404);
});

test('failed import rolls back without leaving a partial story', async () => {
  const before = (await request('GET', '/stories?perPage=50')).data.total;
  const bad = {
    title: 'Broken import',
    start: 0,
    scenes: [{ title: 'Start', body: 123, choices: [] }],
  };
  assert.equal((await request('POST', '/stories/import', bad)).status, 400);
  const afterCount = (await request('GET', '/stories?perPage=50')).data.total;
  assert.equal(afterCount, before);
});

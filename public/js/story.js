import { api } from './api.js';
import { el, idFromUrl, showError, showStatus, submit } from './ui.js';

const id = idFromUrl();

const content = document.querySelector('#content');
const heading = document.querySelector('h1');
const tag = document.querySelector('#state');
const storyForm = document.querySelector('#story');
const sceneList = document.querySelector('#scenes');
const sceneForm = document.querySelector('#new-scene');
const publishButton = document.querySelector('#publish');
const problems = document.querySelector('#problems');
const deleteButton = document.querySelector('#delete');

function sceneLink(scene) {
  return el('a', { href: `scene.html?id=${scene.id}` }, scene.title);
}

function sceneItem(scene, story) {
  const remove = el('button', { type: 'button', ariaLabel: `Delete ${scene.title}` }, 'Delete');
  remove.addEventListener('click', () => deleteScene(scene, remove));

  const item = el('li', {}, sceneLink(scene), ' ');
  if (scene.id === story.startSceneId) item.append(el('span', { className: 'tag' }, 'start'), ' ');
  if (scene.isEnding) item.append(el('span', { className: 'tag' }, 'ending'), ' ');
  item.append(remove);

  // show where each choice goes, it makes the graph readable from this page
  const titles = new Map(story.scenes.map((s) => [s.id, s.title]));
  const choices = scene.choices.map((c) => el('li', {}, `${c.label} → ${titles.get(c.toSceneId)}`));
  if (choices.length > 0) item.append(el('ul', { className: 'small' }, ...choices));
  return item;
}

function render(story) {
  document.title = `Edit: ${story.title}`;
  heading.textContent = story.title;
  tag.textContent = story.published ? 'published' : 'draft';
  publishButton.disabled = story.published;

  storyForm.elements.title.value = story.title;
  storyForm.elements.summary.value = story.summary;
  storyForm.elements.start.replaceChildren(
    el('option', { value: '' }, '(none)'),
    ...story.scenes.map((s) => el('option', { value: s.id }, s.title)),
  );
  storyForm.elements.start.value = story.startSceneId ?? '';

  sceneList.replaceChildren(...story.scenes.map((scene) => sceneItem(scene, story)));
  document.querySelector('#play').href = `play.html?story=${story.id}`;
  document.querySelector('#export').href = `/api/stories/${story.id}/export`;
  content.hidden = false;
}

async function load(message = '') {
  render(await api(`/stories/${id}`));
  problems.replaceChildren(); // they may be outdated now
  showStatus(message);
}

function deleteScene(scene, button) {
  if (!confirm(`Delete "${scene.title}" and its choices?`)) return;
  submit(button, async () => {
    try {
      await api(`/scenes/${scene.id}`, { method: 'DELETE' });
    } catch (err) {
      // say which choices are in the way
      const from = err.details?.incoming?.map((c) => `"${c.label}" in ${c.fromScene.title}`);
      if (from) err.message += `. Remove or redirect first: ${from.join(', ')}`;
      throw err;
    }
    await load('Scene deleted.');
  });
}

function showProblems({ missingStart, unreachable, deadEnds }) {
  problems.replaceChildren();
  if (missingStart) {
    problems.append(el('p', {}, 'No start scene. Pick one in the form above.'));
  }
  if (unreachable.length > 0) {
    problems.append(
      el('p', {}, 'No path from the start leads to:'),
      el('ul', {}, ...unreachable.map((s) => el('li', {}, sceneLink(s)))),
    );
  }
  if (deadEnds.length > 0) {
    problems.append(
      el('p', {}, 'Dead ends (no choices, and not marked as an ending):'),
      el('ul', {}, ...deadEnds.map((s) => el('li', {}, sceneLink(s)))),
    );
  }
}

storyForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(storyForm.querySelector('button'), async () => {
    const { title, summary, start } = storyForm.elements;
    const body = {
      title: title.value,
      summary: summary.value,
      startSceneId: start.value ? Number(start.value) : null,
    };
    await api(`/stories/${id}`, { method: 'PATCH', body });
    await load('Saved.');
  });
});

sceneForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(sceneForm.querySelector('button'), async () => {
    const body = { title: sceneForm.elements.title.value };
    await api(`/stories/${id}/scenes`, { method: 'POST', body });
    sceneForm.reset();
    await load('Scene added.');
  });
});

publishButton.addEventListener('click', async () => {
  publishButton.disabled = true;
  showStatus('Checking the story...');
  try {
    await api(`/stories/${id}/publish`, { method: 'POST' });
    await load('Published!');
  } catch (err) {
    publishButton.disabled = false;
    showError(err);
    if (err.details) showProblems(err.details);
  }
});

deleteButton.addEventListener('click', () => {
  if (!confirm('Delete the whole story? This cannot be undone.')) return;
  submit(deleteButton, async () => {
    await api(`/stories/${id}`, { method: 'DELETE' });
    location.href = 'index.html';
  });
});

showStatus('Loading the story...');
load().catch(showError);

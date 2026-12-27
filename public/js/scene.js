import { api } from './api.js';
import { el, idFromUrl, showError, showStatus, submit } from './ui.js';

const id = idFromUrl();

const content = document.querySelector('#content');
const heading = document.querySelector('h1');
const back = document.querySelector('#back');
const sceneForm = document.querySelector('#scene');
const choiceList = document.querySelector('#choices');
const choiceForm = document.querySelector('#new-choice');

let scenes = []; // every scene of the story, for the target menus

function targetOptions() {
  return scenes.map((s) => el('option', { value: s.id }, s.title));
}

function choiceItem(choice) {
  const label = el('input', { value: choice.label, required: true, ariaLabel: 'Text of the choice' });
  const target = el('select', { ariaLabel: 'Leads to' }, ...targetOptions());
  target.value = choice.toSceneId;
  const save = el('button', {}, 'Save');
  const remove = el('button', { type: 'button' }, 'Delete');

  const form = el('form', { className: 'row' }, label, ' → ', target, save, remove);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit(save, async () => {
      const body = { label: label.value, toSceneId: Number(target.value) };
      await api(`/choices/${choice.id}`, { method: 'PATCH', body });
      await loadScene('Choice saved.');
    });
  });
  remove.addEventListener('click', () => {
    submit(remove, async () => {
      await api(`/choices/${choice.id}`, { method: 'DELETE' });
      await loadScene('Choice deleted.');
    });
  });
  return el('li', {}, form);
}

function renderChoices(choices) {
  choiceList.replaceChildren(...choices.map(choiceItem));
  if (choices.length === 0) choiceList.append(el('li', {}, 'No choices yet.'));
}

async function loadScene(message = '') {
  const scene = await api(`/scenes/${id}`);
  renderChoices(scene.choices);
  showStatus(message);
  return scene;
}

async function start() {
  showStatus('Loading the scene...');
  try {
    const scene = await api(`/scenes/${id}`);
    scenes = await api(`/stories/${scene.story.id}/scenes`);

    document.title = `Edit: ${scene.title}`;
    heading.textContent = scene.title;
    back.href = `story.html?id=${scene.story.id}`;
    back.textContent = `← ${scene.story.title}`;

    sceneForm.elements.title.value = scene.title;
    sceneForm.elements.body.value = scene.body;
    sceneForm.elements.isEnding.checked = scene.isEnding;
    choiceForm.elements.target.replaceChildren(...targetOptions());
    renderChoices(scene.choices);

    content.hidden = false;
    showStatus('');
  } catch (err) {
    showError(err);
  }
}

sceneForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(sceneForm.querySelector('button'), async () => {
    const { title, body, isEnding } = sceneForm.elements;
    const scene = await api(`/scenes/${id}`, {
      method: 'PATCH',
      body: { title: title.value, body: body.value, isEnding: isEnding.checked },
    });
    document.title = `Edit: ${scene.title}`;
    heading.textContent = scene.title;
    showStatus('Saved.');
  });
});

choiceForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(choiceForm.querySelector('button'), async () => {
    const body = {
      label: choiceForm.elements.label.value,
      toSceneId: Number(choiceForm.elements.target.value),
    };
    await api(`/scenes/${id}/choices`, { method: 'POST', body });
    choiceForm.reset();
    await loadScene('Choice added.');
  });
});

start();

import { api } from './api.js';
import { el, showError, showStatus, submit } from './ui.js';

const list = document.querySelector('#stories');
const filters = document.querySelector('#filters');
const createForm = document.querySelector('#create');
const importInput = document.querySelector('#import');
const prev = document.querySelector('#prev');
const next = document.querySelector('#next');
const pageLabel = document.querySelector('#page');

let page = 1;

function storyItem(story) {
  const count = story._count.scenes;
  return el('li', {},
    el('h3', {}, story.title, ' ',
      el('span', { className: 'tag' }, story.published ? 'published' : 'draft')),
    el('p', {}, story.summary),
    el('p', { className: 'small' }, `${count} ${count === 1 ? 'scene' : 'scenes'}`),
    el('a', { href: `play.html?story=${story.id}`, ariaLabel: `Play ${story.title}` }, 'Play'), ' ',
    el('a', { href: `story.html?id=${story.id}`, ariaLabel: `Edit ${story.title}` }, 'Edit'));
}

async function load() {
  showStatus('Loading stories...');
  const query = new URLSearchParams({ page });
  if (filters.q.value) query.set('q', filters.q.value);
  if (filters.published.value) query.set('published', filters.published.value);

  try {
    const { stories, total, perPage } = await api(`/stories?${query}`);
    const pages = Math.max(1, Math.ceil(total / perPage));

    list.replaceChildren(...stories.map(storyItem));
    pageLabel.textContent = `Page ${page} of ${pages}`;
    prev.disabled = page <= 1;
    next.disabled = page >= pages;
    showStatus(total === 0 ? 'No story found.' : '');
  } catch (err) {
    showError(err);
  }
}

filters.addEventListener('submit', (event) => {
  event.preventDefault();
  page = 1;
  load();
});

prev.addEventListener('click', () => { page--; load(); });
next.addEventListener('click', () => { page++; load(); });

createForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(createForm.querySelector('button'), async () => {
    const body = { title: createForm.elements.title.value, summary: createForm.elements.summary.value };
    await api('/stories', { method: 'POST', body });
    createForm.reset();
    page = 1;
    await load();
  });
});

importInput.addEventListener('change', () => {
  submit(importInput, async () => {
    const text = await importInput.files[0].text();
    importInput.value = ''; // so the same file can be picked again

    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error('This file is not valid JSON.');
    }
    await api('/stories/import', { method: 'POST', body });
    page = 1;
    await load();
  });
});

load();

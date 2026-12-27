import { api } from './api.js';
import { el, idFromUrl, showError, showStatus } from './ui.js';

const storyTitle = document.querySelector('h1');
const sceneTitle = document.querySelector('h2');
const text = document.querySelector('#text');
const buttons = document.querySelector('#choices');
const end = document.querySelector('#end');

let playId = idFromUrl();

function render({ story, scene, choices }) {
  document.title = story.title;
  storyTitle.textContent = story.title;
  sceneTitle.textContent = scene.title;
  text.textContent = scene.body;

  buttons.replaceChildren(...choices.map((choice) => {
    const button = el('button', { type: 'button' }, choice.label);
    button.addEventListener('click', () => choose(choice.id));
    return el('li', {}, button);
  }));

  end.hidden = !scene.isEnding;
  document.querySelector('#again').href = `play.html?story=${story.id}`;

  // only possible in a draft
  const stuck = choices.length === 0 && !scene.isEnding;
  showStatus(stuck ? 'Dead end: this scene has no choices yet.' : '');
}

function setDisabled(disabled) {
  for (const button of buttons.querySelectorAll('button')) button.disabled = disabled;
}

async function choose(choiceId) {
  setDisabled(true);
  showStatus('...');
  try {
    // we send the choice only, the server knows which scene we are on
    const play = await api(`/plays/${playId}/choices`, { method: 'POST', body: { choiceId } });
    render(play);
    sceneTitle.focus(); // the button that had the focus is gone
  } catch (err) {
    setDisabled(false);
    // 409: this page is out of date, for example the game moved on in another tab
    if (err.status === 409) render(await api(`/plays/${playId}`));
    showError(err);
  }
}

// keys 1 to 9 pick a choice
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (!/^[1-9]$/.test(event.key)) return;
  const button = buttons.querySelectorAll('button')[Number(event.key) - 1];
  if (button && !button.disabled) button.click();
});

async function start() {
  const storyId = idFromUrl('story');
  if (!playId && !storyId) {
    showStatus('Pick a story from the list to start playing.');
    return;
  }

  showStatus('Loading...');
  try {
    let play;
    if (playId) {
      play = await api(`/plays/${playId}`);
    } else {
      play = await api('/plays', { method: 'POST', body: { storyId: Number(storyId) } });
      playId = play.id;
      // so refreshing the page continues this game instead of starting a new one
      history.replaceState(null, '', `play.html?id=${playId}`);
    }
    render(play);
  } catch (err) {
    showError(err);
  }
}

start();

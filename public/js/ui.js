const status = document.querySelector('#status');

export function showStatus(text) {
  status.textContent = text;
  status.className = '';
}

export function showError(err) {
  status.textContent = err.message;
  status.className = 'error';
}

// Runs a request with its button disabled, so clicking twice doesn't send it twice.
export async function submit(button, action) {
  button.disabled = true;
  showStatus('Working...');
  try {
    await action();
  } catch (err) {
    showError(err);
  } finally {
    button.disabled = false;
  }
}

// el('a', { href: '...' }, 'text') is shorter than createElement + textContent + append.
// Strings are added as text, never as HTML, so a title like "<img ...>" is harmless.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

export function idFromUrl(name = 'id') {
  return new URLSearchParams(location.search).get(name);
}

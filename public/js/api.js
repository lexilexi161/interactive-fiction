// Every request to the server goes through here, so res.ok is checked in one place.
export async function api(path, { method = 'GET', body } = {}) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch('/api' + path, options);
  } catch {
    // fetch only rejects when there is no answer at all
    throw new Error("Can't reach the server. Is it running?");
  }

  if (res.status === 204) return null; // no body to parse

  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

import { HttpError } from './errors.js';

// biggest value an Int column can hold in Prisma
const MAX_INT = 2147483647;

// for ids inside a JSON body, which should already be numbers
export function checkId(value, name) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_INT) {
    throw new HttpError(400, `${name} must be a positive integer`);
  }
  return value;
}

// for req.params and req.query, which arrive as strings
export function toInt(text, name = 'id') {
  if (typeof text === 'number') return checkId(text, name);
  if (typeof text !== 'string' || !/^\d+$/.test(text)) {
    throw new HttpError(400, `${name} must be a positive integer`);
  }
  return checkId(Number(text), name);
}

export function checkText(value, name, { max = 200, required = true } = {}) {
  if (typeof value !== 'string') {
    throw new HttpError(400, `${name} must be a string`);
  }
  const text = value.trim();
  if (required && text === '') {
    throw new HttpError(400, `${name} cannot be empty`);
  }
  if (text.length > max) {
    throw new HttpError(400, `${name} is too long (${max} characters max)`);
  }
  return text;
}

export function checkBoolean(value, name) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${name} must be true or false`);
  }
  return value;
}

// Only the fields that were sent end up in the result, so the two functions
// below work for POST and for PATCH.
export function readStory(body) {
  const data = {};
  if (body.title !== undefined) data.title = checkText(body.title, 'title');
  if (body.summary !== undefined) {
    data.summary = checkText(body.summary, 'summary', { max: 1000, required: false });
  }
  return data;
}

export function readScene(body) {
  const data = {};
  if (body.title !== undefined) data.title = checkText(body.title, 'title');
  if (body.body !== undefined) {
    data.body = checkText(body.body, 'body', { max: 10000, required: false });
  }
  if (body.isEnding !== undefined) data.isEnding = checkBoolean(body.isEnding, 'isEnding');
  return data;
}

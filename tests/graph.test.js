import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findProblems, findReachable } from '../src/graph.js';

// scene(1, [2, 3]) is scene 1 with choices leading to 2 and 3
function scene(id, targets = [], isEnding = false) {
  return { id, title: `scene ${id}`, isEnding, choices: targets.map((toSceneId) => ({ toSceneId })) };
}

test('findReachable follows the choices', () => {
  const scenes = [scene(1, [2]), scene(2, [3]), scene(3), scene(4, [1])];
  assert.deepEqual(findReachable(scenes, 1), new Set([1, 2, 3]));
});

test('findReachable stops when the story loops', () => {
  const scenes = [scene(1, [2]), scene(2, [1, 2])];
  assert.deepEqual(findReachable(scenes, 1), new Set([1, 2]));
});

test('a valid story has no problems', () => {
  const scenes = [scene(1, [2, 3]), scene(2, [1, 3]), scene(3, [], true)];
  assert.equal(findProblems({ startSceneId: 1, scenes }), null);
});

test('unreachable scenes and dead ends are listed', () => {
  const scenes = [scene(1, [2]), scene(2), scene(3, [1])];
  assert.deepEqual(findProblems({ startSceneId: 1, scenes }), {
    missingStart: false,
    unreachable: [{ id: 3, title: 'scene 3' }],
    deadEnds: [{ id: 2, title: 'scene 2' }],
  });
});

test('a story without a start scene is refused', () => {
  const problems = findProblems({ startSceneId: null, scenes: [] });
  assert.equal(problems.missingStart, true);
});

test('findReachable ignores choices targeting missing scenes', () => {
  const scenes = [scene(1, [2, 999]), scene(2, [], true)];
  assert.deepEqual(findReachable(scenes, 1), new Set([1, 2]));
});

test('findReachable returns empty set when start scene is missing', () => {
  const scenes = [scene(1, [], true)];
  assert.deepEqual(findReachable(scenes, 99), new Set());
});

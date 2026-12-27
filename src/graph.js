// No database in this file, only plain objects, so it can be unit tested.
// A scene looks like { id, title, isEnding, choices: [{ toSceneId }] }

export function findReachable(scenes, startSceneId) {
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));
  const visited = new Set();
  const toVisit = [startSceneId];

  while (toVisit.length > 0) {
    const id = toVisit.pop();
    if (visited.has(id)) continue; // stories can loop
    const scene = byId.get(id);
    if (!scene) continue;
    visited.add(id);

    for (const choice of scene.choices) {
      toVisit.push(choice.toSceneId);
    }
  }

  return visited;
}

// Rule 3. Returns null when the story is fine, otherwise what is wrong with it.
export function findProblems(story) {
  const short = (scene) => ({ id: scene.id, title: scene.title });

  const missingStart = story.startSceneId === null;

  const deadEnds = story.scenes
    .filter((scene) => scene.choices.length === 0 && !scene.isEnding)
    .map(short);

  // without a start there is nowhere to walk from
  let unreachable = [];
  if (!missingStart) {
    const reachable = findReachable(story.scenes, story.startSceneId);
    unreachable = story.scenes.filter((scene) => !reachable.has(scene.id)).map(short);
  }

  if (!missingStart && deadEnds.length === 0 && unreachable.length === 0) return null;
  return { missingStart, unreachable, deadEnds };
}

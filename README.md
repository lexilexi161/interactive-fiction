# Interactive Fiction

Write and play choose-your-own-adventure stories. Web Programming 2 project.

Node + Express, SQLite through Prisma 7, vanilla JavaScript in the browser.

## Install and run

Requires **Node.js 20.19** or newer.

```bash
npm install
npm run setup
npm start
```

Once the server is running, open `http://localhost:3000` in your browser.

- `npm run setup` generates the Prisma client, applies the database migration, and seeds two sample stories (one complete story and one draft for testing publish validation). Re-running it does not duplicate existing data.
- `npm test` runs the unit and API test suite against a separate SQLite database (`test.db`), leaving `dev.db` untouched. Run `npm run setup` at least once before running tests.
- Prisma is pinned to version **7** in `package.json` to match the project requirements (running an unpinned `npm install prisma` would install version 8).

## Who did what

### Stanislaw Wojciechowski

- Database: the `Story` and `Scene` models
- API: story and scene CRUD, and publishing
- Front end: story list, story editor, scene editor
- Rule 3: graph validation (`src/graph.js`, publish route)

### Beno George

- Database: the `Choice` and `Playthrough` models
- API: choices, and starting, advancing, and deleting a play
- Front end: choice editor, player screen
- Rule 2: move legality (`POST /api/plays/:id/choices`)

### Both

- Rule 1: a choice stays inside its story
- Tests and this README

## Where things are

```
prisma/schema.prisma    the 4 models
src/app.js              middleware and routers, in order
src/routes/             one file per resource
src/graph.js            reachability and dead ends (rule 3)
src/validate.js         checks on everything the client sends
src/errors.js           404 layer and error handler
public/                 one html file and one js file per screen
tests/                  graph.test.js (unit) and api.test.js (over HTTP)
```

## The three rules

1. **A choice stays inside its story**: `checkTarget` in `src/routes/choices.js`. 400.
2. **A move must be legal**: `POST /plays/:id/choices` in `src/routes/plays.js`. 409.
3. **A broken story can't be published**: `src/graph.js`, used by `POST /stories/:id/publish`. 409 with the list of scenes.

## Decisions

**Start scene: `startSceneId` on Story.** A column can only hold one value, so "one start per story" is guaranteed by the database. With an `isStart` flag on Scene we would have to enforce it ourselves. The cost is a second relation between Story and Scene, and a field that has to be optional because a story is created before its scenes. The database also doesn't check that the start scene is in the same story, so `PATCH /stories/:id` does.

**Named relations.** Choice points to Scene twice (where it leaves from, where it goes). Without names Prisma can't tell which list on Scene goes with which field, and refuses the schema. Same thing between Story and Scene, because of `startSceneId`.

**onDelete.**

| Relation | onDelete | Why |
|---|---|---|
| Scene.story | Cascade | a scene doesn't exist outside its story |
| Choice.fromScene | Cascade | a choice belongs to the scene it leaves |
| Choice.toScene | Restrict | see below |
| Story.startScene | SetNull | the story survives, it just needs a new start before it can be published |
| Playthrough.story, Playthrough.currentScene | Cascade | the game has nowhere to continue |

**Deleting a scene that other choices lead to** is refused with a 409 that lists those choices. With Cascade they would disappear from other scenes without the author noticing. Because of Restrict, deleting a whole story has to delete its choices first, in one transaction.

**An illegal move is 409, not 400.** The request itself is fine: `choiceId` is a number and the choice may well exist. It conflicts with the current state of the game, and the same request could be legal one scene later. A missing `choiceId`, or one that isn't a number, is a 400.

**Editing a published story.** Adding or removing scenes and choices, changing a target, an ending or the start scene puts the story back to draft. Otherwise you could publish a valid story and then break it. Changing only text doesn't. `published` can't be set with PATCH either.

**Drafts can be played**, so the author can test them. They only need a start scene.

**Finding unreachable scenes.** We walk the graph from the start with a list of scenes to visit and a set of scenes already visited (stories can loop). Whatever is not in the set at the end is unreachable. Each scene and each choice is looked at once, so the cost is scenes + choices. 200 scenes is nothing, and everything is loaded with one Prisma call instead of one per scene.

**perPage** is capped at 50, whatever the client asks for.

## Level

18, plus these bonuses: export and import as JSON, and keyboard and screen reader support (labels, focus moves to the new scene, status messages are announced, keys 1 to 9 pick a choice).

## Limits

- Made for one author at a time, like the subject says. If two people edit the same story, the last save wins.
- If the author deletes the scene a player is on, that game is deleted too and the player has to start again.
- An imported story is always a draft, even if the original was published.

## Video

The demo video is attached on Moodle.
A 3 to 5 minute screen recording showing: creating a story, a refused publish, the fixed publish, a full playthrough, and an illegal move refused with 409.

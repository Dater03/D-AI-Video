import test from "node:test";
import assert from "node:assert/strict";
import {
  makeProject,
  templates,
  sceneAt,
  durationOf,
} from "../shared/project.js";
import { projectSchema } from "../server/schema.mjs";

test("every template has a valid, independently authored landscape and portrait project", () => {
  for (const template of templates)
    for (const ratio of ["16:9", "9:16"]) {
      const p = makeProject(template.id, ratio);
      assert.equal(
        projectSchema.safeParse(p).success,
        true,
        template.id + " " + ratio,
      );
      assert.equal(p.height > p.width, ratio === "9:16");
      assert.ok(durationOf(p) > 0);
      assert.ok(
        p.scenes.every((s) =>
          s.layers.every((l) => l.x < p.width && l.y < p.height),
        ),
      );
    }
});
test("scene selection uses the next scene at a cut and retains the final scene at EOF", () => {
  const p = makeProject();
  assert.equal(sceneAt(p, 4.999).index, 0);
  assert.equal(sceneAt(p, 5).index, 1);
  assert.equal(sceneAt(p, durationOf(p)).index, p.scenes.length - 1);
});
test("untrusted JSON cannot inject executable layers, paths or excessive render work", () => {
  const p = makeProject("blank");
  for (const mutation of [
    (p) => (p.scenes[0].duration = 999),
    (p) => (p.scenes[0].layers[0].type = "script"),
    (p) => (p.scenes[0].layers[0].src = "file:///C:/secret.png"),
    (p) => (p.width = 99999),
    (p) => p.scenes[0].layers.push({ ...p.scenes[0].layers[0] }),
  ]) {
    const next = structuredClone(p);
    mutation(next);
    assert.equal(projectSchema.safeParse(next).success, false);
  }
});

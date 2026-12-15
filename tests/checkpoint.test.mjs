import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/finance.ts";
import { readCheckpoint,writeCheckpoint } from "../src/lib/checkpoint.ts";

test("interrupção durante a gravação conserva dados confirmados e isola perfis", async () => {
  const db = new Map();
  let interrupt = false;
  const store = { getItem:async k => db.get(k) ?? null, removeItem:async k=> db.delete(k),
    setItem:async (k,v) => {
      if (interrupt && k === "A") { db.set(k,"{"); throw new Error("falha"); }
      db.set(k,v);
    } };
  const d = emptyData();
  d.settings.name = "Teste";
  await writeCheckpoint(store,"A",d);
  interrupt = true;
  await assert.rejects(writeCheckpoint(store,"A",emptyData()));
  assert.deepEqual(await readCheckpoint(store,"A"),d);
  assert.deepEqual(await readCheckpoint(store,"B"),emptyData());
  interrupt = false;
  await writeCheckpoint(store,"A",emptyData());
  assert.equal(db.has("A/checkpoint"),false);
});

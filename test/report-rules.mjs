import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  doc,
  collection,
  serverTimestamp,
  writeBatch,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  orderBy,
  where,
  limit,
  Timestamp,
  increment,
  setDoc,
} from "firebase/firestore";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setLogLevel } from "firebase/app";
setLogLevel("silent");
const env = await initializeTestEnvironment({
  projectId: "demo-trackside",
  firestore: {
    host: "127.0.0.1",
    port: 8189,
    rules: readFileSync("firestore.rules", "utf8"),
  },
});
const db = (uid) =>
  env
    .authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } })
    .firestore();
const path = "cities/nyc/reports";
const alice = db("alice"),
  bob = db("bob"),
  carl = db("carl"),
  dana = db("dana"),
  guest = env.unauthenticatedContext().firestore();
const valid = {
  mode: "subway",
  stop: "A16N",
  trip: "1234567890123456",
  source: "Estimated",
  route: "A",
  kind: "threat",
  section: "back",
  author: "alice",
  created: serverTimestamp(),
  confirmed: serverTimestamp(),
  issued: Timestamp.now(),
  votes: {},
  yes: 0,
  gone: 0,
};
const id = doc(collection(alice, path)).id;
const entry = (user, key = id) => doc(user, path, key);
function post(fields, key = id) {
  const batch = writeBatch(alice);
  batch.set(doc(alice, "lastPost", "alice"), {
    at: serverTimestamp(),
    id: key,
  });
  batch.set(entry(alice, key), { ...valid, ...fields });
  return batch.commit();
}
const vote = (name, choice) => ({
  ["votes." + name]: choice,
  [choice]: increment(1),
  ...(choice === "yes" ? { confirmed: serverTimestamp() } : {}),
});
try {
  await env.clearFirestore();
  await assertFails(setDoc(entry(guest), valid));
  await assertFails(setDoc(entry(alice), valid));
  for (const invalid of [
    { mode: "ttc" },
    { section: "stairs" },
    { kind: "spam" },
    { votes: { bob: "yes" } },
    { author: "bob" },
    { note: "private" },
    { issued: Timestamp.fromMillis(0) },
  ])
    await assertFails(post(invalid));
  await assertSucceeds(post({}));
  await assertFails(post({}, doc(collection(alice, path)).id));
  await assertFails(deleteDoc(entry(bob)));
  await assertFails(updateDoc(entry(alice), vote("alice", "yes")));
  await assertFails(updateDoc(entry(bob), vote("carl", "yes")));
  await assertFails(
    updateDoc(entry(bob), { ...vote("bob", "yes"), stop: "X" }),
  );
  await assertFails(updateDoc(entry(bob), { ...vote("bob", "yes"), yes: 100 }));
  await assertSucceeds(updateDoc(entry(bob), vote("bob", "yes")));
  await assertFails(updateDoc(entry(bob), vote("bob", "gone")));
  await assertSucceeds(updateDoc(entry(carl), vote("carl", "gone")));
  await assertSucceeds(updateDoc(entry(dana), vote("dana", "gone")));
  await assertFails(updateDoc(entry(db("dan")), vote("dan", "yes")));
  await assertFails(getDocs(collection(guest, path)));
  const read = query(
    collection(guest, path),
    where("confirmed", ">=", Timestamp.fromMillis(Date.now() - 32 * 60000)),
    orderBy("confirmed", "desc"),
    limit(150),
  );
  const result = await assertSucceeds(getDocs(read));
  assert.equal(result.docs.find((d) => d.id === id).data().gone, 2);
  await assertSucceeds(deleteDoc(entry(alice)));
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(entry(ctx.firestore()), {
      ...valid,
      confirmed: Timestamp.fromMillis(0),
    }),
  );
  await assertFails(getDoc(entry(guest)));
  await assertFails(updateDoc(entry(bob), vote("bob", "yes")));
  console.log(
    "Passed anonymous access, scope, rate limit, trusted time, votes, expiry, removal and restricted reads.",
  );
} finally {
  await env.cleanup();
}

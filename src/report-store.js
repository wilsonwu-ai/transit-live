import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  signInAnonymously,
  browserLocalPersistence,
  connectAuthEmulator,
} from "firebase/auth";
import {
  collection,
  getFirestore,
  doc,
  deleteDoc,
  updateDoc,
  writeBatch,
  query,
  orderBy,
  where,
  limit,
  onSnapshot,
  Timestamp,
  serverTimestamp,
  increment,
  FieldPath,
  connectFirestoreEmulator,
} from "firebase/firestore";
import config from "./firebase-public.json";

const emulate = import.meta.env.DEV && import.meta.env.VITE_EMULATORS === "1";
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
export function connect(city, onChange) {
  if (!emulate && !apiKey) throw Error("Rider reports are not configured");
  const app = initializeApp(
    emulate
      ? { projectId: "demo-trackside", apiKey: "emulator" }
      : { ...config, apiKey },
    "trackside",
  );
  const db = getFirestore(app);
  const auth = initializeAuth(app, { persistence: browserLocalPersistence });
  if (emulate) {
    connectAuthEmulator(auth, "http://127.0.0.1:9198", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8189);
  }
  const reports = collection(db, "cities", city, "reports");
  let unsubscribe,
    latest = [],
    synced = false;
  function publish() {
    onChange(latest, auth.currentUser?.uid, synced);
  }
  auth.onAuthStateChanged(publish);
  function listen() {
    unsubscribe?.();
    if (document.hidden) return;
    const start = Timestamp.fromMillis(Date.now() - 32 * 60000);
    const recent = query(
      reports,
      where("confirmed", ">=", start),
      orderBy("confirmed", "desc"),
      limit(150),
    );
    unsubscribe = onSnapshot(
      recent,
      { includeMetadataChanges: true },
      (snapshot) => {
        // Never show an unacknowledged write as a confirmed observation.
        if (snapshot.metadata.hasPendingWrites) return;
        synced = !snapshot.metadata.fromCache;
        latest = snapshot.docs.map((s) => {
          const d = s.data();
          return {
            ...d,
            id: s.id,
            created: d.created.toMillis(),
            confirmed: d.confirmed.toMillis(),
          };
        });
        publish();
      },
      () => {
        synced = false;
        publish();
      },
    );
  }
  // Keep the query inside the time window allowed by the database.
  setInterval(listen, 10 * 60000);
  document.addEventListener("visibilitychange", listen);
  window.addEventListener("online", listen);
  window.addEventListener("offline", () => {
    synced = false;
    publish();
  });
  listen();

  async function rider() {
    if (!navigator.onLine) throw Error("Offline");
    await auth.authStateReady();
    return auth.currentUser || (await signInAnonymously(auth)).user;
  }
  return {
    async post(data) {
      const issued = Timestamp.now();
      const { uid } = await rider();
      const entry = doc(reports),
        batch = writeBatch(db);
      batch.set(doc(db, "lastPost", uid), {
        at: serverTimestamp(),
        id: entry.id,
      });
      batch.set(entry, {
        ...data,
        issued,
        author: uid,
        created: serverTimestamp(),
        confirmed: serverTimestamp(),
        votes: {},
        yes: 0,
        gone: 0,
      });
      await batch.commit();
      return entry.id;
    },
    async vote(id, choice) {
      const { uid } = await rider();
      const fields = [
        new FieldPath("votes", uid),
        choice,
        choice,
        increment(1),
      ];
      if (choice === "yes") fields.push("confirmed", serverTimestamp());
      await updateDoc(doc(reports, id), ...fields);
    },
    async remove(id) {
      await rider();
      await deleteDoc(doc(reports, id));
    },
  };
}

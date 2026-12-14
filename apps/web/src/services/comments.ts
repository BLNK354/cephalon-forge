import { COMMENT_MAX } from "@cephalon-forge/shared";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  Timestamp,
  writeBatch,
  type DocumentSnapshot,
} from "firebase/firestore";
import { getFirebase } from "@/lib/firebase/client";
import { CommunityError, denied, getDisplayName, WAIT } from "./community";

/* Comments under a shared build: `published/{build}/comments`. */

export interface Comment {
  id: string;
  authorId: string;
  /** Null when the player has no public name any more. */
  authorName: string | null;
  text: string;
  /** The thread's first comment. Null on that comment itself. */
  replyTo: string | null;
  /** When the thread started. Kept exact, because answers must repeat it. */
  threadAt: Timestamp;
  createdAt: number;
}

export interface CommentPage {
  comments: Comment[];
  /** Where the next page starts, or null on the last one. */
  next: DocumentSnapshot | null;
}

const PAGE_SIZE = 20;

const commentsOf = (buildId: string) =>
  collection(getFirebase().db, "published", buildId, "comments");

function toComment(snap: DocumentSnapshot, authorName: string | null): Comment {
  const d = snap.data()!;
  return {
    id: snap.id,
    authorId: d.authorId as string,
    authorName,
    text: d.text as string,
    replyTo: (d.replyTo as string | undefined) ?? null,
    threadAt: d.threadAt as Timestamp,
    createdAt: (d.createdAt as Timestamp).toMillis(),
  };
}

/** Newest thread first; within a thread, oldest first. A page can end inside a thread. */
export async function listComments(
  buildId: string,
  after: DocumentSnapshot | null,
): Promise<CommentPage> {
  const snap = await getDocs(
    query(
      commentsOf(buildId),
      orderBy("threadAt", "desc"),
      orderBy("createdAt"),
      ...(after ? [startAfter(after)] : []),
      // One extra tells whether there's another page.
      limit(PAGE_SIZE + 1),
    ),
  );
  const docs = snap.docs.slice(0, PAGE_SIZE);
  const uids = [...new Set(docs.map((d) => d.data().authorId as string))];
  const names = new Map(
    await Promise.all(uids.map(async (uid) => [uid, await getDisplayName(uid)] as const)),
  );
  return {
    comments: docs.map((d) => toComment(d, names.get(d.data().authorId as string) ?? null)),
    next: snap.docs.length > PAGE_SIZE ? docs.at(-1)! : null,
  };
}

/** Writes a comment, or an answer to the first comment of a thread. */
export async function addComment(
  author: { uid: string; name: string },
  buildId: string,
  input: string,
  thread: Comment | null,
): Promise<Comment> {
  const text = input.trim();
  if (!text) throw new CommunityError("Write something first.");
  if (text.length > COMMENT_MAX) {
    throw new CommunityError(`Use at most ${COMMENT_MAX} characters.`);
  }
  const { db } = getFirebase();
  const ref = doc(commentsOf(buildId));
  const batch = writeBatch(db);
  batch.set(ref, {
    authorId: author.uid,
    text,
    ...(thread && { replyTo: thread.id }),
    threadAt: thread?.threadAt ?? serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "activity", author.uid), { commentedAt: serverTimestamp() }, { merge: true });
  try {
    await batch.commit();
  } catch (err) {
    if (!denied(err)) throw err;
    throw new CommunityError(`The comment couldn't be posted. ${WAIT}`);
  }
  // Read back for the server's time.
  return toComment(await getDoc(ref), author.name);
}

export async function deleteComment(buildId: string, id: string): Promise<void> {
  await deleteDoc(doc(commentsOf(buildId), id));
}

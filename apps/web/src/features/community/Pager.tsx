import type { Route } from "next";
import Link from "next/link";
import { plainButton } from "./styles";

/** Firestore pages only go forward; the browser's Back button goes the other way. */
export function Pager(props: { first: string | null; next: string | null }) {
  if (!props.first && !props.next) return null;
  return (
    <nav aria-label="Pages" className="mt-6 flex justify-between gap-3">
      {props.first ? (
        <Link href={props.first as Route} prefetch={false} className={plainButton}>
          Back to first page
        </Link>
      ) : (
        <span />
      )}
      {props.next && (
        <Link href={props.next as Route} prefetch={false} className={plainButton}>
          More builds
        </Link>
      )}
    </nav>
  );
}

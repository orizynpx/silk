"use client";

import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * Remounts its children every time the page is hidden (bug: stale-form-state).
 *
 * With `cacheComponents`, Next.js keeps visited routes alive inside React
 * `<Activity mode="hidden">` instead of unmounting them, so form state and
 * DOM input values survive navigation. Activity runs layout-effect cleanups
 * when it hides a subtree, so bumping the key there gives the children a fresh
 * mount the next time the page is shown, whether the user arrives via a link,
 * `router.push`/`replace`, or browser back/forward.
 */
export function ResetOnHide({ children }: { children: ReactNode }) {
  const [mountKey, setMountKey] = useState(0);

  useLayoutEffect(() => {
    return () => setMountKey((k) => k + 1);
  }, []);

  return <Fragment key={mountKey}>{children}</Fragment>;
}

"use client";

import { useState } from "react";
import { useMe } from "@/lib/use-me";

/** Delete and badge controls, shown only to the report's owner. */
export function OwnerActions({ id, ownerId }: { id: string; ownerId: number }) {
  const me = useMe();
  const [state, setState] = useState<"idle" | "deleting" | "deleted" | "error">("idle");
  if (me?.user?.id !== ownerId) return null;
  if (state === "deleted") return <span className="small">Deleted.</span>;
  const del = async () => {
    if (!window.confirm("Delete this shared report? The link and badge will stop working.")) return;
    setState("deleting");
    const res = await fetch(`/api/reports/${id}`, { method: "DELETE" });
    setState(res.ok ? "deleted" : "error");
    if (res.ok) window.location.href = "/history";
  };
  return (
    <button type="button" className="btn small danger" onClick={del} disabled={state === "deleting"}>
      {state === "error" ? "Delete failed, retry" : "Delete share"}
    </button>
  );
}

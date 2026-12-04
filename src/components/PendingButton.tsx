"use client";
import { useFormStatus } from "react-dom";

export default function PendingButton({ name, value, label, pendingLabel, variant }: { name?: string; value?: string; label: string; pendingLabel: string; variant?: "grad" | "ghost" }) {
  const { pending } = useFormStatus();
  return <button className={`btn${variant ? ` ${variant}` : ""}`} type="submit" name={name} value={value} disabled={pending}>{pending ? pendingLabel : label}</button>;
}

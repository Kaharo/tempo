"use client";
import { useFormStatus } from "react-dom";

export default function PendingButton({ name, value, label, pendingLabel }: { name?: string; value?: string; label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return <button className="btn" type="submit" name={name} value={value} disabled={pending}>{pending ? pendingLabel : label}</button>;
}

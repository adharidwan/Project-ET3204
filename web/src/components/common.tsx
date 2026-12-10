import { Link } from "react-router";
import { STATUS } from "../lib/format";
import type { JobStatus } from "../lib/types";

export function Brand({ to = "/", compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link className="brand" to={to} aria-label="TranscribeFlow, beranda">
      <img src="/logo.svg" alt="" width={28} height={28} />
      <span className={compact ? "hide-xs" : undefined}>TranscribeFlow</span>
    </Link>
  );
}

/** kubus kecil kredit, dipakai di chip saldo */
export function CreditCube() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <g stroke="#1b2233" strokeWidth={1.6} strokeLinejoin="round">
        <path d="M3 9.5 14 15.8v10.4L3 19.9z" fill="#e9ebf1" />
        <path d="M14 15.8 25 9.5v10.4l-11 6.3z" fill="#fff" />
        <path d="M14 3.2 25 9.5 14 15.8 3 9.5z" fill="#ffde59" />
      </g>
    </svg>
  );
}

export function StatusBadge({ status }: { status: JobStatus }) {
  const { label, tone } = STATUS[status];
  return <span className={`status status-${tone}`}>{label}</span>;
}

export function BackLink({ to = "/dasbor", children = "Dasbor" }: { to?: string; children?: string }) {
  return (
    <Link className="back" to={to}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth={1.6} />
      </svg>
      {children}
    </Link>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth={1.6} />
    </svg>
  );
}

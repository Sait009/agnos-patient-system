"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { PatientSession, PatientFormData } from "@/types";

const FIELD_LABELS: Record<keyof PatientFormData, string> = {
  firstName: "First Name",
  middleName: "Middle Name",
  lastName: "Last Name",
  dateOfBirth: "Date of Birth",
  gender: "Gender",
  phoneNumber: "Phone Number",
  email: "Email",
  address: "Address",
  preferredLanguage: "Preferred Language",
  nationality: "Nationality",
  emergencyContactName: "Emergency Contact",
  emergencyContactRelationship: "Relationship",
  religion: "Religion",
};

const FIELD_ORDER: (keyof PatientFormData)[] = [
  "firstName",
  "middleName",
  "lastName",
  "dateOfBirth",
  "gender",
  "phoneNumber",
  "email",
  "address",
  "preferredLanguage",
  "nationality",
  "emergencyContactName",
  "emergencyContactRelationship",
  "religion",
];

function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function useTimeAgo(ts: number): string {
  const [timeStr, setTimeStr] = useState(() => timeAgo(ts));
  useEffect(() => {
    const interval = setInterval(() => setTimeStr(timeAgo(ts)), 10000);
    return () => clearInterval(interval);
  }, [ts]);
  return timeStr;
}

const STATUS_MAP = {
  filling: "bg-blue-50 text-blue-700 border border-blue-200",
  inactive: "bg-amber-50 text-amber-700 border border-amber-200",
  submitted: "bg-green-50 text-green-700 border border-green-200",
};

const STATUS_ICONS = {
  filling: (
    <svg
      className="w-3 h-3"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z"
      />
    </svg>
  ),
  inactive: (
    <svg
      className="w-3 h-3"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
      />
    </svg>
  ),
  submitted: (
    <svg
      className="w-3 h-3"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
      />
    </svg>
  ),
};

function StatusBadge({ status }: { status: PatientSession["status"] }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_MAP[status]}`}
    >
      {STATUS_ICONS[status]}
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function StatCard({
  icon,
  value,
  label,
  color,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  color: string;
}) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
      <div
        className={`w-10 h-10 ${color} rounded-xl flex items-center justify-center mb-3`}
      >
        {icon}
      </div>
      <div className="text-3xl font-bold text-gray-900">{value}</div>
      <div className="text-sm text-gray-500 mt-0.5">{label}</div>
    </div>
  );
}

function SessionCard({ session }: { session: PatientSession }) {
  const name =
    [session.formData?.firstName, session.formData?.lastName]
      .filter(Boolean)
      .join(" ") || "Anonymous";
  const filled = FIELD_ORDER.filter((k) => session.formData?.[k]);
  const total = FIELD_ORDER.length;
  const pct = Math.round((filled.length / total) * 100);
  const timeStr = useTimeAgo(session.lastActivityAt);

  return (
    <div data-testid="session-card" data-session-id={session.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-semibold text-gray-900 text-lg">{name}</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Last activity: {timeStr}
          </p>
        </div>
        <StatusBadge status={session.status} />
      </div>

      {/* Progress bar */}
      <div className="mb-5">
        <div className="flex justify-between text-xs text-gray-500 mb-1.5">
          <span>Form completion</span>
          <span>{pct}%</span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-2">
          <div
            className="bg-blue-500 h-2 rounded-full transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Fields grid */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-3">
        {FIELD_ORDER.map((key) => {
          const val = session.formData?.[key];
          return (
            <div key={key} className="min-w-0">
              <p className="text-xs text-gray-400 truncate">
                {FIELD_LABELS[key]}
              </p>
              <p
                className={`text-sm truncate mt-0.5 ${val ? "text-gray-900 font-medium" : "text-gray-300"}`}
              >
                {val || "—"}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function StaffPage() {
  const [sessions, setSessions] = useState<PatientSession[]>([]);
  const [isLive, setIsLive] = useState(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    // Initial fetch on mount
    fetch("/api/sessions", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: PatientSession[]) => {
        setSessions(data);
        setIsLive(true);
      })
      .catch(() => setIsLive(false));

    // All subsequent updates come from BroadcastChannel (patient typing or submitting)
    channelRef.current = new BroadcastChannel("agnos-patient");
    channelRef.current.onmessage = (e) => {
      if (e.data?.type === "update") {
        setIsLive(true);
        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.id === e.data.sessionId);
          const updated: PatientSession = {
            ...(idx >= 0
              ? prev[idx]
              : ({
                  id: e.data.sessionId,
                  createdAt: Date.now(),
                } as PatientSession)),
            formData: e.data.formData,
            status: e.data.status,
            lastActivityAt: Date.now(),
          };
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = updated;
            return next;
          }
          return [updated, ...prev];
        });
      }
      if (e.data?.type === "delete") {
        setSessions((prev) => prev.filter((s) => s.id !== e.data.sessionId));
      }
    };

    return () => channelRef.current?.close();
  }, []);

  const total = sessions.length;
  const filling = sessions.filter((s) => s.status === "filling").length;
  const inactive = sessions.filter((s) => s.status === "inactive").length;
  const submitted = sessions.filter((s) => s.status === "submitted").length;
  const sortedSessions = [...sessions].sort(
    (a, b) => b.lastActivityAt - a.lastActivityAt,
  );

  return (
    <div className="bg-gray-50 min-h-screen">
      <div className="max-w-5xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-gray-400 hover:text-gray-600">
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Staff Dashboard
              </h1>
              <p className="text-gray-500 text-sm">
                Real-time patient form monitoring
              </p>
            </div>
          </div>
          <div
            className={`inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-full border ${isLive ? "bg-green-50 text-green-700 border-green-200" : "bg-gray-50 text-gray-500 border-gray-200"}`}
          >
            <span
              className={`w-2 h-2 rounded-full ${isLive ? "bg-green-500 animate-pulse" : "bg-gray-400"}`}
            />
            {isLive ? "Live" : "Connecting..."}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard
            value={total}
            label="Total Sessions"
            color="bg-gray-100"
            icon={
              <svg
                className="w-5 h-5 text-gray-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
                />
              </svg>
            }
          />
          <StatCard
            value={filling}
            label="Actively Filling"
            color="bg-blue-50"
            icon={
              <svg
                className="w-5 h-5 text-blue-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z"
                />
              </svg>
            }
          />
          <StatCard
            value={inactive}
            label="Inactive"
            color="bg-amber-50"
            icon={
              <svg
                className="w-5 h-5 text-amber-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
            }
          />
          <StatCard
            value={submitted}
            label="Submitted"
            color="bg-green-50"
            icon={
              <svg
                className="w-5 h-5 text-green-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
            }
          />
        </div>

        {/* Sessions list */}
        {sessions.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-20 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-8 h-8 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
                />
              </svg>
            </div>
            <h3 className="text-gray-700 font-semibold text-lg mb-1">
              No active sessions
            </h3>
            <p className="text-gray-400 text-sm max-w-xs">
              Waiting for patients to open the form. Data will appear here in
              real-time.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {sortedSessions.map((s) => (
              <SessionCard key={s.id} session={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

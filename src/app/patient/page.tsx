"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { PatientFormData } from "@/types";

const GENDERS = ["Male", "Female", "Non-binary", "Prefer not to say"];
const LANGUAGES = [
  "English",
  "Thai",
  "Chinese",
  "Japanese",
  "Korean",
  "French",
  "German",
  "Spanish",
  "Arabic",
  "Hindi",
  "Other",
];
const NATIONALITIES = [
  "Thai",
  "American",
  "British",
  "Chinese",
  "Japanese",
  "Korean",
  "Indian",
  "Australian",
  "Canadian",
  "French",
  "German",
  "Other",
];
const RELIGIONS = [
  "Buddhism",
  "Christianity",
  "Islam",
  "Hinduism",
  "Sikhism",
  "Judaism",
  "No religion",
  "Prefer not to say",
  "Other",
];

type Errors = Partial<Record<keyof PatientFormData, string>>;

const empty: PatientFormData = {
  firstName: "",
  middleName: "",
  lastName: "",
  dateOfBirth: "",
  gender: "",
  phoneNumber: "",
  email: "",
  address: "",
  preferredLanguage: "",
  nationality: "",
  emergencyContactName: "",
  emergencyContactRelationship: "",
  religion: "",
};

function validate(data: PatientFormData): Errors {
  const e: Errors = {};
  if (!data.firstName.trim()) e.firstName = "First name is required";
  if (!data.lastName.trim()) e.lastName = "Last name is required";
  if (!data.dateOfBirth) e.dateOfBirth = "Date of birth is required";
  if (!data.gender) e.gender = "Gender is required";
  if (!data.phoneNumber.trim()) e.phoneNumber = "Phone number is required";
  else if (!/^\+?[\d\s\-()]{7,20}$/.test(data.phoneNumber))
    e.phoneNumber = "Enter a valid phone number";
  if (!data.email.trim()) e.email = "Email is required";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
    e.email = "Enter a valid email";
  if (!data.address.trim()) e.address = "Address is required";
  if (!data.preferredLanguage)
    e.preferredLanguage = "Preferred language is required";
  if (!data.nationality) e.nationality = "Nationality is required";
  return e;
}

export default function PatientPage() {
  const [form, setForm] = useState<PatientFormData>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<
    Partial<Record<keyof PatientFormData, boolean>>
  >({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const submittedRef = useRef(false);
  const activatedRef = useRef(false);

  // Create (or rehydrate) session on mount — AbortController prevents StrictMode double-POST
  useEffect(() => {
    const controller = new AbortController();
    let unmounted = false;

    const init = async () => {
      try {
        let id = sessionStorage.getItem("patientSessionId");

        // Verify the stored session still exists on the server (clears after hot reload)
        if (id) {
          const check = await fetch(`/api/sessions/${id}`, {
            signal: controller.signal,
          });
          if (!check.ok) {
            sessionStorage.removeItem("patientSessionId");
            // Session gone from server — broadcast delete so staff cleans up their view
            channelRef.current?.postMessage({ type: "delete", sessionId: id });
            id = null;
          }
        }

        if (!id) {
          const res = await fetch("/api/sessions", {
            method: "POST",
            signal: controller.signal,
          });
          const s = await res.json();
          // If component unmounted while the POST was in-flight, delete the orphan session
          if (unmounted) {
            fetch(`/api/sessions/${s.id}`, { method: "DELETE", keepalive: true });
            return;
          }
          sessionStorage.setItem("patientSessionId", s.id);
          sessionIdRef.current = s.id;
          setSessionId(s.id);
          // Notify staff that a new session has opened (inactive until user focuses a field)
          channelRef.current?.postMessage({
            type: "update",
            sessionId: s.id,
            formData: {},
            status: "inactive",
          });
        } else {
          sessionIdRef.current = id;
          setSessionId(id);
        }
      } catch {
        // AbortError from cleanup — ignore
      }
    };

    init();
    channelRef.current = new BroadcastChannel("agnos-patient");

    return () => {
      unmounted = true;
      controller.abort();
      channelRef.current?.close();
    };
  }, []);

  // Remove session on tab close (full page unload / refresh)
  useEffect(() => {
    const handleUnload = () => {
      const sid = sessionIdRef.current;
      if (sid && !submittedRef.current) {
        fetch(`/api/sessions/${sid}`, { method: "DELETE", keepalive: true });
        // postMessage is synchronous — fires before the page unloads
        channelRef.current?.postMessage({ type: "delete", sessionId: sid });
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, []);

  // Remove session on SPA navigation away (Next.js Link / router — beforeunload doesn't fire for these)
  useEffect(() => {
    return () => {
      const sid = sessionIdRef.current;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (sid && !submittedRef.current) {
        fetch(`/api/sessions/${sid}`, { method: "DELETE", keepalive: true });
        // channelRef is already closed by effect-1 cleanup at this point,
        // so open a fresh channel just to fire the delete broadcast.
        const ch = new BroadcastChannel("agnos-patient");
        ch.postMessage({ type: "delete", sessionId: sid });
        ch.close();
        sessionStorage.removeItem("patientSessionId");
      }
    };
  }, []);

  const handleFocus = useCallback(() => {
    if (activatedRef.current) return;
    activatedRef.current = true;
    const sid = sessionIdRef.current;
    if (!sid) return;
    fetch(`/api/sessions/${sid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "filling" }),
    });
    channelRef.current?.postMessage({
      type: "update",
      sessionId: sid,
      formData: form,
      status: "filling",
    });
  }, [form]);

  // Sync form data to server (debounced) + broadcast
  const syncToServer = useCallback((data: PatientFormData, sid: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        await fetch(`/api/sessions/${sid}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ formData: data, status: "filling" }),
        });
        channelRef.current?.postMessage({
          type: "update",
          sessionId: sid,
          formData: data,
          status: "filling",
        });
      } catch (error) {
        console.error("Failed to sync to server:", error);
      }
    }, 300);
  }, []);

  const handleChange = (field: keyof PatientFormData, value: string) => {
    const next = { ...form, [field]: value };
    setForm(next);
    if (touched[field]) {
      const errs = validate(next);
      setErrors((prev) => ({ ...prev, [field]: errs[field] }));
    }
    if (sessionId) syncToServer(next, sessionId);
  };

  const handleBlur = (field: keyof PatientFormData) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const errs = validate(form);
    setErrors((prev) => ({ ...prev, [field]: errs[field] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const allTouched = Object.keys(empty).reduce(
      (acc, k) => ({ ...acc, [k]: true }),
      {},
    );
    setTouched(allTouched);
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    if (sessionId) {
      await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formData: form, status: "submitted" }),
      });
      channelRef.current?.postMessage({
        type: "update",
        sessionId,
        formData: form,
        status: "submitted",
      });
      sessionStorage.removeItem("patientSessionId");
    }
    setSubmitting(false);
    submittedRef.current = true;
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="gradient-bg flex items-center justify-center min-h-screen p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center max-w-md w-full">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg
              className="w-8 h-8 text-green-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-3">
            Information Submitted
          </h2>
          <p className="text-gray-500 mb-8">
            Your patient information has been successfully submitted. Our staff
            has been notified.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-blue-600 font-medium hover:underline"
          >
            <svg
              className="w-4 h-4"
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
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 min-h-screen">
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 text-sm mb-6"
          >
            <svg
              className="w-4 h-4"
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
            Back
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">
            Patient Registration Form
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            All fields marked with <span className="text-red-500">*</span> are
            required
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Personal Information */}
          <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-xs font-semibold tracking-widest text-blue-700 uppercase mb-5">
              Personal Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                label="First Name"
                required
                error={touched.firstName ? errors.firstName : undefined}
              >
                <input
                  type="text"
                  placeholder="e.g. John"
                  value={form.firstName}
                  onChange={(e) => handleChange("firstName", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("firstName")}
                  className={inputClass(
                    touched.firstName && !!errors.firstName,
                  )}
                />
              </Field>
              <Field
                label="Middle Name"
                optional
                error={touched.middleName ? errors.middleName : undefined}
              >
                <input
                  type="text"
                  placeholder="e.g. William"
                  value={form.middleName}
                  onChange={(e) => handleChange("middleName", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("middleName")}
                  className={inputClass(false)}
                />
              </Field>
              <Field
                label="Last Name"
                required
                error={touched.lastName ? errors.lastName : undefined}
              >
                <input
                  type="text"
                  placeholder="e.g. Doe"
                  value={form.lastName}
                  onChange={(e) => handleChange("lastName", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("lastName")}
                  className={inputClass(touched.lastName && !!errors.lastName)}
                />
              </Field>
              <Field
                label="Date of Birth"
                required
                error={touched.dateOfBirth ? errors.dateOfBirth : undefined}
              >
                <input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => handleChange("dateOfBirth", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("dateOfBirth")}
                  className={inputClass(
                    touched.dateOfBirth && !!errors.dateOfBirth,
                  )}
                />
              </Field>
              <Field
                label="Gender"
                required
                error={touched.gender ? errors.gender : undefined}
              >
                <select
                  value={form.gender}
                  onChange={(e) => handleChange("gender", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("gender")}
                  className={selectClass(touched.gender && !!errors.gender)}
                >
                  <option value="">Select gender</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Preferred Language"
                required
                error={
                  touched.preferredLanguage
                    ? errors.preferredLanguage
                    : undefined
                }
              >
                <select
                  value={form.preferredLanguage}
                  onChange={(e) =>
                    handleChange("preferredLanguage", e.target.value)
                  }
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("preferredLanguage")}
                  className={selectClass(
                    touched.preferredLanguage && !!errors.preferredLanguage,
                  )}
                >
                  <option value="">Select language</option>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Nationality"
                required
                error={touched.nationality ? errors.nationality : undefined}
              >
                <select
                  value={form.nationality}
                  onChange={(e) => handleChange("nationality", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("nationality")}
                  className={selectClass(
                    touched.nationality && !!errors.nationality,
                  )}
                >
                  <option value="">Select nationality</option>
                  {NATIONALITIES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Religion" optional>
                <select
                  value={form.religion}
                  onChange={(e) => handleChange("religion", e.target.value)}
                  onFocus={handleFocus}
                  className={selectClass(false)}
                >
                  <option value="">Select religion</option>
                  {RELIGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>

          {/* Contact Information */}
          <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-xs font-semibold tracking-widest text-blue-700 uppercase mb-5">
              Contact Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                label="Phone Number"
                required
                error={touched.phoneNumber ? errors.phoneNumber : undefined}
              >
                <input
                  type="tel"
                  placeholder="e.g. +66 81 234 5678"
                  value={form.phoneNumber}
                  onChange={(e) => handleChange("phoneNumber", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("phoneNumber")}
                  className={inputClass(
                    touched.phoneNumber && !!errors.phoneNumber,
                  )}
                />
              </Field>
              <Field
                label="Email"
                required
                error={touched.email ? errors.email : undefined}
              >
                <input
                  type="email"
                  placeholder="e.g. john@example.com"
                  value={form.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  onFocus={handleFocus}
                  onBlur={() => handleBlur("email")}
                  className={inputClass(touched.email && !!errors.email)}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field
                  label="Address"
                  required
                  error={touched.address ? errors.address : undefined}
                >
                  <textarea
                    rows={3}
                    placeholder="Enter your full address"
                    value={form.address}
                    onChange={(e) => handleChange("address", e.target.value)}
                    onFocus={handleFocus}
                    onBlur={() => handleBlur("address")}
                    className={`${inputClass(touched.address && !!errors.address)} resize-none`}
                  />
                </Field>
              </div>
            </div>
          </section>

          {/* Emergency Contact */}
          <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-xs font-semibold tracking-widest text-blue-700 uppercase mb-1">
              Emergency Contact
            </h2>
            <p className="text-gray-400 text-xs mb-5">
              Both fields are optional
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Contact Name" optional>
                <input
                  type="text"
                  placeholder="e.g. Jane Doe"
                  value={form.emergencyContactName}
                  onChange={(e) =>
                    handleChange("emergencyContactName", e.target.value)
                  }
                  onFocus={handleFocus}
                  className={inputClass(false)}
                />
              </Field>
              <Field label="Relationship" optional>
                <input
                  type="text"
                  placeholder="e.g. Spouse, Parent"
                  value={form.emergencyContactRelationship}
                  onChange={(e) =>
                    handleChange("emergencyContactRelationship", e.target.value)
                  }
                  onFocus={handleFocus}
                  className={inputClass(false)}
                />
              </Field>
            </div>
          </section>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-4 rounded-2xl flex items-center justify-center gap-2 transition-colors text-base shadow-sm"
          >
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
                d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5"
              />
            </svg>
            {submitting ? "Submitting..." : "Submit Patient Information"}
          </button>
        </form>
      </div>
    </div>
  );
}

function Field({
  label,
  required,
  optional,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
        {optional && (
          <span className="text-gray-400 font-normal ml-1 text-xs">
            (optional)
          </span>
        )}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

const baseInput =
  "w-full border rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 outline-none transition-colors focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";

function inputClass(hasError: boolean | undefined) {
  return `${baseInput} ${hasError ? "border-red-400 bg-red-50" : "border-gray-200 bg-white"}`;
}

function selectClass(hasError: boolean | undefined) {
  return `${baseInput} ${hasError ? "border-red-400 bg-red-50" : "border-gray-200 bg-white"} appearance-none cursor-pointer`;
}

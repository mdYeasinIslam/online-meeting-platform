import { BaseLoader } from "@/src/@base/components/BaseLoader";
import { Lock, Mail, ShieldCheck, UserRound } from "lucide-react";
import type { FormEvent } from "react";
import { AuthUser } from "../../auth/types";

interface IProfileSectionProps {
  user: AuthUser | null;
  changePassword: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  passwordError: string;
  passwordMessage: string;
  currentPassword: string;
  setCurrentPassword: (value: string) => void;
  newPassword: string;
  setNewPassword: (value: string) => void;
  confirmPassword: string;
  setConfirmPassword: (value: string) => void;
  passwordBusy: boolean;
}

const ProfileSection = ({
  user,
  changePassword,
  passwordError,
  passwordMessage,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  passwordBusy,
}: IProfileSectionProps) => {
  return (
    <>
      {/* Page heading (jodi age theke thake, ei part ta bad din) */}
      <div>
        {/* <h1 className="text-3xl font-bold tracking-tight text-slate-50">
          Profile
        </h1> */}
        <p className=" text-(--color-dashboard-text-secondary)">
          Your account information.
        </p>
      </div>

      {/* Hero card */}
      <section className="relative mt-4 max-w-4xl overflow-hidden rounded-2xl border border-emerald-500/20 bg-(--color-dashboard-card)">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-0.5 bg-emerald-500"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-500/15 via-transparent to-transparent"
        />
        <div className="relative flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:p-8 sm:text-left">
          <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-4xl font-bold text-white shadow-lg shadow-emerald-500/20 sm:size-24">
            {user?.displayName?.charAt(0).toUpperCase() ||
              user?.email?.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-2xl font-bold text-slate-50 sm:text-3xl">
              {user?.displayName}
            </h2>
            <p className="mt-1 truncate text-(--color-dashboard-text-secondary)">
              {user?.email}
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <ShieldCheck size={13} aria-hidden="true" />
              Active Account
            </span>
          </div>
        </div>
      </section>

      {/* Account details card */}
      <section className="mt-6 max-w-4xl rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-(--color-dashboard-input) text-slate-300">
            <UserRound size={18} aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold text-slate-50">
            Account Details
          </h2>
        </div>

        <div className="mt-6 grid max-w-xl gap-5">
          {[
            { label: "Full Name", value: user?.displayName, icon: UserRound },
            { label: "Email Address", value: user?.email, icon: Mail },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <p className="text-sm font-medium text-slate-200">{label}</p>
              <div className="mt-2 flex items-center gap-3 rounded-lg border border-(--color-dashboard-border) bg-(--color-dashboard-background) px-3.5 py-3 text-slate-100">
                <Icon
                  size={17}
                  aria-hidden="true"
                  className="shrink-0 text-(--color-dashboard-text-muted)"
                />
                <span className="truncate">{value}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Change password card */}
      {user?.hasLocalPassword && (
        <form
          onSubmit={(event) => void changePassword(event)}
          className="mt-6 max-w-4xl rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-5 sm:p-6"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-(--color-dashboard-input) text-slate-300">
              <Lock size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-slate-50">
                Change Password
              </h2>
              <p className="text-sm text-(--color-dashboard-text-secondary)">
                Use at least 8 characters for your new password.
              </p>
            </div>
          </div>

          {passwordError && (
            <p
              role="alert"
              className="mt-5 max-w-xl rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
            >
              {passwordError}
            </p>
          )}
          {passwordMessage && (
            <p
              role="status"
              className="mt-5 max-w-xl rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-300"
            >
              {passwordMessage}
            </p>
          )}

          <div className="mt-6 grid max-w-xl gap-5">
            {[
              {
                label: "Current Password",
                value: currentPassword,
                set: setCurrentPassword,
                autoComplete: "current-password",
                minLength: undefined,
              },
              {
                label: "New Password",
                value: newPassword,
                set: setNewPassword,
                autoComplete: "new-password",
                minLength: 8,
              },
              {
                label: "Confirm New Password",
                value: confirmPassword,
                set: setConfirmPassword,
                autoComplete: "new-password",
                minLength: 8,
              },
            ].map(({ label, value, set, autoComplete, minLength }) => (
              <label
                key={label}
                className="block text-sm font-medium text-slate-200"
              >
                {label}
                <div className="mt-2 flex items-center gap-3 rounded-lg border border-(--color-dashboard-border) bg-(--color-dashboard-background) px-3.5 transition-colors focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-400/30">
                  <Lock
                    size={17}
                    aria-hidden="true"
                    className="shrink-0 text-(--color-dashboard-text-muted)"
                  />
                  <input
                    required
                    minLength={minLength}
                    type="password"
                    autoComplete={autoComplete}
                    value={value}
                    onChange={(event) => set(event.target.value)}
                    className="w-full bg-transparent py-3 font-normal text-slate-100 outline-none"
                  />
                </div>
              </label>
            ))}
          </div>

          <div className="mt-6 flex justify-end">
            <button
              disabled={passwordBusy}
              aria-busy={passwordBusy}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {passwordBusy && (
                <BaseLoader color="#fff" size={18} label="Updating" />
              )}
              {passwordBusy ? "Updating…" : "Update password"}
            </button>
          </div>
        </form>
      )}
    </>
  );
};

export default ProfileSection;

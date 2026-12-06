"use client";
import { BaseAnimatedButton } from "@/src/@base/components/BaseButton";
import { useState } from "react";
export default function CopyInviteButton({ roomId }: { roomId: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    const url = `${window.location.origin}/meeting/${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Invite link copied.");
    } catch {
      setMessage(`Copy this link: ${url}`);
    }
  }
  setTimeout(() => {
    setMessage("");
  }, 3000);
  return (
    <div className="relative flex items-center gap-3">
      {/* <button
        onClick={copy}
        className="rounded font-semibold text-sm border border-(--color-primary-500) hover:bg-(--color-primary-800) px-3 py-2 cursor-pointer"
      >
        Copy link
      </button> */}
      <BaseAnimatedButton
        action={copy}
        label="Copy link"
        successText="Copied"
        btnClassName="w-fit! px-3! sm:px-5! py-1! sm:py-1.5! text-xs! sm:text-sm! shadow-none! hove:bg-(--color-primary-500)!"
        className=""
      />
      {/* <p role="status" className="absolute top-10 break-all text-sm">
        {message}
      </p> */}
    </div>
  );
}

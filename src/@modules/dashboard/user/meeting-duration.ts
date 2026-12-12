type MeetingDurationInput = {
  status: "active" | "ending" | "ended";
  startedAt: string | null;
  createdAt: string | null;
  endedAt: string | null;
};

function timestamp(value: string | null | undefined) {
  if (!value) return null;
  const milliseconds = new Date(value).getTime();
  return Number.isFinite(milliseconds) ? milliseconds : null;
}

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "Unavailable";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;
  const units = [
    hours ? `${hours} hour${hours === 1 ? "" : "s"}` : "",
    minutes ? `${minutes} minute${minutes === 1 ? "" : "s"}` : "",
    remainingSeconds || total === 0
      ? `${remainingSeconds} second${remainingSeconds === 1 ? "" : "s"}`
      : "",
  ].filter(Boolean);
  return units.join(" ");
}

export function meetingDurationLabel(meeting: MeetingDurationInput, now: number) {
  const startedAt = timestamp(meeting.startedAt);
  const createdAt = timestamp(meeting.createdAt);
  const endedAt = timestamp(meeting.endedAt);

  if (meeting.status === "ended") {
    if (startedAt !== null && endedAt !== null) {
      return endedAt >= startedAt
        ? formatDuration((endedAt - startedAt) / 1000)
        : "Unavailable";
    }
    if (startedAt === null && createdAt !== null && endedAt !== null) {
      return endedAt >= createdAt
        ? `Since creation · ${formatDuration((endedAt - createdAt) / 1000)} (estimated)`
        : "Unavailable";
    }
    return "Unavailable";
  }

  if (!Number.isFinite(now)) return "Unavailable";
  if (startedAt !== null) {
    return now >= startedAt
      ? `${meeting.status === "ending" ? "Ending" : "Ongoing"} · ${formatDuration((now - startedAt) / 1000)}`
      : "Unavailable";
  }
  if (createdAt !== null) {
    return now >= createdAt
      ? `Estimated since creation · ${formatDuration((now - createdAt) / 1000)}`
      : "Unavailable";
  }
  return "Unavailable";
}

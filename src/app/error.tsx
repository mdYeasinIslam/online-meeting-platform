"use client";
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="p-8">
      <h1 className="text-xl">This page could not load</h1>
      {error.digest ? <p className="mt-2 text-sm text-gray-500">{error.digest}</p> : null}
      <button onClick={reset} className="mt-4 rounded border p-3">
        Try again
      </button>
    </section>
  );
}

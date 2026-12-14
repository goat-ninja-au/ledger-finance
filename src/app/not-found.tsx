import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="num text-sm text-accent">404</p>
        <h1 className="mt-2 text-xl font-semibold">This page doesn't exist</h1>
        <Link href="/overview" className="mt-6 inline-block rounded-lg border border-line-strong px-4 py-2 text-sm hover:bg-surface-3">
          Back to overview
        </Link>
      </div>
    </main>
  );
}

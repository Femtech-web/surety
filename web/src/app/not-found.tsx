import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap max-w-2xl py-24">
      <p className="eyebrow">Not found</p>
      <h1 className="title mt-4 text-[36px]">There is no page at this address.</h1>
      <p className="mt-4 text-fg-2">Your investigations and the recorded ones are listed on the <Link href="/investigations/" className="link">investigations page</Link>.</p>
    </div>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap max-w-3xl py-24">
      <p className="label">Not found</p>
      <h1 className="display mt-4 text-[3rem]">There is no page at this address.</h1>
      <p className="mt-5 text-ink-2">
        Recorded investigations are listed on the <Link href="/#investigations" className="link text-ink">home page</Link>.
      </p>
    </div>
  );
}

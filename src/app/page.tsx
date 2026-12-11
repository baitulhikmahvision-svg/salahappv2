import { Tracker } from "@/components/tracker";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-5 sm:px-6 sm:py-8">
      <h1 className="sr-only">Salah Tracker for Baitul Hikmah, Al Khuwair Branch</h1>
      <Tracker />
    </main>
  );
}

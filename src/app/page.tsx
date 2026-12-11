import { Desk } from "@/components/desk";

export default function Home() {
  return (
    <main className="flex min-h-dvh w-full flex-col">
      <h1 className="sr-only">Baitul Hikmah school desk</h1>
      <Desk />
    </main>
  );
}

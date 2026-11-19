
import { Suspense } from "react";
import { supabase } from "@/lib/supabase";

async function CafeList() {
  const { data: cafes, error } = await supabase
    .from("cafes")
    .select("name, address, rating")
    .order("name");

  if (error) {
    return <p>Supabase Error: {error.message}</p>;
  }

  return (
    <>
      <p className="mb-4">
        Found {cafes?.length ?? 0} cafés
      </p>

      <div className="space-y-4">
        {cafes?.map((cafe) => (
          <div
            key={cafe.name}
            className="border rounded-lg p-4"
          >
            <h2 className="font-semibold">
              {cafe.name}
            </h2>
            <p>{cafe.address}</p>
            <p>⭐ {cafe.rating ?? "N/A"}</p>
          </div>
        ))}
      </div>
    </>
  );
}

export default function Home() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold mb-6">
        ☕ AI Café Finder
      </h1>

      <Suspense fallback={<p>Loading cafés...</p>}>
        <CafeList />
      </Suspense>
    </main>
  );
}

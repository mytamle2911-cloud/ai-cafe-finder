
import { Suspense } from "react";
import { OnboardingGate } from "@/components/onboarding/OnboardingGate";
import { supabase } from "@/lib/supabase";

async function CafeList() {
  
const { data: cafes, error } = await supabase
  .from("cafes")
  .select(
    "id, name, address, area, rating, review_count, price_range, image_url"
  )
  .order("name");


  if (error) {
    return <p>Supabase Error: {error.message}</p>;
  }

  return (
    <>
      <p className="mb-4">
        Found {cafes?.length ?? 0} cafés
      </p>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {cafes?.map((cafe) => (
          <article
            key={cafe.id}
            className="overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-lg"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                ☕ Café
              </span>

              <span className="text-sm font-semibold text-gray-800">
                ⭐ {cafe.rating ?? "N/A"}
                <span className="ml-1 font-normal text-gray-500">
                  ({cafe.review_count ?? 0})
                </span>
              </span>
            </div>

            <h2             className="font-display mb-2 text-xl text-gray-900">
              {cafe.name}
            </h2>

            <p className="mb-1 text-sm font-medium text-gray-600">
              📍 {cafe.area ?? "Hồ Chí Minh"}
            </p>

            <p className="mb-4 text-sm text-gray-500">
              {cafe.address}
            </p>

            <div className="flex items-center justify-between border-t border-gray-100 pt-4">
              <span className="text-sm font-semibold text-gray-800">
                {cafe.price_range ?? "Price unavailable"}
              </span>

              <span className="text-sm font-medium text-amber-700">
                View details
              </span>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default function Home() {
  return (
    <OnboardingGate>
      <main className="p-8">
        <h1 className="font-brand mb-6 text-4xl">
          cà phuê
        </h1>

        <Suspense fallback={<p>Loading cafés...</p>}>
          <CafeList />
        </Suspense>
      </main>
    </OnboardingGate>
  );
}

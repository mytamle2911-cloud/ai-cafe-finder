
import { Suspense } from "react";
import { OnboardingGate } from "@/components/onboarding/OnboardingGate";
import { CafeDiscovery, type Cafe } from "@/components/cafes/CafeDiscovery";
import { supabase } from "@/lib/supabase";

async function CafeList() {
  
const { data: cafes, error } = await supabase
  .from("cafes")
  .select(
    "id, name, address, area, rating, review_count, price_range, image_url"
  )
  .order("name");


  if (error) {
    return <p>Lỗi Supabase: {error.message}</p>;
  }

  return <CafeDiscovery cafes={(cafes ?? []) as Cafe[]} />;
}

export default function Home() {
  return (
    <OnboardingGate>
      <main className="mx-auto w-full max-w-7xl px-5 py-7 sm:px-8 sm:py-10 lg:px-12">
        <header className="mb-8 border-b border-[#D7D4CE] pb-5 sm:mb-10">
          <h1 className="font-brand text-4xl text-[#542C2D]">cà phuê</h1>
        </header>

        <Suspense fallback={<p className="font-body text-sm text-[#65625E]">Đang tải danh sách quán...</p>}>
          <CafeList />
        </Suspense>
      </main>
    </OnboardingGate>
  );
}

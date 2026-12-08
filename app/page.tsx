
import { Suspense } from "react";
import { OnboardingGate } from "@/components/onboarding/OnboardingGate";
import { CustomerDiscovery } from "@/components/cafes/CustomerDiscovery";
import { CustomerNavigation } from "@/components/customer/CustomerNavigation";
import { supabase } from "@/lib/supabase";

async function CafeList() {
  const { data: cafes, error } = await supabase
    .from("cafes")
    .select(
      "id, name, address, area, description, price_range, image_url, image_urls, brand_slug, latitude, longitude, rating, review_count, has_wifi, has_power_outlets, is_laptop_friendly",
    )
    .order("name", { ascending: true })
    .order("address", { ascending: true });

  if (error) {
    return (
      <p className="rounded border border-red-300 bg-white p-4 text-sm text-red-800" role="alert">
        Chưa thể tải danh sách quán (mã lỗi {error.code ?? "không xác định"}).
      </p>
    );
  }

  return <CustomerDiscovery cafes={cafes ?? []} />;
}

export default function Home() {
  return (
    <OnboardingGate>
      <CustomerNavigation>
        <main className="mx-auto w-full max-w-7xl px-5 py-7 sm:px-8 sm:py-10 lg:px-12">
          <header className="mb-8 border-b border-[#D7D4CE] pb-5 sm:mb-10">
            <p className="font-body text-sm text-[#65625E]">tìm một góc hợp gu</p>
            <h1 className="font-body mt-1 text-3xl font-medium text-[#542C2D] sm:text-4xl">
              Khám phá cà phê quanh bạn
            </h1>
          </header>
          <Suspense
            fallback={
              <p className="font-body text-sm text-[#65625E]">
                Đang tải danh sách quán...
              </p>
            }
          >
          <CafeList />
          </Suspense>
          <footer className="mt-8 flex flex-wrap gap-x-2 text-xs text-[#65625E]">
            <span>Nguồn dữ liệu tọa độ:</span>
            <a className="underline" href="https://www.openstreetmap.org/copyright">
              © OpenStreetMap contributors
            </a>
            <a className="underline" href="https://docs.overturemaps.org/attribution/">
              Overture Maps Foundation, Meta
            </a>
          </footer>
        </main>
      </CustomerNavigation>
    </OnboardingGate>
  );
}

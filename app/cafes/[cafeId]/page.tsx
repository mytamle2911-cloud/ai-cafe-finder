import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CustomerNavigation } from "@/components/customer/CustomerNavigation";
import { CafeDetailExperience } from "@/components/cafes/CafeDetailExperience";
import { supabase } from "@/lib/supabase";

export default function CafeDetailPage({
  params,
}: {
  params: Promise<{ cafeId: string }>;
}) {
  return (
    <CustomerNavigation>
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8">
            <p className="text-sm text-[#65625E]" role="status">
              Đang tải thông tin quán...
            </p>
          </main>
        }
      >
        <CafeDetailContent params={params} />
      </Suspense>
    </CustomerNavigation>
  );
}

async function CafeDetailContent({
  params,
}: {
  params: Promise<{ cafeId: string }>;
}) {
  const { cafeId } = await params;
  const { data: cafe, error } = await supabase
    .from("cafes")
    .select(
      "id, name, address, area, description, price_range, image_url, image_urls, brand_slug, latitude, longitude, rating, review_count, has_wifi, has_power_outlets, is_laptop_friendly, phone, website, opening_hours",
    )
    .eq("id", cafeId)
    .maybeSingle();

  if (error) {
    return (
      <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8">
        <p className="rounded border border-red-300 bg-white p-4 text-sm text-red-800" role="alert">
          Chưa thể tải thông tin quán (mã lỗi {error.code ?? "không xác định"}).
        </p>
      </main>
    );
  }
  if (!cafe) notFound();

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-7 sm:px-8 sm:py-10">
      <CafeDetailExperience cafe={cafe} />
    </main>
  );
}

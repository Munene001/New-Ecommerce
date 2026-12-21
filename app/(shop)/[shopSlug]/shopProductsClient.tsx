"use client";

import { useShopFilter } from "@/context/shopFilterContext";
import { useShop } from "../ShopContext";
import ProductCardStandard from "./components/cardStandard";
import PageBar from "@/app/components/layout/pageBar";
import {  ArrowLeftRight , X } from "lucide-react";
import Button from "@/app/components/ui/button";
import Filter from "./components/filter";
import { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import ActiveFilterChips from "./components/activeFiltersChip";
import SearchBar from "@/app/components/ui/searchBar";
import PromotionStrip from "./components/promotionStrip";

const ProductCardSkeleton = () => (
  <div className="w-full font-[Poppins] animate-pulse">
    <div className="relative w-full aspect-[245/266] max-w-[260px] bg-gray-200 rounded-sm"></div>
    <div className="mt-2 px-1 space-y-2">
      <div className="h-4 bg-gray-200 rounded w-3/4"></div>
      <div className="h-4 bg-gray-200 rounded w-1/2"></div>
      <div className="flex justify-end mt-5">
        <div className="h-8 bg-gray-200 rounded w-16"></div>
      </div>
    </div>
  </div>
);

export default function ShopProductsClient() {
  const { shop } = useShop();
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    products,
    loading,
    hasMore,
    totalCount,
    activeFilters,
    searchProducts,
    toggleCategory,
    setPriceRange,
    clearPriceRange,
    setSortBy,
    toggleInStock,
    setPromotion,
    clearFilters,
    loadMoreProducts,
    searchInput,
    setSearchInput,
  } = useShopFilter();

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const filtersKey = JSON.stringify(activeFilters);
  const prevFiltersRef = useRef(filtersKey);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const countBarRef = useRef<HTMLDivElement>(null);
  
  // Handle focus search - use a callback ref pattern instead of effect
  const handleSearchBarMount = useCallback((element: HTMLInputElement | null) => {
    if (element && searchParams.get("focusSearch") === "true") {
      element.focus();
      // Clean up URL
      const params = new URLSearchParams(searchParams.toString());
      params.delete("focusSearch");
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [searchParams, router]);

  // Show search bar when focusSearch param is present
  useEffect(() => {
    if (searchParams.get("focusSearch") === "true") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowMobileSearch(true);
    }
  }, [searchParams]);

  // Combine refs - one for the callback, one for the actual ref
  const setSearchInputRef = useCallback((element: HTMLInputElement | null) => {
    searchInputRef.current = element;
    handleSearchBarMount(element);
  }, [handleSearchBarMount]);

  // Arriving from a promotion link (?promotion=<slug>): apply it once, like a category.
  // The filter state lives in the shop layout, so it doesn't re-read the URL by itself.
  const promotionFromUrl = useRef(searchParams.get("promotion"));
  useEffect(() => {
    if (promotionFromUrl.current) setPromotion(promotionFromUrl.current);
    promotionFromUrl.current = null;
  }, [setPromotion]);

  // Scroll to the count bar (below the promotion slider) when the search or filters change.
  // Compared by value: the filters object is also re-created, unchanged, when the page opens.
  useEffect(() => {
    if (prevFiltersRef.current === filtersKey) return;
    prevFiltersRef.current = filtersKey;
    countBarRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [filtersKey]);

  // Handlers for the mobile search bar
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchInput(e.target.value);
  };

  const handleSearchClear = useCallback(() => {
    setSearchInput("");
    setShowMobileSearch(false);
  }, [setSearchInput]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
  };

  if (!shop) return null;

  return (
    <div>
      {/* Live promotions as strips, ending soonest first (hidden while a promotion filter is on) */}
      {!activeFilters.promotion &&
        (shop.livePromotions ?? [])
          .filter((p) => p.products.length > 0)
          .map((p) => (
            <PromotionStrip key={p.id} promotion={p} shopSlug={shop.shopSlug} onSelect={setPromotion} />
          ))}
      <div ref={countBarRef}>
        <PageBar breadcrumb="Shop" itemCount={totalCount} />
      </div>

      {/* Mobile filter bar */}
      <div
        className="lg:hidden px-4 py-4 font-[Poppins] cursor-pointer"
        onClick={() => setIsFilterOpen(true)}
      >
        <div className="flex justify-self-start gap-2 text-black rounded-sm border border-gray-500 p-2">
          <ArrowLeftRight  className="text-[15px]"/>
          <span className="md:text-[15px] text-[15px] font-medium ">
            Filter
          </span>
        </div>
        <div></div>
      </div>
      
      {showMobileSearch && (
        <div className="lg:hidden mb-4">
          <SearchBar
            ref={setSearchInputRef}
            value={searchInput}
            onChange={handleSearchChange}
            onSubmit={handleSearchSubmit}
            onClear={handleSearchClear}
            loading={loading}
            secondaryColor={shop.secondaryColor}
            shopSlug={shop.shopSlug}
            variant="mobile"
            placeholder="What are you looking for?"
          />
        </div>
      )}

      {/* Mobile filter modal */}
      {isFilterOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setIsFilterOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-[85%] bg-white z-50 lg:hidden shadow-2xl animate-slide-right transform transition-transform duration-300 ease-in-out">
            <button
              onClick={() => setIsFilterOpen(false)}
              className="absolute top-4 right-4 hover:opacity-70 transition z-10"
            >
              <X className="w-6 h-6" style={{ color: shop.secondaryColor }} />
            </button>
            <div className="flex-1 overflow-y-auto pb-6">
              <Filter
                shopData={shop}
                activeFilters={activeFilters}
                onToggleCategory={toggleCategory}
                onSetPriceRange={setPriceRange}
                onClearPriceRange={clearPriceRange}
                onSetSortBy={setSortBy}
                categories={shop.categories || []}
                maxPrice={shop.maxPrice}
                onClose={() => setIsFilterOpen(false)} 
                promotions={shop.livePromotions || []}
                onSetPromotion={setPromotion}
              />
            </div>
          </div>
        </>
      )}

      {/* Main content */}
      <div className="px-4 pb-8 mt-4">
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Desktop filter aside */}
          <aside className="hidden lg:block lg:w-[260px] flex-shrink-0">
            <Filter
              shopData={shop}
              activeFilters={activeFilters}
              onToggleCategory={toggleCategory}
              onSetPriceRange={setPriceRange}
              onClearPriceRange={clearPriceRange}
              onSetSortBy={setSortBy}
              maxPrice={shop.maxPrice}
              categories={shop.categories || []}
              promotions={shop.livePromotions || []}
              onSetPromotion={setPromotion}
            />
          </aside>

          {/* Products area */}
          <div className="flex-1 min-w-0">
            {/* Active Filters Chips Component */}
            <ActiveFilterChips
              activeFilters={activeFilters}
              categories={shop.categories || []}
              totalCount={totalCount}
              onRemoveSearch={() => searchProducts("")}
              onRemoveCategory={toggleCategory}
              onRemovePriceRange={clearPriceRange}
              onRemoveSort={() => setSortBy("random")}
              onRemoveInStock={toggleInStock}
              onRemovePromotion={() => setPromotion(null)}
              promotions={shop.livePromotions ?? []}
              onClearAll={clearFilters}
              secondaryColor={shop.secondaryColor}
            />

            {/* Products grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 sm:gap-5 gap-2">
              {products.map((product) => (
                <ProductCardStandard
                  key={product.product_id}
                  product={product}
                  shopSlug={shop.shopSlug}
                />
              ))}

              {loading &&
                Array(4)
                  .fill(0)
                  .map((_, index) => (
                    <ProductCardSkeleton key={`loading-more-${index}`} />
                  ))}
            </div>

            {hasMore && !loading && (
              <div className="text-center py-4 mt-8">
                <Button
                  onClick={loadMoreProducts}
                  style={{ backgroundColor: shop.primaryColor }}
                >
                  Load More
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
'use client';

import { useState } from "react";
import { Icon } from "@iconify/react";
import SimpleToast from "@/app/components/ui/simpleToast";
import Button from "@/app/components/ui/button";
import { X, Plus } from "lucide-react";
import PromotionsStatsCards from "./components/promotionsStatsCards";
import PromotionsTable from "./components/promotionsTable";
import PromotionModal from "./components/promotionModal";
import ConfirmModal, { ConfirmRequest } from "./components/confirmModal";
import { usePromotions, Promotion } from "./hooks/usePromotions";

interface PromotionsClientProps {
  shopId: number;
  shopSlug: string;
}

export default function PromotionsClient({ shopId, shopSlug }: PromotionsClientProps) {
  const [searchInput, setSearchInput] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const {
    promotions, stats, loading,
    refreshPromotions, createPromotion, updatePromotion, deletePromotion, toggleStatus,
  } = usePromotions(shopId.toString());

  const search = searchInput.toLowerCase();
  const filtered = promotions.filter((p) =>
    (p.name.toLowerCase().includes(search) || p.slug.toLowerCase().includes(search)) &&
    (!stateFilter || p.state === stateFilter)
  );

  const hasActiveFilters = searchInput !== "" || stateFilter !== "";

  const handleSave = async (data: Record<string, unknown>) => {
    const result = editing ? await updatePromotion(editing.promotion_id, data) : await createPromotion(data);
    if (!result.ok) return result.error ?? 'Failed to save promotion';
    setMessage({ type: 'success', text: editing ? 'Promotion updated' : 'Promotion created' });
    setModalOpen(false);
    await refreshPromotions();
    return null;
  };

  const handleDelete = (p: Promotion) => setConfirming({
    title: 'Delete promotion',
    message: `Delete "${p.name}"? Its products go back to their regular prices.`,
    confirmLabel: 'Delete',
    danger: true,
    onConfirm: async () => {
      const result = await deletePromotion(p.promotion_id);
      setMessage(result.ok
        ? { type: 'success', text: 'Promotion deleted' }
        : { type: 'error', text: result.error ?? 'Failed to delete' });
      if (result.ok) await refreshPromotions();
    },
  });

  const handleToggle = async (p: Promotion) => {
    const next = p.status === 'active' ? 'inactive' : 'active';
    const result = await toggleStatus(p.promotion_id, next);
    setMessage(result.ok
      ? { type: 'success', text: next === 'active' ? `"${p.name}" is on` : `"${p.name}" is off: prices are back to regular` }
      : { type: 'error', text: result.error ?? 'Failed to change' });
    await refreshPromotions();
  };

  return (
    <div className="md:p-4 px-2 py-6 font-[Poppins] relative">
      <PromotionsStatsCards total={stats.total} live={stats.live} scheduled={stats.scheduled} linkedProducts={stats.linkedProducts} />

      <div className="flex flex-wrap gap-4 my-4">
        <div className="flex-1 min-w-[200px] relative">
          <input type="text" placeholder="Search promotions..." value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full border border-gray-600 px-4 h-[50px] pl-12 rounded-lg bg-white text-black" />
          <Icon icon="mdi:magnify" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-5 h-5" />
        </div>

        <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}
          className="w-48 border border-gray-600 h-[50px] text-black px-4 rounded-lg focus:outline-none focus:ring-1 focus:ring-black">
          <option value="">All</option>
          <option value="live">Live</option>
          <option value="scheduled">Scheduled</option>
          <option value="off">Off</option>
          <option value="ended">Ended</option>
        </select>

        {hasActiveFilters && (
          <Button onClick={() => { setSearchInput(""); setStateFilter(""); }} variant="secondary" className="flex items-center gap-2 px-4">
            <X size={18} /><span>Reset</span>
          </Button>
        )}

        <Button onClick={() => { setEditing(null); setModalOpen(true); }} className="flex items-center gap-2 px-4">
          <Plus size={18} /><span>New Promotion</span>
        </Button>
      </div>

      <SimpleToast message={message} onClose={() => setMessage(null)} />

      <PromotionsTable promotions={filtered} loading={loading} shopSlug={shopSlug}
        onEdit={(p) => { setEditing(p); setModalOpen(true); }} onDelete={handleDelete} onToggle={handleToggle} />

      <ConfirmModal request={confirming} onClose={() => setConfirming(null)} />

      {modalOpen && (
        <PromotionModal key={editing?.promotion_id ?? 'new'} promotion={editing}
          onClose={() => setModalOpen(false)} onSave={handleSave} />
      )}
    </div>
  );
}

'use client';

import { useState, useRef, useEffect } from "react";
import { Icon } from "@iconify/react";
import SimpleToast from "@/app/components/ui/simpleToast";
import Button from "@/app/components/ui/button";
import { X, Plus } from "lucide-react";
import PromotionsStatsCards from "./components/promotionsStatsCards";
import PromotionsTable from "./components/promotionsTable";
import PromotionModal from "./components/promotionModal";
import { usePromotions } from "./hooks/usePromotions";

interface PromotionsClientProps {
  shopId: number;
  shopSlug: string;
}

export default function PromotionsClient({ shopId, shopSlug }: PromotionsClientProps) {
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const messageRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const {
    promotions, stats, loading, hasMore, loadMore,
    refreshPromotions, createPromotion, updatePromotion, deletePromotion, toggleStatus,
  } = usePromotions(shopId.toString());

  useEffect(() => {
    if (message) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setMessage(null), 5000);
      messageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [message]);

  const filtered = promotions.filter(p => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchInput.toLowerCase()) ||
      p.slug.toLowerCase().includes(searchInput.toLowerCase());
    const matchesStatus = !statusFilter || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const hasActiveFilters = searchInput !== "" || statusFilter !== "";
  const handleReset = () => { setSearchInput(""); setStatusFilter(""); };
  const handleCreate = () => { setEditingId(null); setModalOpen(true); };
  const handleEdit = (id: number) => { setEditingId(id); setModalOpen(true); };

  const handleSave = async (data: any) => {
    const ok = editingId ? await updatePromotion(editingId, data) : await createPromotion(data);
    if (ok) {
      setMessage({ type: 'success', text: editingId ? 'Promotion updated' : 'Promotion created' });
      setModalOpen(false);
      await refreshPromotions();
    } else {
      setMessage({ type: 'error', text: 'Failed to save promotion' });
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this promotion? Products will be unlinked but not deleted.')) return;
    const ok = await deletePromotion(id);
    setMessage({ type: ok ? 'success' : 'error', text: ok ? 'Promotion deleted' : 'Failed to delete' });
    if (ok) await refreshPromotions();
  };

  const handleToggle = async (id: number, current: 'active' | 'inactive') => {
    const next = current === 'active' ? 'inactive' : 'active';
    const ok = await toggleStatus(id, next);
    setMessage({ type: ok ? 'success' : 'error', text: ok ? `Promotion ${next}` : 'Failed to toggle' });
    if (ok) await refreshPromotions();
  };

  return (
    <div className="md:p-4 px-2 py-6 font-[Poppins] relative">
      <PromotionsStatsCards total={stats.total} active={stats.active} inactive={stats.inactive} linkedProducts={stats.linkedProducts} />

      <div className="flex flex-wrap gap-4 my-4">
        <div className="flex-1 min-w-[200px] relative">
          <input type="text" placeholder="Search promotions by name or slug..." value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full border border-gray-600 px-4 h-[50px] pl-12 rounded-lg bg-white text-black" />
          <Icon icon="mdi:magnify" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-5 h-5" />
        </div>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="w-48 border border-gray-600 h-[50px] text-black px-4 rounded-lg focus:outline-none focus:ring-1 focus:ring-magenta-dark">
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        {hasActiveFilters && (
          <Button onClick={handleReset} variant="secondary" className="flex items-center gap-2 px-4 h-[50px]">
            <X size={18} /><span>Reset</span>
          </Button>
        )}

        <Button onClick={handleCreate} className="flex items-center gap-2 px-4 h-[50px]">
          <Plus size={18} /><span>New Promotion</span>
        </Button>
      </div>

      <SimpleToast message={message} onClose={() => setMessage(null)} />

      <PromotionsTable promotions={filtered} loading={loading} hasMore={hasMore} loadMore={loadMore}
        onEdit={handleEdit} onDelete={handleDelete} onToggle={handleToggle} shopSlug={shopSlug} />

      {modalOpen && <PromotionModal promotionId={editingId} onClose={() => setModalOpen(false)} onSave={handleSave} />}
    </div>
  );
}

'use client';

import { useState } from "react";
import { X } from "lucide-react";
import Button from "@/app/components/ui/button";

interface Props { promotionId: number | null; onClose: () => void; onSave: (data: any) => void; }

const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function PromotionModal({ promotionId, onClose, onSave }: Props) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [themeColor, setThemeColor] = useState("#111111");
  const [status, setStatus] = useState<'active' | 'inactive'>('inactive');
  const [slugTouched, setSlugTouched] = useState(false);

  const handleNameChange = (v: string) => {
    setName(v);
    if (!slugTouched) setSlug(slugify(v));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ name, slug, description: description || null,
      startsAt: startsAt || null, endsAt: endsAt || null, themeColor, status });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-semibold">{promotionId ? "Edit Promotion" : "New Promotion"}</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded"><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name</label>
            <input value={name} onChange={(e) => handleNameChange(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-2" placeholder="Black Friday" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Slug</label>
            <input value={slug} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }} required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm" placeholder="black-friday" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2" placeholder="Optional" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Starts at</label>
              <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Ends at</label>
              <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Theme color</label>
              <div className="flex gap-2 items-center">
                <input type="color" value={themeColor} onChange={(e) => setThemeColor(e.target.value)}
                  className="w-12 h-10 rounded border border-gray-300 cursor-pointer" />
                <input value={themeColor} onChange={(e) => setThemeColor(e.target.value)}
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                className="w-full border border-gray-300 rounded-lg px-3 py-2">
                <option value="inactive">Inactive</option>
                <option value="active">Active</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit">{promotionId ? "Save changes" : "Create"}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

'use client';

// Fixed to the bottom while there is something to save. Errors from saving show here.
import Button from "@/app/components/ui/button";

interface Props {
  isNew: boolean;
  saving: boolean;
  error: string | null;
  onDiscard: () => void;
  onSave: () => void;
}

export default function SaveBar({ isNew, saving, error, onDiscard, onSave }: Props) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-300 bg-white/95 backdrop-blur md:left-64">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-x-3 gap-y-2 px-4 py-3">
        <p role={error ? "alert" : undefined}
          className={`min-w-0 text-sm max-sm:w-full sm:flex-1 ${error ? "font-medium text-rose-600" : "font-medium text-black"}`}>
          {error ?? (isNew ? 'New promotion' : 'Unsaved changes')}
        </p>
        <button type="button" onClick={onDiscard} disabled={saving}
          className="h-11 rounded-lg border border-black px-4 text-sm font-medium text-black hover:bg-orange-50 disabled:opacity-50">
          {isNew ? 'Cancel' : 'Discard'}
        </button>
        <Button type="button" variant="secondary" onClick={onSave} loading={saving} className="!h-11 px-5 text-sm">
          {isNew ? 'Create promotion' : 'Save changes'}
        </Button>
      </div>
    </div>
  );
}

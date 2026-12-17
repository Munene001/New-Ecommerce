'use client';

// One page to create or edit a promotion. It holds the form and saves it; each part of the
// promotion is a section in ./sections.
import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Switch from "@/app/components/ui/switch";
import SimpleToast from "@/app/components/ui/simpleToast";
import DashboardSkeleton from "@/app/components/layout/skeletonDash";
import ConfirmModal, { ConfirmRequest } from "../components/confirmModal";
import StateBadge from "../components/stateBadge";
import { checkForm, dropsSavedZones, FormErrors, formFrom, isDirty, PromotionForm } from "./form";
import { EditorData, usePromotionEditor } from "./usePromotionEditor";
import { useLeaveGuard } from "./useLeaveGuard";
import SaveBar from "./saveBar";
import BasicsSection from "./sections/basicsSection";
import LookSection from "./sections/lookSection";
import DeliverySection from "./sections/deliverySection";
import ProductsSection from "./sections/productsSection";

type Toast = { type: 'success' | 'error'; text: string } | null;

interface Props {
  shopId: number;
  shopSlug: string;
  promotionId: number | null; // null = new
  justCreated?: boolean;
}

export default function PromotionEditor({ shopId, shopSlug, promotionId, justCreated = false }: Props) {
  const router = useRouter();
  const { data, loadError, load, save } = usePromotionEditor(shopId, shopSlug, promotionId);
  const [version, setVersion] = useState(0); // a new one resets the form to what was saved
  const [toast, setToast] = useState<Toast>(
    justCreated ? { type: 'success', text: 'Promotion created' } : null
  );
  const closeToast = useCallback(() => setToast(null), []);
  const listHref = `/dashboard/${shopSlug}/promotions`;

  if (loadError) {
    return (
      <div className="p-6 font-[Poppins] text-sm">
        <p className="text-rose-600">{loadError}</p>
        <div className="mt-3 flex gap-4">
          <button onClick={load} className="font-semibold underline">Try again</button>
          <Link href={listHref} className="underline">Back to promotions</Link>
        </div>
      </div>
    );
  }
  if (!data) return <DashboardSkeleton />;

  const handleSave = async (form: PromotionForm): Promise<string | null> => {
    const result = await save(form);
    if (result.error) return result.error;
    if (promotionId === null) {
      router.replace(`${listHref}/${result.id}?created=1`);
      return null;
    }
    await load();
    setVersion((v) => v + 1);
    setToast({ type: 'success', text: 'Changes saved' });
    return null;
  };

  return (
    <>
      <SimpleToast message={toast} onClose={closeToast} />
      <EditorForm key={version} data={data} listHref={listHref} shopSlug={shopSlug} onSave={handleSave} />
    </>
  );
}

interface EditorFormProps {
  data: EditorData;
  shopSlug: string;
  listHref: string;
  onSave: (form: PromotionForm) => Promise<string | null>; // an error, or null
}

function EditorForm({ data, shopSlug, listHref, onSave }: EditorFormProps) {
  const router = useRouter();
  const { promotion, products, normalZones, deliveryEnabled, shopColor } = data;
  const isNew = promotion === null;

  const [saved] = useState(() => formFrom(promotion, normalZones, products, shopColor));
  const [form, setForm] = useState(saved);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);

  const dirty = isDirty(form, saved);

  const update = (changes: Partial<PromotionForm>) => {
    const next = { ...form, ...changes };
    setForm(next);
    setSaveError(null);
    // After a failed save, errors clear as they are fixed
    if (Object.keys(errors).length) setErrors(checkForm(next, products));
  };

  const askToLeave = useCallback((href: string) => setConfirming({
    title: 'Leave without saving?',
    message: 'Your changes to this promotion will be lost.',
    confirmLabel: 'Leave',
    danger: true,
    onConfirm: () => router.push(href),
  }), [router]);
  useLeaveGuard(dirty && !saving, askToLeave);

  const submit = async () => {
    setSaving(true);
    setSaveError(null);
    const error = await onSave(form);
    if (error) {
      setSaveError(error);
      setSaving(false);
    }
    // On success this form is replaced by a fresh one
  };

  const handleSave = () => {
    const found = checkForm(form, products);
    setErrors(found);
    if (Object.keys(found).length) {
      setSaveError('Check the fields marked in red');
      requestAnimationFrame(() =>
        document.querySelector('[data-form-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    if (dropsSavedZones(form, saved)) {
      setConfirming({
        title: form.deliveryMode === 'normal' ? 'Go back to normal zones?' : 'Replace the zones?',
        message: form.deliveryMode === 'normal'
          ? "This promotion's own delivery zones will be deleted."
          : "This promotion's current delivery zones will be deleted, and the new list used instead.",
        confirmLabel: 'Save',
        onConfirm: submit,
      });
      return;
    }
    submit();
  };

  const handleDiscard = () => {
    if (isNew) {
      if (dirty) askToLeave(listHref);
      else router.push(listHref);
      return;
    }
    setForm(saved);
    setErrors({});
    setSaveError(null);
  };

  const section = { form, errors, update };

  return (
    <div className="mx-auto max-w-5xl px-2 py-5 pb-36 font-[Poppins] md:px-4">
      <Link href={listHref} className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-black hover:text-orange-700">
        <ArrowLeft size={16} /> Promotions
      </Link>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="min-w-0 break-words text-xl font-semibold text-black sm:text-2xl">
            {form.name.trim() || (isNew ? 'New promotion' : 'Promotion')}
          </h1>
          {promotion && <StateBadge state={promotion.state} />}
        </div>
        <Switch checked={form.active} onCheckedChange={(active) => update({ active })}
          label={form.active ? 'On' : 'Off'}
          description={form.active ? 'Runs on its dates' : 'Saved, but customers never see it'} />
      </div>

      <div className="space-y-4">
        <BasicsSection {...section} />
        <LookSection {...section} shopColor={shopColor} />
        <DeliverySection {...section} normalZones={normalZones} deliveryEnabled={deliveryEnabled}
          settingsHref={`/dashboard/${shopSlug}/payments/delivery`} />
        <ProductsSection {...section} products={products} />
      </div>

      {(isNew || dirty) && (
        <SaveBar isNew={isNew} saving={saving} error={saveError} onDiscard={handleDiscard} onSave={handleSave} />
      )}
      <ConfirmModal request={confirming} onClose={() => setConfirming(null)} />
    </div>
  );
}

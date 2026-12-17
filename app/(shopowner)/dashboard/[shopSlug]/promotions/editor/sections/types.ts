import type { FormErrors, PromotionForm } from "../form";

/** What every section gets. A new section = a component with these props, added to promotionEditor. */
export interface SectionProps {
  form: PromotionForm;
  errors: FormErrors;
  update: (changes: Partial<PromotionForm>) => void;
}

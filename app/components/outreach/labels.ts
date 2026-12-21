import type { ContactType, LeadStatus } from "@/lib/outreach/leads";

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  interested: "Interested",
  signed_up: "Signed up",
  not_interested: "Not interested",
};

export const STATUS_STYLES: Record<LeadStatus, string> = {
  new: "bg-orange-50 text-orange-700 border-orange-200",
  contacted: "bg-blue-50 text-blue-700 border-blue-200",
  interested: "bg-purple-50 text-purple-700 border-purple-200",
  signed_up: "bg-green-50 text-green-700 border-green-200",
  not_interested: "bg-gray-100 text-gray-600 border-gray-200",
};

// 254712345678 -> 0712 345 678; https://instagram.com/x -> instagram.com/x
export function contactLabel(type: ContactType, contact: string): string {
  if (type === "link") return contact.replace(/^https:\/\//, "");
  return `0${contact.slice(3, 6)} ${contact.slice(6, 9)} ${contact.slice(9)}`;
}

export function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-KE", {
    timeZone: "UTC", weekday: "short", day: "numeric", month: "short",
  });
}

export function timeLabel(ms: number): string {
  return new Date(ms).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric" });
}

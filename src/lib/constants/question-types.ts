import { CircleDot, ListChecks, PenLine, Stethoscope, type LucideIcon } from "lucide-react";
import type { QuestionKind } from "@/lib/question-types";

interface TypeMeta {
  label: string;
  icon: LucideIcon;
  /** Tailwind classes using the --color-* tokens from globals.css (adjusted per theme). */
  text: string;
  border: string;
}

export const TYPE_FILTER_META: Record<QuestionKind, TypeMeta> = {
  QCM: { label: "QCM", icon: ListChecks, text: "text-qcm", border: "border-l-qcm" },
  QCS: { label: "QCS", icon: CircleDot, text: "text-qcs", border: "border-l-qcs" },
  QROC: { label: "QROC", icon: PenLine, text: "text-qroc", border: "border-l-qroc" },
  CAS_CLINIQUE: { label: "Cas clinique", icon: Stethoscope, text: "text-cas-clinique", border: "border-l-cas-clinique" },
};

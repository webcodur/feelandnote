import type { ReactNode } from "react";
import { RecordsPending } from "@/components/shared/PagePending";
import Lane from "@/components/ui/pending/Lane";

export default function RecordsLayout({ children }: { children: ReactNode }) {
  return <Lane fallback={<RecordsPending />}>
    {children}
  </Lane>;
}

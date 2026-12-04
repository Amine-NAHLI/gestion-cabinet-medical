"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { archiveStaleQueueVisits } from "@/actions/patients";

export default function ArchiveStaleVisitsButton({ count }: { count: number }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleArchive = async () => {
    setLoading(true);
    try {
      await archiveStaleQueueVisits();
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleArchive}
      disabled={loading}
      className="px-3 py-1.5 rounded-lg bg-amber-900 hover:bg-amber-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 shrink-0"
    >
      {loading ? "Clôture..." : `Clôturer (${count})`}
    </button>
  );
}

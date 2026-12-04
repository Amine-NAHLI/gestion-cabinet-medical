"use client";

import { doctorCallPatient } from "@/actions/patients";
import { useState } from "react";
import { motion } from "framer-motion";

export default function DoctorCallButton({
  visitId,
  isCalling = false,
}: {
  visitId: number;
  isCalling?: boolean;
}) {
  const [loading, setLoading] = useState(false);

  async function handleCall() {
    setLoading(true);
    try {
      const result = await doctorCallPatient(visitId);
      if (!result.success) alert(result.error || "Appel impossible.");
    } catch {
      alert("Appel impossible.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={handleCall}
      disabled={loading || isCalling}
      className={`px-3.5 py-2 rounded-lg font-semibold text-xs tracking-wide transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-75 ${
        isCalling
          ? "bg-amber-100 text-amber-800 border border-amber-300 animate-pulse"
          : "bg-slate-900 hover:bg-slate-800 text-white"
      }`}
      title="Notifier l'assistante pour faire entrer ce patient"
    >
      <span className="material-symbols-outlined text-[16px]">
        {isCalling ? "ring_volume" : "notifications_active"}
      </span>
      <span>{loading ? "Appel..." : isCalling ? "Appel en cours..." : "Appeler le patient"}</span>
    </motion.button>
  );
}

"use client";

import { useState } from "react";
import { transformAppointmentToVisit } from "@/actions/appointments";
import { motion } from "framer-motion";

export default function TransformAppointmentButton({
  appointmentId,
  patientId,
  variant = "default",
}: {
  appointmentId: number;
  patientId: number;
  variant?: "default" | "dashboard";
}) {
  const [loading, setLoading] = useState(false);
  const [isControl, setIsControl] = useState(false);

  async function handleTransform() {
    setLoading(true);
    try {
      const result = await transformAppointmentToVisit(appointmentId, patientId, isControl);
      if (!result.success) alert(result.error || "Admission impossible.");
    } catch {
      alert("Admission impossible.");
    } finally {
      setLoading(false);
    }
  }

  if (variant === "dashboard") {
    return (
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setIsControl((prev) => !prev)}
          className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
            isControl
              ? "bg-sky-50 text-sky-800 border-sky-300"
              : "bg-white text-slate-500 border-slate-200 hover:text-slate-800"
          }`}
          title="Marquer cette visite comme un contrôle (0 DH par défaut)"
        >
          Contrôle
        </button>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleTransform}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
          title="Enregistrer l'arrivée et faire entrer en salle d'attente"
        >
          <span className="material-symbols-outlined text-[16px]">how_to_reg</span>
          <span>{loading ? "Admission..." : "Patient arrivé"}</span>
        </motion.button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => setIsControl((prev) => !prev)}
        className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
          isControl
            ? "bg-sky-50 text-sky-800 border-sky-300"
            : "bg-white text-slate-500 border-slate-200 hover:text-slate-800"
        }`}
        title="Marquer cette visite comme un contrôle (0 DH par défaut)"
      >
        Contrôle
      </button>
      <motion.button 
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={handleTransform}
        disabled={loading}
        className="bg-indigo-50 border border-indigo-200/80 hover:bg-indigo-600 hover:text-white text-indigo-700 px-4 py-2 rounded-xl font-bold text-xs tracking-wide uppercase transition-all shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
        title="Transférer vers la salle d'attente d'aujourd'hui"
      >
        <span className="material-symbols-outlined text-base">login</span>
        {loading ? "Transfert..." : "Admettre aujourd'hui"}
      </motion.button>
    </div>
  );
}

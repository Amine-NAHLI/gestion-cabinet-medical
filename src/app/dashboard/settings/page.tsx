import { redirect } from "next/navigation";
import { getClinicSettings } from "@/actions/settings";
import { getPlatformSettings } from "@/actions/platform";
import { getSubstituteSettings } from "@/actions/substitute";
import { canAccessArea, getClinicActor } from "@/lib/clinicActor";
import SettingsClient from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const actor = await getClinicActor();
  if (!actor) redirect("/login");

  const settings = await getClinicSettings();
  if (
    !canAccessArea(actor, "canAccessSettings") ||
    (actor.role === "assistant" && settings.secretaryPermissions?.canAccessSettings === false)
  ) {
    redirect("/dashboard");
  }

  const role = actor.role;
  const isSubstitute = Boolean(actor.isSubstitute);

  const [platform, substituteSettings] = await Promise.all([
    getPlatformSettings(),
    role === "doctor" && !isSubstitute ? getSubstituteSettings() : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          Paramètres
        </h1>
        <p className="text-slate-500 text-sm mt-0.5">
          {isSubstitute
            ? "Sécurité de votre compte et modification de votre mot de passe."
            : role === "doctor"
            ? "Coordonnées du cabinet, champs de la fiche consultation, modèle d'ordonnance et sécurité."
            : "Informations du cabinet et modification de votre mot de passe."}
        </p>
      </div>

      <SettingsClient
        role={role}
        isSubstitute={isSubstitute}
        initialSubstitute={substituteSettings}
        initialSettings={{
          clinicName: settings.clinicName,
          doctorName: settings.doctorName,
          specialty: settings.specialty,
          phone: settings.phone,
          email: settings.email,
          address: settings.address,
          city: settings.city,
          avatarUrl: (settings as any).avatarUrl || null,
          bio: (settings as any).bio || "",
          orderNumber: settings.orderNumber,
          taxId: settings.taxId,
          defaultFee: settings.defaultFee as string | null,
          consultationFields: settings.consultationFields,
          prescriptionTemplateUrl: settings.prescriptionTemplateUrl,
          prescriptionTemplateName: settings.prescriptionTemplateName,
          prescriptionTemplateLayout: settings.prescriptionTemplateLayout,
          prescriptionPaperType: (settings as any).prescriptionPaperType || "with_header",
          prescriptionPaperSize: (settings as any).prescriptionPaperSize || "a5",
          prescriptionPrintOptions: (settings as any).prescriptionPrintOptions || null,
          secretaryPermissions: (settings as any).secretaryPermissions || null,
          subscription: (settings as any).subscription || null,
          supportWhatsapp: platform.supportWhatsapp,
          supportWhatsappMessage: platform.supportWhatsappMessage,
          supportEmail: platform.supportEmail,
        }}
      />
    </div>
  );
}

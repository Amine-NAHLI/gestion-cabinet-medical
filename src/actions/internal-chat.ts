"use server";

import { db } from "@/db";
import { clinicMessages, clinics, users } from "@/db/schema";
import { eq, and, desc, ne } from "drizzle-orm";
import { getClinicActor } from "@/lib/clinicActor";
import { emitClinicEvent } from "@/lib/realtimeBus";

const DEFAULT_DOCTOR_QUICK_MESSAGES = [
  "Faites entrer le patient suivant",
  "Merci de préparer le dossier",
  "J'ai environ 10 min de retard",
  "Patient à préparer pour soins",
];

const DEFAULT_ASSISTANT_QUICK_MESSAGES = [
  "Le patient de l'heure est en salle",
  "Appel urgent en attente au standard",
  "Une urgence s'est présentée à l'accueil",
  "Dossier patient prêt sur votre bureau",
];

export async function getInternalChatData() {
  const actor = await getClinicActor();
  if (!actor) return null;

  const role = actor.role;
  const clinicId = actor.clinicId;

  // 1. Récupérer les 80 messages les plus récents du cabinet (dans l'ordre chronologique)
  const messages = (
    await db
      .select()
      .from(clinicMessages)
      .where(eq(clinicMessages.clinicId, clinicId))
      .orderBy(desc(clinicMessages.createdAt))
      .limit(80)
  ).reverse();

  // 2. Récupérer les raccourcis personnalisés du cabinet pour le rôle actuel
  const [clinic] = await db
    .select({
      quickMessagesDoctor: clinics.quickMessagesDoctor,
      quickMessagesAssistant: clinics.quickMessagesAssistant,
    })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .limit(1);

  let quickMessages: string[] = [];
  if (role === "doctor") {
    quickMessages = Array.isArray(clinic?.quickMessagesDoctor) && clinic.quickMessagesDoctor.length > 0
      ? (clinic.quickMessagesDoctor as string[])
      : DEFAULT_DOCTOR_QUICK_MESSAGES;
  } else {
    quickMessages = Array.isArray(clinic?.quickMessagesAssistant) && clinic.quickMessagesAssistant.length > 0
      ? (clinic.quickMessagesAssistant as string[])
      : DEFAULT_ASSISTANT_QUICK_MESSAGES;
  }

  // 3. Calculer les non-lus pour l'utilisateur actuel (messages envoyés par l'autre rôle et non lus)
  const unreadCount = messages.filter((m) => m.senderRole !== role && !m.isRead).length;

  return {
    messages: messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      senderName: m.senderName,
      senderRole: m.senderRole,
      content: m.content,
      isRead: m.isRead,
      createdAt: m.createdAt.toISOString(),
      isMe: m.senderId === actor.id,
    })),
    quickMessages,
    unreadCount,
    currentUserId: actor.id,
    currentRole: role,
  };
}

export async function sendInternalMessage(content: string) {
  const actor = await getClinicActor();
  if (!actor) return { success: false, error: "Non autorisé" };

  const text = content.trim();
  if (!text) return { success: false, error: "Message vide" };

  const clinicId = actor.clinicId;
  const userId = actor.id;
  const userName = actor.name || (actor.role === "doctor" ? "Médecin" : "Assistante");
  const userRole = actor.role;

  const [created] = await db
    .insert(clinicMessages)
    .values({
      clinicId,
      senderId: userId,
      senderName: userName,
      senderRole: userRole,
      content: text,
      isRead: false,
    })
    .returning();

  emitClinicEvent(clinicId, "chat");

  return {
    success: true,
    message: {
      id: created.id,
      senderId: created.senderId,
      senderName: created.senderName,
      senderRole: created.senderRole,
      content: created.content,
      isRead: created.isRead,
      createdAt: created.createdAt.toISOString(),
      isMe: true,
    },
  };
}

export async function markInternalMessagesAsRead() {
  const actor = await getClinicActor();
  if (!actor) return { success: false };

  const role = actor.role;
  const clinicId = actor.clinicId;

  // Marquer comme lus uniquement les messages reçus de l'autre rôle
  await db
    .update(clinicMessages)
    .set({ isRead: true })
    .where(
      and(
        eq(clinicMessages.clinicId, clinicId),
        ne(clinicMessages.senderRole, role),
        eq(clinicMessages.isRead, false)
      )
    );

  emitClinicEvent(clinicId, "chat");

  return { success: true };
}

export async function clearInternalMessages() {
  const actor = await getClinicActor();
  if (!actor) return { success: false, error: "Non autorisé" };

  const clinicId = actor.clinicId;
  await db.delete(clinicMessages).where(eq(clinicMessages.clinicId, clinicId));
  emitClinicEvent(clinicId, "chat");

  return { success: true };
}

export async function saveQuickMessages(messages: string[]) {
  const actor = await getClinicActor();
  if (!actor) return { success: false, error: "Non autorisé" };

  const role = actor.role;
  const clinicId = actor.clinicId;

  const sanitized = messages
    .map((m) => m.trim())
    .filter((m) => m.length > 0)
    .slice(0, 15); // Max 15 raccourcis

  if (role === "doctor") {
    await db
      .update(clinics)
      .set({ quickMessagesDoctor: sanitized })
      .where(eq(clinics.id, clinicId));
  } else {
    await db
      .update(clinics)
      .set({ quickMessagesAssistant: sanitized })
      .where(eq(clinics.id, clinicId));
  }

  return { success: true, quickMessages: sanitized };
}

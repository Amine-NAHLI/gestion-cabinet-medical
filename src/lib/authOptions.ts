import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/db";
import { users, clinics } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const userArray = await db.select().from(users).where(eq(users.email, credentials.email));
        const user = userArray[0];

        if (!user) return null;
        if (user.status === "suspended") return null;

        // Vérification stricte de l'expiration pour un médecin remplaçant
        // (Avant startDate, l'utilisateur peut se connecter mais son espace reste verrouillé dans le dashboard)
        if (user.isSubstitute) {
          const now = new Date();
          if (user.substituteEndDate) {
            const end = new Date(user.substituteEndDate);
            end.setHours(23, 59, 59, 999);
            if (now > end) {
              throw new Error("Votre période de remplacement est arrivée à expiration.");
            }
          }
        }

        const passwordsMatch = await bcrypt.compare(credentials.password, user.password);

        if (passwordsMatch) {
          // Récupérer le slug du cabinet pour le sous-domaine dynamique
          let clinicSlug: string | null = null;
          if (user.clinicId) {
            const clinicArray = await db
              .select({ slug: clinics.slug })
              .from(clinics)
              .where(eq(clinics.id, user.clinicId))
              .limit(1);
            clinicSlug = clinicArray[0]?.slug || null;
          }

          return {
            id: user.id.toString(),
            email: user.email,
            name: user.name,
            role: user.role,
            clinicId: user.clinicId,
            clinicSlug,
            isSubstitute: Boolean(user.isSubstitute),
            substitutePermissions: user.substitutePermissions || null,
            substituteStartDate: user.substituteStartDate ? user.substituteStartDate.toISOString() : null,
            substituteEndDate: user.substituteEndDate ? user.substituteEndDate.toISOString() : null,
          };
        }

        return null;
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as any).id;
        token.role = (user as any).role;
        token.clinicId = (user as any).clinicId;
        token.clinicSlug = (user as any).clinicSlug;
        token.isSubstitute = Boolean((user as any).isSubstitute);
        token.substitutePermissions = (user as any).substitutePermissions || null;
        token.substituteStartDate = (user as any).substituteStartDate || null;
        token.substituteEndDate = (user as any).substituteEndDate || null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.clinicId = token.clinicId as number | null;
        session.user.clinicSlug = token.clinicSlug as string | null;
        (session.user as any).isSubstitute = Boolean(token.isSubstitute);
        (session.user as any).substitutePermissions = token.substitutePermissions || null;
        (session.user as any).substituteStartDate = token.substituteStartDate || null;
        (session.user as any).substituteEndDate = token.substituteEndDate || null;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      try {
        const parsed = new URL(url);
        // Autoriser la navigation cross-subdomain sur .toncabinet.me
        if (parsed.hostname.endsWith("toncabinet.me") || parsed.hostname.includes("vercel.app")) {
          return url;
        }
      } catch {
        // url relative
      }

      if (url.startsWith("/")) {
        return `${baseUrl}${url}`;
      }

      return baseUrl;
    }
  },
  cookies: {
    sessionToken: {
      name:
        process.env.NEXTAUTH_URL?.startsWith("https://") || Boolean(process.env.VERCEL)
          ? "__Secure-next-auth.session-token"
          : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure:
          process.env.NEXTAUTH_URL?.startsWith("https://") || Boolean(process.env.VERCEL),
        // Partage la session entre toncabinet.me et *.toncabinet.me uniquement si déployé sur toncabinet.me
        domain: process.env.NEXTAUTH_URL?.includes("toncabinet.me")
          ? ".toncabinet.me"
          : undefined,
      },
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET,
};

import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth";
import { ProfileView } from "./view";

export const metadata: Metadata = { title: "Player Profile" };

export default async function ProfilePage() {
  const { user } = await requireStudent();
  return <ProfileView userId={user.id} />;
}

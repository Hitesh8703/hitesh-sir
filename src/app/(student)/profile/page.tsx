import type { Metadata } from "next";
import { requireStudent } from "@/lib/auth";
import { VisitBeacon } from "@/components/accolades";
import { SmallMark } from "@/components/small-mark";
import { interactionToken } from "@/lib/accolades/enigma";
import { recordVisitLater } from "@/lib/accolades/tracking";
import { ProfileView } from "./view";

export const metadata: Metadata = { title: "Player Profile" };

export default async function ProfilePage() {
  const { user } = await requireStudent();
  await recordVisitLater(user.id, "p");
  return (
    <>
      <ProfileView userId={user.id} />
      <SmallMark token={interactionToken(user.id, "mark", "c")} />
      <VisitBeacon token={interactionToken(user.id, "page", "p")} target="p" />
    </>
  );
}

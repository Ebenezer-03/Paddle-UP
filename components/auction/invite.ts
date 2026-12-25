import { toast } from "@/components/ui/Toaster";

export async function copyInvite(code: string) {
  const url = `${location.origin}/room/${code}`;
  try {
    await navigator.clipboard.writeText(url);
    toast("Invite link copied.", "good");
  } catch {
    toast(`Share this link: ${url}`);
  }
}

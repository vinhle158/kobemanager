import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { AiChatView } from "@/components/AiChatView";

export default async function ChatPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <AppShell
      user={session}
      title="Trợ lý KOBE AI"
      subtitle="Nhập liệu & tra cứu nhanh bằng tiếng Việt tự nhiên"
    >
      <AiChatView user={session} />
    </AppShell>
  );
}

import AuthGuard from "@/src/@modules/auth/components/AuthGuard";
import UserSection from "@/src/@modules/dashboard/user/UserSection";
export default function Page() {
  return (
    <AuthGuard>
      <UserSection section="recordings" />
    </AuthGuard>
  );
}

import { login } from "@/app/actions";
import { ActionForm, Input } from "@/components/form";
export const metadata = { title: "Logga in" };
export default function Login() {
  return (
    <div className="mx-auto max-w-sm space-y-5 pt-6">
      <h1>Logga in</h1>
      <ActionForm action={login} submit="Logga in" pending="Loggar in …">
        <Input name="password" type="password" label="Lösenord till appen" autoComplete="current-password" autoFocus />
      </ActionForm>
    </div>
  );
}

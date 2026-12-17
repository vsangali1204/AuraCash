import { useMutation } from "@apollo/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, AlertCircle } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { z } from "zod";
import { AuthShell } from "@/components/Layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { RESET_PASSWORD_MUTATION } from "@/graphql/queries/auth";

const schema = z
  .object({
    newPassword: z.string().min(8, "Mínimo de 8 caracteres"),
    confirmPassword: z.string().min(1, "Confirme a senha"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
  });

type FormData = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid") ?? "";
  const token = searchParams.get("token") ?? "";

  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema), mode: "onBlur" });

  const [resetPassword, { loading }] = useMutation(RESET_PASSWORD_MUTATION, {
    onCompleted: () => setDone(true),
    onError: (error) => {
      const message = error.message || "Link inválido ou expirado";
      setFormError(message);
      toast.error(message);
    },
  });

  const onSubmit = (data: FormData) => {
    setFormError(null);
    resetPassword({ variables: { uid, token, newPassword: data.newPassword } });
  };

  const isInvalidLink = !uid || !token;

  return (
    <AuthShell subtitle="Controle financeiro pessoal">
      {isInvalidLink ? (
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <AlertCircle className="h-12 w-12 text-negative" />
          </div>
          <h2 className="font-display text-lg font-semibold text-fg">Link inválido</h2>
          <p className="text-sm text-fg-secondary">
            Este link de redefinição é inválido. Solicite um novo link.
          </p>
          <Link to="/forgot-password">
            <Button className="w-full mt-2" size="lg">
              Solicitar novo link
            </Button>
          </Link>
        </div>
      ) : done ? (
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <CheckCircle className="h-12 w-12 text-positive" />
          </div>
          <h2 className="font-display text-lg font-semibold text-fg">Senha redefinida!</h2>
          <p className="text-sm text-fg-secondary">
            Sua senha foi alterada com sucesso. Faça login com a nova senha.
          </p>
          <Link to="/login">
            <Button className="w-full mt-2" size="lg">
              Fazer login
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-fg">Nova senha</h2>
            <p className="mt-1 text-sm text-fg-secondary">
              Escolha uma senha segura com pelo menos 8 caracteres.
            </p>
          </div>

          <Input
            label="Nova senha"
            type="password"
            placeholder="••••••••"
            autoFocus
            error={errors.newPassword?.message}
            {...register("newPassword")}
          />
          <Input
            label="Confirmar senha"
            type="password"
            placeholder="••••••••"
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
          />

          {formError && <p className="text-sm text-negative">{formError}</p>}

          <Button type="submit" className="w-full" loading={loading} size="lg">
            Redefinir senha
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

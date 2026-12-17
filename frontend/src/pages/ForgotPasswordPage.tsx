import { useMutation } from "@apollo/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { z } from "zod";
import { AuthShell } from "@/components/Layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { REQUEST_PASSWORD_RESET_MUTATION } from "@/graphql/queries/auth";

const schema = z.object({
  email: z.string().email("E-mail inválido"),
});

type FormData = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const [requestReset, { loading }] = useMutation(REQUEST_PASSWORD_RESET_MUTATION, {
    onCompleted: () => setSent(true),
    onError: (error) => toast.error(error.message || "Erro ao enviar e-mail"),
  });

  const onSubmit = (data: FormData) => {
    requestReset({ variables: { email: data.email } });
  };

  return (
    <AuthShell subtitle="Controle financeiro pessoal">
      {sent ? (
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <CheckCircle className="h-12 w-12 text-positive" />
          </div>
          <h2 className="font-display text-lg font-semibold text-fg">E-mail enviado!</h2>
          <p className="text-sm text-fg-secondary">
            Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.
            Verifique também sua caixa de spam.
          </p>
          <Link to="/login">
            <Button variant="secondary" className="w-full mt-2" size="lg">
              Voltar ao login
            </Button>
          </Link>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="text-sm text-brand-soft hover:text-fg hover:underline underline-offset-4 transition-colors"
          >
            Tentar outro e-mail
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-fg">Redefinir senha</h2>
            <p className="mt-1 text-sm text-fg-secondary">
              Informe seu e-mail e enviaremos um link para redefinir sua senha.
            </p>
          </div>

          <Input
            label="E-mail"
            type="email"
            placeholder="seu@email.com"
            autoFocus
            error={errors.email?.message}
            {...register("email")}
          />

          <Button type="submit" className="w-full" loading={loading} size="lg">
            Enviar link
          </Button>

          <div className="text-center">
            <Link
              to="/login"
              className="text-sm text-brand-soft hover:text-fg hover:underline underline-offset-4 transition-colors"
            >
              Voltar ao login
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

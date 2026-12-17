import { useMutation } from "@apollo/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthShell } from "@/components/Layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { LOGIN_MUTATION } from "@/graphql/queries/auth";
import { useAuthStore } from "@/store/authStore";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { z } from "zod";

const schema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(1, "Senha obrigatória"),
  rememberMe: z.boolean().optional(),
});

type FormData = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { rememberMe: false } });

  const rememberMe = watch("rememberMe");

  const [loginMutation, { loading }] = useMutation(LOGIN_MUTATION, {
    onCompleted: (data) => {
      const { accessToken, refreshToken, user } = data.login;
      login(accessToken, refreshToken, user, rememberMe);
      navigate("/");
    },
    onError: (error) => {
      const message = error.message || "Erro ao fazer login";
      setFormError(message);
      toast.error(message);
    },
  });

  const onSubmit = (data: FormData) => {
    setFormError(null);
    loginMutation({ variables: { input: { email: data.email, password: data.password } } });
  };

  return (
    <AuthShell subtitle="Clareza para decidir melhor sobre seu dinheiro">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5"
      >
        <h2 className="font-display text-lg font-semibold text-fg">Entrar na conta</h2>

        <Input
          label="E-mail"
          type="email"
          placeholder="seu@email.com"
          autoComplete="email"
          autoFocus
          error={errors.email?.message}
          {...register("email")}
        />
        <Input
          label="Senha"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />

        {formError && <p className="text-sm text-negative">{formError}</p>}

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="h-5 w-5 rounded-md border-line-strong bg-canvas accent-brand"
              {...register("rememberMe")}
            />
            <span className="text-sm text-fg-secondary">Manter conectado</span>
          </label>
          <Link
            to="/forgot-password"
            className="text-sm text-brand-soft hover:text-fg hover:underline underline-offset-4 transition-colors"
          >
            Esqueceu a senha?
          </Link>
        </div>

        <Button type="submit" className="w-full" loading={loading} size="lg">
          Entrar
        </Button>

        <div className="border-t border-line pt-4">
          <p className="text-center text-sm text-fg-secondary mb-3">Não tem conta ainda?</p>
          <Link to="/register">
            <Button type="button" variant="secondary" className="w-full" size="lg">
              Criar conta grátis
            </Button>
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

import { ShieldCheck } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { supabase } from '@/data/supabase/client'
import { refreshAuth, signOut, useAuth } from './auth-store'
import { authErrorMessage, passwordProblem } from './auth-rules'

function AuthLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md">
        {/* Back to the landing page ("/"), outside the app's router. */}
        <a href="/" className="mb-8 flex w-fit items-center gap-2 rounded-lg" aria-label="Trilha, página inicial">
          <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-primary font-bold text-primary-foreground">
            T
          </span>
          <span className="text-xl font-bold tracking-tight">Trilha</span>
        </a>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {intro && <div className="mt-2 text-muted-foreground">{intro}</div>}
        <div className="mt-6 rounded-xl border bg-card p-6">{children}</div>
      </div>
    </main>
  )
}

type Mode = 'signIn' | 'signUp' | 'forgot'

/** The landing links to /app/?modo=entrar or /app/?modo=criar-conta to open the right form. */
function modeFromUrl(): Mode {
  return new URLSearchParams(window.location.search).get('modo') === 'criar-conta' ? 'signUp' : 'signIn'
}

/** Signed out: sign in, create an account or ask for a reset link. */
export function SignedOutScreen() {
  const [mode, setMode] = useState<Mode>(modeFromUrl)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string; form?: string }>({})
  const [sent, setSent] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function go(next: Mode) {
    setMode(next)
    setErrors({})
    setSent(null)
    setPassword('')
    setConfirm('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = email.trim().toLowerCase()
    const next: typeof errors = {}
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) next.email = 'Digite um e-mail válido.'
    if (mode === 'signIn' && !password) next.password = 'Digite sua senha.'
    if (mode === 'signUp') {
      const problem = passwordProblem(password, clean)
      if (problem) next.password = problem
      if (confirm !== password) next.confirm = 'As senhas não conferem.'
    }
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      const auth = supabase().auth
      // E-mail links come back to the app, not the landing (the landing forwards them anyway: public/landing-redirect.js).
      const redirectTo = `${window.location.origin}/app/`
      if (mode === 'signIn') {
        const { error } = await auth.signInWithPassword({ email: clean, password })
        if (error) setErrors({ form: authErrorMessage(error) })
      } else if (mode === 'signUp') {
        const { error } = await auth.signUp({ email: clean, password, options: { emailRedirectTo: redirectTo } })
        // Same answer whether or not the e-mail already has an account (no account enumeration).
        if (error) setErrors({ form: authErrorMessage(error) })
        else setSent(`Se ${clean} puder ser cadastrado, enviamos um link de confirmação. Abra o link e depois entre com sua senha.`)
      } else {
        const { error } = await auth.resetPasswordForEmail(clean, { redirectTo })
        if (error) setErrors({ form: authErrorMessage(error) })
        else setSent(`Se existir uma conta com ${clean}, enviamos um link para criar uma nova senha.`)
      }
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'signIn' ? 'Entre na sua conta' : mode === 'signUp' ? 'Crie sua conta' : 'Esqueceu a senha?'
  return (
    <AuthLayout
      title={title}
      intro={
        mode === 'signUp'
          ? 'Seus dados financeiros ficam protegidos por senha e por um código do aplicativo autenticador a cada entrada.'
          : mode === 'forgot'
            ? 'Enviamos um link para você criar uma nova senha. O código do autenticador continua sendo pedido.'
            : undefined
      }
    >
      {sent ? (
        <div role="status" className="grid gap-4">
          <p>{sent}</p>
          <Button variant="outline" onClick={() => go('signIn')}>
            Voltar para a entrada
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <Field label="E-mail" error={errors.email}>
            {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />}
          </Field>
          {mode !== 'forgot' && (
            <Field
              label="Senha"
              error={errors.password}
              hint={mode === 'signUp' ? 'Pelo menos 12 caracteres. Uma frase longa é mais segura e fácil de lembrar.' : undefined}
            >
              {(p) => (
                <Input
                  {...p}
                  type="password"
                  autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
          )}
          {mode === 'signUp' && (
            <Field label="Repita a senha" error={errors.confirm}>
              {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
            </Field>
          )}
          {errors.form && (
            <p role="alert" className="text-sm text-negative">
              {errors.form}
            </p>
          )}
          <Button type="submit" className="h-10" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'signIn' ? 'Entrar' : mode === 'signUp' ? 'Criar conta' : 'Enviar link'}
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            {mode === 'signIn' ? (
              <>
                <button type="button" className="text-primary hover:underline" onClick={() => go('signUp')}>
                  Criar conta
                </button>
                <button type="button" className="text-muted-foreground hover:underline" onClick={() => go('forgot')}>
                  Esqueci a senha
                </button>
              </>
            ) : (
              <button type="button" className="text-primary hover:underline" onClick={() => go('signIn')}>
                Já tenho conta
              </button>
            )}
          </div>
        </form>
      )}
    </AuthLayout>
  )
}

function CodeForm({ onCode, label, busy }: { onCode: (code: string) => Promise<string | null>; label: string; busy?: boolean }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError('O código tem 6 números.')
    setSending(true)
    const problem = await onCode(code)
    setSending(false)
    if (problem) {
      setError(problem)
      setCode('')
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label={label} error={error}>
        {(p) => (
          <Input
            {...p}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="tabular text-center text-lg tracking-[0.4em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
        )}
      </Field>
      <Button type="submit" className="h-10" disabled={sending || busy}>
        {sending ? 'Verificando…' : 'Confirmar'}
      </Button>
      <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => void signOut()}>
        Sair e entrar com outra conta
      </button>
    </form>
  )
}

interface Enrollment {
  factorId: string
  qr: string
  secret: string
  createdAt: Date
}
let pendingEnroll: Promise<Enrollment> | null = null

/** One enrollment per screen visit, even under StrictMode's double effects; stale unverified factors are removed. */
function enrollTotp(): Promise<Enrollment> {
  pendingEnroll ??= (async () => {
    const mfa = supabase().auth.mfa
    const { data: factors } = await mfa.listFactors()
    for (const f of factors?.all ?? []) if (f.status === 'unverified') await mfa.unenroll({ factorId: f.id })
    // Issuer "Trilha" is the name the authenticator app shows; friendlyName must be unique per user.
    const { data, error } = await mfa.enroll({ factorType: 'totp', issuer: 'Trilha', friendlyName: `Trilha ${new Date().toISOString()}` })
    if (error || !data) throw error ?? new Error('enroll')
    return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, createdAt: new Date() }
  })().finally(() => {
    setTimeout(() => (pendingEnroll = null), 1000)
  })
  return pendingEnroll
}

/** First login: register an authenticator app (TOTP). Mandatory: the app stays closed without it. */
export function MfaEnrollScreen() {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    enrollTotp().then(setEnrollment, () => setFailed(true))
  }, [round])
  const regenerate = () => {
    setEnrollment(null)
    setRound((r) => r + 1)
  }

  return (
    <AuthLayout
      title="Proteja sua conta com um segundo fator"
      intro="Obrigatório no Trilha. Instale um aplicativo autenticador (Google Authenticator, Microsoft Authenticator, 1Password, Authy…) e escaneie o código."
    >
      {failed ? (
        <div className="grid gap-4">
          <p role="alert" className="text-negative">
            Não foi possível iniciar o cadastro do autenticador. Confira se o MFA está ligado no projeto do Supabase e tente de novo.
          </p>
          <Button onClick={() => window.location.reload()}>Tentar de novo</Button>
        </div>
      ) : !enrollment ? (
        <p role="status">Preparando…</p>
      ) : (
        <div className="grid gap-5">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Escaneie o QR code abaixo (gerado às {enrollment.createdAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}).</li>
            <li>Digite o código que aparece na entrada nova. Não recarregue a página antes de confirmar: isso gera outro QR code.</li>
          </ol>
          <div className="grid place-items-center rounded-lg border bg-white p-4">
            <img src={enrollment.qr} alt="QR code para cadastrar o Trilha no aplicativo autenticador" className="size-48" />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Não consegue escanear? Digite a chave</summary>
            <code className="mt-2 block rounded-md bg-muted p-2 font-mono text-xs break-all select-all">{enrollment.secret}</code>
          </details>
          <CodeForm
            label="Código de 6 números mostrado no aplicativo"
            onCode={async (code) => {
              const { error } = await supabase().auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code })
              if (error) {
                if (error.code === 'mfa_factor_not_found') return 'Este QR code expirou. Toque em "Gerar outro QR code" e escaneie de novo.'
                return `${authErrorMessage(error)} Confira se está usando a entrada do Trilha criada agora e se o celular está com data e hora automáticas.`
              }
              toast.success('Autenticador cadastrado. Ele será pedido a cada entrada.')
              await refreshAuth()
              return null
            }}
          />
          <Button variant="ghost" size="sm" onClick={regenerate}>
            Gerar outro QR code
          </Button>
        </div>
      )}
    </AuthLayout>
  )
}

/** Every login: the TOTP code turns the session into aal2. */
export function MfaChallengeScreen() {
  const email = useAuth((s) => s.session?.user.email)
  return (
    <AuthLayout
      title="Digite o código do autenticador"
      intro={
        <>
          Abra o aplicativo autenticador e digite o código do Trilha{email ? <> para {email}</> : null}.
        </>
      }
    >
      <CodeForm
        label="Código de 6 números"
        onCode={async (code) => {
          const mfa = supabase().auth.mfa
          const { data } = await mfa.listFactors()
          const factor = data?.totp.find((f) => f.status === 'verified')
          if (!factor) return 'Nenhum autenticador cadastrado. Saia e entre de novo.'
          const { error } = await mfa.challengeAndVerify({ factorId: factor.id, code })
          if (error)
            return `${authErrorMessage(error)} Se o aplicativo tem mais de uma entrada do Trilha, tente as outras: só a que foi confirmada no cadastro vale.`
          await refreshAuth()
          return null
        }}
      />
      <p className="mt-4 text-xs text-muted-foreground">
        Perdeu o acesso ao autenticador? Por segurança não há recuperação automática: o responsável pelo projeto precisa remover o fator
        no painel do Supabase depois de confirmar sua identidade.
      </p>
    </AuthLayout>
  )
}

/** Came from a reset link: set the new password (already at aal2, so the old password is not enough to hijack). */
export function NewPasswordScreen() {
  const email = useAuth((s) => s.session?.user.email ?? '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    const problem = passwordProblem(password, email)
    if (problem) next.password = problem
    if (confirm !== password) next.confirm = 'As senhas não conferem.'
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    const { error } = await supabase().auth.updateUser({ password })
    setBusy(false)
    if (error) return setErrors({ form: authErrorMessage(error) })
    useAuth.getState().setRecovering(false)
    toast.success('Senha alterada.')
  }

  return (
    <AuthLayout title="Crie uma nova senha" intro={<span className="inline-flex items-center gap-1"><ShieldCheck className="size-4" aria-hidden /> Código do autenticador confirmado.</span>}>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <Field label="Nova senha" error={errors.password} hint="Pelo menos 12 caracteres.">
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />}
        </Field>
        <Field label="Repita a nova senha" error={errors.confirm}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
        </Field>
        {errors.form && (
          <p role="alert" className="text-sm text-negative">
            {errors.form}
          </p>
        )}
        <Button type="submit" className="h-10" disabled={busy}>
          Salvar nova senha
        </Button>
      </form>
    </AuthLayout>
  )
}

export function ConfigErrorScreen({ message }: { message: string }) {
  return (
    <AuthLayout title="Configuração incompleta" intro="O Trilha não está conectado ao banco de dados.">
      <p role="alert" className="text-negative">
        {message}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        Copie <code>.env.example</code> para <code>.env.local</code>, preencha a URL e a chave anon do Supabase e reinicie o servidor.
      </p>
    </AuthLayout>
  )
}

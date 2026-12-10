# Landing page e rotas do site

Data: 2026-12-09

O endereço publicado (`https://financialpnc.netlify.app`) abre a **landing page**, que apresenta o Trilha. O **app** fica em `/app`. O design da landing está em `docs/superpowers/specs/2026-12-09-landing-page-design.md`.

## Mapa de endereços

| Endereço | O que abre |
|---|---|
| `/` | Landing page (`index.html` na raiz do projeto) |
| `/app/` | App (React). Sem sessão: tela de login |
| `/app/?modo=entrar` | App, formulário **Entrar** (botão "Entrar" da landing) |
| `/app/?modo=criar-conta` | App, formulário **Crie sua conta** (todos os botões "Criar conta" da landing) |
| `/app/contas`, `/app/orcamento`, … | Telas do app (o React Router usa `basename: '/app'`) |
| `/contas`, `/orcamento`, … (endereços antigos) | Redirecionamento 301 para o mesmo lugar dentro de `/app` |

## Como funciona

### Duas páginas no mesmo build

- `index.html` (raiz): a landing. É HTML estático; o comportamento (mocks do painel, parallax, seção verde, revelações) fica em `landing/main.js`, que também importa a fonte Inter do pacote `@fontsource-variable/inter`.
- `app/index.html`: a página do app, que carrega `src/main.tsx`.
- `vite.config.ts` declara as duas entradas em `build.rollupOptions.input`. O build gera `dist/index.html` e `dist/app/index.html`.
- Em desenvolvimento (`npm run dev`), o plugin `appRoutesInDev` faz qualquer `/app/...` sem arquivo responder com o HTML do app, como o Netlify faz em produção.

### Netlify (`public/_redirects`)

- `/app/*` → `/app/index.html` (200): o app é uma SPA, então toda rota dentro de `/app` devolve a mesma página.
- Os endereços antigos do app (`/contas`, `/lancamentos/importar` etc.) redirecionam com 301 para `/app/...`, para não quebrar favoritos. Se uma tela nova entrar no menu (`src/app/nav.ts`), não é preciso redirecionamento: ela já nasce em `/app`.
- O antigo `/* /index.html 200` saiu: agora `/` é a landing.

### Login e cadastro a partir da landing

- `SignedOutScreen` (`src/features/auth/AuthScreens.tsx`) lê `?modo=` na primeira renderização: `criar-conta` abre o cadastro; qualquer outro valor (ou nenhum) abre o login.
- O logo "Trilha" nas telas de login e cadastro leva de volta para a landing (`/`).
- "Sair" leva para `/app/` (tela de login).

### Links de e-mail que caem na landing (`public/landing-redirect.js`)

Roda no `<head>` da landing, antes de a página aparecer. Se a URL traz `?code=`, `?error=` ou `#access_token=` (confirmação de cadastro, nova senha), a pessoa segue para `/app/` com os parâmetros intactos. Isso cobre e-mails antigos e o caso de o Supabase usar a *Site URL* (raiz) porque `/app/` ainda não está nas *Redirect URLs*.

**A landing não redireciona quem "parece logado".** Uma primeira versão mandava ao app qualquer navegador com sessão do Supabase salva (`sb-…-auth-token`), mas a sessão salva pode estar vencida: o app mostrava o login e a pessoa nunca mais via a landing. Saber se a sessão vale exige consultar o servidor. Quem está logado clica em "Entrar" e o app abre direto no painel.

### Segurança (CSP)

A política `script-src 'self'` vale para as duas páginas (está em `public/_headers` e é injetada como `<meta>` no build). Por isso a landing **não pode** ter `<script>` inline nem carregar fontes ou CSS de outros domínios. Estilos inline continuam permitidos (`style-src 'unsafe-inline'`). Ao editar a landing, ponha código em `landing/main.js` e use só recursos do próprio site.

## Passo manual no Supabase

Os links de e-mail agora pedem para voltar a `https://financialpnc.netlify.app/app/`. Em **Authentication → URL Configuration → Redirect URLs**, adicione:

- `https://financialpnc.netlify.app/app/`
- `http://localhost:5173/app/`, **opcional**: só para testar e-mails de cadastro ou de nova senha com o app rodando no seu computador

A *Site URL* pode continuar `https://financialpnc.netlify.app`. Enquanto o passo não for feito, o Supabase manda os links para a raiz, e a landing os encaminha ao app (seção acima); funciona, só com um salto a mais.

## Desenvolvimento e testes

- `npm run dev`: a landing em `http://localhost:5173/`, o app em `http://localhost:5173/app/`.
- Testes E2E (`e2e/`) navegam em `/app/...`.
- Para ver o login e o cadastro localmente é preciso `VITE_DATA_BACKEND=supabase`; no modo local, `/app/` mostra a tela de boas-vindas com perfis.

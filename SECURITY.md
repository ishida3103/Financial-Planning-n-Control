# Segurança do Trilha: relatório e configuração

> Avaliação de 2026-12-09, feita na ligação com o Supabase. O critério foi rigoroso de propósito: o app guarda a vida financeira de uma pessoa (saldos, renda, dívidas, investimentos, hábitos de consumo).
> Este arquivo descreve controles e riscos. Ele não contém chaves nem segredos.

## 1. Resumo

| | Antes (MVP local) | Agora (v1 com Supabase) |
|---|---|---|
| Onde ficam os dados | `localStorage` do navegador, sem senha | Postgres do Supabase com RLS em todas as 22 tabelas |
| Quem entra | Qualquer pessoa com acesso ao navegador, em qualquer perfil | E-mail confirmado, senha de 12 ou mais caracteres e **código TOTP a cada entrada** |
| Isolamento entre pessoas | Nenhum (perfis simulados) | No banco: cada linha tem dono; outra pessoa só **lê** o que foi compartilhado com um grupo do qual ela faz parte |
| Se alguém pular a tela de login | Vê tudo | O banco não devolve nem aceita nada sem sessão MFA (`aal2`) |
| Teste automatizado da autorização | Não havia | 32 testes de ataque contra a migração real (`supabase/tests/rls.test.ts`) |

**Nota geral:** a base agora está boa para dados financeiros pessoais. Restam três pontos de risco **alto** que dependem de você (seção 3): o repositório público, as configurações do painel do Supabase e a recuperação do MFA.

## 2. Controles implementados

### Autenticação
- **Senha + TOTP obrigatório.** Ninguém usa o app sem cadastrar um autenticador. Depois, o código é pedido em todo login (`src/features/auth`). Não existe "lembrar este dispositivo".
- **MFA exigido também no banco.** Todas as políticas usam `app.uid()`, que só devolve o usuário quando o JWT tem `aal = aal2`. Uma sessão só com senha (roubada ou de phishing) não lê nem grava nada.
- **Senha:** pelo menos 12 caracteres, até 72. São recusadas senhas repetitivas, sequências comuns e senhas que contêm o e-mail. A regra segue a NIST 800-63B: vale o comprimento, sem exigir mistura de tipos de caractere.
- **Sem enumeração de contas:** o login responde "E-mail ou senha incorretos" nos dois casos. O cadastro e o "esqueci a senha" dão a mesma resposta exista ou não a conta.
- **Recuperação de senha:** o link do e-mail não basta. O código do autenticador é exigido antes de a nova senha ser aceita. O fluxo é PKCE.
- **Logout por inatividade:** após 15 minutos sem uso, em todas as abas. O menu tem "Sair de todos os dispositivos", que revoga os refresh tokens.

### Autorização (RLS) — `supabase/migrations/20261209000001_init.sql`
- O papel `anon` (sem login) não tem permissão em nenhuma tabela.
- As tabelas pessoais (cartões, orçamento, metas, dívidas, investimentos, cenários, configurações, câmbio etc.) só são lidas e alteradas pelo próprio dono.
- Compartilhamento é **somente leitura** e vale só para membros:
  - lançamentos marcados com o grupo;
  - lançamentos de contas compartilhadas;
  - lançamentos de viagens do grupo;
  - categorias usadas nesses lançamentos (só nome, cor e ícone);
  - nome e renda dos outros membros.
- **Ninguém injeta dados no grupo de outra pessoa:** gravar `group_id`, `shared_group_ids` ou `trip_id` de um grupo ou viagem do qual você não participa é recusado.
- Ninguém entra num grupo sozinho. A entrada acontece só por convite, aceito pela RPC `accept_group_invite`, que confere se o e-mail confirmado da sessão é o e-mail convidado.
- O dono do grupo só altera a coluna `share_bps` dos membros (permissão por coluna).
- Um gatilho fixa `id`, `owner_id` e `created_at`, e `updated_at` vem do servidor. Não dá para "doar" nem "roubar" uma linha trocando o dono.
- As funções auxiliares ficam no schema `app`, que a API REST não expõe, com `search_path` vazio. Isso evita sequestro por objetos de mesmo nome.
- O banco valida de novo o que o app já valida: valores positivos, tamanhos máximos de texto, enums, formatos de data, mês e cor.

### Aplicação
- **A chave `service_role` nunca vai para o navegador.** Se ela for configurada por engano, o app se recusa a abrir (`looksLikeServiceRole`).
- **Content-Security-Policy no build:**
  - scripts só do próprio app;
  - conexões só para o Supabase e as quatro APIs de mercado;
  - páginas externas não podem carregar o app num frame (`frame-ancestors 'none'`, via `public/_headers`).
  
  Isso limita o que um script injetado conseguiria fazer e para onde mandaria um token roubado. A verificação em navegador não encontrou nenhuma violação.
- **Cabeçalhos HTTP para o Netlify** (`public/_headers`): HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy` e `Cache-Control: no-store` no HTML.
- **Nenhum `dangerouslySetInnerHTML`.** Toda linha lida do banco passa pelo schema Zod: um registro fora do formato vira erro e nunca é usado em silêncio.
- **Mensagens de erro** em português, sem detalhes do banco.
- **Importação de backup:** limite de 20 MB e validação de cada registro.
- **LGPD:**
  - exportação completa dos seus dados (Configurações → Backup);
  - exclusão da conta e de tudo em cascata (`delete_my_account`);
  - ao migrar, o app oferece apagar a cópia que ficou no navegador.
- **Dependências:** `npm audit` sem vulnerabilidades em 2026-12-09.

## 3. Riscos e recomendações, por severidade

| # | Severidade | Achado | Situação | O que fazer |
|---|---|---|---|---|
| 1 | **Alta** | O **repositório no GitHub é público**. Não há dado financeiro nem segredo nele (verificado). Mesmo assim, o histórico expõe seu e-mail pessoal como autor dos commits, e qualquer pessoa estuda o código para procurar falhas. | Aberto | Tornar o repositório **privado** (Settings → General → Danger Zone). Usar o e-mail `noreply` do GitHub nos próximos commits (`git config user.email`). Tirar o e-mail dos commits antigos exige reescrever o histórico. |
| 2 | **Alta** | **As configurações do painel do Supabase ainda não foram feitas** (seção 4). Sem elas, o cadastro aceita e-mails não confirmados e a tela de MFA falha. | Aberto | Seguir a seção 4. |
| 3 | **Alta** | **Recuperação do MFA:** quem perde o celular com o autenticador fica fora da conta. Não há códigos de recuperação. | Aceito por ora | Guardar a chave do autenticador num gerenciador de senhas (o 1Password e o Bitwarden geram TOTP). Para recuperar, remover o fator em Authentication → Users → (usuário) → MFA, **só depois de confirmar a identidade** por outro canal. Planejado: um segundo fator de reserva. |
| 4 | Média | O **token de sessão fica no `localStorage`** (padrão do supabase-js). Um XSS poderia roubá-lo. | Mitigado (CSP, React, sem HTML cru) | Reduzir o "JWT expiry" para 15 minutos (seção 4). Estudar a sessão em cookie `httpOnly` com o `@supabase/ssr` quando houver servidor. |
| 5 | Média | O **token da brapi** fica na tabela `settings`. Só o dono o lê (RLS), mas ele aparece em texto no navegador e no backup. | Parcial | Planejado: mover as chamadas da brapi para uma Edge Function, com o token num secret do Supabase. Use um token gratuito, sem valor financeiro. |
| 6 | Média | **Sem CAPTCHA** no login e no cadastro. Só há os limites de taxa padrão do Supabase Auth. | Aberto | Ativar Turnstile ou hCaptcha em Authentication → Attack Protection (exige um pequeno ajuste no front, planejado). |
| 7 | Média | **Backup baixado em JSON sem criptografia.** | Aceito | Guarde o arquivo num lugar cifrado (cofre do gerenciador de senhas, disco com BitLocker). Planejado: backup cifrado com senha. |
| 8 | Média | **Gravações em duas tabelas sem transação** (operação de investimento e movimento na conta; efetivar gasto de viagem). Na rede, uma falha no meio fica mais provável do que no `localStorage`. | Aberto | Planejado: transformar em RPCs do Postgres (uma transação). |
| 9 | Média | **Plano gratuito do Supabase:** backup diário só no Pro, sem recuperação a um ponto no tempo; o projeto pausa após uma semana sem uso. | Aceito | Baixar o backup do app com frequência. Considerar o Pro com PITR quando houver mais usuários. |
| 10 | Média | A **região do projeto** Supabase não foi conferida. | Aberto | Para dados de brasileiros, preferir São Paulo (`sa-east-1`). Uma região fora do país exige atenção à transferência internacional (LGPD, arts. 33 e 34). |
| 11 | Baixa | Membros de um grupo veem **nome e renda** uns dos outros e as categorias usadas nos lançamentos compartilhados. | Por desenho | O aviso aparece ao aceitar o convite. |
| 12 | Baixa | A **chave anon/publishable** fica no bundle. | Por desenho | Ela é pública. A proteção é a RLS, testada. |
| 13 | Baixa | **Sem monitoramento nem alertas** de segurança. | Aberto | Revisar os logs de Auth no painel. Ativar Dependabot e secret scanning no GitHub (gratuitos em repositório público ou privado pessoal). |
| 14 | Baixa | **Dados antigos no `localStorage`** de quem usou a versão local. | Mitigado | O app oferece apagar após a migração (Configurações → Dados deste navegador). |
| 15 | Baixa | **Modo local** (`VITE_DATA_BACKEND=local`) continua existindo para os testes. | Controlado | Nunca publique um build com `local`. Sem as chaves do Supabase o app mostra erro de configuração, em vez de cair em silêncio para o modo local. |

## 4. Configurações a fazer no painel do Supabase (uma vez)

Projeto `fygrwbjzrbdzalihgiyb` → menu lateral:

1. **SQL Editor:** colar o arquivo `supabase/migrations/20261209000001_init.sql` inteiro e executar (Run). Rode uma vez, num projeto vazio.
2. **Authentication → Sign In / Providers → Email:**
   - *Confirm email*: **ligado**;
   - *Secure email change*: **ligado**;
   - *Minimum password length*: **12**;
   - *Leaked password protection*: ligado, se o plano permitir.
3. **Authentication → Multi-Factor:** *TOTP (App Authenticator)* **habilitado**.
4. **Authentication → URL Configuration:**
   - *Site URL*: o endereço publicado do site (enquanto isso, `http://localhost:5173`);
   - *Redirect URLs*: o endereço do app, que fica em `/app/` (a raiz é a landing; ver `docs/landing.md`), e, opcionalmente, `http://localhost:5173/app/`, só se for testar e-mails com o app rodando localmente. Não use curingas amplos.
5. **Authentication → Sessions:**
   - *JWT expiry* (Project Settings → JWT, conforme a versão do painel): **900 segundos**;
   - *Detect and revoke compromised refresh tokens*: **ligado**.
6. **Authentication → Rate Limits:** manter os padrões ou reduzir (por exemplo, 30 logins por 5 minutos por IP).
7. **Project Settings → API:** copie só a chave **anon / publishable** para o `.env.local`. **Não copie nem compartilhe a `service_role` / `sb_secret_`.**
8. **Database → Backups:** confira o que o seu plano oferece (risco 9).

## 4.1 Netlify (projeto `financialpnc`)

1. **Project configuration → Environment variables**:
   - crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, a chave anon/publishable, nunca a secret;
   - escopo: *Builds*.
2. O `netlify.toml` define o build. O deploy **falha de propósito** (o site anterior continua no ar) se faltar alguma variável, se `VITE_DATA_BACKEND=local` estiver ligado ou se a chave for a `service_role`.
3. Depois do primeiro deploy, volte à seção 4, item 4: coloque `https://financialpnc.netlify.app` como *Site URL* e `https://financialpnc.netlify.app/app/` em *Redirect URLs* no Supabase.
4. **Domain management → HTTPS:** confirme que o certificado está ativo. O HSTS vem do `public/_headers`.
5. Deploy Previews usam o mesmo banco de produção: não aceite pull requests de terceiros com previews ligados (Project configuration → Build & deploy → Deploy Previews).

## 5. Como verificar

```bash
npm test          # inclui supabase/tests/rls.test.ts: migração real em Postgres (PGlite) e 32 cenários de ataque e de compartilhamento
npm run e2e       # fluxos do app no modo local
```

Depois de rodar a migração no projeto real, confira assim:

- **Teste de fumaça:** sem login, `GET https://fygrwbjzrbdzalihgiyb.supabase.co/rest/v1/transactions` com a chave anon deve responder `401` ou `permission denied`, nunca dados.
- **Teste com duas contas:** crie duas contas de teste e confira que uma não vê nada da outra até aceitar um convite de grupo.

## 6. Ao mudar o banco

- Toda tabela nova precisa de `enable row level security`, `revoke ... from anon` e políticas com `app.uid()`. Se faltar a RLS, o Supabase expõe a tabela inteira.
- Todo cenário novo de compartilhamento ganha um teste em `supabase/tests/rls.test.ts`: um teste que precisa funcionar e um ataque que precisa falhar.
- As funções `security definer` ficam sempre com `set search_path = ''` e checam `app.uid()`.

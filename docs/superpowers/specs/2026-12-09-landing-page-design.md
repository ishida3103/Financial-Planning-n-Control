# Landing page do Trilha — design (Figma)

Data: 2026-12-09 · Status: aprovado

## Intenção

Uma página pública que apresenta o Trilha a quem ainda não o conhece e leva a pessoa a **criar uma conta**. Nesta etapa só se faz o **design no Figma** (arquivo "Projetos Principais", página "Financial"). Não há código.

**Público:** possíveis novos usuários (o público principal, que decide a ordem da página) e recrutadores, que querem ver um produto bem acabado.
**Ação esperada:** clicar em "Criar conta", que leva ao cadastro do app (`AuthScreens`, modo `signUp`).

## Metas, não-metas e anti-metas

- **Metas:**
  - Em 5 segundos, a pessoa entende o que o Trilha faz e por que é diferente: tudo num lugar, simular antes de decidir, planejado x real.
  - O "Criar conta" aparece no topo, no meio e no fim da página.
  - O parallax mostra o produto montando-se em camadas.
- **Não-metas:**
  - Código da landing.
  - Seção técnica para desenvolvedores (pedido do Lucas).
  - Preços e planos.
  - Blog.
- **Anti-metas** (falha mesmo se a página "funcionar"):
  - Cara de banco tradicional (azul-marinho, frio, corporativo).
  - Cara de "app de IA" (gradiente roxo, vidro, brilho neon, cartões genéricos).
  - Mascotes, medalhas ou confete.
  - Depoimentos, logos de bancos ou números apresentados como reais.

## Restrições (vindas do projeto)

- **Sistema visual:** o do `DESIGN.md`.
  - Fundo `#f9fafb`, superfícies brancas e tinta `#111827`.
  - Verde da marca `#047857` e mint wash `#ecfdf5`.
  - Fonte Inter com `cv11` e `ss01`.
  - Cantos de 10 a 12px e bordas finas em vez de sombra.
  - As 7 cores de categoria, sempre ao lado de nome ou ícone.
  - O tema escuro segue os tokens `.dark` de `src/index.css`.
- **Logo:** o do app, um quadrado verde arredondado com "T" branco, mais a palavra "Trilha" em bold.
- **Voz:** português do Brasil informal, com "você", frases curtas e um toque leve de humor, nunca sobre problemas com dinheiro.
- **Números de exemplo:** todo número nos mockups vem de `src/features/dashboard/example-data.ts` e leva o selo "Números de exemplo", como no painel do app.
- **Acessibilidade:** contraste AA e cor nunca sozinha. O parallax precisa de uma versão sem movimento (`prefers-reduced-motion`): as camadas param no lugar final.
- **Movimento:** só no scroll e só para mostrar o produto. Nada de animação em loop nem movimento decorativo solto.

## Abordagens consideradas

| | Abordagem | Troca |
|---|---|---|
| **A (escolhida)** | Página longa (desktop 1440 + mobile 390) com as camadas de parallax separadas e as velocidades anotadas, mais um quadro com 3 momentos da rolagem do hero | Melhor para avaliar e implementar; o movimento não roda dentro do Figma |
| B | A + protótipo Smart Animate | Dá para ver o efeito, mas aos solavancos; caro e frágil |
| C | Figma estático + rascunho HTML do parallax | Teste mais fiel do efeito, mas sai do "só Figma" |

O Lucas escolheu **A**. O rascunho HTML (C) continua disponível como extra, se ele quiser.

## Estrutura da página (desktop, de cima para baixo)

1. **Barra superior (fixa):**
   - Logo à esquerda.
   - Âncoras: "Como funciona", "Recursos", "Grupos".
   - À direita, "Entrar" (texto) e "Criar conta" (botão verde).
2. **Hero:**
   - Título "Seu dinheiro todo em um lugar, do planejado ao real.", que já é a frase do app.
   - Subtítulo de uma linha sobre ver o mês, o patrimônio e os próximos 12 meses num só lugar.
   - "Criar conta" (primário) e "Ver como funciona" (secundário).
   - **Parallax:** o painel do app ao fundo (0.6x). Por cima, 3 cartões soltos que sobem mais rápido (1.15x a 1.3x): o KPI "Patrimônio líquido", uma linha de categoria "Mercado R$ 1.120 de R$ 1.400" e um lançamento "Salário +R$ 9.800".
   - Selo "Números de exemplo".
3. **Faixa "Tudo que entra na conta":** uma linha de chips com ícones Lucide e o nome dos módulos: Contas, Cartões, Vale-refeição, Investimentos, Cofrinhos, Financiamentos, Desejos, Viagens.
4. **Pilar 1, "Tudo num lugar só":**
   - Texto à esquerda.
   - À direita, a composição do patrimônio (contas + cofrinhos + investimentos − dívidas) em cartões empilhados, que se separam na rolagem com velocidades em degrau.
5. **Pilar 2, "Simule antes de decidir"** (seção fixa na tela):
   - O gráfico de projeção de 12 meses com duas linhas, "Sem a compra" e "Com a compra em 10x".
   - A linha da simulação se desenha conforme a rolagem.
   - Exemplo concreto: "Notebook R$ 6.000".
6. **Pilar 3, "Planejado x real":**
   - Linhas de orçamento por categoria com barra de progresso.
   - Uma delas estourada, com a hachura vermelha e o texto "R$ 142 acima do planejado".
   - As linhas entram em cascata (offset de 40px cada).
7. **Grupos e viagens:**
   - Cartão de divisão proporcional à renda (Lucas 60% / Ana 40%).
   - Cartão de viagem com gasto em outra moeda convertido para reais.
8. **Fechar o mês em 15 minutos:** 3 passos numerados: importar o extrato (OFX, CSV ou Excel), confirmar categorias e duplicados, revisar o planejado x real. Os bancos não aparecem por logo.
9. **Claro e escuro:** a seção passa para o tema escuro, mostrando o mesmo painel nos dois temas lado a lado, divididos ao meio.
10. **Seus dados, protegidos:** 3 itens curtos para o usuário: login com MFA, só você vê seus dados, exportação a qualquer hora.
11. **CTA final:** "Comece sua trilha." com o botão "Criar conta" e a linha "Seus dados ficam com você, e dá para exportar tudo quando quiser." (sem prometer tempo de cadastro, que pede confirmação por e-mail e MFA, nem preço)
12. **Rodapé:** logo, "Feito por Lucas Ishida", links para GitHub (`github.com/ishida3103`) e LinkedIn (`linkedin.com/in/lucas-ishida-5535b71a5`).

**Mobile (390):** mesma ordem, em uma coluna. No hero, os cartões soltos ficam abaixo do painel, e os pilares 1 a 3 empilham texto e depois imagem. O parallax é reduzido à metade das velocidades.

## Entregáveis no Figma (página "Financial")

1. **Frame "Landing — Desktop 1440"**, com a página inteira.
2. **Frame "Landing — Mobile 390"**.
3. **Quadro "Parallax — especificação":**
   - O hero em 3 momentos da rolagem (0%, 50% e 100%).
   - Uma tabela de camadas por seção (nome, velocidade e direção).
   - A nota de movimento reduzido.
4. **Variáveis de cor** com os modos Light e Dark, espelhando `src/index.css`. Os blocos do app (KPI, linha de categoria, lançamento, gráfico) viram componentes locais, para que a seção claro/escuro troque só o modo.

## Decisões minhas (para o Lucas conferir)

- **A página é clara**, porque é o padrão do app, e só a seção 9 fica escura. Assim, a página mostra o tema escuro sem virar uma página escura inteira.
- **As telas do app são redesenhadas em vetor** no Figma, e não coladas como screenshots. Ficam nítidas, editáveis e trocam de tema pelas variáveis. Os números são os do `example-data.ts`.
- **O texto da página** é escrito por mim, na voz do `PRODUCT.md`, e pode ser revisado depois.
- **Ícones:** Lucide, os mesmos do app.

## O que fica para quem implementar depois

- A biblioteca de parallax (CSS scroll-driven animations ou Motion).
- A rota da landing e o link direto para o modo `signUp`.
- O SEO e a imagem de compartilhamento.

## Progresso no Figma (2026-12-09)

Arquivo `yUUU8aba0wWqVgHxxqIlcT` ("Projetos Principais"), página "Financial" (`305:2`). A construção parou no limite de chamadas do plano Starter do Figma.

**Feito:**
- Coleções de cor `Trilha / Light` e `Trilha / Dark`, com 26 tokens cada. O plano permite só 1 modo por coleção, então o tema escuro é uma coleção separada com os mesmos nomes.
- Seção "Componentes — Trilha" (`310:66`), com:
  - 33 ícones Lucide (`Icon/*`);
  - Logo (`310:239`);
  - Button/Primary (`310:243`), Button/Outline (`310:245`), Button/Primary LG (`310:247`) e Button/Outline LG (`310:249`);
  - Chip/Module (`310:251`) e Badge/Exemplo (`310:256`);
  - Category/Tile (`311:71`), Card/KPI (`311:75`), Row/Transaction (`311:83`) e Row/Budget (`311:92`);
  - Mock/Painel do app (`312:83`).
- Frame "Landing — Desktop 1440" (`314:179`), com a Nav (`314:180`) e o Hero (`314:193`). O hero ainda não foi revisado por screenshot.

**Falta:**
- **Desktop:** seções 3 a 12 (módulos, os 3 pilares, grupos e viagens, fechar o mês, claro e escuro, segurança, CTA final e rodapé).
- **Mobile 390.**
- **Quadro de especificação do parallax.**

**Lições da API:**
- Ao vincular uma variável a uma pintura, use a cor real do token como cor base. Com preto como base, algumas instâncias renderizam preto.
- A opacidade se perde ao atribuir a pintura. Atribua as fills primeiro e depois aplique `fills.map(f => ({...f, opacity}))`.

## Mudança de rumo: protótipo em HTML (2026-12-09)

Com o limite do Figma atingido, o Lucas pediu para seguir direto em HTML. O protótipo foi feito em `design/landing/index.html` e depois virou a página real (ver abaixo). É um arquivo único, sem dependências além da fonte Inter, e segue a mesma estrutura de 12 seções deste documento.

**Parallax:**
- Feito em JS puro, com o atributo `data-speed` em cada camada.
- No hero, o efeito parte do topo da página.
- Nas demais seções, o deslocamento é limitado a ±120px.
- No mobile, o efeito cai pela metade, e o hero fica sem parallax.
- Com `prefers-reduced-motion`, tudo fica parado no lugar final.

**Ajustes de texto para não prometer o que o app não faz:**
- A divisão em grupos é por renda ou por percentuais combinados, e a liquidação ("quem acerta com quem") existe só nos grupos.
- Nas viagens, o app mostra o gasto por categoria e por pessoa.

## Publicação (2026-12-09)

A landing virou a página inicial do site: `index.html` na raiz, com o JS em `landing/main.js`, e o app passou para `/app`. Os botões "Entrar" e "Criar conta" abrem o formulário certo do app. Rotas, redirecionamentos, CSP e o passo manual no Supabase estão em `docs/landing.md`.

**Para ver:** `npm run dev` e abrir `http://localhost:5173/`.

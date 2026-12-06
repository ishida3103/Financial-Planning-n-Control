# PRD — Financial Planning & Control

---

## 1. Controle do documento

| Campo | Valor |
|---|---|
| Produto | Financial Planning & Control |
| Versão | 1.1 |
| Status | Em revisão |
| Autor | Lucas Hiratsuka Ishida |
| Data de criação | 2026-12-04 |
| Última atualização | 2026-12-06 |
| Stakeholders | Lucas Hiratsuka Ishida (dono do produto, usuário primário e desenvolvedor) |
| Documentos relacionados | [System-Design.md](System-Design.md) |

**Histórico de versões**

| Versão | Data | Autor | O que mudou |
|---|---|---|---|
| 1.0 | 2026-12-04 | Lucas Hiratsuka Ishida | Criação do documento: resumo, visão geral, contexto, funcionalidades F-01 a F-10 e requisitos RF-01 a RF-25. |
| 1.1 | 2026-12-06 | Lucas Hiratsuka Ishida (com Claude) | Preenchidas as seções de problema, objetivos, personas, fluxos, RNFs, integrações, premissas, riscos, métricas, plano de entrega e glossário. Itens do rascunho viraram as funcionalidades F-11 a F-18 e os requisitos RF-26 a RF-58. Corrigido o RF-25 (estava com o texto de contas bancárias). Definida a estratégia de duas fases: MVP local (localStorage) e v1 em Supabase + Netlify. |

---

## 2. Resumo executivo (TL;DR) — **obrigatória**

O Financial Planning & Control é um app web de gestão financeira pessoal que centraliza, num só lugar, o que hoje está espalhado em planilhas e vários aplicativos: ganhos e gastos, contas, cartões, vale-refeição e alimentação, assinaturas, investimentos, cofrinhos e metas, financiamentos e empréstimos, listas de desejos e viagens. O usuário acompanha tudo individualmente ou em grupo com pessoas próximas, com orçamento planejado contra real e simulações do impacto de compras e mudanças de renda. O resultado esperado é abandonar as planilhas, fechar o mês em poucos minutos e cumprir orçamento e metas.

---

## 3. Visão geral do produto (Product Overview) — **obrigatória**

- **Nome do produto:** Financial Planning & Control
- **Descrição:** Plataforma de gestão financeira pessoal que permite ao usuário acompanhar suas finanças individualmente e em grupo. Reúne controle de investimentos, cofrinhos, quitação de financiamentos e empréstimos e planejamento de custos de viagens, oferecendo uma visão completa e organizada do patrimônio.
- **Categoria ou tipo:** App web (SPA), desktop primeiro e responsivo.
- **Estratégia de entrega:** primeiro um MVP que roda localmente com os dados no `localStorage` do navegador; depois a v1 publicada no Netlify com o Supabase como backend (ver [System-Design.md](System-Design.md), seção de migração).

---

## 4. Contexto e oportunidade

- **Por que agora:** A aplicação foi criada para que seja possível realizar a gestão financeira de uma forma mais eficiente. Anteriormente, eu realizava o planejamento de investimentos, controle financeiro e despesas em planilhas e aplicativos diversos. O objetivo é criar um controle central.
- **Alternativas existentes / concorrentes:** As planilhas e aplicativos financeiros não atendem todos os requisitos que eu preciso para realizar a minha gestão financeira completa. Em especial, nenhuma ferramenta usada hoje junta numa só visão: finanças em grupo com divisão proporcional, simulação de compras da lista de desejos, quitação de dívidas, investimentos com cotação e viagens.
- **Custo de não fazer nada:** A eficiência e a precisão dos dados não serão altas. Além disso, o trabalho manual é muito grande devido à grande quantidade de ferramentas e arquivos utilizados.

---

## 5. Problema (Problem) — **obrigatória**

**Declaração do problema**

> Eu e as pessoas próximas com quem divido despesas precisamos de uma visão única, confiável e atualizada das nossas finanças, investimentos, dívidas e planos, mas os dados estão espalhados entre planilhas e vários aplicativos que não conversam entre si, o que causa muito trabalho manual, dados imprecisos e falta de visão do impacto das decisões futuras.

| ID | Problema |
|---|---|
| P-01 | Dados financeiros espalhados em várias planilhas e apps, exigindo digitação e conferência repetidas. |
| P-02 | Falta de visão de futuro: não dá para ver com clareza o impacto de uma compra (à vista ou parcelada), de uma mudança de renda ou de uma dívida nos próximos meses. |
| P-03 | Finanças compartilhadas (casa, viagens) são difíceis de acompanhar e dividir de forma justa entre as pessoas. |
| P-04 | Patrimônio sem visão consolidada: investimentos, cofrinhos, metas e saldo devedor de financiamentos ficam em lugares diferentes. |
| P-05 | Não há comparação sistemática entre o que foi planejado e o que foi gasto de fato por categoria. |

- **Impacto:** afeta o usuário primário todos os meses (fechamento do mês, planejamento de compras e investimentos) e, nas finanças compartilhadas, também os demais membros do grupo. O custo é tempo de trabalho manual e decisões tomadas com dados incompletos. O tempo gasto hoje não foi medido (`A definir`).
- **Situação atual:** o controle é feito com planilhas e aplicativos diversos. Isso não basta porque nenhum deles cobre todos os requisitos, os dados precisam ser copiados entre ferramentas e não existe visão consolidada nem simulação.

**Evidências**

| Evidência | Fonte |
|---|---|
| Uso atual de várias planilhas e aplicativos para controle, investimentos e despesas | Relato do autor (seção 4) |
| Tempo gasto por mês com o controle manual | `A definir` (medir antes de abandonar as planilhas) |

---

## 6. Objetivos (Goal) — **obrigatória**

Não há prazo fixo para o projeto. As datas abaixo ficam `A definir` e serão fixadas quando o MVP local estiver pronto (ver seção 14).

**Objetivos de negócio** *(projeto pessoal: "negócio" aqui significa o resultado para o dono do produto)*

| ID | Objetivo | Prazo | Alinhamento |
|---|---|---|---|
| ON-01 | Concentrar 100% da gestão financeira no app e desativar as planilhas e apps atuais em até 3 meses de uso contínuo depois do lançamento da v1. | `A definir` | P-01 |
| ON-02 | Ter o MVP local cobrindo todas as funcionalidades *Must* (F-01 a F-18) e validado com dados reais de pelo menos 1 mês. | `A definir` | P-01 a P-05 |
| ON-03 | Publicar a v1 no Netlify + Supabase com login real e grupos compartilhados entre pessoas diferentes. | `A definir` | P-03 |

**Objetivos de usuário**

| ID | Objetivo | Prazo |
|---|---|---|
| OU-01 | Fechar e revisar o mês (lançar, importar, conciliar e categorizar) em menos de 15 minutos. | `A definir` |
| OU-02 | Ver, antes de comprar, o impacto de um item da lista de desejos no saldo dos próximos 12 meses. | `A definir` |
| OU-03 | Manter o gasto real dentro do planejado em pelo menos 80% das categorias de gasto a cada mês. | `A definir` |
| OU-04 | Acompanhar o progresso de cofrinhos, metas de investimento e quitação de dívidas e atingi-los no prazo definido para cada um. | `A definir` |
| OU-05 | Dividir as despesas de um grupo de forma proporcional ou personalizada sem cálculo manual. | `A definir` |

**Fora de escopo (non-goals)** — *obrigatória*

| O que NÃO será feito | Motivo |
|---|---|
| Conexão automática com bancos via Open Finance (Pluggy, Belvo etc.) | Custo e exigências de integração; a importação de extratos (F-16) cobre a necessidade no MVP. Reavaliar na v2. |
| Cadastro aberto ao público, planos pagos ou cobrança | O produto é para o autor e pessoas próximas convidadas. |
| Movimentar dinheiro (pagamentos, Pix, compra e venda de ativos) | O app registra e planeja; não executa operações financeiras. |
| Recomendação de investimentos ou consultoria financeira | Fora do propósito e com implicação regulatória. |
| Declaração de imposto de renda | Fora do escopo; os dados podem ser exportados no futuro. |
| App nativo (iOS/Android) | Web desktop primeiro; o layout é responsivo, mas não haverá app de loja. |
| Backend real (Supabase + Netlify) no MVP | Decisão do autor: primeiro validar localmente com `localStorage`. Entra na v1. |
| Divisão em partes iguais e "acerto de contas" estilo Splitwise | Não foram escolhidas; o grupo usa visão consolidada e divisão proporcional/personalizada. Reavaliar com uso real. |

---

## 7. Público-alvo (Target Users) — **obrigatória**

### Persona 1 — Lucas, o gestor das finanças *(usuário primário e decisor)*

- **Contexto de uso:** no computador (desktop primeiro), em sessões de planejamento e no fechamento do mês; lançamentos pontuais ao longo da semana.
- **Objetivo principal (job to be done):** ter numa só ferramenta toda a vida financeira (dia a dia, cartões, investimentos, dívidas, metas, viagens) e decidir com base em planejado x real e em simulações.
- **Dores atuais:** dados espalhados em várias planilhas e apps; trabalho manual grande; baixa precisão; nenhuma ferramenta cobre todos os requisitos.
- **Familiaridade com tecnologia:** alta.
- **Tamanho estimado do segmento:** 1 pessoa.

### Persona 2 — Membro de grupo *(usuário secundário)*

- **Contexto de uso:** pessoas próximas convidadas pelo Lucas (por exemplo, família ou amigos de viagem) que dividem despesas da casa ou de uma viagem.
- **Objetivo principal (job to be done):** ver o orçamento consolidado do grupo e quanto cabe a cada um, sem montar planilhas.
- **Dores atuais:** divisão manual de despesas; falta de visão do total do grupo.
- **Familiaridade com tecnologia:** `A definir` (assumir média; a interface deve ser simples).
- **Tamanho estimado do segmento:** poucas pessoas (`A definir`).

---

## 8. Jornada e fluxos de usuário

### Fluxo 1 — Lançar um gasto do dia a dia

1. No dashboard ou em qualquer tela, o usuário aciona "Novo lançamento" (botão ou atalho de teclado).
2. Informa valor, data, conta ou cartão, categoria e descrição; opcionalmente parcelas, recorrência, viagem ou grupo.
3. O lançamento aparece na gestão financeira, atualiza o saldo da conta (ou a fatura do cartão) e o planejado x real da categoria.

- **Pontos de atrito:** muitos campos atrasam o lançamento; o formulário precisa ter valores padrão (última conta, data de hoje) e categorias recentes.

### Fluxo 2 — Fechar o mês

1. O usuário importa os extratos e faturas (OFX, CSV ou Excel) dos bancos e cartões.
2. O sistema sugere categorias e aponta possíveis duplicados com lançamentos já existentes; o usuário confirma.
3. As recorrências do mês já estão lançadas; o usuário marca as pendentes como pagas.
4. O usuário revisa o planejado x real por categoria e ajusta o orçamento do mês seguinte.

- **Pontos de atrito:** formatos diferentes por banco; duplicidade entre importação e lançamento manual.

### Fluxo 3 — Simular uma compra da lista de desejos

1. O usuário abre a lista de desejos e escolhe um item.
2. Escolhe "à vista" ou "parcelado" (número de parcelas) e cria um cenário.
3. O sistema mostra a projeção de saldo dos próximos meses com e sem a compra e destaca os meses em que o saldo fica negativo ou abaixo da meta.

### Fluxo 4 — Planejar e acompanhar uma viagem em grupo

1. O usuário cria a viagem, define datas, moeda local, orçamento e o grupo participante.
2. Os gastos lançados com a viagem marcada (em qualquer moeda) são convertidos para reais e somados ao orçamento.
3. O sistema mostra quanto do orçamento foi usado e a parte de cada membro, conforme a regra de divisão do grupo.

### Fluxo 5 — Acompanhar a quitação de um financiamento

1. O usuário cadastra o financiamento ou empréstimo (valor, taxa, prazo, sistema SAC ou Price, data de início).
2. O sistema gera o cronograma de parcelas; cada pagamento registrado reduz o saldo devedor.
3. O usuário vê quanto falta, quantas parcelas restam e simula amortizações extras.

- **Wireframes / protótipos:** `A definir` (a direção visual será definida com `/impeccable shape` antes de codar as telas).

---

## 9. Funcionalidades principais (Core Features) — **obrigatória**

*Prioridade MoSCoW: Must, Should, Could, Won't. Fase MVP = versão local com localStorage; v1 = Supabase + Netlify.*

| ID | Funcionalidade | Descrição | Problema que resolve | Prioridade | Fase |
|---|---|---|---|---|---|
| F-01 | Gestão financeira | Registrar e acompanhar ganhos, gastos e transferências do dia a dia. | P-01 | Must | MVP |
| F-02 | Gestão de investimentos | Registrar aplicações, aportes, resgates e proventos, com cotação automática, rentabilidade e comparação com CDI e Ibovespa. | P-04 | Must | MVP |
| F-03 | Planejamento financeiro | Analisar o histórico e projetar cenários futuros; orçamento planejado x real por categoria. | P-02, P-05 | Must | MVP |
| F-04 | Simulação de gastos e ganhos | Criar cenários adicionando ou removendo ganhos e gastos e ver o impacto. | P-02 | Must | MVP |
| F-05 | Grupos de usuários | Grupos que compartilham contas e lançamentos, com visão consolidada e divisão proporcional ou personalizada. | P-03 | Must | MVP (perfis simulados) / v1 (compartilhamento real) |
| F-06 | Lista de desejos | Listas de compras futuras, individuais ou de grupo, que alimentam o planejamento. | P-02 | Must | MVP |
| F-07 | Dashboard | Página inicial com saldos, planejamento, previsões e alertas. | P-01, P-04 | Must | MVP |
| F-08 | Gestão de categorias | Categorias e subcategorias de ganhos e gastos. | P-05 | Must | MVP |
| F-09 | Gestão de contas | Contas bancárias, carteira, poupança e corretoras, em qualquer moeda. | P-01, P-04 | Must | MVP |
| F-10 | Gestão de cofrinhos e metas | Cofrinhos que guardam dinheiro para uma meta, com valor-alvo e prazo. | P-04 | Must | MVP |
| F-11 | Cartões de crédito e faturas | Cartões com limite, fechamento e vencimento; compras parceladas caem nas faturas futuras. | P-01, P-02 | Must | MVP |
| F-12 | Financiamentos e empréstimos | Cronograma de parcelas, saldo devedor e quanto falta para quitar. | P-02, P-04 | Must | MVP |
| F-13 | Viagens | Orçamento e gastos de uma viagem, ligada a um grupo, em qualquer moeda. | P-03 | Must | MVP |
| F-14 | Vale-refeição e vale-alimentação | VR e VA como contas próprias, com recarga mensal. | P-01 | Must | MVP |
| F-15 | Assinaturas e recorrências | Gastos e ganhos recorrentes lançados automaticamente; visão das assinaturas ativas. | P-01, P-02 | Must | MVP |
| F-16 | Importação de extratos e faturas | Importar OFX, CSV e Excel de bancos e cartões, com sugestão de categoria e detecção de duplicados. | P-01 | Must | MVP |
| F-17 | Multimoeda | Contas, lançamentos e investimentos em qualquer moeda, com conversão para a moeda base (BRL). | P-04 | Must | MVP |
| F-18 | Perfis e acesso | Perfis simulados no navegador no MVP; login real e convites na v1. | P-03 | Must | MVP (simulado) / v1 (real) |
| F-19 | Dashboard personalizável | Escolher, ordenar e configurar os widgets do dashboard. | P-01 | Should | v1 |
| F-20 | Backup e restauração | Exportar e importar todos os dados em JSON (essencial enquanto os dados vivem só no navegador). | P-01 | Must | MVP |
| F-21 | Open Finance | Conexão automática com bancos. | P-01 | Won't | — |

---

## 10. Requisitos (Core Requirements) — **obrigatória**

### 10.1 Requisitos funcionais

#### Gestão financeira (F-01)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-01 | O sistema deve permitir a criação de um novo gasto. | F-01 | Must |
| RF-02 | O sistema deve permitir a edição de um gasto. | F-01 | Must |
| RF-03 | O sistema deve permitir a exclusão de um gasto. | F-01 | Must |
| RF-04 | O sistema deve permitir a criação de um novo ganho. | F-01 | Must |
| RF-05 | O sistema deve permitir a edição de um ganho. | F-01 | Must |
| RF-06 | O sistema deve permitir a exclusão de um ganho. | F-01 | Must |
| RF-07 | O sistema deve permitir a criação, edição e exclusão de uma conta. | F-01 | Must |
| RF-08 | O sistema deve permitir a transferência entre contas, sem que ela conte como ganho ou gasto. | F-01 | Must |
| RF-09 | O sistema deve ter uma página de gestão financeira, onde o usuário visualiza os ganhos e gastos. | F-01 | Must |
| RF-10 | O sistema deve permitir filtrar a gestão financeira por período, conta, cartão, categoria, tipo, grupo, viagem e texto da descrição. | F-01 | Must |
| RF-26 | O sistema deve permitir marcar um lançamento como previsto ou realizado. | F-01 | Must |

#### Gestão de investimentos (F-02)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-11 | O sistema deve permitir que o usuário crie um investimento, informando a classe (renda fixa, ação, FII, ETF, BDR, cripto, fundo, ativo internacional), a moeda e a corretora. | F-02 | Must |
| RF-12 | O sistema deve permitir que o usuário faça um aporte, resgate ou venda em um investimento criado. | F-02 | Must |
| RF-13 | O sistema deve apresentar ao usuário um resumo de todos os investimentos, com valor investido, valor atual, rentabilidade e alocação por classe. | F-02 | Must |
| RF-27 | O sistema deve buscar a cotação de ações, FIIs, ETFs, BDRs, cripto e ativos internacionais por API externa e permitir atualização manual quando a API falhar. | F-02 | Must |
| RF-28 | O sistema deve calcular o rendimento de renda fixa pós-fixada (% do CDI), prefixada e atrelada ao IPCA. | F-02 | Must |
| RF-29 | O sistema deve permitir registrar proventos (dividendos, JCP, rendimentos de FII). | F-02 | Must |
| RF-30 | O sistema deve comparar a rentabilidade da carteira com o CDI e o Ibovespa no mesmo período. | F-02 | Must |

#### Planejamento financeiro (F-03)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-14 | O sistema deve permitir que o usuário tenha visão diária, semanal, mensal e anual dos seus ganhos, gastos e investimentos, agrupados por categoria. | F-03 | Must |
| RF-15 | O sistema deve apresentar, nos meses passados, o gasto planejado e o gasto real para cada categoria. | F-03 | Must |
| RF-16 | O sistema deve permitir a visualização do planejamento de forma individual e em grupo. | F-03 | Must |
| RF-31 | O sistema deve permitir definir o orçamento (valor planejado) por categoria e por mês, copiando o mês anterior como ponto de partida. | F-03 | Must |
| RF-32 | O sistema deve projetar o saldo dos próximos 12 meses com base em recorrências, parcelas de cartão, parcelas de dívidas e orçamento. | F-03 | Must |

#### Simulação de gastos e ganhos (F-04)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-17 | O sistema deve permitir que o usuário simule o planejamento financeiro considerando itens da lista de desejos, à vista (descontando do mês escolhido) ou parcelado (distribuindo as parcelas nos meses seguintes). | F-04 | Must |
| RF-18 | O sistema deve permitir que o usuário simule aumentos ou reduções de ganhos e gastos. | F-04 | Must |
| RF-33 | O sistema deve permitir salvar cenários, compará-los com o cenário base e descartá-los sem alterar os dados reais. | F-04 | Must |

#### Grupos de usuários (F-05)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-19 | O sistema deve permitir que os usuários criem grupos para compartilhar suas finanças, com visão consolidada de ganhos e gastos. | F-05 | Must |
| RF-34 | O sistema deve permitir que cada membro escolha quais contas e lançamentos compartilha com cada grupo. | F-05 | Must |
| RF-35 | O sistema deve permitir definir a regra de divisão do grupo: proporcional à renda dos membros ou percentual personalizado por membro (somando 100%). | F-05 | Must |
| RF-36 | O sistema deve mostrar o orçamento total do grupo e a parte de cada membro em cada gasto compartilhado. | F-05 | Must |

#### Lista de desejos (F-06)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-20 | O sistema deve permitir que os usuários criem listas de desejos, que podem ou não estar ligadas a um grupo de usuários. | F-06 | Must |
| RF-21 | O sistema deve apresentar o valor total de uma lista de desejos. | F-06 | Must |
| RF-37 | O sistema deve permitir informar, para cada item, preço, moeda, link, prioridade e forma de pagamento prevista (à vista ou número de parcelas). | F-06 | Must |
| RF-38 | O sistema deve permitir converter um item comprado em lançamento real. | F-06 | Should |

#### Dashboard (F-07)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-22 | A página principal do sistema deve ser o dashboard, que apresenta o valor atual nas contas e os planejamentos. | F-07 | Must |
| RF-39 | O dashboard deve mostrar patrimônio líquido (contas + investimentos + cofrinhos − dívidas), planejado x real do mês, próximas faturas e recorrências, progresso das metas e projeção de saldo. | F-07 | Must |
| RF-40 | O dashboard deve alternar entre a visão individual e a de cada grupo. | F-07 | Must |

#### Gestão de categorias (F-08)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-23 | O sistema deve permitir a gestão (criação, edição e exclusão) de categorias, tanto de gastos quanto de ganhos. | F-08 | Must |
| RF-41 | O sistema deve suportar subcategorias (um nível) e cor e ícone por categoria. | F-08 | Should |
| RF-42 | Ao excluir uma categoria em uso, o sistema deve exigir uma categoria de destino para os lançamentos existentes. | F-08 | Must |

#### Gestão de contas (F-09)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-24 | O sistema deve permitir a gestão (criação, edição e exclusão) de contas de banco. | F-09 | Must |
| RF-43 | O sistema deve suportar os tipos de conta: corrente, poupança, carteira (dinheiro), corretora, VR e VA, cada uma com moeda e saldo inicial. | F-09 | Must |

#### Gestão de cofrinhos e metas (F-10)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-25 | O sistema deve permitir a gestão (criação, edição e exclusão) de cofrinhos e metas, com valor-alvo, prazo e conta de origem. | F-10 | Must |
| RF-44 | O sistema deve permitir guardar e retirar dinheiro de um cofrinho e mostrar o progresso e o valor mensal necessário para atingir a meta no prazo. | F-10 | Must |

#### Cartões de crédito e faturas (F-11)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-45 | O sistema deve permitir cadastrar cartões com limite, dia de fechamento, dia de vencimento e conta de pagamento. | F-11 | Must |
| RF-46 | O sistema deve alocar cada compra na fatura correta conforme o dia de fechamento e distribuir compras parceladas nas faturas seguintes. | F-11 | Must |
| RF-47 | O sistema deve mostrar fatura atual, faturas futuras, limite disponível e permitir registrar o pagamento da fatura. | F-11 | Must |

#### Financiamentos e empréstimos (F-12)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-48 | O sistema deve permitir cadastrar financiamentos e empréstimos com valor, taxa de juros, prazo, sistema de amortização (SAC ou Price) e data de início, gerando o cronograma de parcelas. | F-12 | Must |
| RF-49 | O sistema deve mostrar saldo devedor, parcelas pagas e restantes e o total que falta pagar, e permitir registrar amortizações extras. | F-12 | Must |

#### Viagens (F-13)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-50 | O sistema deve permitir criar viagens com datas, destino, moeda, orçamento e grupo participante. | F-13 | Must |
| RF-51 | O sistema deve permitir marcar lançamentos como gastos de uma viagem e mostrar o orçamento usado, por categoria e por membro. | F-13 | Must |

#### Vale-refeição e vale-alimentação (F-14)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-52 | O sistema deve tratar VR e VA como contas com recarga mensal recorrente e saldo próprio. | F-14 | Must |

#### Assinaturas e recorrências (F-15)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-53 | O sistema deve permitir criar regras de recorrência (diária, semanal, mensal, anual) para ganhos e gastos, com data de fim opcional. | F-15 | Must |
| RF-54 | O sistema deve gerar automaticamente os lançamentos previstos das recorrências, sem duplicar quando executado mais de uma vez. | F-15 | Must |
| RF-55 | O sistema deve listar as assinaturas ativas com custo mensal e anual totais. | F-15 | Must |

#### Importação (F-16)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-56 | O sistema deve importar extratos e faturas em OFX, CSV e Excel, com mapeamento de colunas salvo por banco (prioridade: Inter, C6, BTG, XP, Itaú, Bradesco, Santander e Banco do Brasil). | F-16 | Must |
| RF-57 | O sistema deve sugerir a categoria de cada lançamento importado com base em lançamentos anteriores e apontar possíveis duplicados antes de confirmar. | F-16 | Must |

#### Multimoeda (F-17)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-58 | O sistema deve guardar cada valor na moeda original e converter para a moeda base (BRL) com a cotação da data, buscada por API ou informada manualmente. | F-17 | Must |

#### Perfis e acesso (F-18) e backup (F-20)

| ID | Requisito | Funcionalidade | Prioridade |
|---|---|---|---|
| RF-59 | No MVP, o sistema deve permitir criar vários perfis no mesmo navegador e alternar entre eles, para testar grupos. | F-18 | Must |
| RF-60 | Na v1, o sistema deve ter login com e-mail e convite de membros para grupos. | F-18 | Must |
| RF-61 | O sistema deve exportar e importar todos os dados em um arquivo JSON versionado. | F-20 | Must |

### 10.2 Critérios de aceite

**RF-01 — Criar gasto**
- **Dado** que existe a conta "Inter" com saldo de R$ 1.000,00
- **Quando** o usuário cria um gasto realizado de R$ 50,00 na conta "Inter", categoria "Alimentação"
- **Então** o saldo da conta passa a R$ 950,00 e o real da categoria "Alimentação" no mês aumenta R$ 50,00

**RF-08 — Transferência entre contas**
- **Dado** as contas A (R$ 500,00) e B (R$ 0,00)
- **Quando** o usuário transfere R$ 200,00 de A para B
- **Então** A fica com R$ 300,00, B com R$ 200,00 e o total de ganhos e gastos do mês não muda

**RF-17 — Simular compra parcelada**
- **Dado** um item da lista de desejos de R$ 1.200,00
- **Quando** o usuário simula a compra em 6 parcelas a partir do mês seguinte
- **Então** a projeção mostra R$ 200,00 a menos em cada um dos 6 meses seguintes, e nenhum dado real é alterado

**RF-35 — Divisão proporcional à renda**
- **Dado** um grupo com dois membros de renda R$ 6.000,00 e R$ 4.000,00 e regra "proporcional à renda"
- **Quando** é lançado um gasto compartilhado de R$ 1.000,00
- **Então** a parte de cada membro é R$ 600,00 e R$ 400,00

**RF-46 — Compra parcelada no cartão**
- **Dado** um cartão com fechamento no dia 5
- **Quando** o usuário lança, no dia 6, uma compra de R$ 300,00 em 3 parcelas
- **Então** as parcelas de R$ 100,00 aparecem nas três faturas seguintes, começando pela que fecha no dia 5 do mês seguinte

**RF-48 — Financiamento Price**
- **Dado** um empréstimo de R$ 10.000,00 a 1% ao mês em 12 parcelas, sistema Price
- **Quando** o usuário salva o empréstimo
- **Então** o cronograma tem 12 parcelas iguais de R$ 888,49 e saldo devedor final zero

**RF-54 — Recorrência sem duplicar**
- **Dado** uma assinatura mensal de R$ 39,90 no dia 10
- **Quando** o app é aberto duas vezes no mesmo mês
- **Então** existe apenas um lançamento previsto da assinatura nesse mês

**RF-57 — Duplicado na importação**
- **Dado** um gasto manual de R$ 80,00 no dia 12 na conta "Itaú"
- **Quando** o usuário importa um extrato do Itaú com um débito de R$ 80,00 no dia 12
- **Então** a linha é marcada como possível duplicado e não é importada sem confirmação

**RF-58 — Conversão de moeda**
- **Dado** um gasto de US$ 100,00 numa viagem e cotação de R$ 5,00 na data
- **Quando** o usuário vê o resumo da viagem
- **Então** o gasto aparece como US$ 100,00 (R$ 500,00) e soma R$ 500,00 ao orçamento em reais

### 10.3 User stories *(opcional)*

- Como Lucas, quero importar a fatura do cartão e ver as categorias sugeridas para fechar o mês em poucos minutos.
- Como Lucas, quero simular a compra parcelada de um item da lista de desejos para saber se cabe no orçamento dos próximos meses.
- Como Lucas, quero ver quanto falta para quitar meu financiamento e o efeito de uma amortização extra.
- Como membro de grupo, quero ver o orçamento total da casa e a minha parte de cada despesa sem fazer contas.
- Como membro de uma viagem, quero lançar gastos na moeda local e ver o total em reais.

### 10.4 Requisitos não funcionais

| ID | Categoria | Requisito (critério mensurável) |
|---|---|---|
| RNF-01 | Desempenho | Com 10.000 lançamentos guardados, as telas de lista e o dashboard renderizam em menos de 1 s num notebook comum; ações de criar, editar e excluir respondem em menos de 200 ms. |
| RNF-02 | Precisão | Valores monetários são guardados como inteiros na menor unidade da moeda (centavos), sem ponto flutuante; arredondamento meio-para-cima só na exibição e nas parcelas, com a diferença na última parcela. |
| RNF-03 | Segurança e privacidade | MVP: dados só no navegador do usuário, nenhum dado financeiro enviado a terceiros (as APIs de cotação recebem apenas códigos de ativos e moedas). v1: autenticação do Supabase, Row Level Security em todas as tabelas, HTTPS e chaves de API apenas no servidor. Atender à LGPD para os dados dos membros convidados. |
| RNF-04 | Durabilidade dos dados | O sistema avisa quando o uso do `localStorage` passar de 70% da cota estimada e lembra o usuário de exportar o backup (F-20) pelo menos a cada 7 dias. |
| RNF-05 | Disponibilidade | MVP: funciona offline, exceto cotações. v1: segue a disponibilidade dos planos do Netlify e do Supabase (`A definir` conforme o plano contratado). |
| RNF-06 | Acessibilidade | WCAG 2.2 nível AA: contraste mínimo 4,5:1, navegação completa por teclado, cor nunca como única forma de informação (importante, já que o visual é colorido). |
| RNF-07 | Compatibilidade | Últimas 2 versões de Chrome, Edge e Firefox no desktop; layout responsivo a partir de 360 px de largura. Prioridade de desenho: desktop (1280 px ou mais). |
| RNF-08 | Internacionalização | Interface em português do Brasil; datas em DD/MM/AAAA; fuso America/Sao_Paulo; formatação de moeda pelo padrão pt-BR para cada moeda. |
| RNF-09 | Manutenibilidade | Cálculos financeiros (faturas, amortização, rendimentos, divisão, projeções) com testes automatizados e cobertura de pelo menos 90% no módulo de domínio. |
| RNF-10 | Portabilidade de dados | A troca de `localStorage` para Supabase não pode exigir mudança nas telas: o acesso a dados passa por uma camada de repositórios (ver System-Design). |
| RNF-11 | Observabilidade | MVP: erros capturados e exibidos com mensagem clara e registrados no console. v1: logs das funções no Netlify e do banco no Supabase; ferramenta de monitoramento `A definir`. |

### 10.5 Integrações e dependências técnicas

| Sistema / API / Serviço | Finalidade | Observações |
|---|---|---|
| API de cotações B3 (proposta: brapi.dev) | Cotação de ações, FIIs, ETFs e BDRs; Ibovespa | Exige token; limites e preço a confirmar no site antes de usar. |
| Banco Central — SGS | Séries de CDI, Selic e IPCA para renda fixa e comparação | Pública e gratuita; acesso pelo navegador (CORS) a validar. |
| API de câmbio (proposta: Banco Central PTAX ou AwesomeAPI) | Cotação de moedas para conversão em BRL | A escolher na implementação. |
| API de cripto (proposta: CoinGecko) | Cotação de criptoativos | Plano gratuito com limite de chamadas a confirmar. |
| API de ações internacionais (`A definir`) | Cotação de ativos fora do Brasil | Escolher entre provedores com plano gratuito; ver Perguntas em aberto. |
| Supabase (v1) | Postgres, autenticação, Row Level Security | Plano `A definir`. |
| Netlify (v1) | Hospedagem do front e funções serverless (proxy de APIs, tarefas agendadas) | Plano `A definir`. |

---

## 11. Premissas, restrições e dependências

**Premissas**
- O MVP será usado num único navegador por pessoa; os grupos são testados com perfis simulados no mesmo navegador.
- O volume de dados de um usuário cabe no `localStorage` durante o MVP (estimativa: alguns milhares de lançamentos por ano).
- As APIs públicas de cotação têm plano gratuito suficiente para uso pessoal.
- A moeda base do usuário é o real (BRL).

**Restrições**
- MVP sem backend: dados só no `localStorage` do navegador.
- Stack definida pelo autor: React com Vite no front; Supabase e Netlify como destino final.
- Sem prazo fixo; equipe de uma pessoa com apoio de agentes de IA.
- Custo de hospedagem e APIs o mais próximo possível de zero.

**Dependências**

| Dependência | Responsável | Prazo |
|---|---|---|
| Token da API de cotações (brapi.dev ou equivalente) | Lucas | Antes da fase de investimentos |
| Exemplos de extratos e faturas (OFX, CSV, Excel) dos bancos prioritários, sem dados sensíveis ou anonimizados | Lucas | Antes da fase de importação |
| Projeto no Supabase e site no Netlify | Lucas | Antes da v1 |

---

## 12. Riscos e mitigações

| Risco | Probabilidade | Impacto | Mitigação | Responsável |
|---|---|---|---|---|
| Perda de dados ao limpar o navegador (localStorage) | Média | Alto | Backup em JSON (F-20) com lembrete semanal; aviso antes de ações destrutivas. | Lucas |
| Limite de espaço do localStorage (em geral alguns MB por site) | Média | Médio | Formato compacto, aviso de uso (RNF-04) e camada de repositórios que permite trocar por IndexedDB sem mudar as telas. | Lucas |
| APIs de cotação bloqueadas pelo navegador (CORS), com limite ou fora do ar | Alta | Médio | Proxy do Vite no desenvolvimento; Netlify Functions na v1; cache das últimas cotações e entrada manual. | Lucas |
| Escopo grande para o MVP (18 funcionalidades Must) | Alta | Alto | Entrega em fases internas (seção 14), cada uma utilizável sozinha. | Lucas |
| Formatos de extrato diferentes por banco e mudanças sem aviso | Alta | Médio | Importador genérico com mapeamento de colunas salvo por banco. | Lucas |
| Erros em cálculos financeiros (faturas, juros, rendimento) | Média | Alto | Domínio isolado e testado (RNF-09), com casos conferidos contra simuladores conhecidos. | Lucas |
| Visual colorido prejudicar a legibilidade e a acessibilidade | Média | Médio | Tokens com contraste validado; cor sempre com rótulo ou ícone; auditoria com `/impeccable audit`. | Lucas |
| Migração para o Supabase exigir reescrita | Baixa | Alto | Contratos de repositório e esquema de dados pensados já para Postgres (ver System-Design). | Lucas |

---

## 13. Métricas de sucesso (Success Metrics) — **obrigatória**

- **Métrica principal (north star):** número de meses consecutivos fechados 100% no app (todas as contas e cartões conciliados, sem uso de planilha).

| Métrica | Baseline atual | Meta | Prazo | Como será medida |
|---|---|---|---|---|
| Meses consecutivos fechados 100% no app (north star) | 0 | 3 | `A definir` (após a v1) | Marcação de "mês fechado" no app |
| Tempo para fechar o mês | `A definir` (medir com o processo atual) | Menos de 15 min | `A definir` | Tempo entre abrir e concluir o fechamento, registrado pelo app |
| Categorias de gasto dentro do orçamento | `A definir` | Pelo menos 80% por mês | `A definir` | Relatório planejado x real (RF-15) |
| Metas, cofrinhos e quitações no prazo | `A definir` | 100% das metas com prazo vencido atingidas | `A definir` | Status das metas (F-10, F-12) |
| Planilhas e apps antigos ainda em uso | `A definir` (inventariar) | 0 | `A definir` | Contagem manual |

**Guardrails (não podem piorar)**

| Métrica | Limite aceitável |
|---|---|
| Divergência entre saldo no app e saldo real no banco após conciliação | R$ 0,00 |
| Perda de dados | Nenhum incidente sem backup de até 7 dias |
| Tempo de carregamento do dashboard | Menos de 1 s (RNF-01) |

**Plano de instrumentação**

| Evento | Quando dispara | Ferramenta |
|---|---|---|
| `mes_fechado` | Usuário conclui o fechamento do mês | Registro local no app (localStorage); tabela no Supabase na v1 |
| `importacao_concluida` | Importação de extrato confirmada (com número de linhas e duplicados) | Registro local |
| `cenario_simulado` | Usuário cria ou salva um cenário | Registro local |
| `backup_exportado` | Usuário exporta o JSON | Registro local |

---

## 14. Plano de entrega

Sem prazo fixo. As fases do MVP são sequenciais e cada uma termina com o app utilizável.

| Fase | Escopo (IDs) | Marco | Data-alvo |
|---|---|---|---|
| MVP · Fase 0 — Fundação | Projeto, design system, camada de repositórios, modelo de dinheiro multimoeda, perfis (F-18), backup (F-20), contas (F-09), categorias (F-08) | App abre, cria perfis, contas e categorias, exporta e importa backup | `A definir` |
| MVP · Fase 1 — Dia a dia | F-01, F-11, F-14, F-15, F-16 | Lançar, importar e conciliar um mês real | `A definir` |
| MVP · Fase 2 — Planejamento | F-03, F-04, F-06, F-07 | Orçamento planejado x real, projeção de 12 meses, simulações e dashboard | `A definir` |
| MVP · Fase 3 — Patrimônio | F-02, F-10, F-12, F-17 (cotações) | Carteira com cotação, cofrinhos e dívidas no dashboard | `A definir` |
| MVP · Fase 4 — Grupos e viagens | F-05, F-13 | Grupo com divisão proporcional e uma viagem em moeda estrangeira, com perfis simulados | `A definir` |
| v1 — Nuvem | Supabase + Netlify, F-18 real (login e convites), F-05 compartilhado de verdade, F-19 | App publicado e usado por mais de uma pessoa | `A definir` |
| v2 | Reavaliar Open Finance (F-21), notificações, exportações | `A definir` | `A definir` |

**Definição de pronto do MVP:** todas as funcionalidades *Must* da fase MVP implementadas; critérios de aceite da seção 10.2 passando em testes automatizados; um mês real conciliado no app com divergência de R$ 0,00 em relação aos bancos; backup e restauração testados; auditoria de acessibilidade sem problemas críticos.

---

## 15. Perguntas em aberto

| Pergunta | Responsável | Prazo para decidir |
|---|---|---|
| Qual API usar para ações internacionais, e com que limite gratuito? | Lucas | Antes da Fase 3 |
| A brapi.dev (ou alternativa) atende Ibovespa, FIIs e BDRs no plano gratuito ou será preciso plano pago? | Lucas | Antes da Fase 3 |
| Na divisão "proporcional à renda", a renda considerada é a do mês corrente, uma média ou um valor fixo informado? | Lucas | Antes da Fase 4 |
| O dashboard do MVP é fixo (com widgets que podem ser ocultados) e a personalização completa fica para a v1 (F-19)? | Lucas | Antes da Fase 2 |
| Quem são os membros previstos dos primeiros grupos e qual a familiaridade deles com tecnologia? | Lucas | Antes da v1 |
| Como medir o tempo atual de fechamento do mês para ter baseline? | Lucas | Antes da Fase 1 |
| Quais planos do Supabase e do Netlify serão usados na v1? | Lucas | Antes da v1 |

---

## 16. Glossário e anexos

**Glossário**

| Termo | Definição |
|---|---|
| Lançamento | Qualquer ganho, gasto ou transferência registrado. |
| Previsto x realizado | Previsto: lançamento futuro ou ainda não confirmado (recorrência, parcela). Realizado: já aconteceu e afeta o saldo. |
| Planejado x real | Planejado: valor de orçamento definido para uma categoria no mês. Real: soma dos lançamentos realizados da categoria. |
| Cofrinho | Reserva de dinheiro separada para uma meta, com valor-alvo e prazo. |
| Fatura | Conjunto das compras de um cartão entre dois fechamentos, paga no vencimento. |
| SAC / Price | Sistemas de amortização: SAC tem amortização constante e parcelas decrescentes; Price tem parcelas iguais. |
| CDI | Taxa de referência usada para medir e remunerar a renda fixa pós-fixada. |
| Cenário | Simulação que acrescenta ou remove ganhos e gastos sem alterar os dados reais. |
| Grupo | Conjunto de usuários que compartilham contas e lançamentos escolhidos, com uma regra de divisão. |
| Perfil simulado | No MVP, um usuário fictício criado no mesmo navegador para testar grupos. |
| Moeda base | Moeda em que os totais são consolidados (BRL). |

**Anexos**
- [System-Design.md](System-Design.md) — arquitetura, modelo de dados e passo a passo da migração para Supabase + Netlify.

---

## Checklist antes de aprovar

- [x] Toda funcionalidade está ligada a um problema declarado.
- [x] Todo requisito está ligado a uma funcionalidade e é testável.
- [ ] Toda métrica tem baseline, meta, prazo e forma de medição. *(baselines e prazos ainda `A definir`)*
- [x] A seção *Fora de escopo* está preenchida.
- [x] Toda pergunta em aberto tem responsável e prazo.
- [x] Todo risco tem mitigação e responsável.
- [x] Nenhum número ou citação aparece sem fonte.
- [x] O resumo executivo faz sentido lido isoladamente.
- [x] O controle do documento e o histórico de versões estão atualizados.

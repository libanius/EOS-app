# 09 — Build Status

## 2026-12-01 — D-254 / Leitura e coleta verificadas em produção

[PR #56](https://github.com/libanius/EOS-app/pull/56), [commit 82d70053](https://github.com/libanius/EOS-app/commit/82d70053b6f157c98a8dd6d83a970b7d70a0412c) e [deploy Vercel dpl_2NU82h9RhKdct9rEGTiRJEN4UnDQ](https://vercel.com/eoss-projects-97f5e8b4/eos-app/2NU82h9RhKdct9rEGTiRJEN4UnDQ) READY. O Supabase registrou coletas às 15h20 e 15h30 UTC das quatro fontes, com 156 revisões registradas. A API pública de produção retornou 64 avisos poligonais de Los Angeles e dois boletins do LAFD. FL retornou reporte desatualizado para Broward, Palm Beach e Seminole, cobertura parcial para Miami-Dade e nove registros de ação no estado. NY retornou cobertura parcial, conforme a matriz.

O [CI](https://github.com/libanius/EOS-app/actions/runs/46678612899) passou. Foram confirmados 1.270 testes, 24 focados em evacuações, migrações e histórico em Postgres isolado e pesquisa sem GPS em Chromium com Service Worker ativo. Signals e Pilot levaram à tela de Alertas no fluxo autenticado isolado. O mapa real montou a camada MapLibre com 81 polígonos capturados da API de produção, usando um mapa-base isolado. O Web Push foi testado em TLS loopback com um destinatário, payload criptografado, assinatura VAPID e HTTP 201. Não houve envio a aparelhos reais nem rotação de credenciais. A varredura de produção registrou push de evacuação desabilitado, zero autorizações e zero tentativas.

Uma sondagem posterior mostrou a API ainda com a hora da coleta de 15h20 após o Supabase avançar para 15h30. O caminho de leitura ganhou `no-store` explícito no fetch interno e cabeçalho de revalidação no PostgREST.

EVAC-T03 continua aberto. Falta confirmar entrega em um dispositivo autorizado via inscrição escolhida no próprio PWA. Sem perímetros específicos de evacuação, a FDEM não permite ativar push geográfico para suas linhas administrativas. O feed IPAWS Live depende do procedimento da FEMA. [Matriz de fontes](official-evacuation-coverage.md).

## 2026-12-01 — D-254 / Primeira coleta em produção e correção de leitura

O cron gravou em produção os quatro snapshots às 15h20 UTC, sem erro. Foram 81 registros CA, 64 LA County, dois boletins LAFD e nove registros de ação FL com inventário dos 67 condados. A primeira versão da API ainda devolveu indisponibilidade depois da coleta. A RPC de leitura dedicada `20261201152312` devolveu as chaves das fontes esperadas no Supabase de produção e passou no teste de privilégios em Postgres isolado. A confirmação pública depende do novo deploy. A rota real de Alertas foi testada com Chromium, conta isolada sem localização e Service Worker ativo. Exibiu dados CA e o boletim LAFD e, ao desligar a rede, exibiu a cópia offline com a hora da sincronização.

## 2026-12-01 — D-254 / Publicação de produção

O [PR #55](https://github.com/libanius/EOS-app/pull/55) foi integrado no commit [83378427](https://github.com/libanius/EOS-app/commit/83378427a3146e2bcac6a356ad42dc69f7b856a7) após [CI](https://github.com/libanius/EOS-app/actions/runs/46675308943) e preview aprovados. O [deploy de produção](https://vercel.com/eoss-projects-97f5e8b4/eos-app/CQxvpBSY7QfNoi4PWZBbqVWRUgWq) está READY e serve `eos-app-fawn.vercel.app`. O teste antes da primeira coleta confirmou `SOURCE_UNAVAILABLE` para CA e FL e `PARTIAL_COVERAGE` para NY. As migrações Supabase foram registradas com versões `20261201150019` e `20261201150414`. Os nomes dos arquivos agora correspondem ao ledger de produção.

## 2026-12-01 — D-254 / Push dirigido preparado

EVAC-T03 adiciona cruzamento de posição recente e precisa com polígonos explícitos, consentimento próprio, assinatura Web Push existente, VAPID compartilhado e trava atômica por usuário/zona/revisão. A liberação de envio por `OFFICIAL_EVACUATION_PUSH_ENABLED` fica desligada até teste em dispositivo autorizado. Testes isolados comprovam seleção de um destinatário, ausência de broadcast e deduplicação. Migrações aditivas `official_evacuations` e `official_evacuation_push` aplicadas no projeto EOS `alxurmgpyxjhvnliivbf`. Próximo passo, validar CI de #55 e confirmar a coleta automática e a leitura públicas após o deploy.

## 2026-12-01 — D-254 / Boletim do LAFD e cadeia isolada

PR [#55](https://github.com/libanius/EOS-app/pull/55). O índice do LAFD acrescenta dois boletins publicados, incluindo a ordem de 30/11, com vigência a confirmar e proveniência direta. A API local leu snapshots reais de quatro adaptadores em Postgres isolado. Verificações HTTP passaram para CA/Los Angeles (64 zonas deduplicadas com geometria e a ordem do LAFD), FL/Seminole (voluntária sem perímetro cadastral), Miami-Dade e NY (cobertura parcial) e estado inválido (400). Chromium isolado confirmou a tela de pesquisa, troca CA → FL → NY e a cópia offline rotulada com a última sincronização. O teste do componente usou service workers desativados. Nenhuma alteração ou envio em produção durante esses testes. Próximo passo, publicar leitura após CI e validar a primeira coleta orgânica. Push geográfico permanece no EVAC-T03.

## 2026-12-01 — D-254 / EVAC-T02 em revisão

Branch `codex/p0-official-evacuations`. Integração pública de zonas Genasys pelo LA County OEM traz 64 avisos com polígonos; a busca CA combina fontes por zona e ação com links de proveniência. Busca estadual/condal em Alertas, acesso por Signals e Pilot, polígonos confirmados no mapa e cache local rotulado com hora da coleta. O Service Worker usa rede para a API; a tela controla a leitura de sua cópia local. Links oficiais do LAFD, LA County, NWS e dos condados prioritários da FL acompanham a consulta. A suíte local passou com 1.264 testes. A [matriz](official-evacuation-coverage.md) contém os 67 reportes FL e evidência do incidente. Falta obter fonte local estruturada para ordens por endereço do LAFD e confirmar coberturas independentes na Flórida. Push de evacuação, execução em produção e teste de PWA real seguem como critérios abertos. O PR #33 é concorrente em Alertas, sem alterações nesta missão.

## 2026-12-01 — D-254 / EVAC-T01 verificado localmente

Adaptadores Cal OES/FDEM em `lib/evacuations`, consulta em `/api/evacuations` e coleta no cron existente. Comunicação direta ao vivo: 81 geometrias CA e 67 condados FL (nove registros de ação, inclusive levantamentos). TypeScript e 17 casos Jest passaram. Migração verificada em Postgres isolado (PGlite), incluindo escrita concorrente fora de ordem, histórico de geometria, retenção em falha e privilégios de anon. A execução local não altera produção. Próximo passo, EVAC-T02, integração de leitura e cobertura adicional, com as lacunas registradas na [matriz](official-evacuation-coverage.md).

## Operational handoff 2026-11-30 — aviso de leitura do scanner no iPhone (D-253)

Primeiro teste do dono no iPhone (2026-11-30): o scanner leu e gravou, mas nada avisou a leitura e ele continuou apontando. Correção (spec v1.6 §4.8): moldura verde "✓ Lido" / "✓ +1" na câmera, áudio liberado no toque que abre a folha (`lib/scan-feedback.ts`), vibração pela API ou, no iPhone, pelo toque leve do iOS 18+. **Ainda falta conferir no iPhone depois desta correção** (som, toque leve e moldura); isso entra na ROOT-T08. Próximo: ROOT-T07.

## Operational handoff 2026-11-30 — ROOT-T06 (folha do scanner)

O Estoque tem um ícone de scanner no topo e a folha Novo item tem "Escanear código de barras". A folha usa `/api/scan/resolve` e `/api/scan/commit` (ROOT-T04 e T05). É a primeira parte do scanner que aparece para quem usa o app. Conferida num navegador com dados de teste; falta a conferência no iPhone (ROOT-T08). Spec v1.5 §4.8 (D-252). Próximo: ROOT-T07 (busca pelo nome e curador do nome livre).

## Operational handoff 2026-11-30 — ROOT-T05 (`/api/scan/commit`)

`POST /api/scan/commit` grava Entrada e Saída no Estoque (dentro de `withStockWrite`), a escolha da casa (`household_product_choices`) e a memória do EOS (`product_codes`). Itens do scanner têm `barcode` e `provenance_ref = 'scanner'`. `HouseItem` passou a trazer `barcode`. Nenhuma tela chama a rota ainda. Spec v1.4 §4.7 (D-251). Próximo: ROOT-T06 (a folha do scanner).

## Operational handoff 2026-11-30 — ROOT-T04 (curador e `/api/scan/resolve`)

`POST /api/scan/resolve` existe e grava na memória do EOS (`product_codes`): é a primeira escrita do scanner em produção. Nenhuma tela chama a rota ainda (a folha vem na ROOT-T06). Usa `OPENAI_API_KEY`/`OPENAI_MODEL` como o resto do app. Spec v1.3 §4.6 (D-250). Próximo: ROOT-T05 (`/api/scan/commit`, entrada e saída no Estoque).

## Operational handoff 2026-11-30 — ROOT-T03 (bancos públicos e a cadeia)

`lib/scan-banks.ts` (Open Food Facts, openFDA, UPCitemdb) e `lib/scan-resolve.ts` (casa → memória do EOS → bancos, com limites no Postgres e cache de 15 min). Spec v1.2 §4.5 (D-249). Nada no app chama isto ainda e nada é gravado. `OPENFDA_API_KEY` é opcional. Próximo: ROOT-T04 (curador + `POST /api/scan/resolve`).

## Operational handoff 2026-11-30 — ROOT-T02 (regras do scanner)

Migração `stock_root` aplicada em produção (PR #48). Regras puras do scanner em `lib/scan-rules.ts` com 54 testes; o spec passa a v1.1 (§4.4 escrito por inteiro, D-248). Nada no app chama estas funções ainda. Próximo: ROOT-T03 (cadeia de resolução e clientes do Open Food Facts, openFDA e UPCitemdb).

## Operational handoff 2026-11-30 — ROOT-T01 (migração do scanner)

Spec STOCK-ROOT-001 v1.0 Ready (D-247), desenho da folha do scanner aprovado pelo dono. Migração `20261130000000_stock_root.sql` (memória do EOS `product_codes`, escolhas da casa, `holdings.barcode`): **precisa de autorização do dono para ir à produção**; nada no app a usa ainda. Teste: `npm run test:root-sql`. Próximo: ROOT-T02 (funções puras).

## Operational handoff 2026-11-30 — HPLAN-T10 (tipo e raiz na origem)

Pilot, EDU, Alertas, Debrief e gerador de kit passam a gravar `kind` e a raiz do Estoque (`lib/proposal-key.ts`). Na folha "Novo item" do Estoque aparece "Isto cobre um item do Plano?" quando a casa tem ITEM com raiz própria ainda não coberto. Linhas antigas não mudam. Nenhuma migração. Com isto, HOUSEHOLD-PLAN-001 (T01–T10) está completo; o próximo spec previsto é o STOCK-ROOT-001 (código de barras + curador por LLM).

## Operational handoff 2026-11-29 — HPLAN-T09 (conferência nas três contas)

Plano da casa recalculado com os dados de produção para Paulo, Daniela e Paola: o mesmo nas três. Achado e corrigido: item sem unidade contra estoque em `un` dava "não medido" e o `pct` ficava 0%; agora conta na unidade da raiz (spec v1.5). Depois do deploy, o World das três contas passa a ler 50%. Próximo: HPLAN-T10 (Pilot e EDU propõem ITENS com a raiz do catálogo).

## Operational handoff 2026-11-29 — HPLAN-T08 (revisar plano antigo)

O Admin vê "Revisar plano antigo · N" em Preparação › O que falta quando há linhas de `checklists` dele fora do Plano da casa. Cada linha: trazer (Item com raiz, ou Ação) ou descartar; a decisão fica em `legacy_plan_reviews` e não volta. **A migração `20261129010000_legacy_plan_reviews.sql` precisa ser aplicada em produção antes do deploy** — sem ela a entrada não aparece (a rota responde 500 e a tela some com a seção). Próximo: HPLAN-T09 (conferência nas três contas).

## Operational handoff 2026-11-29 — HPLAN-T07 (saída de morador)

Quem sai da casa (por "sair", saindo do círculo ou removido pelo Admin) tem os itens da Casa retratados em `household_departure_items` antes da saída. O Admin vê o cartão na Família e decide item a item; "fica" move o item para a conta dele com as duas contas travadas e recalculadas. Próximo: HPLAN-T08 (revisar plano antigo).

## Operational handoff 2026-11-29 — HPLAN-T06 (escritas com papéis; checklist e Pilot da casa)

Toda escrita no Plano passa por `writePlan` (`lib/household-plan-write.ts`), com a tabela de papéis do §3.4. `/api/checklist` e as rotas legadas (`toggle`, `[id]`) servem e escrevem o Plano da casa: as telas não mudaram, mas agora mostram o plano das três contas e respeitam papéis (Viewer recebe 403 em adotar/editar/apagar; a tela recarrega). Pilot lê o `pct` da casa. Spec v1.3 §4.3a registra onde cada escrita grava. Próximo: HPLAN-T07 (saída de morador).

## Operational handoff 2026-11-29 — HPLAN-T05 (World lê o Plano da casa)

`GET /api/plan` (`lib/household-plan-server.ts`) devolve o Plano da casa; a faixa do World usa o `pct` da casa. Esperado em produção: Paulo, Daniela e Paola com o mesmo número (50%) e a mesma faixa. Ainda por conta, até a T06: `/api/checklist` (O que falta, Preparação, legados) e o Pilot. Próximo: HPLAN-T06 — escritas com papéis e `/api/checklist` + Pilot servindo a casa.

## Operational handoff 2026-11-29 — HPLAN-T04 (funções puras do Plano da casa)

`lib/household-plan.ts` + 24 testes: `housePlan`, `derivedStatus`, `canDo`, `departureSnapshot`. As Casas de todas as contas viram filhas de uma raiz virtual para a cobertura enxergar a casa inteira. Nada lê essas funções ainda. Próximo: HPLAN-T05 — `GET /api/plan`, `/api/checklist` servindo o Plano da casa e o World lendo o `pct` da casa (é aqui que as três contas passam a ver a mesma faixa).

## Operational handoff 2026-11-29 — HPLAN-T03 (classificação ITEM/AÇÃO) + spec v1.1

Spec HOUSEHOLD-PLAN-001 v1.1 (§3.3a, D-244): o ITEM se liga ao Estoque pela **raiz** do catálogo. `lib/plan-kind.ts` + `npm run classify:plan` (a seco por padrão; correções do dono em `scripts/plan-kind-overrides.json`). Simulação contra produção: 4 linhas — 2 nomes livres → AÇÃO, 2 itens do Pilot do Paulo ligados à raiz (`remedios-reserva`, `pilhas`). **Gravada em produção em 2026-11-29** com autorização do dono e conferida (4 linhas, ITEM 2 / AÇÃO 2, nenhum ITEM sem raiz). Próximo: HPLAN-T04 (funções puras do Plano da casa). HPLAN-T10 (Pilot/EDU propõem com raiz) e o futuro STOCK-ROOT-001 (código de barras + curador LLM) estão registrados.

## Operational handoff 2026-11-29 — HPLAN-T02 (migração do Plano da casa)

`20261129000000_household_plan.sql`: `requirements.kind` (`ITEM`/`ACTION`, padrão `ITEM`) e `household_departure_items` (retrato da saída de morador, só service role). Aditiva e idempotente; `npm run test:plan-sql` 21/21 em Postgres 16. Nenhum código lê as colunas novas ainda. Próximo: HPLAN-T03 — script de classificação ITEM/AÇÃO a seco, lista para o dono revisar antes do `--apply`.

## Operational handoff 2026-11-28 — HOUSEHOLD-PLAN-001 Ready + HPLAN-T01

Diagnóstico com dados de produção: casa do dono (Paulo Admin, Daniela Editor, Paola Viewer, todos `confirmed` no círculo `406b0066…`) tem 75,71 L e 12 pessoa-dias = **4,0 dias** para as três contas. O "0.0 dias" que a Daniela viu às 13:12 UTC era a faixa antes da casa responder (`useWorldData` começava em 0). A diferença índice × dias entre as contas vem de `checklistPct` por conta (Paulo 1/2 = 50% → seguro → clima; Daniela 0 itens → atenção → casa). Spec `specs/HOUSEHOLD-PLAN-001-o-plano-e-da-casa.md` aprovado Ready (D-243). HPLAN-T01 entregue no PR #38. Próximo: HPLAN-T02 (migração `kind` + `household_departure_items`).

## Operational handoff 2026-11-27 (fim) — PUSH-403-001 ✅

Push no iPhone funcionando de ponta a ponta: PR #35 (VAPID limpo/conferido) em produção; teste das 12:02 ET apareceu na tela bloqueada. O 201 anterior sem notificação era a **permissão de notificação do EOS negada no iOS**, não o servidor. Projeto duplicado `abre-usa-s-projects/eos-app` apagado pelo dono. PR #36 (recibo de entrega) fechado sem merge por decisão do dono. Este PR migra as 7 rotas/arquivos restantes que liam VAPID cru (incl. `lib/hazards/scan.ts`, alertas reais) para `lib/vapid.ts`. Próximo: confirmar um alerta real ou ping de família chegando no iPhone.

## Operational handoff 2026-11-27 — PUSH-403-001: Apple 403 no TESTE EOS

Dono testou no iPhone: `NÃO ENVIADO · HTTP 502 · provider HTTP 403`. 403 da Apple = JWT VAPID recusado para aquela inscrição. Correção em `specs/PUSH-403-001-apple-recusa-push.md`: `lib/vapid.ts` limpa `\n`/aspas/espaços das variáveis, normaliza `VAPID_SUBJECT`, confere matematicamente o par pública/privada (503 `key_pair_mismatch` antes de gastar a cota); rota de teste devolve `providerReason` (ex. `BadJwtToken`); `lib/push.ts` usa o mesmo módulo e loga `status@host reason=`. No iPhone, a tela MAIS renova sozinha a inscrição feita com chave antiga e renova também após um 403. Pendente: deploy e CA8 (teste no iPhone). Rotas que ainda leem `process.env` direto: planos, círculos, ping, simulação, varredura de perigos.


## Operational handoff 2026-11-23 — ALERT-T10: iPhone TESTE EOS

Branch: fix/eos-iphone-self-push-test-20261123 (separate from unfinished tornado PR #33 / commit 45c1d77). Server route POST /api/push/self-test binds the browser's PushManager endpoint to the authenticated EOS account. Refuses external origins and non-Apple push hosts; distributed atomic rate limit fails closed. Sends one fixed, non-emergency notification via server-side VAPID. UI in MAIS > Alertas Push has “Enviar TESTE EOS para este iPhone”. No re-subscription required and no other household members receive it.

**Push status: NOT SENT yet.** Code preparation is not live delivery. Gate: CI/build, merge of this *separate* hotfix, production Vercel READY, then owner taps test from installed PWA with EOS closed afterward. Capture provider host/HTTP and ask owner whether it appeared on lock screen. Existing errors web_push_status=403 are NOT fixed by this diagnostic endpoint and their provider cannot be assumed from existing logs. Apple registration at 12:53 ET is only time correlation. Keep PR #32 (403 diagnostics) and PR #33 (tornado UX) independent.

> The single most important file for resuming a session. Read this first after AGENTS.md.
> Last updated: 2026-09-03

---

## HANDOFF PRIORITÁRIO — EOS Alerts / iPhone Web Push — 2026-11-23

**Estado: NÃO CONCLUÍDO. Nenhuma notificação de teste foi enviada ao iPhone. Não aguardar execução em background.** O proprietário autorizou testes controlados e correções, e quer um resultado verificável, não promessas de trabalho futuro. Próxima LLM deve executar a etapa técnica durante sua sessão e reportar o resultado.

- Dispositivo: iPhone com EOS instalado via Safari > Add to Home Screen, abrindo em tela cheia (PWA, não app nativo). Em More > Alertas Push, UI mostra **ATIVADO** e `Push alerts enabled on this device.` Não pedir para desativar, apagar PWA ou recriar inscrição sem necessidade.
- Supabase EOS: conexão chamada **EOS**, project ref `alxurmgpyxjhvnliivbf` (não confundir com organização Primary). Consulta SQL de leitura funcionou em 2026-11-23. `public.push_subscriptions` tem `id,user_id,endpoint,p256dh,auth,created_at`. Consulta agregada encontrou **6** inscrições Apple `web.push.apple.com` e **1** FCM. Nova inscrição Apple registrada em **2026-11-23 17:53:05.962833 UTC (12:53 ET)**, coincidindo com a ativação no iPhone; é forte indício, **não prova identidade por si só**. Não expor endpoint completo, chaves, user_id ou credenciais nos relatórios.
- Logs de 48h consultados em 2026-11-22: `notification_delivery_log` com **21 failed**, todos com `detail=web_push_status=403`; **19 no_subscription**; **1 sent** (aceitação do transporte, não comprova chegada ao aparelho). Não atribuir 403 à Apple sem correlacionar o endpoint de cada tentativa; a tabela de logs não armazena host.
- `hazard_events` recebe NWS; `hazard_transitions` registra transições. `provider_health` estava vazia na consulta. Isso não comprova cobertura integral nem confiabilidade do sistema.
- Branch `feat/eos-tornado-emergency-ux-20261121`, PR draft **#33** https://github.com/libanius/EOS-app/pull/33, último commit de integração **bd47ed274b74210acd699323beeb79d5b144b408**. Integra `TornadoEmergency` em `components/world-v2/AlertsPage.tsx` usando `ev.hazardType === 'tornado_warning' || 'tornado_watch'`, com componentes em `components/world-v2/TornadoEmergency.tsx` e `lib/hazards/tornado-experience.ts`. Preview Vercel desse commit **READY**; NÃO é produção e CI mais recente não foi confirmado como concluído. Verificar CI/preview antes de merge. Mapa NWS e offline persistente ainda não validados.
- PR #32 https://github.com/libanius/EOS-app/pull/32 contém diagnóstico Web Push 403, não correção demonstrada; verificar estado e conflitos antes de integrar.
- Código: `app/api/push/subscribe/route.ts` autentica usuário e grava inscrição; `lib/push.ts` usa `web-push` e VAPID; `lib/hazards/scan.ts` também envia diretamente via `webpush.sendNotification`. Não foi encontrada rota de teste nos caminhos `app/api/push/test/route.ts` e `app/api/notifications/test/route.ts`; isso não prova ausência em todo o repositório. Não usar SQL para enviar push, nem notificar todos os assinantes.

**PRÓXIMA AÇÃO EXATA:** (1) identificar o usuário/inscrição correta por vínculo autenticado com a PWA e pelo horário, sem adivinhar; (2) encontrar ou criar endpoint de teste **autenticado e restrito ao próprio usuário**, com rate limit, sem secrets no cliente, usando credenciais VAPID server-side, e mensagem inequivocamente **“TESTE EOS — Nenhuma emergência está acontecendo”**; (3) verificar deployment e disparar **uma única** notificação de teste para o dispositivo do proprietário; (4) reportar status HTTP/host de forma segura e pedir confirmação de recebimento no iPhone com app fechado; (5) corrigir 403 se persistir; (6) testar evento NWS histórico, geometria, UX, offline e dedup sem alertas falsos a terceiros; (7) só então considerar merge/deploy. Proprietário já autorizou testes e correções; para mudanças de risco ou mensagens reais a terceiros, confirmar escopo.

**REGRA DE COMUNICAÇÃO:** Ao encerrar, dizer explicitamente “envio realizado” ou “não enviado”, o que foi verificado e o bloqueio. A LLM não trabalha depois de terminar a resposta; não dizer “vou continuar” sem executar ferramentas. Usuário não deve ficar esperando um push que não foi enviado.

---


## Referências do Pilot legíveis — 2026-11-09

PILOT-KNOW-T02 / D-241, versão 0.2.5: fontes/rótulos sobem para `--ink-2`; links normais e visitados usam o token global `--ac` (Signal), com sublinhado, foco e quebra de títulos longos. A cor de risco não interfere na referência editorial. Tipos, lint e diff-check aprovados. Contraste calculado sobre fundo de referência #343e35: Signal 6,74:1, texto secundário 5,11:1; não é medição de todos os fundos translúcidos.

## Pilot conhece Sinais e EDU publicados — 2026-11-09

PILOT-KNOW-T01 / D-240, versão 0.2.4: leitura direta paginada de Sinais e EDU aprovados, busca PT/EN por título/assunto + histórico recente + relevância vetorial, vínculo por content_slug. Dados atuais substituem vetores editoriais antigos. Referências do servidor no JSON e SSE done, links clicáveis no chat. Falhas de leitura são explícitas no contexto; nenhum pacote review ou dado de família é escrito. Link de aula usa `/preparedness/aprender?contentId=...` porque `/edu` redireciona perdendo a query.

Validação: tipos, lint, lint:scripts, 872 testes e build passaram. Snapshot editorial real de produção (1 Sinal publicado e 4 aulas aprovadas), recuperação PT/EN do Fortress e acompanhamento aprovados, com Sinal e aula vinculada presentes mesmo sem embeddings. Testes da rota verificam contexto enviado ao modelo e referências no JSON/SSE com provedor simulado; não equivalem a conversa autenticada com modelo real em produção. Uma execução da suíte encontrou teste APNs pré-existente probabilístico (primeiro byte aleatório da assinatura); repetição isolada e suíte completa passaram, sem alterar push. Próxima tarefa do núcleo permanece CONTENT-T06 (bloqueada por revisão do dono).

## Conferência da entrega de conteúdo — 2026-11-08

CONTENT-T08: erros de consulta do estado deixam de virar 404/estado vazio. GET/PUT retornam 503 com tabela e código, sem payload; após receive, `received: true` preserva a confirmação da RPC. Pauta de água confirmada em content_packages como review v1, sem publicação. A divergência da API está em diagnóstico.

## Entrega remota de pautas — 2026-11-08

CONTENT-T07 / D-239: credencial própria de agente, restrita a GET e PUT review; preserva chave original e aprovação do dono no admin. 856 testes, tipos, lint e build aprovados. Variável server-only configurada na Vercel. Sem alteração em fotos, UI, FORTRESS ou cutover CONTENT-T06.

## iPhone sem tela branca — 2026-11-08

BRAND-T04 (D-238): `start_url` passa a `/abrir` (estática, fora do middleware, em cache no SW); a abertura roda ali e só sai quando a navegação de cliente chega a `/dashboard` ou `/`. 13 `apple-touch-startup-image` com o primeiro quadro da abertura (`public/splash/`, `scripts/gen-ios-splash.py`). Volta de 2,4 s com sequência completa garantida; logo inteiro 1,7 s. v0.2.1. Validação: type-check, lint, build, `npm test` 850/850, `npm run test:boot` 19/19. Quem já tem o ícone no iPhone precisa adicioná-lo de novo.

## Identidade v0.7 — 2026-11-08

BRAND-T01…T03 (D-237): abertura em `components/BootSplash.tsx` (O gira no plano esquerda→centro→direita→centro enquanto carrega, para no centro, E e S entram; uma vez por sessão; fora de ficha, Sinal compartilhado e páginas legais; some em 6 s no pior caso). Ícones v0.7 nos mesmos caminhos + `apple-touch-icon.png` e favicons 16/32; `theme_color` basalto. Versão `EOS v0.2.0 · <commit>` no rodapé (landing, legais, MAIS) via `components/AppVersion.tsx` + `next.config.mjs`. Validação: type-check, lint, `next build`, `npm run test:boot` 15/15. Próxima tarefa do núcleo permanece CONTENT-T06.

## Compartilhamento de Sinais — 2026-11-07

SHARE-T01 (SIGNAL-SHARE-001): página pública PT/EN em `/sinais/[slug]/compartilhar`, fora da casca privada. Capa FORTRESS em `public/signals/fortress-share.jpg`; Open Graph, compartilhamento nativo e copiar resumo com um único link EOS. Sem números da família. Cadastro gratuito preserva retorno ao protocolo pelo callback e onboarding e planos apontam à oferta existente. Protocolo, inventário e APIs continuam autenticados. Sem migração. Validação: type-check, lint, 850 testes e build; HTTP anônimo verifica conteúdo, capa, metadados, 404 e redirecionamento privado. Próxima tarefa do núcleo permanece CONTENT-T06.

## Current State

| Field | Value |
|---|---|
| **Current Phase** | **Casca Nativa (MOB)** — o EOS deixou de ser só Web/PWA em 2026-08-31 (D-228). Execução de Plano (EXEC) segue viva no núcleo, que agora serve as duas superfícies. |
| **Migração aplicada** | ✅ `20260828000000_ndl_dedup_arbiter.sql` (D-222) — aplicada pelo dono em 2026-08-28 e verificada: `npm run test:hazard-dedup` passou de **1/6 para 6/6**, incluindo o controle negativo. Dedup e cooldown de 30 min voltaram a valer. |
| **Agendador migrado** | ✅ pg_cron (D-222 / ALERT-T08) — `supabase/pg_cron_hazard_scan.sql` rodado pelo dono em 2026-08-28. **Disparo autônomo confirmado** às 17:20:03 e 17:40:03 UTC, três segundos após a marca dos 10 min, partindo de dentro do banco. Cadência real: 10 min (era mediana de 43 min com buracos de até 11,6 h). `CRON_SECRET` no Vault, não no corpo do job. |
| **Current Task** | **MOB-T06 — release nas lojas. É tarefa do DONO, não de código.** Contas Apple/Google, App ID com Push e Associated Domains, chave `.p8`, `google-services.json`, keystore, `.well-known`, ícones. Lista fechada em `docs/39-native-shell.md` §5. |
| **✅ Migração `push_devices`** | **Aplicada.** `20260831000000_push_devices.sql` existe em produção — verificado pelo dono no SQL Editor em 2026-11-02. O que ainda impede o push nativo de entregar são só as credenciais `APNS_*` e `FCM_SERVICE_ACCOUNT_JSON` (`npm run setup:push`). |
| **⚠️ Bloqueio operacional** | **`APNS_*` e `FCM_SERVICE_ACCOUNT_JSON` não estão configuradas.** Com elas ausentes o app instala, abre e **não notifica**. `enviarParaAparelhos` conta esses aparelhos como **falha**, nunca como "sem aparelho" — a D-119 existe para que "não enviei" nunca se confunda com "enviei". |
| **Próxima tarefa de código** | **AUTHOR-T01 — rascunho persistente em IndexedDB.** Não iniciar sem ler `specs/PLAN-AUTHOR-001-autoria-do-plano.md`. |
| **Deploy Vercel** | ✅ Hotfix 2026-09-03 — `.vercelignore` passou de `native` para `/native`. A forma antiga também removia `lib/native/{bridge,push,vault}.ts` do pacote enviado ao Vercel, e o `next build` falhava com `Module not found: Can't resolve '@/lib/native/…'`. |
| **Last Completed Task** | **INV-T05 — Validade e Pilot (2026-11-07, INVENTORY-001)** — vencidos e a vencer em "precisa de atenção"; o Pilot lê o estoque item a item (onde está, de quem é, o que vence); "O que falta" mostra o item que cobre. Fecha o código da INVENTORY-001 (T01–T05). **Próxima:** CONTENT-T06 — telas do Sinal lendo do banco. |
| **Anterior** | **HOUSEHOLD-FIX-001 / D-231 — Casa à prova de erro (2026-11-03)** — aviso de nome parecido no endereço e ao corrigir convite; lista "já moram aqui" no formulário; convites com Enviar / Corrigir nome / Remover; dependente removível do cartão; "Desfazer" de 8 s; círculo criado no toque de "Enviar convite" (plano Família); alerta de duplicata cobre convite, dependente e conta; "São duas pessoas" persistido. Migração `20261103180000_household_distinct_pairs.sql` **aplicada** em produção. 14 testes novos (669 passando), lint, type-check e `next build` limpos. |
| **Anterior (MOB)** | **MOB-T01…T05 / D-228 + D-229 — Apps nativos iOS e Android (2026-08-31)** — casca Capacitor nas duas plataformas em `native/` (workspace próprio, fora do build da Vercel); ponte `lib/native/` que fala com `window.Capacitor` sem entrar no bundle de quem usa navegador; push nativo ponta a ponta com APNs HTTP/2 e FCM v1 escritos em `node:crypto`, sem SDK e **sem Firebase no iOS**; leque aditivo ligado às 7 chamadas antigas, inclusive `hazards/scan.ts`; cofre offline que faz o app abrir e mostrar ficha e plano com zero rede. **D-229 achada no caminho**: o alerta manual do círculo lia `push_subscriptions` com o cliente do usuário e a RLS o reduzia à própria assinatura de quem enviava — nenhum membro jamais recebeu um. 49 testes novos (616 no total, 615 passando), lint e `next build` limpos. |
| **Anterior** | **WV2-T32 / D-223+D-224+D-227 — Camadas NHC operacionais no Mundo (2026-08-29)** — centro, cone, trajetória, pontos, passado, watches/warnings, wind radii, 34/50/64kt WSP, chegada inicial/provável de ventos TS e desenvolvimento tropical viraram subcamadas; legenda operacional NHC adicionada; popups oficiais no mapa. Primeiro corte: `test:weather` 19/19; follow-up D-227 validado por provider real + lint/type-check + `test:weather` 20/20. |
| **Spec Ready** | `specs/PLAN-EXEC-001-execucao-de-plano.md` **v1.1** — execução de plano como modo operacional; D-212, D-217. |
| **Spec Ready** | `specs/PLAN-AUTHOR-001-autoria-do-plano.md` — integridade do rascunho na autoria; D-217. |
| **Migração aplicada** | ✅ `20260813210000_profiles_auth_fk.sql` (D-175) — aplicada e verificada em 2026-08-28: **12 perfis para 12 contas, 0 órfãos**. A FK foi provada por controle negativo — inserir perfil sem conta devolve `23503 … viola profiles_id_auth_users_fkey`. |
| **Migrações aplicadas** | `locations`, `holdings`, `kits`, `requirements`, `checklists.status` — todas verificadas por REST. |
| **Falha de teste pré-existente** | `lib/__tests__/wind-scalar-field.test.ts` (1 de 616) falha por causa de alterações **não commitadas** em `components/world-v2/useWeatherLayers.ts`, anteriores à sessão da D-228 e sem relação com ela. Não foi tocada de propósito: mexer ali sobrescreveria trabalho em andamento de outra pessoa. |
| **Migrações aplicadas** | As duas de Preparedness State **aplicadas em 2026-08-13** e verificadas por REST: `locations`, `holdings`, `kits`, `requirements` → 200. Nenhuma pendência operacional. |
| **Migração aplicada** | ✅ `20260824000000_hazard_alerting.sql` — aplicada pelo dono e **verificada por REST em 2026-08-28**: as 6 tabelas e as 9 colunas novas (`hazard_events.metrics/scan_key/last_seen_at`, `notification_delivery_log.transition_id/dedup_key/detail`, `user_hazard_preferences.basin_wide_tropical/push_enabled`, `profiles.language`) respondem 200. |
| **Env verificada** | ✅ `CRON_SECRET` — a nota de pendência estava **velha**. Sondado em 2026-08-28: a rota de produção responde `401` (e não `503`) a um token errado, logo está setada na Vercel; e o workflow *Hazard scan* soma 67 execuções com **zero falhas**, o que só é possível com o segredo do GitHub batendo com o da Vercel. |
| | **ALERT-T08 + ALERT-T09 / D-222 — a trava de duplicidade volta a existir, e o agendador sai do GitHub (2026-08-28)** |
| | **ALERT-T01→T04 / D-220 — alertas por mudança com push real na tela de bloqueio (2026-08-24)** |
| | **D-188 / COMMS-T12 — lista, thread e conversa individual (2026-08-15)** |
| | **AUTHOR-T02 / D-217 — confirmar ponto deixa de ser bloqueado por precisão (2026-08-19)** |
| | **D-221 — vento sempre começa desligado; controle do vento para de sumir sozinho (2026-08-19)** |
| | **D-219 — campo escalar do vento amostra em rede, não por pixel (2026-08-19)** — ligar o Vento congelava a página em qualquer navegador, pior no híbrido por causa do terreno 3D. |
| | **Correções da tela de execução, vistas em uso (2026-08-19)** — rótulo de protocolo nunca sai vazio; faixa de execução deixa de apagar o texto na ponta direita. |
| | **D-216 / PLAN follow-up — excluir plano arquiva, com trava de execução em curso (2026-08-19)** |
| | **EXEC-T06 — Promoção de ponto do dia + basemap persistente (2026-08-19)** |
| | **EXEC-T05 — Estado compartilhado e encerramento (2026-08-19)** |
| | **EXEC-T04 — Playbook por papel offline-first (2026-08-19)** |
| | **EXEC-T03 — `family_plan_executions` + disparo por gesto (2026-08-19)** |
| | **EXEC-T02 — `plan_sessions` + armar/desarmar (2026-08-19)** |
| | **EXEC-T01 — `circle_places` + waypoints por referência (2026-08-19)** |
| | **EXEC-T00 — cache offline por `(circleId, planId)` para múltiplos planos (2026-08-19)** |
| | **D-211 / PLAN follow-up — Casa usa perfil ou mapa direto, sem modal intermediário (2026-08-18)** |
| | **D-210 / PLAN follow-up — picker de endereço não embaça a tela (2026-08-18)** |
| | **D-209 / PLAN follow-up — casa pode ser confirmada sem digitar nome manual (2026-08-18)** |
| | **D-207 / PLAN-T11 — execução escolhe protocolo dentro do plano (2026-08-17)** |
| | **D-208 / PLAN-T12 — protocolos têm tipo de ação, destino e rota (2026-08-17)** |
| | **D-205 / WV2 touch follow-up — alça de retorno do sheet não rouba pan do mapa (2026-08-16)** |
| | **D-204 / SIM-T08 follow-up — leituras simuladas ajustam por slider e stepper (2026-08-16)** |
| | **D-201 / WV2-T31 — controles de vento recolhíveis junto ao botão Vento (2026-08-16)** |
| | **D-200 / WV2-T30 — Surge usa Peak Storm Surge Forecast do NHC/CPHC (2026-08-16)** |
| | **D-197 / WV2-T29 — painel de Camadas rola em qualquer device (2026-08-16)** |
| | **D-196 / WV2-T28 — controles laterais do mapa sempre expandidos (2026-08-15)** |
| | **D-193 / WV2-T27 — mapa esconde completamente o sheet do Mundo (2026-08-15)** |
| | **D-192 / NAV-T09 follow-up — navegação comum usa amarelo do Treino; top nav sem faixa (2026-08-15)** |
| | **D-190 / NAV-T10 — componente shadcn BottomNavBar como exemplo standalone (2026-08-15)** |
| | **D-189 / NAV-T09 — BottomNav vira pílula expansível (2026-08-15)** |
| | **D-188 / COMMS-T11 — a conversa vira uma coisa (2026-08-15)** |
| | **D-177 / NAV-T04 — Plano e Aprender entram na Preparação (2026-08-13)** |
| | **D-176 / PREP-T10d — Cutover: `requirements` é a verdade (2026-08-13)** |
| | **D-175 / PREP-T15 — Um perfil sem conta não tem significado (2026-08-13)** |
| | **D-174 / PILOT-T12 — "Não sabemos" ≠ "você não tem nada" (2026-08-13)** |
| | **D-173 / PREP-T10c — Backfill aplicado; forma do cutover definida (2026-08-13)** |
| | **D-172 / PREP-T10b — Escrita dupla validada contra o banco (2026-08-13)** |
| | **D-171 / PREP-T10 fase 1 — Estados de aquisição; "não se aplica" (2026-08-13)** |
| | **D-170 / PREP-T09 — Amortecimento do laço, sem tabela que ninguém leria (2026-08-13)** |
| | **D-169 / PREP-T08 fase 2 — Lacuna de alerta vira tarefa com número (2026-08-13)** |
| | **D-168 / PREP-T08 fase 1 — Alerta vira reavaliação determinística (2026-08-13)** |
| | **D-167 / PREP-T14 — A tarefa carrega o próprio contexto (2026-08-13)** |
| | **D-166 / PREP-T14 — Briefing termina em ação confirmável (2026-08-13)** |
| | **D-165 / PREP-T07 fase 2 — A Visão decide; o estoque muda de tela (2026-08-13)** |
| | **D-164 / PREP-T07 fase 1 — Navegação local; kit vira filtro (2026-08-13)** |
| | **D-163 / PREP-T13 — Mínimo de água é o da FEMA: 3 dias por pessoa (2026-08-13)** |
| | **D-162 / PREP-T06 — Cobertura derivada; `unknown` nunca é `covered` (2026-08-13)** |
| | **D-161 / PREP-T05 — Requirements + kits + procedência separada (2026-08-13)** |
| | **D-160 / PREP-T04 — Holdings + Location padrão (2026-08-13)** |
| | **PREP-T11 — Checklist para de escrever no estoque; água em galão FEMA (2026-08-12)** |
| | **D-159 / PREP-T12 — Régua da água é a da FEMA: 1 galão por pessoa por dia (2026-08-12)** |
| | **D-158 — Água em galão; unidade nunca contradiz o nome do campo (2026-08-12)** |
| | **D-157 — Todo kit é Preparação; não existe classe "lazer" (2026-08-12)** |
| | **D-156 — Autonomia da casa lê a água que está em CASA (2026-08-12)** |
| | **D-155 / PREP-T03 — Preparedness State v2, arquitetura canônica (2026-08-12)** |

### PREP-T03 em uma tela (leia `docs/37-preparedness-state.md` antes de tocar em Preparação)

O laço fechado de preparação **já existe**: EDU→ação (D-119), simulação→ação
(D-092) e Pilot→ação (D-093), todos com confirmação. Falta a quarta entrada
(alerta oficial, que hoje morre num cartão de notificação) e, sobretudo, falta
**estado** para o laço raciocinar.

Modelo canônico: o objeto central é o par **`Requirement ↔ Holding`** unido por
`resource_key`. Cinco entidades propostas — `Holding`, `Requirement`,
`Location`, `Kit`, `ReadinessAssessment`. `PreparednessTrigger` foi
explicitamente **rejeitado** como entidade.

Sequência aprovada: **T04** (Holdings + Location) → **T05** (Requirements +
separação kit/procedência) → **T06** (cobertura + Readiness v2) → **T07** (IA da
Preparação) → **T08** (alerta→reavaliação) → **T09** (dedup/damping) → **T10**
(cutover). A IA **não** ficou por último de propósito.

Três defeitos ficaram documentados e **não corrigidos** (`docs/37` §34). O mais
grave: `getInventoryDelta()` (`PreparednessPage.tsx:301`) **sobrescreve** o
estoque em vez de somar — uma casa com 20 L que marca um item de 4 L fica com
4 L. Precisa de tarefa e decisão próprias.

Estado da árvore ao fim de PREP-T03: **nenhum código de aplicação, migração,
rota ou UI foi alterado.**

| | |
|---|---|
| | **D-154 / WV2-T26 — `Resolver` do card de risco navega para Preparação (2026-08-12)** |
| | **D-153 / WV2-T25 — Slider para setas fallback do vento (2026-08-11)** |
| | **D-152 / WV2-T24 — Painel de vento flutuante com transparência (2026-08-11)** |
| | **D-151 / WV2-T23 — Controles de vento colapsáveis no mobile (2026-08-11)** |
| | **D-150 / WV2-T22 — Sliders de densidade e rastro do vento (2026-08-11)** |
| | **D-149 / WV2-T21 — Densidade do vento mantida no zoom e velocidade proporcional (2026-08-11)** |
| | **D-148 / WV2-T20 — Linhas retas artificiais removidas do vento animado (2026-08-10)** |
| | **D-147 / WV2-T19 — Vento animado com fluxo contínuo e cauda real (2026-08-10)** |
| | **D-146 / WV2-T18 — Rastros do vento perceptíveis mesmo em vento fraco (2026-08-10)** |
| | **D-145 / WV2-T17 — Vento premium sincronizado com Hurricane Tracker, sem provider pago (2026-08-10)** |
| | **D-144 / WV2-T16 — Vento como modo premium mundial, separado de Escuro/Satélite (2026-08-10)** |
| | **D-143 / WV2-T15 — Campo escalar premium de vento no WorldMap inteiro, sem raster tile layer (2026-08-10)** |
| | **D-142 / WV2-T14 — Vento animado como WindParticleLayer bilinear, sem flicker (2026-08-10)** |
| | **D-141 / WV2-T13 — Camada premium de vento animado no mapa existente (2026-08-09)** |
| | **D-140 / PILOT-T11 — Pilot fecha ao tocar fora da janela (2026-08-09)** |
| | **D-139 / NAV-T03 — Loop do dashboard corrigido; BottomNav validada por navegador (2026-08-08)** |
| | **D-138 / NAV-T02 — Links da BottomNav voltam a navegar quando há badge (2026-08-08)** |
| | **D-122 / EDU-T07 — Notificação ao salvar conteúdo EDU (2026-08-04)** |
| | **D-121 / PREP-T02 — Editar e excluir itens do checklist em Preparação; controles visíveis por linha (2026-08-04)** |
| | **D-120 / EDU-T06 — Curadoria/tradução das ações EDU (2026-08-04)** |
| | **D-119 / EDU-T05 — EDU aprovado gera ações confirmáveis de Preparação (2026-08-04)** |
| | **D-118 / LA-T04 — Rate limit distribuído + health/error log (2026-08-04)** |
| | **D-124 / CIR-T01 — Círculos reconstruída; 3 funções silenciosamente quebradas corrigidas (2026-08-04)** |
| | **D-123 / HH-T01+T02 — Modelo da casa: fonte única + marcação com confirmação (2026-08-04)** |
| | **D-122 / FAM-T03 — Cadastro da família reconstruído; `scripts/` entra no lint (2026-08-04)** |
| | **D-121 / SEC-T03 — Agrupamento automático de defeitos, sem Sentry (2026-08-04)** |
| | **D-120 / CI-T01 — Portão automático no `main`: tipos, lint, testes e build (2026-08-04)** |
| | **D-119 / SEC-T02 — Erro do navegador vira linha e o dono é avisado (2026-08-04)** |
| | **D-118 / SEC-T01 — Limite de uso do Pilot no Postgres + `error_log` (2026-08-04) — migration aplicada e guardrails 5/5** |
| | **D-117 / NOTIF-T01 — Badges separados por ícone/surface (2026-08-04)** |
| | **D-116 / NAV-T01 — BottomNav com Clima primeiro e Cenário último (2026-08-04)** |
| | **D-115 / COMMS-T10 — Notificação de mensagem também atualiza o chat (2026-08-04)** |
| | **D-114 / COMMS-T09 — Clique do Inbox transporta imediatamente para mensagem (2026-08-04)** |
| | **D-113 / COMMS-T08 — Inbox social Today/Last 7 days + chat enquadrado (2026-08-04)** |
| | **D-112 / COMMS-T07 — Polimento Inbox/EDU pós-teste real (2026-08-04)** |
| | **D-111 / COMMS-T06 — Inbox EOS global com EDU, simulação, chat e alertas (2026-08-04)** |
| | **D-110 / COMMS-T05 — Realtime para chat e badge do Comms (2026-08-04)** |
| | **D-109 / COMMS-T04 — Badge e timeline social de notificações (2026-08-04)** |
| | **D-108 / FAM-T12 — Família íntima exige convite e aceite do dono da ficha (2026-08-04)** |
| | **D-107 / FAM-T11 — Círculo separado de Família íntima (2026-08-04)** |
| | **D-106 / PILOT-T10 — Pilot lê fichas visíveis do círculo (2026-08-04)** |
| | **D-105 / PILOT-T09 — Pilot lê ficha master e membros detalhados (2026-08-04)** |
| | **D-104 / EDU-T04 — guardrail impede RAG link-only no EDU (2026-08-04)** |
| | **D-103 / EDU-T03 — ingestão admin de EDU aprovado para RAG (2026-08-04)** |
| | **D-102 — `/admin/*` exige privilégio no middleware (2026-08-04)** |
| | **D-101 / EDU-T02 — vídeo aprovado toca dentro do `/edu` (2026-08-04)** |
| | **D-100 — Settings mostra links admin somente para usuários privilegiados (2026-08-04)** |
| | **D-099 / LA-T06 — admin de afiliados + Stripe promotion codes + tracker (2026-08-04)** |
| | **D-098 / WV2-T07 — features HWD v1 reconciliadas na World v2 (2026-08-04)** |
| | **D-097 / WV2-T05 — validação reproduzível de produção da World v2 (2026-08-04)** |
| | **D-096 / PLAN-T07 — Pilot revisa planos com confirmação elemento a elemento (2026-08-03)** |
| | **D-095 / UPP-03 — memória do Pilot com confirmação e auditoria (2026-08-03)** |
| | **D-094 / SIM-T09 — texto livre do simulador preenche painéis revisáveis (2026-08-03)** |
| | **D-093 / PILOT-T08 — Pilot educador com propostas confirmáveis de preparação (2026-08-03)** |
| | **D-092 / SIM-T11 — debrief gera preparação acionável confirmável (2026-08-03)** |
| | **D-091 / ONB-T01 — onboarding contextual por convite de simulação (2026-08-03)** |
| | **D-090 / EDU-T01 — catálogo educativo oficial com aprovação/versionamento (2026-08-03)** |
| | **D-089 / COMMS-T03 — referência de rádio editável por círculo (2026-08-03)** |
| | **D-088 / COMMS-T02 — referência de frequências familiares inserida em Comms (2026-08-03)** |
| | **D-087 / COMMS-T01 — Comms app-level: chat do círculo + guia de rádio + limite Mesh/LoRa (2026-08-03)** |
| | **D-086 / PREP-T01 — Checklist + Recursos unificados em Preparação (2026-08-03)** |
| | D-085 / PREP-T00 — spec + decisão do Preparedness Engine (2026-08-03)** |
| | D-084 / P0B-T01→T06 — EOS Platform Foundation Alignment (2026-08-03)** |
| | D-083 — RAG com tradução de consulta, limiar 0,45 e Pilot em `gpt-4.1` (2026-08-02)** |
| | **D-082 / PLAN-T10 — handoff multi-stop da rota do plano para Google Maps (2026-07-31)** |
| | D-081 / WV2-T12 — camadas flood, surge, wind impact e direção oficial de tornado (2026-07-31)** |
| | D-080 / PLAN-T09 — múltiplos planos, execução cancelável e passos editáveis (2026-07-31)** |
| | D-079 / PLAN-T08 — Executar Plano: Pilot host situacional no painel da pessoa (2026-07-31)** |
| | D-078 — tempestade no mapa: cone, trajetória, vento em grade e alerta que vira lugar (2026-07-31)** |
| | D-077 — controle do círculo (papel/renomear/excluir), acesso ao plano, gatilhos e temporizador de simulação (2026-07-31)** |
| | D-076 — escolher endereço no mapa (mira), satélite sem chave e botão de GPS que fala (2026-07-31)** |
| | PLAN-T06 — envelope do plano + carta que desenha o plano sem tile nenhum (2026-07-30)** |
| | Endereço de casa como campo explícito e primeiro do plano; fim das distâncias que sumiam caladas (2026-07-30)** |
| | SIM-T06 — o simulador cobra o plano: a decisão vira parte do debrief (2026-07-30)** |
| | PLAN-T03 — rotas desenhadas pela família, ancoradas nos lugares do plano (2026-07-30)** |
| | PLAN-T02/T04/T05 — editor do plano de voo, versionamento com reconhecimento e execução offline (2026-07-30)** |
| | D-075 — o App Router não registrava service worker nenhum; `/api/plans` vira NetworkOnly (2026-07-30)** |
| | D-074 — push funcionando: precache do SW corrigido + teste real 6/6 (2026-07-29)** |
| | D-073 — localização em tempo real e interação no marcador (2026-07-29)** |
| | PLAN-T01 — modelo de dados e API do plano de voo (2026-07-29)** |
| | WV2-T06 rótulos nos controles do mapa · FAM-T08 cache offline dos abrigos |
| | Fix: localização ao vivo travada no iOS; ponto de perfil agora parece aproximado |
| | D-072 / SIM-T10 — escolher círculos e convidar de fora por link (2026-07-28)** |
| | SIM-T08 — painel de instrumentos: cada fonte ao vivo, simulada ou fora do ar (2026-07-28)** |
| | SIM-T04 + SIM-T05 — avanço de tempo e debrief com lacunas quantificadas (2026-07-28)** |
| | D-071 — simulação compartilhada: o círculo recebe convite e treina junto (2026-07-28)** |
| | Fix: marcadores de família no mesmo ponto se escondiam |
| | D-070 — mapa para de brigar com o usuário; PilotBar vira a entrada única (2026-07-28)** |
| | `/weather` no design system da v2 + prontidão pareada ao risco no dashboard (2026-07-28)** |
| | D-069 — trajeto vira camada do EOS; app de mapas é o segundo passo |
| | D-068 — Pilot acessa posições consentidas, busca lugares reais e propõe navegação |
| | Fix: JSON cru vazava na conversa quando a resposta era truncada |
| | Pilot vira conversa com especialista: tom por índice de risco e conselho que vira tarefa (2026-07-28)** |
| | Checklist reconstruído no design system da v2; antigo em `/checklist-legacy` |
| | D-067 / SIM-T01→T02 — simulador funcionando: o app inteiro responde ao cenário (2026-07-28)** |
| | Redesign do `/scenario` no design system da v2; analisador antigo preservado em `/scenario-legacy` |
| | `scripts/browser-walkthrough.mjs` — percurso real de navegador com prints (paga parte de WV2-T05) |
| | D-067 / SIM-T00 — spec do Cenário como simulador (`docs/19-scenario-simulator.md`) (2026-07-27)** |
| | Busca de lugares no mapa + puck do usuário com foto de perfil (2026-07-27) |
| | Fix: `.w-mapmarker` não tinha estilo na v2 — pinos renderizavam como texto cru (2026-07-27) |
| | D-065 / FAM-T05→T07 — abrigos oficiais do FEMA NSS, rumo/distância on-device e deep-link de navegação (2026-07-27)** |
| | D-066 / PLAN-T00 — spec dos Planos de Emergência da Família (`docs/18-family-plans.md`) (2026-07-27) |
| | D-064 / FAM-T01→T04 — localização familiar ao vivo, consentimento próprio e remoção dos mocks do mapa (2026-07-27) |
| **Migration** | ✅ `20260730000000_family_plan_triggers.sql` aplicada pelo dono em 2026-07-30 e verificada. Gatilho gravando ponta a ponta no teste de navegador. |
| **Migration** | ✅ `20260817000000_family_plan_protocol_fields.sql` aplicada pelo dono em 2026-08-17. Libera persistência de tipo de ação, destino, rota e aviso ao círculo nos protocolos do plano. |
| **Migration** | ✅ `20260819045025_exec_t01_circle_places.sql` aplicada pelo dono em 2026-08-19. Libera catálogo de lugares e waypoints por referência. |
| **Migration** | ✅ `20260819050556_exec_t02_plan_sessions.sql` aplicada pelo dono em 2026-08-19 e verificada por REST service-role: `plan_sessions`, `plan_session_members`, `plan_session_dependents`, `plan_session_places` → 200. |
| **Migration** | ✅ `20260819124613_exec_t03_family_plan_executions.sql` aplicada pelo dono em 2026-08-19 e verificada por REST service-role: `family_plan_executions`, `family_plan_execution_events` → 200. |
| **Migration** | ✅ `20260819144004_exec_t06_map_base_mode.sql` aplicada pelo dono em 2026-08-19 e verificada por REST service-role (`profiles?select=id,map_base_mode&limit=1` → 200; exemplo retornou `satellite`). |
| **Migration** | ✅ `20260804014000_inbox_eos_notifications.sql` aplicada pelo dono em 2026-08-04. Evolui `circle_notifications` para Inbox EOS app-level (`scope`, `severity`, `source_key`, `circle_id` nullable). |
| **Migration** | ✅ `20260804180000_rate_limit_and_error_log.sql` aplicada pelo dono em 2026-08-04 e verificada com `/api/health` + `node scripts/guardrails-test.mjs` (5/5). Adiciona `rate_limit_buckets`, RPC `consume_rate_limit` e `error_log`. |
| **Migration** | ✅ `20260804015000_edu_view_count.sql` aplicada pelo dono e verificada em 2026-08-04 via REST service-role (`edu_content?select=id,view_count` responde 200). Adiciona `edu_content.view_count` para destaque do vídeo mais clicado. |
| **Migration** | ✅ `20260804013000_comms_realtime.sql` aplicada pelo dono em 2026-08-04. Libera leitura RLS controlada e publicação realtime para `circle_messages` e `circle_notifications`. |
| **Migration** | ✅ `20260804012000_circle_notifications.sql` aplicada pelo dono em 2026-08-04. Cria `circle_notifications` para badge vermelho do Comms e timeline social de interações. |
| **Migration** | ✅ `20260804011000_circle_family_access_requested_by.sql` aplicada pelo dono em 2026-08-04 e verificada via service-role (`family_access_requested_by` responde em `circle_members`; linhas atuais default `null`). |
| **Migration** | ✅ `20260804010000_circle_family_access.sql` aplicada pelo dono em 2026-08-04 e verificada via service-role (`family_access_status`, datas e aprovador respondem em `circle_members`; linhas atuais default `none`). |
| **Migration** | ✅ `20260804000000_affiliate_codes.sql` aplicada pelo dono em 2026-08-04 e verificada via service-role (`affiliate_codes`, `affiliate_referrals`, `affiliate_conversions` respondem 200; `EOSPARTNER` ativo com tag `Teste Afiliado app`, Family/Premium, comissão 70%). |
| **Migration** | ✅ `20260803003000_pilot_memory_events.sql` aplicada pelo dono em 2026-08-03 e verificada via service-role (`pilot_memory_events` responde 200; count=0). UPP-03 está operacional para salvar memória confirmada com auditoria. |
| **Migration** | ✅ `20260803002000_edu_content.sql` aplicada pelo dono em 2026-08-03 e verificada via service-role (`edu_content` responde 200; count=0). EDU-T01 está operacional para catálogo persistente. |
| **Migration** | ✅ `20260803001000_circle_radio_profiles.sql` aplicada pelo dono em 2026-08-03 e verificada via service-role (`circle_radio_profiles` responde 200; count=0). |
| **Migration** | ✅ `20260803000000_circle_messages.sql` aplicada pelo dono em 2026-08-03 e verificada via service-role (`circle_messages` responde 200; count=0). |
| **Migration** | ✅ `20260731000000_multiple_family_plans.sql` aplicada pelo dono em 2026-07-31. Remove o índice antigo de plano ativo único e libera múltiplos planos por círculo. Tentei verificar via REST `pg_indexes`, mas a view não está exposta no schema cache. |
| **Migration** | ✅ `20260729000000_family_plans.sql` aplicada pelo dono em 2026-07-29 e verificada (5 tabelas + índice de plano ativo único). |
| **Migration** | ✅ `20260728010000_simulation_join_token.sql` aplicada pelo dono em 2026-07-28 e verificada. |
| **Migration** | ✅ `20260728000000_shared_simulation.sql` aplicada pelo dono em 2026-07-28. Tabelas e colunas verificadas por REST service-role. |
| **Migration** | ✅ `20260727000000_live_location.sql` aplicada pelo dono em 2026-07-27. Verificado via REST service-role: as 4 colunas `last_location_*` respondem 200 em `profiles`. |
| | D-063 / WV2-T04 — World v2 promovido a `/dashboard` e lançado em produção (2026-07-27) |
| | D-062 / WV2-T01→T03 — design system Apple, `DetentSheet` com gesto real e Pilot copiloto local-first (2026-07-27) |
| | Fix: controles do mapa colidiam com `AppActions` (fixed, z-index 200) — botão de localização ficava oculto (2026-07-27) |
| | Fix: Alertas Push não usa mais bundle stale de `/settings`; páginas autenticadas em SW passam a NetworkFirst + espera robusta de ativação (2026-07-22) |
| | Fix: botão "Alertas Push" não fica mais preso em loading; timeout, permissão explícita e VAPID Uint8Array (2026-07-22) |
| | D-061 / gift codes sem Stripe + criação owner-only (`/admin/gift-codes`) (2026-07-22) |
| | Fix: banner 'migration pendente' era falso (faltava `avatar_path`); migration photo storage aplicada no banco (2026-07-22) |
| | Onboarding: 1º acesso com ficha incompleta redireciona p/ `/ficha` (1x) (2026-07-22) |
| | Conta `paulolibanionetousa@gmail.com` + círculo excluídos a pedido do dono (2026-07-22) |
| | D-060 / UPP-02 Profile photo upload via private Supabase Storage (2026-07-21) |
| | D-059 / UPP-00→01 Profile personalization + Pilot memory MVP (2026-07-21) |
| | D-058 / HWD-06 validation pass — keep `/dashboard-world` isolated (2026-07-21) |
| | D-057 / HWD-06 alert footer + Status Rail scroll fix (2026-07-21) |
| | D-056 / HWD-06 center map title removed (2026-07-21) |
| | D-055 / HWD-06 Status Rail redesign — household readiness card (2026-07-21) |
| | D-054 / HWD-06 responsive HUD pass — mobile bottom sheet + desktop collapse (2026-07-21) |
| | HWD-05: Pilot action integration prototype — deterministic states + actions (2026-07-21) |
| | D-052: World Dashboard runtime map base toggle — Híbrido/Dark (2026-07-21) |
| | HWD-04: family/routing foundation prototype — EOS family points + OpenAI-inferred candidate route/shelter (2026-07-21) |
| | HWD-03: real EOS map data — location, RainViewer radar, hazard layers/tags, textual a11y (2026-07-21) |
| | HWD-02: live MapLibre map (MapTiler satellite + 3D terrain via env) (2026-07-21) |
| | HWD-01: static World Dashboard prototype at `/dashboard-world` (2026-07-21) |
| | D-049: aba Família vira vista unificada (roster + membros do círculo) (2026-07-21) |
| | LA-T02: Stripe **Live** cutover — faturamento real ativo (2026-07-21) |
| | LA-T01: Stripe test payment → webhook → `profiles.plan=family` (2026-07-20) |
| **In Progress** | — |
| **Platform Alignment** | ✅ D-084: EOS é plataforma multi-superfície com um único core operacional. Web/PWA segue como superfície primária; iOS/Android serão adapters nativos futuros; Automotive é companion mode restrito; Mesh/LoRa segue bloqueado por G-05. `/mobile/` é template/conceitual, não app inicializado. |
| **Fases pedidas pelo dono (2026-07-31)** | ✅ 1. Camadas de clima + rastreio de ciclone (D-078). 2. Reinventar a aba Família no design system da v2, com componentes dinâmicos. 3. WV2-T05 (a11y/perf), PLAN-T07 (Pilot propõe plano). |
| **Next Task** | **EXEC-T03 — `family_plan_executions` + disparo por gesto.** |
| **Build** | ✅ D-205 validado em 2026-08-16 com `npm run type-check`, `git diff --check`, `npm run build` e Playwright mobile no Mundo: o antigo y=692 virou canvas, a lateral baixa virou canvas, a alça central ainda reabre o sheet e drags movem o MapLibre no primeiro gesto. |
| | ✅ EXEC-T01 validado em 2026-08-19 com `npm test -- --runTestsByPath lib/__tests__/plan-places.test.ts lib/__tests__/offline-family-plan-cache.test.ts lib/__tests__/plan-execution.test.ts`, `npm run type-check` e `git diff --check`. `supabase migration list --local` não rodou porque o Postgres local não estava ativo em `127.0.0.1:54322`. |
| | ✅ EXEC-T02 validado em 2026-08-19 com `npm test -- --runTestsByPath lib/__tests__/plan-session.test.ts`, `npm run type-check`, `git diff --check` e `npm run build`. |
| | ✅ Correções da execução validadas em 2026-08-19 com `npm run type-check`, `npm test` e `npm run build`. **(1)** `buildPlanExecutionProtocols` gravava `label: trigger.condition` cru, e `condition` é texto livre que o planejamento não exige — um plano salvo com condição em branco renderizava botões SEM TEXTO na escolha de protocolo, com a família escolhendo às cegas na execução. O rótulo agora cai para a ação e depois para `Protocolo N`. **(2)** O gradiente da faixa terminava em `#10b981` (~2,6:1 com branco) e o estado de cada pessoa é alinhado à direita, então o texto menos legível caía na ponta mais clara; agora para em `#047857` (~5,5:1) e a idade da leitura subiu para 88% de opacidade — spec v1.1 §4.3. |
| | ✅ AUTHOR-T02 validado em 2026-08-19 com `npm test` (46 suítes / 501 testes, incluindo `lib/__tests__/plan-author.test.ts`), `npm run type-check`, `npm run build` e `git diff --check`. Sem migration. |
| | ✅ D-216 (excluir plano) validado em 2026-08-19 com `npm run type-check`, `npm test` (45 suítes / 497 testes), `npm run build` e `git diff --check`. Sem migration: usa `status = 'archived'`, que já existe no schema. |
| | ✅ EXEC-T06 follow-up (basemap transversal) validado em 2026-08-19 com `npm run type-check`, `npm test` (45 suítes / 497 testes), `npm run build` e `git diff --check`. |
| | ✅ EXEC-T00 validado em 2026-08-19 com `npm test -- --runTestsByPath lib/__tests__/offline-family-plan-cache.test.ts` e `npm run type-check`. |
| | ✅ D-211 validado em 2026-08-18 com `npm run type-check`, `git diff --check` e `npm run build`. |
| | ✅ D-210 validado em 2026-08-18 com `npm run type-check`, `git diff --check` e `npm run build`. |
| | ✅ D-209 validado em 2026-08-18 com `npm run type-check`, `git diff --check` e `npm run build`. |
| | ✅ D-207 validado em 2026-08-17 com `npm run type-check`, `npm test -- --runInBand lib/__tests__/plan-execution.test.ts`, `git diff --check` e `npm run build`. |
| | ✅ D-208 validado em 2026-08-17 com `npm run type-check`, `npm test -- --runInBand lib/__tests__/plan-execution.test.ts lib/__tests__/plan-pilot-review.test.ts lib/__tests__/plan-drill.test.ts`, `git diff --check` e `npm run build`. |
| | ✅ D-204 validado em 2026-08-16 com `npm run type-check`, `npm run build`, `git diff --check` e Playwright mobile em `/mais/treino`: 7 sliders de Clima simulado; slider de Vento alterou `45km/h → 160km/h`; botão `+` continuou para `165km/h`. |
| | ✅ WV2-T30 validado em 2026-08-16 com `npm run type-check`, `git diff --check`, `npm run build`, `/api/world/peak-surge` lendo KML NHC real de Lala e Playwright mobile confirmando fonte/layer `eos-peak-surge-*` com polígonos. |
| | ✅ WV2-T29 validado em 2026-08-16 com `npm run type-check`, `git diff --check`, `npm run build` e Playwright mobile no dashboard: painel `Camadas` tem overflow vertical e aceita scroll interno. |
| | ✅ WV2-T28 validado em 2026-08-15 com `npm run type-check`, `git diff --check`, `npm run build` e Playwright mobile no dashboard: controles do mapa exibem `Você`, `Atualizar` e `Camadas` em repouso, sem botão `.../x`. |
| | ✅ WV2-T27 validado em 2026-08-15 com `npm run type-check`, `git diff --check`, `npm run build`, `npm run test:nav` e Playwright no dashboard: mobile `peek → hidden → peek` por toque; mouse `hidden → peek` por hover. |
| | ✅ NAV-T09 color follow-up validado em 2026-08-15 com `npm run type-check`, `git diff --check`, `npm run build`, `npm run test:nav` e captura Playwright de `/mais/treino` (BottomNav e `MaisNav` amarelos; top nav transparente). |
| | ✅ NAV-T09 follow-up validado em 2026-08-15 com `npm run type-check`, `git diff --check`, `npm run build`, `npm run test:nav` e captura Playwright em 320px (`nav` 320px; `nav-tabs` 304px; MUNDO ativo ~107px e texto visível). |
| | ✅ NAV-T10 validado em 2026-08-15 com `npm run type-check`, `git diff --check`, `npm run build`. Componente shadcn standalone compila; Tailwind/shadcn ainda não está instalado como design system ativo. |
| | ✅ NAV-T09 validado em 2026-08-15 com `npm run type-check`, `git diff --check`, `npm run build`, `npm run test:nav` e captura Playwright em 320px (`nav-tabs` 300px; MUNDO ativo 104px). |
| | ✅ WV2-T25 validado em 2026-08-11 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (14/14; slider `Setas` zerou `icon-opacity`/`text-opacity`; Fluxo/Rastro/Mapa continuam aplicando; painel recolhe ao tocar fora). |
| | ✅ WV2-T24 validado em 2026-08-11 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (14/14; slider `Mapa` reduziu opacidade para 0.483; painel recolhe ao tocar fora; Fluxo/Rastro continuam aplicando). |
| | ✅ WV2-T23 validado em 2026-08-11 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (13/13; painel mobile colapsado abre, sliders Fluxo/Rastro aplicam 988→1383 partículas e `fade=0.982`). |
| | ✅ WV2-T22 validado em 2026-08-11 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (13/13; padrão limpo 806/988 partículas visíveis; slider Fluxo 988→1383; slider Rastro `fade=0.982`; zoom preserva 896/1383 visíveis). |
| | ✅ WV2-T21 validado em 2026-08-11 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (12/12; 1764/2106 partículas visíveis antes do zoom, 1371/2106 depois do zoom, `speedScale=0.00024`, timeline frame 3). |
| | ✅ WV2-T20 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (11/11; canvas `25x25`, 2106 partículas, cauda `fade=0.965`, segmento máximo 34px, timeline frame 3). |
| | ✅ WV2-T19 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (11/11; vento fraco 4 km/h, canvas `25x25`, 2106 partículas, cauda `fade=0.965`, timeline frame 3). |
| | ✅ WV2-T18 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (11/11; vento fraco 7 km/h, canvas `25x25`, 2106 partículas, rastro mínimo 2.6px, timeline frame 3). |
| | ✅ WV2-T17 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (11/11; Open-Meteo `best_match` com 25 frames, canvas `25x25`, timeline frame 3 aplicada, zoom interativo e sem provider pago). |
| | ✅ WV2-T16 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (9/9; `Escuro/Satélite/Vento`, modo mundial `25x25`, 195696 px escalares, 1833 partículas, zoom interativo 1.55→2.14 em 798 ms). |
| | ✅ WV2-T15 follow-up validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (8/8; zoom global `17x17`, 378000 px escalares, 1833 partículas, `wrapsWorld=true`). |
| | ✅ WV2-T15 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (8/8; `15x15`, 365119 px escalares, 780 partículas) e `git diff --check`. |
| | ✅ WV2-T14 validado em 2026-08-10 com `npm run type-check`, `npm test -- --runInBand` (202/202), `npm run build`, `npm run test:weather` (8/8; `WindParticleLayer` bilinear `9x9`, 780 partículas) e `git diff --check`. |
| **Plano execução** | ✅ PLAN-T08 MVP: tocar no próprio rosto no mapa abre comando familiar; "Executar plano" carrega um plano escolhido, monta passos determinísticos do host (círculo → gatilhos → papéis → pontos → rotas → encerramento) e alerta o círculo com push preset "Execute o plano da família agora". Sem nova tabela ainda: timeline compartilhada fica para `family_plan_executions`. |
| **Plano múltiplo** | ✅ PLAN-T09: o círculo pode ter vários planos ativos; `/plan` alterna/cria planos por nome, o executor escolhe qual plano rodar, passos fixos do EOS saem da lista numerada e há cancelar/falso alarme. Migration `20260731000000_multiple_family_plans.sql` aplicada pelo dono. |
| **Protocolos de execução** | ✅ PLAN-T11: execução é plano → protocolo. Cada gatilho salvo vira protocolo acionável; o host local pede a escolha antes dos passos e mostra o caminho selecionado. Sem migration nova; timeline compartilhada segue futura em `family_plan_executions`. |
| **Protocolos estruturados** | ✅ PLAN-T12: gatilhos/protocolos agora têm tipo de ação (`meet/evacuate/shelter/communicate/wait/custom`), destino, rota e aviso ao círculo. Migration `20260817000000_family_plan_protocol_fields.sql` aplicada pelo dono em 2026-08-17. |
| **Rotas do plano** | ✅ PLAN-T10: cada rota desenhada no plano agora tem handoff "Google Maps" com origem, destino e paradas intermediárias na ordem da `LineString`. O EOS mantém o combinado offline; Google Maps calcula ruas/ETA quando abrir. |
| **Família** | ✅ `npm run test:family` **5/5** (2026-08-01) — posição com frescor, quem NÃO está coberto e por quê, papel do plano junto da pessoa, necessidades que mudam a decisão, e o cadastro preservado em `/family-legacy`. |
| **Planos** | ✅ `npm run test:multiplan` **4/4** (2026-08-01) — dois planos coexistem, salvar um não toca no outro, id de outro círculo é 403 e salvar sem dizer qual é 409. |
| **Mapa** | ✅ `npm run test:marker` **3/3** (2026-07-31) — o pino com foto sobrevive a duas rodadas de atualização e a URL da imagem não muda. Validado com controle negativo. |
| **RAG** | ✅ `npm run bench:rag` (2026-08-02) — com tradução da consulta e limiar 0,45, **0 de 8** perguntas em português ficam sem resposta; com o limiar antigo (0,7) eram **8 de 8**. Modelo do Pilot: `gpt-4.1`. |
| **Pilot** | ✅ `npm run test:pilot` **8/8** com o MODELO real (2026-07-31): orbe fora do dashboard sem duplicar no dashboard, clima com números sem negar acesso, ciclone citado E qualificado, análise de atividade com veredito/números/janela, orbe arrastável que fica onde foi deixado, e um guarda que percorre 7 telas conferindo que nenhuma está coberta (validado com controle negativo). |
| **Clima** | ✅ `npm run test:weather` **9/9** com dado AO VIVO (2026-07-31): ciclone com posição/rumo, geometria oficial do NHC, vento em grade, painel com camadas Flood/Surge/Vento impacto/Tornado, setas RENDERIZADAS no mapa, camada de impacto de vento conectada ao MapLibre, alerta pulsando na cor do risco, e tempestade tocável ENQUADRANDO o cone (medido contra a geometria da API, não contra as entranhas do mapa). O teste PROCURA uma região com alerta ativo no feed do NWS em vez de depender do tempo em Parkland. |
| **Círculo** | ✅ `npm run test:circle` **5/5** (2026-07-31) — promover a Editor muda o banco, quem não é Admin recebe 403, renomear funciona, excluir exige o nome exato e cascateia. Toda asserção lê o banco depois da ação. |
| **Plano** | ✅ `npm run test:plan` **14/14** em dois navegadores (2026-07-30): não salva sem ponto e papel, autor salva v1, membro reconhece, v2 **invalida** o ack anterior, gatilho grava, rota desenhada vira LineString, o debrief cobra um ponto de encontro inalcançável a pé, e com a rede derrubada o plano continua na tela rotulado como cópia local **e a carta é desenhada** (pinos, traçado, norte, escala). Inclui abrir o mapa na posição atual, escolher pela mira sem digitar nada, e GPS negado que diz o motivo sem travar a tela. |
| **Push** | ✅ `npm run test:push` 6/6 em Chrome real + `npm run test:push:prod` 3/3 contra produção (2026-07-29). Validado com controle negativo: reverter o `buildExcludes` faz o teste falhar. Ambos exigem Google Chrome instalado. **Rodar o prod-check depois de todo deploy que toque `next.config.mjs`, o next-pwa ou a versão do Next.** |
| **Vercel** | ✅ Produção em 2026-08-01 — Família reconstruída (D-082), múltiplos planos seguros (D-080), pino sem piscar (D-081), orbe arrastável. `test:push:prod` 3/3; `/family`, `/family-legacy` e `/plan` respondendo 200. | — D-079. `test:push:prod` 3/3. Anterior: `49a66e1` — cone enquadrado. `test:push:prod` 3/3. Anterior: `fa9efe0` — tempestade tocável, distância qualificada, cache de ausência corrigido. Anterior: `a89d2ab` — alerta pulsando na cor do risco. `test:push:prod` 3/3. Anterior: `9761620`. `test:push:prod` 3/3; `/api/world/cyclones` respondendo com cone em produção. Anterior: `b6c5b45` — D-077. `test:push:prod` 3/3. Anterior: `8d72d8a` — mapa abre na posição atual, ponto confirma sem digitar. `test:push:prod` 3/3. Anterior: `ef9a5f7` — GPS em dois estágios. `test:push:prod` 3/3. Anterior: `b084f99` — escolha de endereço no mapa, satélite ESRI e orbe de camadas. `test:push:prod` 3/3. Anterior: `c2e4608` — envelope + carta do plano. `test:push:prod` 3/3. Anterior: `85283c0` — endereço de casa explícito. `test:push:prod` 3/3 (113 arquivos). Anterior: `53393b4` — o simulador cobra o plano. `test:push:prod` 3/3 (112 arquivos no precache). Anterior: `02fab31` — rotas desenhadas pela família. `test:push:prod` 3/3 depois do deploy. Anterior: `023712a` — editor do plano em `/plan`, versionamento com reconhecimento, execução offline e registro do service worker em todo o app (D-075). `test:push:prod` 3/3 depois do deploy. Anterior: 2026-07-29 (`9a78935`) — correção do push (D-074). Verificado com `npm run test:push:prod` **3/3**: precache limpo (105 arquivos), service worker instala e ativa no deploy que está no ar, e o `push-sw.js` de lá exibe notificação. Deploy anterior: 2026-07-28 (`050399e`) — abrigos FEMA, busca no mapa, puck com foto, simulador, Pilot conversacional com navegação, checklist v2. Verificado: `/api/shelters` retorna 4 abrigos reais perto de Bend/OR. |
| **Supabase** | ✅ Healthy — project ref `alxurmgpyxjhvnliivbf` |
| **Notificações de clima** | ✅ Funcionando (2026-08-04). `CRON_SECRET` criado na Vercel e no GitHub; execução manual do workflow **verde** (`ping` 7 s). Cadência de 15 min via GitHub Actions, de graça; cron diário da Vercel (`0 11 * * *`) fica como rede de segurança — o plano Hobby não aceita mais que isso, e um `*/15` no `vercel.json` **bloqueia todo deploy**. |
| **⚠️ Pendência — agendador** | Dois pontos a vigiar: (1) o GitHub **desativa workflows agendados após 60 dias sem commits** no repositório — se o projeto parar, as notificações param junto e nada avisa; (2) decidir se vale Vercel Pro para trazer o agendador de volta para casa e eliminar a dependência do GitHub. |
| **Repositório** | ⚠️ **Público** no GitHub. Varrido em 2026-08-04: nenhum `.env` real versionado; cruzando cada valor do `.env.local` com o histórico inteiro, só `NEXT_PUBLIC_SITE_URL` e `VAPID_SUBJECT` aparecem — públicos por definição. Não anula a rotação pendente: a exposição foi em conversa, não no repositório. |
| **Banco de produção** | ✅ Limpo de novo em 2026-08-04 (2ª vez): 7 contas vazadas por `guardrails-test.mjs`, que terminava com `process.exit()` — gancho `beforeExit` nunca disparava. Corrigido com `finish()`. Restam **0 de teste e 9 reais**. ✅ Limpo em 2026-08-04: 32 contas de teste, 24 perfis órfãos e 8 círculos removidos; as **8 contas reais intactas**. Causa corrigida em `scripts/lib/test-cleanup.mjs` (D-114) — a limpeza passa a rodar em qualquer saída, não só no fim feliz. |
| **⚠️ Segurança** | Rotacionar segredos expostos em chat: Vercel token (`vcp_…`), Supabase PAT (`sbp_…`), Stripe test/Live keys, MapTiler. |

---

## Sessão 2026-07-27→29 — World v2, Pilot copiloto, Simulador, localização familiar

Sessão longa e de reconstrução. Começou como uma reavaliação de design do
`/dashboard-world` sob a skill `apple-design` e terminou com o EOS abrindo numa
tela nova, um copiloto conversacional e um simulador que treina a família
inteira. **13 decisões (D-062→D-074), 2 specs novas (docs 18 e 19), 4 migrations.**

### O arco

1. **World v2 (D-062, D-063)** — reconstrução completa da superfície acima do
   mapa sobre um design system Apple (`components/world-v2/`), promovida a
   `/dashboard` e lançada em produção. O `WorldMap` foi reaproveitado sem
   alteração. Dashboard anterior preservado em `/dashboard-legacy`.
2. **Localização familiar ao vivo (D-064)** — consentimento com toggle próprio,
   só o último ponto, freshness obrigatória na UI.
3. **Abrigos e navegação (D-065, D-068, D-069)** — FEMA National Shelter System
   como fonte oficial, geometria calculada no aparelho, trajeto desenhado como
   camada do EOS com o app de mapas como segundo passo.
4. **Plano de voo da família (D-066 / doc 18)** — spec escrita, implementação
   pendente (PLAN-T01→T07).
5. **Simulador (D-067, D-071, D-072 / doc 19)** — o Cenário virou simulador
   aeronáutico: o app inteiro responde ao ambiente configurado, o círculo é
   convidado por pop-up, e o debrief devolve lacunas em números.
6. **Pilot conversacional (D-068, D-070)** — deixou de ser um cartão com veredito
   e virou o especialista com quem se conversa; virou também a entrada única do
   app, absorvendo a barra de busca.

### Bugs de produção encontrados e corrigidos

Vale registrar porque **cinco deles eram o mesmo erro**: estender uma ponta e
esquecer a outra.

| Bug | Causa |
|---|---|
| Marcadores mock ("Paulo/Isadora/Ana", `SHELTER · mock`) na tela principal | `WorldMap` inventava overlays quando não recebia dados |
| Coordenadas de todo membro vazando sem consentimento | `/api/circles` não gateava `location_lat/lng` |
| **Ninguém num círculo via ninguém** | `VALID_FIELDS` do PATCH descartava `location` no salvamento |
| Família no mesmo ponto invisível | Dois perfis com o mesmo centroide de cidade, marcadores empilhados |
| Pilot "sem acesso a dados em tempo real" | O clima não era enviado no `context` |
| JSON cru na conversa | Resposta truncada + fallback que imprimia a fonte |
| Impossível digitar no Pilot no celular | Campo sob o BottomNav (`fixed`, z-index 100) |
| Mapa recentralizando e travando o scroll | `flyTo` programático disparava os eventos que recolhiam o HUD |
| `.w-mapmarker` sem estilo na v2 | CSS vivia só em `world-dashboard.css`, que a v2 não importa |
| Convidado esperando 20s pelo pop-up | `router.replace` não remonta o layout onde vive o poller |
| Push nunca chegava em produção | Metadado de build 404 no precache → install do SW rejeitado → worker `redundant` (D-074) |
| Senders de push falhando em silêncio | Liam `profile_id`; a coluna é `user_id` (3 endpoints) |

### Push: o bug que nenhuma leitura de código ia achar (D-074)

`/api/family/ping`, o convite de simulação e o aviso de mudança de plano nunca
entregaram nada. O sintoma era um botão em Ajustes que não mudava de estado.

A causa não estava em nada relacionado a push: o `next-pwa` colocava
`/_next/app-build-manifest.json` no manifesto de precache do Workbox, o Next não
serve esse arquivo, e **precache é atômico** — um 404 rejeita o `waitUntil` do
`install`, o worker vira `redundant` e nunca ativa. Sem worker ativo não existe
push, em nenhum lugar do produto.

Só apareceu com `ServiceWorker.workerErrorReported` do CDP num Chrome real. Três
hipóteses minhas antes disso estavam erradas — inclusive uma em que eu "corrigi"
o nome hasheado do worker, o que era um problema real mas não *o* problema.

Detalhe que vale guardar: o helper que esperava o worker **rejeitava ao ver
`redundant`**, e `redundant` é estado normal (significa substituído). Havia um
segundo bug reportando falha por cima de um worker saudável. A correção é não
escrever essa espera à mão: `navigator.serviceWorker.ready` é a espera canônica.

### Validação

Sessão em que a verificação em navegador real passou a existir:
`scripts/browser-walkthrough.mjs`, `scripts/circle-location-test.mjs`,
`scripts/simulation-share-test.mjs`, `scripts/family-plan-test.mjs` e
`scripts/push-test.mjs` (Playwright). **Todos criam e apagam contas no Supabase
de produção** — é o único projeto configurado no `.env.local`.

`npm run test:push` — **6/6**. Prova os 6 elos do push num Chrome real: precache
100% buscável → SW instala e ativa → `/api/push/subscribe` grava as chaves →
`/api/family/ping` emite Web Push assinado em VAPID → o payload **descriptografa**
(RFC 8291) para o texto exato → o handler real do `push-sw.js` **exibe** a
notificação, lida de `getNotifications()`. Sobe o próprio `next start` na 3010,
porque precisa confiar no CA do serviço de push falso (o `web-push` só fala
HTTPS; a verificação de certificado fica ligada, via `NODE_EXTRA_CA_CERTS`).

O teste foi validado com **controle negativo**: removendo o `buildExcludes` e
reconstruindo, ele falha apontando `404 /_next/app-build-manifest.json`. Um teste
que passa mas não falharia com o bug de volta não vale nada.

Os três primeiros bugs da tabela acima foram encontrados **lendo código**; os
sete seguintes, **rodando o app**; e o do push, só **instrumentando o navegador**.
A diferença é o argumento para WV2-T05.

---

## Sessão 2026-07-22 — Gift codes, fixes de personalização/onboarding, higiene

- **Fix Alertas Push em Settings**: o botão podia ficar indefinidamente em "Aguarde..." quando `navigator.serviceWorker.ready` não resolvia ou quando o fluxo de permissão/VAPID falhava sem feedback. Corrigido com registro explícito de `/sw.js` quando necessário, espera robusta de ativação do worker, timeout, `Notification.requestPermission()`, conversão da `NEXT_PUBLIC_VAPID_PUBLIC_KEY` para `Uint8Array`, validação de resposta de `/api/push/subscribe` e mensagem visível de sucesso/erro. Follow-up: `/settings` e demais telas autenticadas saíram de `CacheFirst` para `NetworkFirst` no SW, porque o cache podia manter um bundle antigo do botão após deploy; validação direta de `/api/push/subscribe` em produção retornou `POST 201` e `DELETE 200` com usuário autenticado de teste.
- **Gift codes sem Stripe (D-061)**: `gift_codes` (RLS deny-all), `POST /api/billing/redeem` (1 uso, claim atômico, seta `plan_status='gift'` + `plan_current_period_end`), expiração lazy em `lib/plan.ts:reconcileGiftPlan` (via `/api/profile/plan`). **Criação owner-only**: `ADMIN_EMAILS` (default `eosoffgrid@gmail.com`), `/api/admin/gift-codes` + tela `/admin/gift-codes` (403 p/ não-dono); `/admin` protegido no middleware. UI de resgate em Settings. **Código A (afiliado Stripe) pendente** de params do dono + Live key.
- **Fix banner falso "migration pendente"**: `profile_personalization` existia mas faltava `avatar_path` → aplicada `20260721021000_profile_photo_storage.sql` (coluna + bucket `profile-photos` + policies). `tableMissing()` endurecido p/ só considerar `42P01` (erro de coluna não vira banner).
- **Onboarding**: `FichaFirstRun` — 1º acesso com ficha incompleta redireciona p/ `/ficha` (flag localStorage, 1x, não prende).
- **Logout** mais visível em Settings (botão centralizado + ícone SVG).
- **Conta `paulolibanionetousa@gmail.com` + círculo "Família Libanio" excluídos** a pedido do dono (cascata na ordem do `/api/account/delete`).
- **Higiene**: `.agents/` + `skills-lock.json` no `.gitignore` (eram ~77 pending no VS Code). Colisão D-060 resolvida (photo storage = D-060; gift codes → **D-061**).

---

## Sessão 2026-07-21 — Stripe Live, Família unificada, World Dashboard (HWD 01→03)

- **Stripe Live (LA-T02, D-048)**: conta Live `acct_1TuL40IaCSStSVaq` (EOS, US). Produtos/preços Live ($9.90/$19.90), webhook Live, 4 env vars da Vercel Production trocadas test→live, deploy fresco. IDs sandbox limpos dos profiles. Faturamento real **ativo**. (Test mode validado ponta-a-ponta em LA-T01.)
- **Aba Família = vista unificada (D-049)**: co-membros do círculo aparecem automaticamente como cards read-only (vista calculada, sem duplicar dado). Corrigiu o relato "família não preencheu ao entrar no círculo". Ficha médica no círculo = follow-up privacy-gated.
- **Hybrid World Dashboard (D-047 arquitetura, D-050 autorização)** — rota isolada `/dashboard-world`, produção `/dashboard` intocada:
  - **HWD-01**: HUD real (Status Rail, Pilot Capsule com PRIORITY OVERRIDE determinístico, Location Brief, Alert Counter, Environmental Ticker) sobre placas aéreas de Parkland **geradas via Higgsfield MCP** (safe/watch/storm), que trocam por estado de risco. Mock rotulado, responsivo, reduced-motion.
  - **HWD-02**: MapLibre GL 5.24 (lazy-load). Config provider-neutra `lib/world/providers.ts`: keyless CARTO dark por padrão; **MapTiler hybrid (satélite) + terreno 3D** quando `NEXT_PUBLIC_MAPTILER_KEY` está setado. Câmera Parkland pitch 56°. Degrada para a placa estática se WebGL/tiles falharem.
  - **HWD-03**: mapa centraliza na **localização real** (RiskProvider expõe `coords`; flyTo; fallback Parkland); overlays mock relativos ao centro; **equivalente textual** do mapa (§22); camada server-normalized de radar RainViewer keyless em `/api/world/radar`; hazards reais de `/api/hazards` renderizados como polígonos/pontos e tags geo-ancoradas. Radar/hazards degradam sem derrubar o mapa.
  - **HWD-03 polish**: adicionada faixa visível de "Camadas ao vivo" (Radar RainViewer + contagem de hazards + frame UTC + preview de alertas) para evitar que o radar pareça ausente quando não há precipitação local; ticker inferior e badge mock reposicionados acima da bottom nav.
  - **HWD-04**: pontos exatos de família vindos de dados EOS/círculo substituem os mocks quando disponíveis; freshness visível (`agora` para usuário atual, `perfil` para co-membros); `/api/world/guidance` usa OpenAI para shelter/rota candidata e rotula como inferência não oficial. Fallback mantém mock/rota direta sem quebrar o mapa.
  - **HWD map interaction fix**: `.world-hud` não captura mais drag global; o MapLibre volta a aceitar clicar/arrastar como Google Maps, mantendo botões/painéis com pointer events próprios.
  - **D-052 map base toggle**: painel "Camadas ao vivo" ganhou seletor **Híbrido/Dark**. Híbrido mantém MapTiler hybrid + terreno quando a key existe; Dark força CARTO dark keyless para restaurar o visual operacional anterior. Preferência persiste localmente no browser.
  - **HWD-05**: Pilot Capsule agora calcula estados determinísticos `GO/LIMITED/WAIT/AVOID/PRIORITY OVERRIDE` após seleção de atividade; critical override vence sempre. Ações reais: abrir cenário, abrir checklist, notificar família via push de círculo admin quando permitido, e focar rota/shelter candidata no MapLibre.
  - **D-054 / HWD-06 responsive pass**: HUD mobile reorganizado em bottom sheet com snap states `peek`/`half`/`full`, alça visível, scroll interno, ações rápidas e controles de base Híbrido/Dark. Interação no mapa recolhe o sheet. Desktop ganhou colapso dos painéis auxiliares por scroll/gesto de mapa, com reabertura por hover/foco.
  - **D-055 / HWD-06 Status Rail redesign**: card esquerdo virou household readiness card conforme mock aprovado: topo conexão/estado, Risk Index central grande, diagrama SVG de casa com callouts, autonomia familiar, barras água/comida/energia/combustível, família e comunicações.
  - **D-056 / HWD-06 center cleanup**: removido o título visual central "Your Area/Sua área"; centro do mapa fica limpo, mantendo equivalente textual para acessibilidade.
  - **D-057 / HWD-06 HUD placement fix**: contador de alertas movido do topo direito para o rodapé direito acima da bottom nav; Status Rail agora reserva espaço acima da nav e mantém scroll interno até o C/W/R.
  - **D-058 / HWD-06 validation pass**: `type-check`, Jest 45/45, build, lint, full production journey 31/31, members/circles E2E 19/19, route protection, RainViewer e hazards passaram. Resultado: saudável para teste controlado, mas **não substituir `/dashboard` ainda**. Relatório: `docs/17-hwd-06-validation.md`.
- Colisão de numeração resolvida: D-047 = World Dashboard; a vista unificada de Família passou a **D-049**.

## Sessão 2026-07-21 — Profile personalization / Pilot memory (UPP)

- **D-059 / UPP-00→01 implementado**: o dono pediu que a Ficha Master vire também a fonte autenticada de personalização do usuário: foto de perfil, preferências livres em Markdown, memória do Pilot, estilo de decisão e tolerância a risco.
- Direção aprovada: manter `profiles` como identidade/emergência; criar `profile_personalization` 1:1 para textos longos e contexto privado do Pilot; **não expor** esses dados no QR público.
- Entregue: migration + RLS (`20260721020000_profile_personalization.sql`), `GET/PATCH /api/profile/personalization`, editor na `/ficha`, foto reutilizada no readiness card do World Dashboard, e Pilot Capsule lendo estilo/tolerância como fatores de contexto sem escrita automática silenciosa.
- Operacional concluído: migration `20260721020000_profile_personalization.sql` aplicada no Supabase Production pelo dono e verificada via service-role REST (`profile_personalization` retorna 200). A rota pública `/api/profile/personalization` segue protegida com 401 sem sessão.
- **D-060 / UPP-02 implementado**: foto de perfil suporta upload real via `POST /api/profile/personalization/photo`. Direção: bucket privado `profile-photos`, path em `profile_personalization.avatar_path`, signed URL temporária para UI autenticada, QR público sem exposição.
- Pendência operacional: aplicar `supabase/migrations/20260721021000_profile_photo_storage.sql` no Supabase Production para criar `avatar_path`, bucket e policies de Storage.

---

## Phase 0 Progress

| Task | Status | Completed |
|---|---|---|
| P0-T01: Install SDD/App Spine structure | ✅ COMPLETE | 2026-06-23 |
| P0-T02: Review existing product baseline | ✅ COMPLETE | 2026-06-23 |
| P0-T03: Confirm MVP scope | ✅ COMPLETE | 2026-06-23 |
| P0-T04: Sequence first real implementation task | ✅ COMPLETE | 2026-06-23 |

---

## Phase 1 Progress

| Task | Status | Completed |
|---|---|---|
| P1-T01: Fix Decision Engine (auth, field names, schema, persist) | ✅ COMPLETE | 2026-06-23 |
| P1-T02: Ingest knowledge base (14 PDFs → 3887 chunks) | ✅ COMPLETE | 2026-06-23 |
| P1-T06: End-to-end test — CONNECTED mode verified in production | ✅ COMPLETE | 2026-06-24 |
| P1-T03: Add PWA icons | ✅ COMPLETE | 2026-06-28 |
| P1-T04: Landing page | ✅ COMPLETE | 2026-06-28 |
| P1-T09: Bottom navigation (5 tabs) | ✅ COMPLETE | 2026-06-28 |
| P1-T10: E2E test agent | ✅ COMPLETE | 2026-06-28 |
| P1-T11: Recursos screen — checklist integration + inventory sync | ✅ COMPLETE | 2026-06-28 |
| P1-T05: Bilingual PT/EN settings | ✅ COMPLETE | 2026-06-29 |
| P1-T07: Sentry error monitoring | DEFERRED | D-028 |
| P1-T08: Rate limit validation (Upstash) | SUPERSEDED | D-118 substituiu por Supabase/Postgres |

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-23

**P1-T01 — Decision Engine fixed:**
- `app/api/analyze/route.ts`: replaced Bearer token auth with SSR cookie client (`@/lib/supabase/server`)
- Fixed all DB field names: `profiles.id`, `family_members.profile_id`, `resource_inventory.profile_id`, `fuel_liters`, `battery_percent`, `has_medical_kit`
- Fixed `action_plans` persist: creates `scenarios` row first (required FK), maps priority string → smallint (CRITICAL=4, HIGH=3, MEDIUM=2, LOW=1)
- `app/(app)/scenario/page.tsx`: removed manual Authorization header — cookies are automatic for same-origin fetch

**P1-T02 — Knowledge base ingested:**
- Two-step pipeline: `python3 scripts/pdf_to_text.py` → `node scripts/ingest.mjs`
- 3850 chunks ingested from 14 PDFs (3887 total including 37 pre-existing rows)
- Root cause of all past OOM: `chunkText()` infinite loop when at end of file — fixed with `if (breakAt >= clean.length) break`

**App Spine installed:**
- `AGENTS.md` + all 11 `/docs/` files created and committed
- `progress/index.html` stakeholder dashboard created

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-24

**Build errors fixed (3 issues):**
1. `app/api/analyze/route.ts` line 1: `import { NextRequest }` → `import type { NextRequest }` (TypeScript strict type-only import rule)
2. `tsconfig.json`: added `"scripts"` to `exclude` array — scripts/ contains Node CLI tools, not app code; was causing type errors
3. Removed empty `node_modules/@types/` directories with spaces in names (`eslint 2`, `estree 2`, `glob 2`, `json-schema 2`) — created by npm's `typesVersions` resolution, caused TS2688 phantom type errors. Also added `"typeRoots": ["./node_modules/@types"]` to prevent recurrence.

**Supabase schema migration applied:**
- Created and applied `supabase/migrations/20260624000000_missing_tables.sql`
- Creates: `resource_inventory`, `scenarios`, `action_plans` tables with RLS policies
- Creates: `match_documents` pgvector RPC — this was missing; without it RAG silently failed and app always fell back to SURVIVAL mode

**End-to-end test (P1-T06) — verified via automated test against production Supabase:**
- `match_documents` RPC: ✅ returns FEMA/Red Cross chunks with real similarity scores (0.5–0.53 for flood query)
- Profile + family: ✅ Paulo Libanio Neto with 3 family members exist in DB
- `scenarios` insert: ✅ working
- `action_plans` insert: ✅ working
- Knowledge base count: ✅ 3887 chunks


---

## Phase 2 Progress — Círculos & Fichas

| Task | Status | Completed |
|---|---|---|
| P2-T00: Circle model spec + decisions documented | ✅ COMPLETE | 2026-06-28 |
| P2-T01: Ficha Pessoal + QR público | ✅ COMPLETE | 2026-06-28 |
| P2-T06: Ficha Master — identidade central unificada + onboarding | ✅ COMPLETE | 2026-06-29 |
| P2-T07: Subscription tiers — feature gates + UI upgrade | ✅ COMPLETE | 2026-07-10 |
| P2-T02: Circle invitations + approval + roles | ✅ COMPLETE | 2026-07-05 |
| P2-T03: Inventory sharing toggle per field | ✅ COMPLETE | 2026-06-30 |
| P2-T04: Household view in Círculos screen | ✅ COMPLETE | 2026-06-30 |

**Spec**: ver `docs/12-circle-model.md` antes de implementar qualquer tarefa P2.

---

## What Is Next

**HWD-06: Production validation**

Retomar HWD-06 production validation:

Validar `/dashboard-world` antes de qualquer rollout para substituir `/dashboard`: performance, a11y, responsive, custos/providers, privacidade, E2E e critérios de saída do doc 16 §33.

---

## Known Issues

| Issue | Severity | File | Status |
|---|---|---|---|
| PWA icons missing (icon-192.png, icon-512.png) | ✅ FIXED | `public/` | P1-T03 — completed 2026-06-28 |
| Landing page | ✅ DONE | `app/page.tsx` | Pitch + CTAs deployed |
| Offline write sync not implemented | MEDIUM | `lib/offline-storage.ts` | Writes to IndexedDB not synced back to Supabase on reconnect |
| LOCAL_AI mode not implemented | MEDIUM | mobile/native AI | Blocked by G-03 / native mobile readiness |
| Native mobile shell not initialized | HIGH | `mobile/` | Blocked by G-03 / D-084; `/mobile/` has template/conceptual files but no initialized app |
| Sentry DSN not confirmed in Vercel | LOW | Vercel env vars | P1-T07 — confirm `SENTRY_DSN` is set |
| Upstash Redis not confirmed in Vercel | ✅ SUPERSEDED | Vercel env vars | D-118 — Upstash é opcional; rate limit distribuído v1 usa Supabase/Postgres e `/api/health` valida `rateLimit=ok` |
| SAMHSA_Tips 20 chunks skipped (null bytes) | LOW | knowledge_base | 49/69 chunks stored — non-critical |
| `SUPABASE_SERVICE_ROLE_KEY` ausente no Vercel → `/ficha/[id]` e RAG quebrados | ✅ FIXED | Vercel env / `app/ficha/[id]`, `app/api/profile/ficha` | 2026-07-05 — D-035: env var adicionada + guardas defensivas |
| Tela Círculos: conteúdo final escondido atrás da nav fixa + home indicator (iPhone); layout apertado | ✅ FIXED | `app/(app)/circles/page.tsx` | 2026-07-10 — `<main>` ganhou folga inferior `calc(96px + env(safe-area-inset-bottom))`; grade Criar/Entrar responsiva (`auto-fit`); mais respiro (padding/gaps). Padrão a replicar nas outras telas do app se necessário. |

---

## What Was Done — Session 2026-07-05 (E2E jornada completa + fix crítico)

**Teste E2E de usuário real** (`scripts/full-journey.mjs`): simula onboarding → ficha master (9 PATCHs progressivos) → família → inventário → checklist/tabelas → círculos → weather → ai/readiness → analyze → monitor. Roda contra produção criando/deletando usuário de teste via Supabase Admin API.

**Bug crítico encontrado e corrigido (D-035):**
- `SUPABASE_SERVICE_ROLE_KEY` **não estava no Vercel** → `/ficha/[id]` (QR de emergência) e `POST /api/profile/ficha` davam **500 vazio**; RAG retornava `[]` silenciosamente (Motor de Decisão nunca usou os 3887 chunks).
- Fix: `vercel env add SUPABASE_SERVICE_ROLE_KEY` (Production + Preview) + guardas defensivas nas duas rotas de service-client.

**Falsos negativos identificados no e2e-agent antigo** (não são bugs do app, são contratos desatualizados no teste):
- `checklist/generate` agora retorna `{ok,count}` (não `{items}`)
- `checklist/toggle` usa `{canonicalKey, acquired}` (não `{id}`)
- `weather-intelligence`, `ai/readiness` são **GET** (não POST); `monitor` exige `?lat&lng`
- `full-journey.mjs` usa os contratos corretos.

**Resultado da ficha master**: PATCH `/api/profile/ficha` funciona 100% (nome, localização c/ geocode, tipo sanguíneo, alergias, contato, notas médicas, medicamentos, multi-campo, validação de nome vazio → 400). O problema relatado de "vários erros" era a **leitura pública** da ficha (500), agora corrigida.

**Verificação final**: `scripts/full-journey.mjs` → **31/31 ✅** contra produção (`eos-app-fawn.vercel.app`) após deploy com a env var corrigida. Página `/ficha/[id]` e `POST /api/profile/ficha` retornam 200 com dados reais. (Nota: a chave foi gravada com aspas na 1ª tentativa → 404; corrigida removendo aspas — ver D-035.)

**Gestão de conta em Settings (D-037)**: adicionados logout, link para editar ficha e **excluir conta** (`POST /api/account/delete`). O `signOut()` já existia mas não tinha UI. Verificado E2E: exclusão remove usuário + todos os dados.

**Limpeza de contas (2026-07-05)**: a pedido do dono, excluídas 4 contas reais (brightscalegroup, paulolibanionetousa, daniletteriello1001, elgorlanes.23) com todos os dados. Restou apenas `testeos.paulo@yopmail.com`.

**Perfil ausente quebrava Ficha/Recursos (D-038)**: usuário sem linha `profiles` (cadastro sem onboarding / login direto p/ `/scenario`) via `Cannot coerce...` (ficha/plan) e FK constraint (inventory/family). Corrigido com `lib/ensure-profile.ts` (self-heal on-demand em ficha, inventory, family-members, plan, analyze, checklist/generate) + backfill + migration de trigger `handle_new_user`. Reproduzido e verificado com `scripts/_noprofile.mjs`. **Testes antigos não pegaram** porque sempre criavam o perfil no passo 1.

**Fluxo completo de membros (D-040)**: as 6 formas do doc 12 implementadas e testadas 19/19 E2E. Aprovação de círculo (`circle_join_requests`, migration `20260705000100` aplicada via SQL Editor), busca por nome, scanner QR (`html5-qrcode` + `lib/qr-parse` 8/8). Corrigidos 2 bugs de RLS/embed de círculo (join member-only → 404; lista de membros vinha vazia por embed `profiles` inválido). Entrar num círculo agora **exige aprovação do Admin** (antes era instantâneo). Migration de trigger `handle_new_user` (D-038) permanece pendente de aplicação no Supabase (a self-heal do app cobre). Câmera do scanner: testar no dispositivo.

---

## Ingest Pipeline Reference

| Command | Purpose |
|---|---|
| `python3 scripts/pdf_to_text.py` | Convert PDFs in `docs/` → text files in `docs/text/` |
| `npm run ingest` | Chunk + embed + upsert all `.txt` files from `docs/text/` to `knowledge_base` |

Requires: PyMuPDF (`pip install pymupdf`), `OPENAI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.

To add a new knowledge source: drop PDF in `docs/`, re-run both commands.

---

## Environment Variables Status

| Variable | Purpose | Status |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | ✅ Set |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | ✅ Set |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side admin access (ficha pública + RAG) | ✅ Set no Vercel em 2026-07-05 (D-035 — estava AUSENTE, quebrava `/ficha/[id]` e RAG) |
| `NEXT_PUBLIC_SITE_URL` | Auth redirect base URL | ✅ Set |
| `OPENAI_API_KEY` | Embeddings for RAG | ✅ Set |
| `OPENAI_MODEL` | Modelo OpenAI (fonte única via `getOpenAIModel()`) | ✅ Corrigido 2026-07-05 (D-036 — estava `"gpt-5\n"` corrompido → `gpt-4o-mini`) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Push — chave pública (inlined build-time) | ✅ Set (par novo 2026-07-05, D-036) |
| `VAPID_PRIVATE_KEY` | Push — chave privada (server) | ✅ Set no Vercel 2026-07-05 (D-036 — estava AUSENTE) |
| `VAPID_SUBJECT` | Push — mailto do remetente | ✅ Set |
| `ANTHROPIC_API_KEY` | (removido — todo LLM migrado para OpenAI) | ❌ Não usado |
| `UPSTASH_REDIS_REST_URL` | Rate limiting (production) | ⚠️ Not confirmed in Vercel |
| `UPSTASH_REDIS_REST_TOKEN` | Rate limiting (production) | ⚠️ Not confirmed — falls back to in-memory |
| `SENTRY_DSN` | Error monitoring | ⚠️ Not confirmed — errors silently dropped without it |
| `STRIPE_SECRET_KEY` | Stripe billing (checkout/portal/webhook) | ✅ Set em Production/Live mode (2026-07-21) |
| `STRIPE_WEBHOOK_SECRET` | Verificação de assinatura do webhook | ✅ Set em Production/Live mode (2026-07-21) |
| `STRIPE_PRICE_FAMILY` | Price ID do plano Família | ✅ Set em Production/Live mode (`price_...`, $9.90) |
| `STRIPE_PRICE_PREMIUM` | Price ID do plano Premium | ✅ Set em Production/Live mode (`price_...`, $19.90) |

---

## Deployment

- **Hosting**: Vercel — project linked via `.vercel/project.json`
- **Branch**: `main` → production (no staging environment)
- **Build**: production deploy ready as of 2026-07-21, latest `main`
- **Deploy**: automatic on push to `main`; production alias canônico `https://eos-app-fawn.vercel.app`

---

*Update this file after every session. Mark tasks complete. Document what changed and what's next.*

## What Was Done — Session 2026-06-24 (cont.)

**Landing page (P1-T04):**
- `app/page.tsx` rewritten: brand, headline, 4 feature bullets, CTAs (signup + login)
- Server component: redirects authenticated users to `/scenario`
- Auth redirect URLs fixed: `getSiteUrl()` now uses `VERCEL_PROJECT_PRODUCTION_URL` (auto-set by Vercel)
- Supabase URL Config corrected: Site URL = `https://eos-app-fawn.vercel.app`, added redirect wildcard

**Bottom navigation + UX fix (P1-T09):**
- `components/BottomNav.tsx` created: 5-tab nav (Cenário/Família/Recursos/Checklist/Círculos)
  - SVG icons, active state via `usePathname()`, 56px touch targets, safe-area inset
- `app/(app)/layout.tsx` created: shared layout for all authenticated pages
- `lib/auth/actions.ts`: post-login redirect changed from `/family` → `/scenario`
- `app/globals.css` `.nb`: improved touch targets (56px min-height, touch-action: manipulation)

**Git hygiene:**
- `public/sw.js` and `public/workbox-*.js` removed from git tracking (Vercel regenerates on each build)
- `EOS documents/` removed from git tracking (nested git repo, personal docs — not app code)
- `supabase/.temp/` added to `.gitignore`
- All three added to `.gitignore`

---

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-28 (cont.)

**Checklist LLM fixed (P1-T10 / bugfix):**
- Root cause 1: `OPENAI_MODEL=gpt-5` in Vercel env — model doesn't exist; hardcoded `gpt-4o-mini` directly in route to bypass broken env var
- Root cause 2: Unique index used `COALESCE(scenario_id,...)` expression — PostgREST `onConflict` can't match expression indexes; fixed to `UNIQUE (profile_id, canonical_key)`
- Root cause 3: LLM generated duplicate `canonical_key` items; fixed by deduping before upsert
- Migration applied: `20260628000200_fix_checklists_conflict_constraint.sql`

**DB hotfixes applied (2026-06-28):**
- `resource_inventory.updated_at` column added (API was selecting it but column didn't exist)
- Circles RLS infinite recursion fixed via `SECURITY DEFINER` helper functions
- Migration: `20260628000100_fix_inventory_updated_at_and_circles_rls.sql`

**E2E test agent created (`scripts/e2e-agent.mjs`):**
- Creates test user via Supabase Admin API, seeds profile + family, logs in, tests all 7 API endpoints, cleans up
- Final result: **14/14 ✅ PASSOU** against production `eos-app-fawn.vercel.app`
- Usage: `node scripts/e2e-agent.mjs [--url https://eos-app-fawn.vercel.app]`

**Known env var issue discovered:**
- `ANTHROPIC_API_KEY` is NOT set in the Vercel project — `/api/analyze` silently falls back to rules-based `buildSurvivalResponse` mode instead of LLM
- `OPENAI_MODEL` no Vercel está setado como `gpt-5` (inválido) — hardcoded `gpt-4o-mini` nos routes afetados

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-28 (cont. — segunda parte)

**Todo LLM migrado de Anthropic → OpenAI (`app/api/analyze/route.ts`):**
- Usuário confirmou: apenas OpenAI é usada no projeto (nunca houve intenção de usar Anthropic)
- `tryCallLLM` reescrita: `openai.chat.completions.stream()` com `gpt-4o-mini`
- Tokens transmitidos via `chunk.choices[0]?.delta?.content`
- Fallback para `buildSurvivalResponse` mantido se LLM falhar
- `ANTHROPIC_API_KEY` removida da tabela de env vars (não é usada)

**Tela de Recursos — Checklist integrado (P1-T11):**
- `app/(app)/inventory/page.tsx` expandido para mostrar itens do checklist por tier
- Barra de progresso por tier (ESSENCIAL / MODERADO / EXCELENTE)
- Toggle de itens diretamente na tela de Recursos (sincroniza via `/api/checklist/toggle`)
- Botão "Gerar Checklist" se não houver itens ainda
- Itens continuam editáveis na tela dedicada `/checklist`

**Sincronização checklist → inventory (P1-T11):**
- Ao marcar um item como adquirido no checklist, o campo correspondente do inventário atualiza automaticamente
- Mapeamento: `agua-*` → `water_liters`, `combustivel-*` → `fuel_liters`, `kit-*-auxilios` → `has_medical_kit`, `radio-*` → `has_communication_device`, `dinero-*` → `cash_amount`
- Usa `Math.max`: valores existentes nunca são reduzidos (apenas aumentam)
- Suporta canonical_keys em Português E Espanhol (o LLM gera itens no idioma do contexto)

**Investigação do bug de save do inventory:**
- Confirmado via teste E2E: o save funciona — Paulo tem linha na DB com valores corretos
- `resource_inventory`: 1 linha para Paulo (water=45, food=7, fuel=5, battery=80%, medical_kit=true, cash=200)
- `updated_at` existia e o bug anterior (coluna não existia) foi corrigido na migration 20260628000100

**Decisão: `OPENAI_MODEL` env var no Vercel está como `gpt-5` (modelo inválido):**
- Hardcoded `gpt-4o-mini` diretamente nos routes afetados para contornar o env var quebrado
- **Ação recomendada**: atualizar `OPENAI_MODEL` no Vercel para `gpt-4o-mini` e remover os hardcodes

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-28 (P1-T03)

**PWA icons completed:**
- Generated `public/icon-192.png` and `public/icon-512.png` from the canonical `public/icon.svg`
- Confirmed both files are valid PNGs at the exact dimensions declared in `public/manifest.json`
- Verified the production build with `npm run build`
- Next task is P1-T05: resolve language strategy through Gate G-01

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-28 (P1-T05, in progress)

**Bilingual settings foundation:**
- Gate G-01 cleared: Portuguese/English selected explicitly in Settings
- Added `/settings` with immediate PT/EN selection
- Preference persists in localStorage and a same-site cookie
- Document `lang`, global action labels, and bottom navigation react to the selection
- Added Settings to the PWA page cache
- Migrated Onboarding and the private Emergency Card editor to the shared PT/EN dictionary
- Migrated Checklist and Circles, including loading/error states, scenario labels, tier labels, controls, and empty states
- Migrated Scenario, including scenario types, loading sequence, fallback copy, plan headings, rules, sources, and controls
- Migrated Family, including dashboard metrics, risk feed, empty state, member form, medical fields, status toggles, and member-card actions
- Migrated Resources, including readiness, AI briefing, inventory fields, units, equipment, cash, errors, and integrated checklist
- Moved the language provider to the root layout so public and authenticated surfaces share one preference
- Migrated login, signup, password recovery, password update, email verification, landing, and public Emergency Card
- P1-T05 completed with a clean production build

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-29 (P2-T06)

**Ficha Master completed:**
- Added the complete feature specification in `docs/13-ficha-master.md`
- Unified name, location, medical data, emergency contact, and public QR in `/ficha`
- Added seven-signal profile completion progress
- Expanded `/api/profile/ficha` to read and update identity fields with required-name validation
- Kept `profiles` as the single source of truth; no duplicate Master Profile table
- Added PT/EN copy for the new identity and completion interface
- Verified with a clean production build

| P3-T05: Weather Intelligence — 29 activities, rules engine, Open-Meteo | ✅ COMPLETE | 2026-07-01 |

---

## What Was Done — Session 2026-06-30 (P2-T02..T12 + P3-T01..T06)

**Círculos complete rewrite:**
- Admin/Editor/Viewer roles replacing LEADER/MEMBER (split migration for PostgreSQL enum safety)
- Member list with inline role selector + remove; per-field sharing chips; monitoring panel
- QR code toggle for invite code; action plans CRUD; push notification broadcast
- New API routes: `circles/[id]/members/[userId]`, `circles/[id]/monitoring`, `circles/[id]/plans`, `circles/[id]/push`

**Household health:**
- `HouseholdHealthCard` showing member stats and coverage gaps (blood type, emergency contact, etc.)
- Family member ↔ circle profile merge (linked_user_id, "Vinculado" badge, "Possível match" banner)

**Cross-device sync (P3-T06):**
- `lib/sync.ts` — offline write queue (localStorage) + sessionStorage snapshot cache
- `hooks/useRealtimeSync.ts` — Supabase `postgres_changes` subscriptions per table
- `hooks/useOfflineQueue.ts` — online/offline detection + auto-flush on reconnect
- `components/SyncStatus.tsx` — fixed-position sync indicator in app layout
- Integrated into: family, ficha, inventory pages (snapshot pre-load + Realtime invalidation)
- API Workbox cache TTL: 24h → 2min

**Push notifications (P3-T02):**
- VAPID keys generated; `push_subscriptions` table + RLS
- ServiceWorker push/notificationclick handlers via next-pwa `customWorkerSrc`
- Settings page toggle for subscribe/unsubscribe
- Circle Admin → broadcast push to all member subscribers

**Feature gates (P2-T07):**
- `lib/feature-gates.ts` with `canAccess(feature, plan)`, tiers: free/family/premium
- All gated features show locked state with upgrade CTA for free users

**Monitor upgrades (P2-T09..T12):**
- `lib/monitor.ts` extracted as shared module (NWS weather + USGS earthquakes)
- `app/api/circles/[id]/monitoring` — parallel per-member geo monitoring

**Pending before ship:**
- ~~Apply 3 migrations to Supabase: circle_action_plans, push_subscriptions, family_member_link~~ ✅ CONFIRMADAS APLICADAS 2026-07-10 (auditoria)
- ~~Add VAPID keys to Vercel env vars~~ ✅ FEITO 2026-07-05 (D-036 — par novo em Prod+Preview)
- P3-T04: Monetization gate — decision needed from owner

---

## What Was Done — Session 2026-07-08 (D-040/D-041 — fluxo de membros)

**D-040** — as 6 formas de adicionar membro do doc 12 implementadas + aprovação de Admin (`circle_join_requests`): família manual, escanear ficha → cadastro, convite por código (agora vira pedido pendente), convite por QR, pedido por busca sem código, escanear ficha → convidar. Rotas `[id]/requests`, `[id]/requests/[reqId]`, `my-requests`; operações cross-user via service-role (`lib/supabase/admin.ts`) para evitar recursão de RLS. Scanner `html5-qrcode` + `lib/qr-parse.ts`. Corrigidos 2 bugs de RLS/embed (join member-only → 404; lista de membros vazia por embed `profiles` inválido). Verificado 19/19 E2E (`scripts/e2e-members.mjs`).

**D-041** — entrar em círculo por convite (código/QR/busca) passou a ser **grátis para todos**; só **criar** círculo é gate Família. Mudança só na UI de `/circles` (as rotas de join nunca checaram plano). Desbloqueia viralização (convidado free não esbarra em paywall).

---

## What Was Done — Session 2026-07-10 (regressão + auditoria de migrações)

**E2E de regressão contra produção** (`eos-app-fawn.vercel.app`): `full-journey.mjs` **31/31 ✅** e `e2e-members.mjs` **19/19 ✅**. Nada regrediu após D-040/D-041; provedores de weather (open-meteo/nws/usgs) todos `ok`, RAG/Decision Engine em streaming ok.

**Auditoria de migrações** (via existência de tabela/coluna, service-role REST): `circle_action_plans`, `push_subscriptions`, `family_members.linked_user_id`, `circle_join_requests` → **todas ✅ aplicadas**. Único pendente: trigger `handle_new_user` (`20260705000000`) — **ainda ausente** (criar auth user não gera `profiles` sozinho), mas o self-heal `lib/ensure-profile.ts` (D-038) cobre; aplicar é otimização, não correção. Precisa SQL Editor (sem credencial de DB no ambiente do agente). Detalhes em `docs/11-product-memory.md` → "Migrações — auditoria de produção".

**Próximo item de produto**: P3-T04 Monetização — decisão tomada nesta sessão (ver abaixo).

---

## What Was Done — Session 2026-07-10 (cont. — UI Weather adaptada ao hazard subsystem + pendências)

- **Tela Weather Intelligence** (`app/(app)/weather/page.tsx`) agora consome `/api/hazards` além de `/api/weather-intelligence`: mostra o componente **Live Intelligence Network** no topo, um card de **Rain Nowcast** (frase honesta: "prevista para começar em ~X min"), e **eventos classificados** (OFFICIAL WARNING / WATCH / ADVISORY / DETECTED EVENT / FORECAST) substituindo a lista de alertas otimista. O rodapé "Data Sources" deixou de mostrar `providers: ok` otimista e aponta para o estado real da rede. Terremotos antigos viram fallback (agora aparecem como DETECTED EVENT). Build/lint/tsc limpos.
- **`docs/PENDENCIAS-DONO.md`** criado — checklist consolidado, marcado **PENDENTE**, com tudo que o dono precisa fazer: Stripe (migration + 4 env vars + webhook), chaves dos providers de hazard (WeatherKit, AccuWeather, Xweather, ShakeAlert, FEMA IPAWS) e as 3 migrations a aplicar no SQL Editor.

---

## What Was Done — Session 2026-07-10 (cont. — P3-T04 Monetização / D-042)

**Stripe self-serve implementado** (código pronto; ativação depende de checklist do dono). Antes: tiers e feature-gates prontos, mas `profiles.plan` sem caminho de escrita (botão de upgrade só dava `alert`). Agora:
- **Migration** `20260710000000_stripe_billing.sql`: `profiles` ganha `stripe_customer_id`, `stripe_subscription_id`, `plan_status`, `plan_current_period_end` (+ índice). **Aplicar no SQL Editor** (sem credencial de DB no ambiente).
- **`lib/stripe.ts`**: `getStripe()` (null → 503), `priceIdForPlan()`, `planForPriceId()`, `isActiveStatus()`.
- **Rotas**: `POST /api/billing/checkout` (Checkout Session, cria/reusa customer), `POST /api/billing/portal` (Billing Portal), `POST /api/billing/webhook` (raw body + verificação de assinatura, escreve plano via service-role em `checkout.session.completed` / `customer.subscription.*`; downgrade → free ao cancelar/expirar).
- **UI Settings**: botões de upgrade abrem Checkout (Família/Premium); "Gerenciar assinatura" abre Portal p/ quem já paga; banner de retorno `?billing=success|cancelled`. i18n PT/EN.
- **Dep**: `stripe@^22`.

**Verificação**: `tsc --noEmit` limpo; `npm run build` limpo (3 rotas de billing presentes); teste local confirmou **degrade gracioso**: `/api/billing/webhook` e `/api/billing/checkout` respondem **503** sem chaves (não crasham). Fluxo E2E de pagamento real não testado (precisa das chaves Stripe do dono).

**Checklist de ativação (dono)** — em D-042: (1) aplicar migration no SQL Editor; (2) criar 2 produtos/preços recorrentes no Stripe; (3) setar `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_FAMILY`, `STRIPE_PRICE_PREMIUM` no Vercel; (4) registrar webhook `…/api/billing/webhook` (eventos `checkout.session.completed`, `customer.subscription.updated|deleted`); (5) redeploy.

---

## What Was Done — Session 2026-07-19 (Stripe checkout 500)

**Bug relatado:** botão de upgrade em Settings falhava com `Não foi possível iniciar o pagamento: 500`.

**Causa confirmada nos logs da Vercel:** Stripe rejeitava `success_url` com `url_invalid / Not a valid URL`. O deploy estava montando URLs de retorno a partir de env var manual com formatação inválida (classe D-035/D-036: aspas/whitespace/`\n` em env var).

**Correção:**
- `lib/site-url.ts` criado: normaliza URL canônica removendo aspas, whitespace, `\n` literal e barras finais; adiciona `https://` quando necessário; prioriza `VERCEL_PROJECT_PRODUCTION_URL`.
- Rotas `/api/billing/checkout` e `/api/billing/portal` passam a usar o helper compartilhado.
- `lib/auth/utils.ts` reexporta o mesmo helper para manter redirects de auth consistentes.
- `/dashboard` voltou a buildar: `RiskProvider` agora é montado localmente nessa página, já que o v2 shell global está propositalmente desligado por D-045.

**Verificação:** `npm test` → 45/45; `npm run type-check` limpo; `npm run build` limpo. Após deploy (`13fee78`), chamada autenticada em produção para `POST /api/billing/checkout` retornou `200` com URL `checkout.stripe.com` (sem 500). Próximo passo operacional: concluir pagamento com cartão Stripe test `4242` e validar `profiles.plan`.

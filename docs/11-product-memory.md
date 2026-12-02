# 11 — Product Memory

**Coleta e leitura têm provas independentes (01 Dec 2026, D-254).** Em produção, o cron gravava snapshots mesmo quando o caminho direto de leitura devolvia indisponibilidade. A RPC `read_official_evacuation_snapshots` passou o teste público no deploy de #56. O teste do componente sozinho também não capturou o retorno antecipado de Alertas quando faltava GPS. Testar a rota autenticada real, sem GPS, com Service Worker e queda de rede. O push de evacuação requer teste dirigido de dispositivo. O transporte em loopback e o teste mock de seleção são evidências separadas da exibição no iPhone.

**A publicação local pode anteceder ou escapar da agregação (01 Dec 2026, D-254).** O LAFD publicou ordem para endereços específicos em 30/11; o snapshot Cal OES trouxe avisos de Los Angeles, sem ordem no condado. Na Flórida, 67 linhas no dashboard não significam 67 reportes atuais. Os polígonos estaduais da FDEM são limites administrativos aproximados. Data de edição do ArcGIS não é emissão. Data textual da FDEM sem fuso só fornece limite conservador de frescor, nunca hora oficial de emissão.


**Toda porta do Plano passa por `proposalKey` (30 Nov 2026, HPLAN-T10).** `save-items` e `generate` não calculam mais a chave pelo nome: AÇÃO → chave do nome; ITEM → raiz do catálogo (dada por quem propõe, ou nome idêntico sem acento/maiúscula/plural) ou `custom:<nome>`. Sem `kind` = ITEM. `requirementRowFor` só escreve `kind` quando veio, para escritas antigas (toggle, PATCH) não rebaixarem o tipo. Unidade do gerador ("litros") passa por `proposalUnit`. HOUSEHOLD-PLAN-001 v1.6 §3.3b, D-246.

**Item sem unidade conta na unidade da raiz (29 Nov 2026, HPLAN-T09).** `coverRequirement` compara unidade com unidade; linha do Plano com `unit` nula (todas as do Pilot) contra Estoque em `un` dava `unknown` e o Plano ficava em 0% com o item em casa. `housePlan` agora completa a unidade pela raiz (`unitsFor(key)[0]`) dos dois lados. Nenhum dado foi reescrito. HOUSEHOLD-PLAN-001 v1.5 §3.3.

**`checklists` só volta pela revisão do Admin, e revisada não volta (29 Nov 2026).** As linhas antigas são do Paulo, todas de nome livre. "Revisar plano antigo" (O que falta) é só Admin; a decisão fica em `legacy_plan_reviews` (PK = `checklist_id`), gravada junto com a linha do Plano pela função `bring_legacy_plan_row` (uma transação). Item trazido sem unidade recebe a primeira unidade da raiz, senão a cobertura fica `unknown`. Pendente é só pela chave: a Loratadine antiga aparece mesmo com a nova no plano, por design (o app não liga por nome parecido). Raiz `custom:<nome>` é a mesma chave que o Estoque grava para esse nome. HOUSEHOLD-PLAN-001 v1.4 §3.8a, D-245.

**O `id` de `/api/checklist` não é mais id de linha (29 Nov 2026).** Desde a HPLAN-T06 é a chave do item no Plano da casa (`raiz|kit|cenário`, codificada), porque o item pode ter linhas em várias contas. Escrever no Plano: sempre por `writePlan`. Estado e edição vão na linha de quem age; apagar vai em todas as contas da casa. Renomear não muda a raiz. HOUSEHOLD-PLAN-001 v1.3 §4.3a.

**Scanner no iPhone: som e vibração da web têm regras (30 Nov 2026).** O Safari só toca áudio da web depois de um toque da pessoa: o `AudioContext` tem de ser criado/retomado dentro do toque (`primeScanAudio()` no botão que abre o scanner e em qualquer toque na folha), senão o bip fica mudo. No silencioso o Safari não toca. O Safari não tem `navigator.vibrate`; no iOS 18+ o toque leve sai de clicar num `<input type="checkbox" switch>` escondido. Por isso o aviso principal é visual (moldura verde na câmera). D-253.

**Scanner: a regra da Saída roda duas vezes, de propósito (30 Nov 2026).** A folha calcula `exitTarget`/`applyExit` com o Estoque que já tem para perguntar "De onde saiu?" antes de gravar; o servidor recalcula tudo ao gravar e pode devolver outra pergunta (o Estoque mudou no meio). A memória do aparelho (`eos.scan.known.v1.<conta>`, 300 códigos) guarda só código, produto e raiz, nunca o Estoque. A câmera (`ScanCamera`) é contínua e diferente do `QRScanner`, que para no primeiro código. D-252.

**Item do scanner = `provenance MANUAL` + `provenance_ref 'scanner'` (30 Nov 2026).** O CHECK de `holdings.provenance` não tem `SCANNER`, e de propósito não ganhou: quem registrou foi a pessoa. Para achar o que entrou pelo scanner, filtre `provenance_ref = 'scanner'` ou `barcode IS NOT NULL`. O servidor nunca confia no `confirmed` do cliente sozinho: recalcula `readyToSave` com o que está no banco, e remédio sem `confirmed` fica pendente. D-251.

**A memória do EOS (`product_codes`) nunca é sobrescrita pela rota de leitura (30 Nov 2026).** `/api/scan/resolve` grava com `upsert ... ignoreDuplicates`: quem chegou primeiro vale, e só `sharedUpdate` (2 casas concordando, na ROOT-T05) muda a raiz. Entrada com confiança baixa É gravada de propósito: `readyToSave` impede que ela entre pronta noutra casa sem uma confirmação. D-250.

**Bancos de produto: limites contados no Postgres, nunca em memória (30 Nov 2026).** O UPCitemdb grátis dá 100 consultas por dia por IP e o openFDA sem chave, 1000 por dia; o EOS para antes (95 e 900) usando `enforceRateLimit` com janela explícita, porque contador em memória não limita nada no Vercel. Foto de produto só de `*.openfoodfacts.org` (CC BY-SA, com crédito); a do UPCitemdb é de loja e nunca é guardada. D-249.

**Código de barras é sempre GTIN-14 (30 Nov 2026).** Todo código lido passa por `normalizeGtin` (`lib/scan-rules.ts`) antes de tocar no banco: 14 dígitos, verificador GS1 conferido, UPC-E expandido para UPC-A. `product_codes.code` e `holdings.barcode` têm CHECK de 14 dígitos — gravar o código cru do leitor quebra. "Raiz" na memória compartilhada é o PAR (raiz, tipo de comida): feijão→arroz é troca de raiz. D-248.

**Plano e Estoque se ligam pela RAIZ, não pelo nome (29 Nov 2026).** `requirements.resource_key` de um ITEM tem que ser uma `key` de `lib/resource-catalog.ts`; nome livre ("garantir-7-dias-de-loratadine") nunca é coberto. O Pilot ainda cria nomes livres até a HPLAN-T10. O dono quer, depois, código de barras + curador por LLM que classifica produtos na raiz (STOCK-ROOT-001). D-244.

**A faixa do World tem três estados de casa, não dois (28 Nov 2026).** `useWorldData.houseState` = `loading` / `known` / `unknown`. Autonomia só vem de `/api/household`; o inventário da própria conta NÃO é mais rede de segurança para a autonomia (era ele que mostrava "0.0 dias" para uma casa de 4 dias). As barras de água/comida da folha ainda caem para o inventário da conta quando a casa não responde — dívida conhecida, fora do escopo do HPLAN-T01. Desde o HPLAN-T05 o `checklistPct` da faixa é da CASA (`/api/plan`) e pode ser `null` (nada adotado). `/api/checklist` e o Pilot só passam a ler a casa na T06: não servir linhas de outra conta a telas que escrevem pelo `id` antes das escritas com papéis. HOUSEHOLD-PLAN-001, D-243.

**Apple PWA ownership cannot be inferred from registration time (23 Nov 2026).** The 17:53 UTC Apple subscription aligns with owner enabling push, but must not be selected manually as “the iPhone” based on time. ALERT-T10 gets the endpoint via navigator.serviceWorker registration.pushManager.getSubscription() IN the installed PWA and checks user_id+endpoint on the server. A successful Web Push provider HTTP response is not confirmation of iOS display; a 403 must be diagnosed with correlated provider host, not guessed. Never use a SQL procedure to send, and never run sendPush() over every device for a single-phone diagnostic. PWA Web Push and Capacitor native APNs are different transports. D-242.

> Non-obvious facts that don't belong in code comments but must survive across sessions.
> Last updated: 2026-11-06

---

**Nos Sinais, a casa responde junto, mas cada conta grava só na própria linha.**
`/api/signals/house-state` lê as linhas de base de todas as contas confirmadas
(service role, mesma regra de `lib/household.ts`) e vale a mais recente. A escrita
vai sempre para a linha de quem respondeu (RLS). Fora dos Sinais (O que falta,
Pilot), cada conta ainda vê só as próprias linhas: juntar no app inteiro é outro
spec. Água e comida já eram da casa.

**Quantidade acima da meta não vira fração.** Na lista do Sinal, água e comida
acima do degrau mostram "o que tem · meta" ("36 refeições · meta 27"). "36 de 27"
lia como erro. Tooltip de elemento colado na borda esquerda usa `.tip-start` (abre
para a direita).

**A resposta "Tenho" não é derivada.** docs/37 §19 diz que `met` é derivado de
holdings, mas desde o D-176 o usuário marca à mão, e o SIGNAL-002 segue isso.
Quando o PREP-T10c tornar `met` derivado, a folha do Sinal passa a criar o
holding em vez de mudar o status.

**Toda função nova `SECURITY DEFINER` precisa de `REVOKE ... FROM PUBLIC, anon, authenticated`.**
O Postgres dá `EXECUTE` a `PUBLIC` por padrão e o Supabase expõe tudo em
`/rest/v1/rpc`. Foi assim que `consume_rate_limit` e `match_documents` ficaram
abertas a qualquer pessoa sem login até o D-234. Função de gatilho não precisa de
`EXECUTE` de ninguém para disparar (testado). Depois de cada migração, rode o
linter de segurança do Supabase.

**Receber não é publicar (CONTENT-001 / D-P2).**
O `PUT` do pipeline grava só em `content_packages`. `signals`, `edu_content` e o
RAG mudam apenas em `publish_content_package()`, chamada pelo toque do dono em
`/admin/content`. Uma versão nova de um Sinal que já está no ar fica esperando,
e a família continua vendo a aprovada. Não "simplifique" fazendo o `PUT`
escrever em `signals`: foi exatamente o defeito que o Codex achou no spec.

**A prévia do admin é a própria página do Sinal.** `/admin/content` monta o
`Signal` com `previewSignal()` e passa para `SignalPage` no modo `preview`. Não
existe uma segunda tela "parecida": se a página do Sinal mudar, a prévia muda
junto. No modo prévia, a página não marca o Sinal como visto.

**A pauta de exemplo dos testes é uma cópia.** `fortressPackage()` clona o
FORTRESS de `lib/signals-content.ts`; sem isso, um teste que esvazia um campo
alterava o conteúdo publicado em memória e quebrava outro teste.

**Itens do EDU vindos da pauta têm dono (`content_slug`).** Só a publicação da
pauta escreve neles. O `title`/`summary` antigos guardam o PT; o bilíngue está em
`lesson`, e o vídeo, por idioma, em `video`. Sem vídeo no idioma da pessoa, não
mostra vídeo (D-P5).

**Sinais não têm conta própria de dias (SIGNAL-001 / D-233).**
O protocolo lê a casa por `/api/household` e passa os números por
`householdDays()` — a mesma função do painel e do Pilot. Há um teste que falha
se os dias divergirem. Antes de criar qualquer régua nova num Sinal (água por
pet, remédio na autonomia), lembre que o dono decidiu deixar isso de fora (D3)
e que uma segunda conta foi exatamente o defeito do D-174.

**No Marco 1, o conteúdo dos Sinais mora no código, não no banco.**
`lib/signals-content.ts` é a fonte até o pipeline do dono (YouTube + RAG do EDU
+ Sinais) existir. `signalProblems()` roda no teste sobre todo Sinal: sem "o que
não é" ou sem fonte, o build quebra. O selo "não visto" da barra é por
aparelho (`localStorage`), não por perfil.

---

**Dentro da casca nativa, o Web Push não degrada — ele NÃO EXISTE (D-228).**
Nem o WKWebView do iOS nem o WebView do Android implementam `PushManager`. Isso
não é limitação de configuração nem coisa que uma permissão resolva: o objeto
não está lá. Consequência prática que vale para toda funcionalidade futura: o
app publicado nas lojas é o único lugar onde o caminho do navegador não é um
plano B pior — é a ausência de plano. Sempre que uma tela depender de API de
navegador, pergunte primeiro se ela existe no WebView.

**No `.vercelignore`, `native` também pega `lib/native` (2026-09-03).** A casca
nativa raiz deve ser ignorada como `/native`, não `native`. Sem a barra inicial,
o pacote enviado ao Vercel remove também `lib/native/bridge.ts`,
`lib/native/push.ts` e `lib/native/vault.ts`; o build web então falha antes de
compilar porque páginas do Next importam esses adaptadores web-safe.

**Apagar um token de push exige certeza, não suspeita (D-228 §3).** Erro de
configuração faz TODOS os aparelhos falharem ao mesmo tempo. Se falha virasse
remoção, um `APNS_ENVIRONMENT` trocado apagaria a base inteira de iPhones num
deploy, e a recuperação exigiria cada família reabrir o app. Por isso
`BadDeviceToken` (APNs) e `INVALID_ARGUMENT` (FCM) **não** removem nada: os dois
são indistinguíveis, pela resposta, de credencial errada. Só `Unregistered`/410 e
`UNREGISTERED`/404 removem.

**IndexedDB e `localStorage` pertencem à ORIGEM; `Preferences` pertence ao
APLICATIVO (D-228 §5).** A casca carrega `https://…vercel.app`, mas a tela que
aparece quando a rede cai vive na origem local do binário. São origens
diferentes: nada que o app web guardou é visível de lá. O armazenamento nativo é
a única ponte entre os dois, e é por isso que o cofre offline existe em vez de
simplesmente "ler o cache que já temos".

**Um cofre vazio nunca pode sobrescrever um cofre cheio (D-228 §5).** A causa
mais provável de a ficha chegar vazia é a chamada de rede ter falhado —
exatamente o evento que faz a pessoa precisar da tela offline. Gravar ali seria
apagar o dado no instante em que ele passa a importar.

**A porta única da D-119 nunca foi única (D-229).** `sendPush()` foi criada para
consolidar o envio, mas SETE lugares continuaram falando com `web-push` direto —
inclusive `hazards/scan.ts`, o caminho pelo qual o produto cumpre sua promessa.
O custo apareceu na D-229: como cada rota escolhe seu próprio cliente Supabase,
uma delas escolheu o do usuário, a RLS reduziu a lista à própria assinatura de
quem enviava, e **nenhum membro de círculo jamais recebeu um alerta manual**. A
falha era invisível: a chamada tem sucesso, o array volta curto, e nada indica
que a RLS o encurtou. Dívida registrada em MOB-T07.

**Um alerta é sobre MUDANÇA; um widget é sobre estado (D-220).** O EOS tinha as
fontes certas (NHC, NWS, USGS, AQI, nowcast) e ainda assim não entregava o que o
concorrente entregava. "Existe um Furacão Categoria 1" é widget. "Lala **foi
rebaixado** para Categoria 1" é alerta — e a segunda frase só é possível se a
varredura anterior gravou que ontem era Categoria 2. **Sem memória persistida
não existe alerta, só display.** Corolário para qualquer canal novo: o silêncio é
parte do produto. Varrer a cada 10 min sobre uma tempestade parada precisa
notificar zero vezes; motor que não sabe ficar quieto não pode ser ligado.

**Nunca re-extraia número de texto que você mesmo formatou (D-220).** O filtro de
relevância do USGS pegava a magnitude de volta do título com `/M(\d+\.\d+)/`. O
título do USGS é `"M 4.3 - 10km SSW of…"` — **com espaço**. A regex nunca casou,
toda magnitude virou `0`, e o filtro descartou **todo terremoto** como
irrelevante. Ficou assim por semanas sem ninguém notar, porque a falha é
silenciosa: lista vazia parece dia tranquilo. Agora os números vivem em
`HazardEvent.metrics` e o texto é só apresentação. A mesma lição apareceu de novo
na cópia das notificações — rótulo congelado em português na detecção saía como
"downgraded to Furacão Categoria 1" num telefone em inglês. **Guarde o dado
estruturado; renderize no idioma de quem lê, na hora de ler.**

**NHC no Mundo é camada operacional, não tela nova (D-223).** O EOS já tem
geometria oficial de ciclone; a evolução correta é expor centro, trajetória,
pontos, cone, trajetória passada e watches/warnings como camadas separadas,
cruzadas com casa, família consentida, lugares do plano e preparação. O cone
nunca pode ser apresentado como área de dano: é incerteza do centro. Impacto
real vive em alertas, vento, surge, flood e chuva. Produtos oficiais do NHC
ficam grátis; Premium pode ter histórico/análise avançada, não o warning.
WV2-T32 implementou o primeiro corte: subcamadas e legenda operacional no painel
de Camadas, mais popups oficiais no mapa. Probabilidade de desenvolvimento
pré-ciclone e wind speed probabilities oficiais ainda são próximos feeds de
dados; a legenda já ensina os thresholds, mas o EOS não inventa esses polígonos.
Follow-up D-227 fechou essa lacuna: WSP 34/50/64 kt, initial/forecast wind
radii, arrival time inicial/provável e Seven-Day Outlook agora vêm do MapServer
oficial do NHC como camadas reais. WSP/arrival continuam sendo forecast
probabilístico, não ordem operacional.

**Cron sub-diário no `vercel.json` derruba o deploy no plano Hobby (D-220).** Não
é degradação silenciosa — é erro de validação que **falha a publicação inteira**:
`Hobby accounts are limited to daily cron jobs`. O app parou de publicar por
causa de uma feature que nem estava ligada. Por isso o agendamento vive no
GitHub Actions (D-113) e o `vercel.json` só tem o cron diário de rede de
segurança. Regra geral: configuração de plataforma que só funciona em plano pago
não entra no repositório — ela quebra quem está no plano gratuito.

**"Não existe X" precisa ser verificado no `main`, não na sua branch (D-220).**
Esta feature nasceu de uma auditoria que concluiu "não existe nenhum job
agendado". A branch estava um mês atrás do `main`, onde o D-113 já tinha
entregue exatamente isso. A conclusão sobrevivente ainda era válida (faltava push
real e memória de estado), mas metade do diagnóstico era sobre um problema já
resolvido. Antes de afirmar ausência, `git fetch` e olhar o `main`.

---

**"Casa" tem UMA definição: contas confirmadas + dependentes delas
(D-129/D-179).** Círculos mostrava "SUA CASA (3)" e o cadastro dizia "ninguém
cadastrado", porque um lia contas e o outro só dependentes. `/family/cadastro`
lê `/api/household` — a mesma fonte do motor. Qualquer tela que responda "quem
mora aqui" lendo outra coisa recria a divergência.

**Juntar telas relacionadas revela contradição que a distância escondia.**
Aconteceu duas vezes em 13–14/08: o Pilot dizendo zero contra o painel dizendo
2,7 dias, e Círculos contra Cadastro. Aproximar é método de achado, não só
arrumação.

## Navegação: Model C é canônico (D-177, 2026-08-13)

`docs/35` saiu do papel. A barra global terá **cinco slots e nunca muda** —
subdivisão acontece dentro do domínio, como PREP-T07 provou. `MUNDO` é
invariante de produto: mesma posição, mesma função, em qualquer tela e modo.

**BottomNav visual é pílula expansível, mas a verdade continua sendo a rota
(D-189).** Não copie componente externo para `/components/ui` criando segunda
barra: a barra real carrega badges, i18n, deep-links e propriedade de
notificação. O comportamento copiado foi só: spring de entrada, toque comprimido
e rótulo ativo que expande. `MUNDO` participa da pílula, mas fica verde sempre.
**Follow-up D-191:** a barra não é cápsula central; ocupa a largura inteira do
rodapé como antes, com só os itens internos arredondados.
**Follow-up D-192:** os itens comuns usam amarelo/âmbar do Treino, não
roxo/azul; `MUNDO` continua verde. A faixa superior de domínio não pinta uma
tira própria — deixa o fundo da página aparecer.

**`components/ui/bottom-nav-bar.tsx` é exemplo shadcn, não shell do EOS
(D-190).** Ele compila e preserva o prompt original, mas suas classes Tailwind
não têm design system ativo neste repo. A navegação que o usuário vê continua
em `components/BottomNav.tsx`.

**Mapa do Mundo vence o sheet (D-193).** Interação real no mapa manda o
`DetentSheet` para `hidden`, não `peek`. O resumo volta só pela zona inferior:
hover/foco no desktop, toque no mobile. Não troque ações programáticas
("ver alerta no mapa", rota até membro) para `hidden` sem motivo: elas usam
`peek` porque precisam preservar contexto.
**Follow-up D-205:** essa zona inferior não é uma faixa invisível larga. Quando
o sheet está escondido, só uma alça central pequena pode reabri-lo; o restante
da parte baixa pertence ao pan do mapa. Faixa transparente de 148px faz o mapa
parecer "insensível" porque rouba o primeiro gesto.
**Follow-up D-196:** a coluna lateral do mapa não recolhe mais. `Você`,
`Atualizar` e `Camadas` ficam sempre visíveis; o botão `.../x` saiu.
**Follow-up D-197:** o painel de `Camadas` deve rolar dentro dele mesmo em
qualquer device; não deixe conteúdo depender do scroll da página, porque o Mapa
do Mundo é uma superfície fixa.
**Follow-up D-200:** `Surge` não pode depender só de `/api/hazards` conter texto
`storm surge`. O produto certo para o desenho operacional é o KML **Peak Storm
Surge Forecast** do NHC/CPHC (`*_PeakStormSurge_*adv.kml`), convertido no
servidor e desenhado como layer própria.
**Follow-up D-201:** não abrir popup de vento ao clicar no mapa. A régua/sliders
de vento ficam num controle colapsável perto do botão `Vento`; fechado ele é só
um toggle compacto, aberto expõe escala/timeline/sliders, e fechado ele some ao
mover/zoomar o mapa.

**Simulador D-204:** leitura numérica ajustável não pode ser só `-`/`+`.
Temperatura, vento, rajada, chuva, umidade, UV, visibilidade e AQI usam o mesmo
controle híbrido: stepper para ajuste fino e slider para varrer cenário rápido
em mouse, trackpad ou toque.

**Ordem das fases: absorções primeiro.** São elas que liberam os slots — mexer
na barra antes seria mudar o visível sem ter para onde mover o resto.

**Tela com retorno antecipado precisa da navegação nos DOIS caminhos.** Um teste
pegou: sem círculo, o Plano renderiza um ramo curto, e a faixa estava só no
principal — a pessoa sem círculo chegaria numa tela sem saída. Justamente quem
mais precisa de um caminho de volta.

**No plano, coordenada vence nome digitado (D-209).** O modal "Onde fica?"
dizia no comentário que nome não bloqueava confirmação, mas o botão ainda exigia
`name.trim()`. Resultado: ao definir Casa por GPS/mapa, a pessoa precisava
digitar um rótulo manual antes de confirmar. O nome padrão (`Casa`, `Ponto 1`,
etc.) deve entrar automaticamente; o que torna o lugar salvável é ter
coordenada.

**Picker de endereço não usa blur do Pilot (D-210).** O modal "Onde fica?"
reutilizava `.wv2-pilot-scrim`, que aplica `backdrop-filter: blur(2px)`, e
ainda entrava com `filter: blur(12px)`. Em formulário isso parece tela quebrada.
O picker deve escurecer o fundo sem embaçar e entrar nítido; o efeito do Pilot
fica no Pilot.

**Casa não passa pelo modal genérico de lugar (D-211).** O app já tem a Casa no
perfil; ao criar plano, o cartão deve oferecer dois caminhos diretos:
`Selecionar Casa` e `Selecionar ponto no mapa`. O modal "Onde fica?" continua
útil para escola/trabalho/pontos, mas para Casa ele era uma etapa redundante e,
quando falhava, bloqueava o plano inteiro.

**Executar plano virou MODO, não tela (D-212 / PLAN-EXEC-001).** A execução
deixa de morar dentro do `MemberSheet`; ele mantém só a entrada. O modo precisa
ter banner global permanente, superfície própria e saída explícita, como o Modo
Simulação. Push é reforço, não gatilho: o playbook renderiza do plano em
IndexedDB e nunca espera servidor. O protocolo passa a ser primeiro passo do
playbook, não menu antes de agir. MVP é só arquétipo `meet`; evacuar fica para
spec própria. **EXEC-T00 é bloqueante:** cache offline por `(circleId, planId)`.

**Cache offline do plano agora é por plano, não por círculo (EXEC-T00).** A lista
de planos do círculo também fica em IndexedDB, então sem rede o seletor ainda
mostra os N planos conhecidos e abre o escolhido. O cache legado
`family-plan:{circleId}` é migrado por leitura para `family-plan:{circleId}:{planId}`
e a regra D-075 continua: `GET /api/plans` é `NetworkOnly` no service worker.

**Lugares do plano pertencem ao círculo (EXEC-T01).** `circle_places` é o
catálogo compartilhado; `family_plan_waypoints.place_id` aponta para ele e mantém
`name/lat/lng/notes` só como legado/snapshot. Waypoints migrados recebem
`precision: 'unknown'` sem inferência. `unknown` continua calculando rumo e
distância, mas a UI marca como não confirmado e exige promoção explícita para
`gps/address/city`. Confirmar precisão sem mover coordenada não versiona; mover
um lugar > 50 m versiona todos os planos ativos que o usam. Apagar lugar usado
por plano ativo é recusado com motivo.

**Sessão do plano é o dia, não o documento (EXEC-T02 / D-213).** `plan_sessions`
tem no máximo uma linha `armed` por círculo. Tentar armar outra é recusado; o
sistema não substitui nem desarma a anterior em silêncio. A faixa global fica no
topo como o modo Simulação, mas em verde de execução real. Ponto do dia fica em
`plan_session_places`, pode ser salvo localmente quando sem rede e não versiona,
não envia push e não pede ack. Expiração pergunta antes de desarmar; não há
desarme silencioso.

**Disparo do plano é gesto único (EXEC-T03).** `MemberSheet` só escolhe o plano e
mostra o alvo circular de segurar por 1,5 s; protocolo e passos não ficam mais
ali. Completar o gesto chama `/api/plan-executions`, que cria
`family_plan_executions`, grava evento `started` e registra o aviso do círculo no
mesmo request; push continua best-effort. O modo global é `PlanExecutionProvider`
+ `PlanExecutionBanner`: a janela de falso alarme dura 30 s e é faixa não modal;
depois disso o banner permanece como modo ativo até uma fase de encerramento
resolver/cancelar. Migration `20260819124613_exec_t03_family_plan_executions.sql`
aplicada pelo dono em 2026-08-19 e verificada por REST.

**Playbook de execução é por papel e cache-first (EXEC-T04).** O banner global
monta o playbook a partir de `PlanDocument` cacheado por `(circleId, planId)` e
só depois tenta atualizar pela rede; sem rede, o usuário ainda vê passos, carta
offline, rumo, distância e minutos até o ponto ativo. A seleção de protocolo
fica em `family_plan_executions.protocol_index` e também atualiza localmente
quando offline. A lista numerada nunca inclui avisos do sistema nem carta do
dependente; a carta só aparece para quem tem papel com `for_member_id`
correspondente. T04 não cria editor de cartas: a tabela
`family_plan_dependent_briefs` é só contrato/renderização desta fase.
Migration `20260819131113_exec_t04_dependent_briefs.sql` aplicada pelo dono em
2026-08-19 e verificada por REST. D-214: PWA aplica legibilidade e números
maiores; brilho máximo real fica para Native futuro.

**Estado da execução continua evento-first (EXEC-T05 / D-215).** Não existe
coluna de estado por pessoa: a tela deriva de `family_plan_execution_events`.
`arrived/status` alimentam adultos com idade em minutos; dependentes aparecem
sempre como `sem aparelho`, vindos da sessão do dia quando existe ou dos
dependentes sem conta do círculo quando não existe sessão. Escalonamento é
configurado no planejamento por protocolo em
`family_plan_triggers.escalation_minutes`; nulo significa padrão explícito de 15
min, e a faixa salva é 5–120 min. `Fiz isso` e `Ainda não` só gravam eventos e
reiniciam/adiam o relógio local; nenhum botão liga, notifica terceiros ou aciona
autoridade. Encerrar como `resolved` ou `cancelled` muda
`family_plan_executions.status`; aparelhos alcançáveis limpam o modo ao buscar a
execução novamente. Migration `20260819142746_exec_t05_trigger_escalation_minutes.sql`
aplicada pelo dono em 2026-08-19 e verificada por REST.

**Encerramento oferece promover pontos do dia (EXEC-T06).** Ao tocar
`Encontrada — encerrar`, se a execução tem `session_id` e a sessão tem
`plan_session_places` ainda não promovidos, o playbook mostra cada ponto antes
de desligar o modo. Promover cria `circle_places` como `kind: 'custom'` e
`precision: 'unknown'`, marca `plan_session_places.promoted_place_id` e não mexe
em `family_plans.version`, push ou ack. Recusar promoção só encerra a execução:
o registro compartilhado continua em `family_plan_executions`.

**Basemap é preferência do perfil (EXEC-T06 / D-h).** Mundo, `MapPointPicker` e
`RouteDraw` leem a mesma preferência `profiles.map_base_mode`, com default
`satellite`; `localStorage` fica só como cache local até a rede responder. O QR
público da ficha não expõe essa preferência. Migration
`20260819144004_exec_t06_map_base_mode.sql` aplicada pelo dono em 2026-08-19 e
verificada por REST service-role; a rota ainda degrada sem quebrar a ficha em
ambientes que não tenham a coluna.

**Plano é envelope; protocolo é execução (D-207 / PLAN-T11).** O executor não
deve despejar o documento inteiro. Primeiro escolhe o plano salvo; depois escolhe
o protocolo/gatilho ativo. No MVP, cada `family_plan_triggers` salvo é uma
opção acionável. O Pilot pode sugerir protocolo, mas só vira executável depois
de aplicado ao rascunho e salvo. Sem migration nova: a execução local seleciona
um gatilho, mostra sua ação, papéis, ponto provável por heurística textual e
rotas/notas existentes.

**Protocolo não volta a ser frase (D-208 / PLAN-T12).** `condition/action` é o
legado mínimo. A forma correta tem `action_type`, `destination_kind`,
`route_label` e `notify_circle`. Texto livre é instrução curta; não é onde se
esconde destino, rota ou intenção operacional.
`20260817000000_family_plan_protocol_fields.sql` foi aplicada pelo dono em
2026-08-17; se um ambiente futuro não tiver essa migration, a API degrada para o
legado e registra a perda dos campos estruturados.

**O teste de navegador roda contra `.next`.** Editar componente e rodar o teste
sem `npm run build` testa o build anterior. Perdi uma rodada com isso.

**Preparedness State está em PAUSA CONSCIENTE, não abandonado (NAV-T00).**
`holdings`, `lib/coverage.ts` e `lib/holdings-store.ts` são corretos, testados e
sem consumidor **de propósito**: "onde está minha água de reserva?" só tem
sentido para quem tem dois lugares. Enquanto todos tiverem um, `holdings` é
redundante com os sete escalares. Não "termine" isso sem uma demanda real.

---

## Preparedness State — o que um agente futuro não pode redescobrir errado (2026-08-12)

D-155 / PREP-T03. Spec completa em `docs/37-preparedness-state.md`. Aqui só o
que não é dedutível lendo o código.

**O laço fechado não é novo.** EDU→ação, simulação→ação e Pilot→ação já rodam em
produção com confirmação obrigatória (D-119, D-092, D-093). Quem propuser
"construir o laço de preparação" está descrevendo mal o repositório: o que falta
é a quarta entrada (alerta) e o estado. Não reconstrua as três que existem.

**Alertas são gatilhos, não conteúdo.** O cron `weather-notifications` já faz a
parte difícil — filtra severidade ≥ WATCH e deduplica via `sourceKeyFor()` +
`circle_notifications.source_key`. Ele só para cedo demais, num cartão. Ao ligar
a reavaliação, **reutilize esse dedup**; não invente outro.

**Pilot contextualiza; o determinístico manda.** `lib/pilot-guard.ts` +
`lib/rules-engine.ts` estabelecem verdade de evento, autoridade, severidade e
relevância. A LLM nunca decide se existe aviso oficial nem amolece regra
crítica. Isso é código testado, não intenção.

**Fato estruturado não mora na memória do Pilot.** Se o Pilot "sabe" que a
família tem um gerador, isso tem que ser linha consultável — não frase lembrada.
`app/api/pilot/chat/route.ts` já relê a casa no servidor via `getHousehold()`
mesmo recebendo `context` do cliente; esse precedente virou regra.

**RAG diz o que é recomendado, nunca o que a família possui.** Um trecho dizendo
"1 galão por pessoa por dia" é entrada de requisito, jamais prova de que existe
água.

**Localização e Kit são dimensões independentes** — e Categoria e Procedência
também. Localização responde *onde está*; Kit responde *para qual capacidade*.
Juntar duas quaisquer reproduz o defeito de `checklists.kit_type`, que hoje
mistura propósito (`BUG_OUT`) com procedência (`PILOT_RECOMMENDATION`) **dentro
da chave única** `(profile_id, canonical_key, kit_type)` — por isso o mesmo item
vindo de duas fontes nunca funde.

**Contagem física sem almoxarifado: `CONSUMABLE` × `DURABLE`.** Consumível conta
quantidade dentro de uma localização e é consumido; durável é presença e atende
qualquer número de requisitos alcançáveis dali. Um torniquete serve Primeiros
Socorros, Bug Out e Furacão — e não serve o kit do Veículo, porque não está no
veículo. **A localização faz o trabalho que uma reserva faria.** Não construa
sistema de reserva/alocação.

**`resource_inventory` é uma linha por perfil com 7 escalares** (`UNIQUE
(profile_id)`). Não representa objeto, quantidade por objeto nem lugar. É a
origem de toda a frente de Preparedness State — e a razão pela qual "onde está
minha água de reserva?" é hoje uma pergunta sem resposta possível.

**Prontidão já é calculada de quatro formas** (`calcReadiness()` 0–100,
`/api/ai/readiness`, `autonomyDays()`, `restingVerdict()`). **Uma quinta é
defeito, não feature.** E `unknown` nunca sobe para `covered`: dado faltando não
pode virar tranquilização.

**Localizações e kits são dados do usuário, nunca navegação global.** "Fazenda"
e "Pesca" são linhas; podem virar filtros e visões; não viram abas. Isso também
corrige `docs/36`, que colocava `Em casa` (localização) e `Mochilas` (kits) como
irmãos no mesmo eixo — o eixo correto é `o que eu tenho` × `o que falta`.

**A evolução é aditiva.** `resource_inventory` e `checklists` continuam
funcionando por adaptadores. Nenhum passo irreversível antes de um cutover
explícito. Quem propuser reescrever inventário, plano, Pilot, EDU e simulação
antes de mexer na UI está indo contra D-155.

**"Não sabemos" e "você não tem nada" são afirmações OPOSTAS (D-174).** O Pilot
disse que a autonomia estava em zero enquanto o painel mostrava 2,7 dias, porque
o prompt recebia `Autonomia 0.0 dias` do CLIENTE quando os fatos ainda não
tinham carregado. Zero não é ausência de informação — é um fato, e o pior
possível. `householdDays()` devolve `null` para desconhecido, e o prompt tem
regra explícita proibindo expressar dado faltante como número.

**Estado estruturado se lê NO SERVIDOR** (`docs/37` §7). O cliente enriquece;
não É o fato. Foi o que matou a corrida entre o orbe abrindo e a pessoa
digitando.

**Cálculo puro não mora ao lado de acesso a banco.** `lib/household.ts` importa
`createAdminClient` e `error-log` (→ `node:crypto`); quando um componente
CLIENTE importou de lá, o build quebrou. Cálculo compartilhado entre servidor e
cliente vai para módulo puro — foi assim que nasceu `lib/household-days.ts`.

**CUTOVER FEITO (D-176): `requirements` é a verdade; `checklists` está
CONGELADA.** Não é mais escrita. As telas legadas que ainda a leem estão lendo
um retrato do momento do cutover. Estágio 6 (remover `acquired`, aposentar a
tabela) **não** foi feito — só depois do cutover provar-se em uso.

**O cutover CONGELOU `checklists`; não a manteve em sincronia (D-173/D-176).** O
espelho invertido é impossível por construção: `kit_type` guarda UMA dimensão, e
um requisito com kit E procedência não cabe nele — é exatamente o defeito que
D-161 desfez. Hoje há 0 casos, mas isso é sorte do dado atual: **o primeiro item
da Bug Out sugerido pelo Pilot torna a volta lossy para sempre.** Portanto o
cutover move os 18 leitores de uma vez, e `checklists` vira retrato para
rollback. `npm run test:cutover-gate` é o portão e mede as duas coisas.

**`catch` mudo esconde problema por dias — três vezes hoje.** No helper de
limpeza (escondeu 9 perfis órfãos por seis dias), no meu `dual-write-test`
(sujou produção) e no `usePilotFacts` (fatos vazios virando zero). Falha de
limpeza e falha de leitura precisam RECLAMAR.

**(resolvido em D-175) `profiles` NÃO tinha FK para `auth.users`.** `profiles.id` é
`uuid PRIMARY KEY DEFAULT auth.uid()`, sem referência. Apagar a conta deixa o
perfil e TUDO pendurado nele. Em 2026-08-13 havia 19 perfis para 9 contas.
Qualquer script de teste que crie usuário precisa apagar o PERFIL, não só a
conta — e não pode engolir a falha da limpeza, que foi como um perfil de teste
meu chegou à produção e só apareceu na conferência do backfill.

**Backfill roda a seco por padrão.** Modo perigoso como padrão é acidente
esperando o dedo errado, e este roda contra produção com Stripe ao vivo.

**Escrita nova nunca derruba escrita real (D-172).** Enquanto o legado for a
verdade, o espelho falha em silêncio e vira linha no `error_log`. O contrário
transformaria uma tabela que ninguém ainda lê num ponto único de falha para uma
de que o app inteiro depende.

**`on_conflict` do PostgREST não alcança índice de EXPRESSÃO.** A chave natural
de `requirements` usa `COALESCE(kit_id, sentinela)`, então a conciliação é
ler-então-escrever, com o índice único como rede e releitura na corrida. Não é
preguiça: é a única forma que funciona com a chave que precisamos.

**Teste unitário prova tradução; só o banco prova escrita.**
`npm run test:dual-write` roda contra o Supabase real com perfil temporário e
limpeza. Foi ele que provou o kit não duplicando, `NULL` tratado como valor na
chave natural, e a procedência ATUALIZANDO em vez de duplicar.

**Tabela sem consumidor não se cria (D-170).** `ReadinessAssessment` está
prevista em `docs/37` §13 e **não** foi criada: hoje nada a leria. A spec
continua certa sobre o destino; errado seria chegar lá antes de haver motivo.
Ela entra junto do orçamento de interrupção por push, que é quem vai consultá-la.

**"Já vi este aviso" ≠ "não me avise mais" (D-170).** A dispensa vale por
GATILHO: outro evento, outra severidade ou outra validade têm chave diferente e
o aviso volta. Silenciar para sempre transformaria preferência de exibição em
risco de segurança. E dispensa mora no aparelho — o "não me mostre" de uma
pessoa não pode calar o aviso para a família inteira.

**Estado de "já fiz" nunca mora só no componente.** O `✓ na lista` vivia em
`useState` e sumia ao recarregar, reoferecendo o que o banco já tinha. Agora é
derivado do checklist real, comparado por `canonical_key` — a MESMA chave que o
servidor grava. Comparar texto exibido erra em acento e maiúscula, e erra para
mais.

**Alerta reordena; não cria (D-168).** Um aviso de furacão não inventa que
falta água — torna urgente a que já faltava. A reavaliação lê os MESMOS itens de
`lib/attention` que a Visão mostra em repouso, para não existir uma segunda
verdade sobre a casa. E alerta relevante **sem lacuna correspondente não
interrompe**: dizer "atenção" quando a casa está pronta gasta a atenção que o
próximo evento vai precisar.

**Nenhuma chamada de modelo no cron.** A reavaliação roda quando o usuário
chega, onde ele pode confirmar. No cron seria proposta gerada para milhares de
casas que talvez nunca abram o app — custo, ruído, e escrita preparada sem
ninguém para consentir.

**Fronteira de palavra em padrão de alerta é obrigatória.** Sem `\b`, `neve`
casa dentro de **nevoeiro** e um aviso de neblina passa a pressionar comida e
água. Alarme por coincidência de letras é pior que alarme nenhum: parece
fundamentado.

**A tarefa sobrevive ao briefing (D-167).** O cartão some; a linha fica no
checklist e será lida semanas depois, sozinha. Item que depende do contexto que
já não está na tela é pior que nenhum — ocupa espaço prometendo memória que não
tem. Por isso `next_steps` precisa citar O QUÊ, QUANTO e PARA QUEM, e o prompt
diz isso ao modelo explicitamente.

**A lista de verbos de ação precisa aceitar INFINITIVO.** Ela nasceu só com
imperativos ("compre", "revise") e o modelo escreve "Garantir", "Comprar",
"Separar" — forma dominante em lista de tarefa em pt-BR. O efeito era silencioso
e perverso: `looksActionable` devolvia `false` para TODA prioridade real,
descartando as específicas e deixando passar as genéricas. Vale para EDU e
briefing, que compartilham a lista.

**Diagnóstico não é ação (D-166).** "Água abaixo do mínimo" descreve estado;
não há o que executar nem o que marcar como feito. Ao transformar saída de IA
em tarefa, só entra o que começa com verbo de ação (`looksActionable`, exportado
do EDU e não copiado). Uma lista cheia de diagnósticos disfarçados de tarefa
ensina o usuário a ignorar a lista.

**Nada é gravado por ter sido gerado.** Toda proposta de IA — Pilot, EDU,
simulação, briefing — precisa de confirmação item a item. Vale igual quando o
modelo acerta: a regra é sobre quem decide, não sobre qualidade da sugestão.

**Desconhecido não pode virar conta silenciosa (D-165).** O app usa
`max(size, 1)` para não dividir por zero ao calcular por pessoa. Isso é defesa
correta e resposta errada: uma casa de quatro avaliada como se fosse uma parece
quatro vezes mais preparada. `lib/attention.ts` transforma tamanho desconhecido
num item próprio e rebaixa a severidade dos dependentes para `unknown`. Mesma
família de regra do `unknown ≠ covered`.

**Nada pendente se diz com palavras, não sumindo.** Uma seção vazia que
desaparece é indistinguível de uma que falhou ao carregar — num app de
emergência isso é a diferença entre "está tudo certo" e "não sei".

**Extrair tela pode remover feature em silêncio — quase aconteceu (D-164).**
Ao tirar o checklist da Visão, os diálogos de **editar item** e de
**confirmação antes de excluir** (ambos de D-121) teriam ficado para trás sem
que nada quebrasse: nenhum teste falharia, o build passaria, e duas
funcionalidades entregues sumiriam. Ao mover um bloco, mover também o que ele
abre. `components/world-v2/ChecklistDialogs.tsx` existe por isso.

**A navegação local da Preparação usa `<nav>` + `aria-current`, não
`role="tab"`.** Cada subtópico é rota real; sem painéis em memória, um
`tablist` anunciaria ao leitor de tela uma troca de aba que é navegação.
`npm run test:prep-nav` prova isso e — mais importante — prova que a BottomNav
não se mexe em sub-rota: 7 destinos, PREPARAÇÃO acesa. Sub-rota de domínio não
pode custar nada à navegação global.

**`unknown` NUNCA sobe para `covered`, e conjunto vazio é `unknown` (D-162).**
Um kit sem requisitos não está pronto — ninguém disse o que ele precisa. "Nada
foi olhado" e "nada falta" não podem ter a mesma cor, e esse é o jeito mais
fácil de quebrar a regra de segurança sem perceber (por isso tem teste próprio
em `lib/__tests__/coverage.test.ts`). Unidade não conversível também vira
`unknown`, nunca zero: tratar o desconhecido como ausente inventa uma falta,
tratá-lo como presente inventa água.

**Ordem do pior-vence: `missing > partial > unknown > covered`.** `partial`
acima de `unknown` porque falta MEDIDA é acionável; `unknown` acima de
`covered` porque é o que garante a regra acima.

**Assimetria conhecida:** `CONSUMABLE`/`DURABLE` é propriedade do RECURSO, mas
mora no `Holding`. `resourceIsConsumable()` infere — do holding quando existe,
da unidade quando não. Está isolado numa função só, com teste, para ter um
lugar único quando virar coluna ou tabela de recursos.

**A nota 0–100 mede CINCO recursos da casa** e não mede plano, kits nem treino.
Foi rebaixada no rótulo (D-162), não removida: "Linha de base da casa". Não a
promova de volta a "prontidão" — ela não sabe o que isso significa.

**`GERAL` não é kit — é a linha de base da casa (D-161).** `lib/checklist.ts`
sempre o descreveu como "estoque e suprimentos para emergências em casa": isso
não é uma mochila que se pega. No modelo novo vira requisito **sem `kit_id`**.
Descoberto escrevendo o adaptador, e não é detalhe: com `GERAL` mapeado para um
kit, um item vindo do Pilot (sem kit) e o mesmo item em `GERAL` teriam chaves
naturais diferentes, e **a deduplicação prometida nunca dispararia sobre o dado
real mais comum**. Kits de verdade são quatro: Bug Out, Acampamento, Pesca, Caça.

**Procedência fica FORA da chave natural do requisito (D-155 §26.2 / D-161).**
Chave = `(profile_id, resource_key, kit_id, scenario_id)`. Duas fontes achando
a mesma lacuna **atualizam** a procedência; não criam segunda linha. Colocar
procedência na chave recriaria, numa tabela nova, exatamente a duplicação de
`checklists.kit_type`. E `NULL` na chave precisa de `COALESCE` com sentinela —
no Postgres, `NULL` é distinto de `NULL` num índice único, e sem isso dois
requisitos de linha de base do mesmo recurso passariam como linhas diferentes.

**Holdings e Locations existem no código antes de existirem no banco
(D-160, PREP-T04).** A migração
`20260813000000_preparedness_holdings_locations.sql` está escrita e **o dono a
aplica no SQL Editor** — o agente não tem credencial de banco (padrão D-038).
Enquanto isso, `lib/holdings-store.ts` projeta o legado e nada muda na tela.
**Só `42P01` degrada**; qualquer outro erro estoura. Mascarar falha de leitura
aqui é o equivalente a dizer "pode ir" sem saber — e este projeto já acendeu um
banner "migration pendente" falso por tratar erro de coluna como tabela ausente.

**Item de checklist NÃO vira Holding.** Foi tentador e está errado: item marcado
carrega quantidade **planejada** (não medida) e `kit_type` (não lugar). Ele é
`Requirement` com estado `met`, e isso é PREP-T05. Projetá-lo como Holding
reintroduziria, numa camada mais funda, o defeito que PREP-T11 removeu. *Este
ponto corrigiu um critério de aceitação escrito no próprio roadmap antes de
codificar — critério não é imune a revisão.*

**A autonomia do modelo novo tem que dar EXATAMENTE a do antigo**, e há teste
sobre seis cenários provando. Enquanto os dois modelos coexistirem, divergência
não é evolução: é a quinta conta de prontidão, que `docs/37` §24.2 proíbe.

**Todo kit é Preparação (D-157, decisão do dono).** Pesca, Caça, Acampamento,
Bug Out, Geral e qualquer kit criado pelo usuário. `Kit` **não tem**
discriminador de propósito — nada de `is_preparedness`, nada de separar kit
"sério" de kit "de lazer". O equipamento que sustenta um fim de semana de pesca
é o mesmo que sustenta três dias sem energia; separá-los criaria duas prontidões
para o mesmo cobertor.

**Água é exibida em GALÃO (D-158, decisão do dono).** As fontes do EOS são todas
americanas e a FEMA publica 1 galão/pessoa/dia. Duas regras que vêm junto:
**nenhum número é gravado em campo cujo nome contradiga a unidade** — por isso
`resource_inventory.water_liters` continua em litros até a migração do PREP-T04
renomeá-lo, e PREP-T11 muda só a exibição; e **no modelo novo unidade é dado**
(`Holding.quantity` + `unit`), com a conversão para unidade-base acontecendo uma
vez só, na matemática de cobertura.

**A régua da água é a da FEMA, nos DOIS eixos: 1 galão por pessoa por dia
(D-159) e mínimo de 3 dias (D-163).** Adequado = 3 dias/pessoa; crítico = menos
de 1 dia; baixo entre os dois. Os limiares moram em `lib/units.ts`, derivados da
régua — nenhum literal solto. **Racionamento é outro número:** "máximo 2 L por
pessoa por dia" é piso de sobrevivência em emergência, não meta de estoque, e
igualar os dois transformaria um mínimo de guerra em recomendação de despensa.

**Literal em teste vira âncora do número errado — aconteceu DUAS vezes nesta
frente.** Primeiro com `toBe(3)` na constante (D-159), depois com `6 L`/`20 L`
nos casos do rules-engine (D-163). Pior: o fixture padrão do rules-engine tinha
água abaixo do mínimo novo, e `WATER_LOW` passou a disparar em *todo* teste que
usava o padrão, inclusive os que não eram sobre água — ruído silencioso capaz de
mascarar regressão. **Teste sobre régua deriva da constante; fixture padrão fica
confortavelmente acima do limiar.**

**(histórico) A régua da água é a da FEMA: 1 galão americano (3,785 L) por
pessoa por dia (D-159).** Implementado em PREP-T11. A constante mora em **`lib/units.ts`** e em
lugar nenhum mais. Eram **cinco** cópias, não três: `lib/household.ts`,
`lib/simulation-debrief.ts`, `components/world-v2/useWorldData.ts`,
`components/world-v2/usePilotFacts.ts` e duas multiplicações inline `3 * people`
nas telas legacy. Quem for procurar, procure por todas.

**Litro é armazenamento; galão é exibição.** `resource_inventory.water_liters`
guarda litros e continua guardando — a conversão acontece só na borda
(`litersToGallons`/`gallonsToLiters`). O campo só é renomeado quando PREP-T04
trouxer `Holding.quantity` + `unit`. **Combustível continua em litros**; só a
água virou galão.

**Três testes fixavam o número antigo e quebraram na troca da régua.** Foram
reescritos para derivar de `WATER_LITERS_PER_PERSON_DAY` em vez de repetir o
literal. Regra que vale para o resto: teste sobre régua deriva da constante;
teste que repete o número vira âncora do erro.

**A autonomia exibida cai ~21% e isso NÃO pode ser silencioso.** Ninguém ficou
menos preparado — a régua é que estava curta. Mas num app de emergência um
número de segurança que piora sozinho, sem explicação, é lido como perda de
estoque ou como defeito, e o usuário conclui a coisa errada justamente sobre o
número que mais precisa ser confiável. PREP-T11 mostra uma nota única
explicando. **Lição geral: mudança de régua exige aviso; mudança de dado não.**

**Um teste que trava um número errado é parte do erro.**
`household.test.ts:73` afirmava `toBe(3)` e foi corrigido no mesmo commit que a
constante — não em seguida.

**Marcar item de checklist NÃO escreve no estoque (D-156, PREP-T11).** A regra e
o porquê estão em `lib/checklist-inventory.ts`, com teste. **Cuidado com a
história errada:** por um tempo isto foi descrito como "perda de dado — 20 L
viram 4". **Não era.** Havia `Math.max` desde `f75a7c4` e o estoque nunca
encolhia. Os defeitos reais eram outros dois: quantidade **planejada** virando
quantidade **medida** (item de 20 gal marcado definia o estoque em 20), e água
de **mochila** virando água de **casa** (a regra ignorava `kit_type`). Se
alguém propuser "restaurar a sincronização com um Math.max seguro", é
exatamente isso que foi removido — e o teste quebra.

**Armadilha ainda aberta (PREP-T13):** os limiares da nota
(`PreparednessPage.tsx:751`) são **absolutos por pessoa, não por dia** — 4 L
equivale a ~1 dia de água, enquanto o mínimo FEMA é 3 dias. "Adequado" no EOS
hoje significa um dia. Não corrija de passagem junto com a régua: são duas
mudanças de severidade e elas não podem viajar na mesma entrega.

**A autonomia da casa lê o que está EM CASA (D-156, decisão do dono).**
Consumíveis cuja localização está sob CASA. Um item de checklist **nunca**
sobrescreve o estoque — marcar registra aquisição; onde a coisa passa a existir
é questão de localização. Água na mochila guardada em casa **conta** (está lá, e
seria bebida numa emergência), contada **uma vez só**, com o conflito visível ao
abrir o kit. Mochila movida para o carro sai da conta sozinha. **A localização é
o discriminador — não existe marcação manual de "reservado".** Isso responde a
pergunta que D-155 deixou aberta: os sete escalares e os itens de checklist não
são o mesmo objeto, são a mesma realidade em duas granularidades.

---

## Camada de vento animado mora no WorldMap existente (2026-08-09)

D-141 decidiu que vento animado não vira outro mapa. A camada `wind` da World v2
é a superfície canônica: MapLibre continua sendo o mapa, e um canvas overlay
imperativo desenha partículas quando, e somente quando, a camada premium está
ativa.

Regra de continuidade: usuário free não pode iniciar requisição/renderer pesado
ao tocar em `Vento`; deve ver `PREMIUM` e ir para upgrade. A fonte v1 pode ser a
grade pública Open-Meteo já existente, desde que o contrato interno seja vetor
U/V. HRRR/NOAA e GFS entram depois como providers do mesmo contrato, não como
novo produto.

D-142 corrige a forma de implementar: vento animado deve viver num módulo
imperativo `WindParticleLayer`, com `enable/disable/updateViewport`, pool próprio
de partículas e interpolação bilinear quando a grade permite. React só liga e
desliga a camada; não participa do frame loop. A camada não deve usar wash
colorido em blocos se isso voltar a piscar.

D-143 amplia a regra: `wind` premium não é raster tile layer. A leitura ampla do
WorldMap deve vir de um canvas escalar gerado no cliente a partir de dados
numéricos de grade, com interpolação bilinear por pixel e LUT/colormap própria.
Esse canvas é independente do canvas de partículas: o campo escalar só redesenha
quando dados ou viewport mudam; partículas continuam no `requestAnimationFrame`.
Usuário sem Premium não deve iniciar fetch amplo, canvas ou loop.

Follow-up de D-143: zoom <= 4.5 deve forçar modo global (`latSpan=170`,
`lngSpan=360`, `grid=17`) e o renderer precisa normalizar longitudes quando o
MapLibre mostra cópias do mundo. Campo escalar muito sutil não serve: usar blend
normal/opacidade legível para que o mapa realmente mude quando `Vento` liga.

D-144 substitui a UX: `Vento` não deve ser chip de camada sobreposto a
`Escuro/Satélite`; ele é modo premium de mapa. O painel de base deve mostrar
`Escuro`, `Satélite` e `Vento`. Clicar em `Vento` fecha o painel, remonta o mapa
em câmera mundial plana e liga o renderer com grid global mais denso (`25x25`).
Ao sair para `Escuro`/`Satélite`, o modo vento desliga. Durante troca de base,
destruir o `WindParticleLayer` antigo; ele não pode ficar preso a um MapLibre
removido. Campo escalar não redesenha durante `move/zoom` contínuo.

D-145 sincroniza vento premium com Hurricane Tracker sem provider pago. A rota
`/api/world/wind` agora pode entregar frames horários cacheados do Open-Meteo com
`models=best_match`; o slider de tempo do modo Vento escolhe o frame, sem refetch
por frame. O mesmo tempo interpola o alvo visual do ciclone entre pontos de
previsão do NHC quando eles existirem. Perto do centro, o campo de fundo é
misturado com um perfil paramétrico local baseado em posição, vento máximo
sustentado, rumo e velocidade do tracker. Isto é coerência visual operacional,
não previsão proprietária: cone/trilha oficiais continuam sendo os produtos do
NHC e providers pagos seguem fora de escopo.

D-146 corrige a legibilidade: se a API informa vento, o usuário precisa ver
rastros circulando mesmo em vento fraco. O `WindParticleLayer` usa linha mínima
em tela, paleta de maior contraste e partículas com opacidade total sobre o
campo escalar. Não reduzir isso sem substituir por outra verificação visual,
senão o modo Vento volta a parecer um mapa colorido estático.

D-147 ajusta a semântica visual do rastro: não desenhar segmentos artificiais
maiores que o deslocamento real da partícula. Isso cria ticks piscando. O passo
mínimo deve avançar a posição da própria partícula, e o canvas deve reter frames
anteriores com `fadeAlpha` alto para formar cauda contínua. Partículas também
devem viver mais tempo antes de respawn.

D-148 remove linhas retas artificiais: quando o mapa global repete o mundo, a
partícula deve desenhar para a cópia horizontal mais próxima do ponto anterior.
Se o segmento projetado ainda ultrapassar o limite visual (`maxSegmentPx`), o
renderer descarta o desenho e respawna a partícula. Essas linhas são artefato de
projeção/respawn, não vento.

D-149 mantém densidade no zoom: partículas devem nascer prioritariamente dentro
da viewport visível e partículas fora da tela devem ser recicladas para a área
visível. Não voltar a distribuir o pool inteiro pela grade global, senão o zoom
local fica com 1 ou 0 segmentos. O movimento visual também precisa ser
proporcional à velocidade: o piso de passo é dependente de `speedMph`, não igual
para vento fraco e forte.

D-150 torna a poluição visual configurável pelo usuário. O padrão do vento deve
ser mais limpo que WV2-T21 (`mobileParticleCount=520`, `globalParticleMultiplier=1.9`),
e os sliders `Fluxo` e `Rastro` ajustam apenas o `WindParticleLayer` imperativo.
Essas preferências ficam em `localStorage` (`eos-wind-renderer`) e não podem
disparar novo fetch de vento nem remontar o mapa.

D-151 corrige a ergonomia mobile: os sliders do vento não podem ficar presos
atrás do bottom nav nem competir com a coluna de controles do mapa. No celular,
o painel fica lateral/direito e colapsado por padrão em um botão `Vento`; ao
abrir, mostra timeline, `Fluxo` e `Rastro`. No desktop, permanece aberto.

D-152 muda o painel para flutuante/colapsável em todas as viewports. O botão
`Vento` abre/fecha, e pointerdown fora do painel recolhe. No desktop, posicionar
à esquerda e mais ao centro, deslocado do painel principal. O slider `Mapa`
controla transparência do campo escalar e partículas via CSS vars +
`WindParticleLayer.updateConfig`, sem novo fetch.

D-153 separa as setas fallback (`eos-wind` e `eos-wind-label`) das partículas.
O slider `Setas` controla apenas `icon-opacity` e `text-opacity`: 0 esconde
totalmente as setas/números azuis, 1 restaura a tint/label. Não remover a camada,
porque ela ainda é fallback/debug e continua útil quando partículas/canvas
falham.

---

## EOS Platform: quatro camadas, não quatro produtos (2026-08-03)

D-084 resolveu a pergunta de plataforma: levar EOS para Web, App Store, Google
Play, CarPlay/Android Auto e Mesh não significa abrir produtos paralelos.
Significa manter um **core operacional único** e adaptar somente as bordas.

As quatro camadas são:

1. Product Core — Pilot, Risk Engine, Family, Plans, Weather, Shelters, Routes,
   Simulation, Preparedness, EDU e Comms.
2. Domain Core — regras, decisão, risco, consentimento, offline, autoridade da
   fonte, freshness e ordem de execução.
3. Shared UI — design system, HUD, sheets, mapa, status, família, plano e
   preparação.
4. Platform Adapters — push nativo, background location, secure storage, loja,
   widgets, Automotive, BLE e LoRa.

Regra: **não abrir quatro produtos; estruturar quatro camadas**. Web/PWA continua
sendo a superfície primária de validação. iOS/Android só começam depois de G-03.
CarPlay/Android Auto só depois de G-06 e como companion mode restrito. Mesh/LoRa
continua bloqueado por G-05.

`/mobile/` contém template/código conceitual e experimentos LoRa/BLE. Não existe
app React Native inicializado, nem Expo, nem Capacitor, nem pipeline de App
Store/Google Play.

Preparedness, EDU, Comms e onboarding por simulação pertencem primeiro ao Web/PWA
core; não são justificativa para iniciar mobile.

---

## Preparedness Engine: conhecimento precisa virar ação confirmada (2026-08-03)

D-085 define o próximo eixo do produto: EOS não é só monitoramento de hazard e
weather. O core precisa ajudar a família a se preparar antes da crise.

Regra: **conteúdo educativo, Pilot e simulação só entram no Preparedness Engine
quando podem virar ação concreta** — tarefa, material, aquisição, papel, revisão
de plano, treino ou melhoria de comunicação.

Checklist e Recursos deixam de ser tratados como abas separadas no produto
futuro; viram uma superfície de **Preparação**. Comms nasce como app-level core:
chat do círculo, guia de rádio, frequências e referência rápida. Isso não libera
Mesh/LoRa hardware; G-05 continua bloqueando BLE/LoRa.

YouTube do dono pode alimentar EDU/RAG, mas não como busca genérica. O fluxo
precisa capturar transcript, classificar por cenário, aprovar/versionar e manter
fonte visível. Pilot/EDU/Simulação podem propor tarefas e recursos, mas escrita
persistente exige confirmação explícita.

Spec canônica: `docs/20-preparedness-engine.md`.

---

## Preparação substitui Recursos + Checklist na navegação (2026-08-03)

D-086 fez a unificação prática do PREP-T01: `/preparedness` é a superfície única
para prontidão, recursos reais, gaps, briefing OpenAI e checklist/tarefas.
`/inventory` e `/checklist` redirecionam para ela.

Regra de continuidade: não recriar duas abas. Se uma tela precisa mandar o
usuário ajustar estoque, tarefa, checklist ou aquisição, o destino é
`/preparedness`.

A aba Comms existe na navegação e abre `/comms`.

---

## Comms v1 é chat do círculo, não canal de emergência garantido (2026-08-03)

D-087 / COMMS-T01 cria Comms como uma superfície app-level do Web/PWA: chat do
círculo, guia rápido de rádio e status de Mesh como referência. O contrato de
dados é `circle_messages`, acessado só por `/api/comms/messages` depois de
checar membership em `circle_members`.

Regra: mensagem de Comms **não é alerta**, **não é SMS**, **não é dispatch** e
**não é transmissão por rádio**. Alertas familiares, push e execução de plano
continuam fluxos separados. Se no futuro o chat gerar push, isso precisa virar
decisão e política própria, porque push de toda mensagem muda ruído, privacidade
e expectativa de entrega.

Mesh/LoRa continua bloqueado por G-05. A UI pode explicar como operar canais
combinados no plano, mas não pode prometer rede mesh/off-grid enquanto não houver
hardware, adapter e gate de prioridade aprovados.

Migration `20260803000000_circle_messages.sql` aplicada pelo dono em 2026-08-03
e verificada via service-role. A tela ainda deve degradar com estado
indisponível se o endpoint falhar, porque Comms não pode fingir entrega.

D-088 adicionou na própria `/comms` a referência familiar owner-provided de
rádio: canais VHF/UHF 1-6, NOAA, chamadas nacionais, marítima, serviços para
escuta, MURS/GMRS/FRS e guia rápido de Baofeng UV-5R. Isto é conteúdo
operacional estático, não editor de frequências e não fonte legal definitiva.

D-089 criou `circle_radio_profiles`: frequências configuráveis por círculo,
editáveis por Admin/Editor e lidas por todos os membros. Não enfiar isso em
`circle_messages`. A próxima evolução, se priorizada, é histórico/versionamento
e perfis por cenário.

Migration `20260803001000_circle_radio_profiles.sql` aplicada pelo dono em
2026-08-03 e verificada via service-role. A edição de rádio agora tem tabela
persistente em produção.

D-109 / COMMS-T04 adiciona uma camada social persistente ao Comms:
`circle_notifications`. O badge vermelho do ícone Comms vem da contagem não lida
dessa tabela, e `/comms?view=notifications` abre a timeline das interações. Os
eventos iniciais são mensagem de círculo, pedido de entrada aceito, novo membro
no círculo, convite de Família íntima, e aceite/recusa de Família íntima. Isso
continua sendo app-level timeline; não é push garantido, SMS, dispatch, nem
alerta de emergência. Migration `20260804012000_circle_notifications.sql`
precisa estar aplicada para persistir badge/timeline.

D-110 / COMMS-T05 corrige a percepção de atraso: Comms deve ser realtime-first
no Web/PWA. O polling existe apenas como fallback. Para isso, `circle_messages`
e `circle_notifications` precisam estar na publicação realtime com RLS de SELECT
controlada: membro autenticado recebe mensagens do próprio círculo; usuário
autenticado recebe apenas notificações destinadas a ele. Escrita continua pelas
APIs, não pelo cliente direto. Migration necessária:
`20260804013000_comms_realtime.sql`.

D-111 / COMMS-T06 muda o significado de Comms na navegação: quando houver badge,
o clique abre o **Inbox EOS** global em janela expandida, não a página Comms.
`circle_notifications` permanece o storage por compatibilidade, mas agora aceita
`scope` (`circle`, `weather`, `edu`, `simulation`, `system`), `severity`,
`source_key` e `circle_id=null`. EDU aprovado, convite de simulação, chat e
weather WATCH+ entram no mesmo feed. Abrir o Inbox não marca como lido; clicar
em item marca só aquele item e navega pelo `href`. Weather é cron servidor a
cada 15 minutos, protegido por `CRON_SECRET`; não é SMS/push garantido/dispatch.

D-112 / COMMS-T07 é polimento guiado por teste real: chat do círculo deve
auto-enquadrar a última mensagem; timeline do Comms mostra 4 itens e expande
histórico sob demanda; EDU mostra título/vídeo por padrão, detalhes só em
"Mais"; o destaque do EDU usa `edu_content.view_count`; e EDU aprovado deve
notificar também o admin publicador para validar o fluxo na própria conta.

D-113 / COMMS-T08 esclarece o padrão do ícone Comms: com badge, ele abre Inbox
EOS global estilo rede social, com seções Today / Last 7 days / Earlier. Não
deve navegar direto para a timeline interna. O feed mostra notificações recentes
lidas e não lidas; o badge conta só não lidas. Chat deve rolar o próprio
container (`scrollTop = scrollHeight`), não depender só de `scrollIntoView`.

D-114 / COMMS-T09 corrige a navegação real do Inbox: clicar no resumo deve
transportar imediatamente para o `href` antes de esperar `mark_read`. `/comms`
precisa reagir a mudanças de `view`, `circleId` e `messageId` via query, porque
o usuário pode já estar dentro do App Router quando abre o Inbox. Mensagem focada
usa scroll do container e o destaque expira, para novas mensagens voltarem ao
auto-enquadramento no final do chat.

D-115 / COMMS-T10 fecha a regressão observada em teste real: se a notificação de
mensagem chega mas o realtime direto de `circle_messages` não acorda o chat, a
própria notificação `kind='message'` força `/comms` a recarregar as mensagens do
círculo aberto. O Inbox também voltou a usar navegação hard para o `href` depois
de disparar `mark_read` com `keepalive`, reduzindo dependência do estado interno
do App Router/PWA.

D-116 / NAV-T01 fixa a ordem operacional do BottomNav: Clima é o primeiro ícone
da esquerda para a direita; Cenário é o último. World continua central.

D-117 / NOTIF-T01 separa badges por surface do app. A tabela continua única, mas
`notificationSurface()` deriva `weather`, `family`, `comms`, `preparedness`,
`scenario` ou `system` a partir de `metadata.surface`, `scope` e `kind`.
`/api/comms/notifications` retorna `unread_by_surface`; BottomNav mostra badge
por ícone.

D-138 / NAV-T02 corrige a regressão gerada por D-117: ícone da BottomNav nunca
deve ter navegação sequestrada por notificação. O clique principal navega para a
tela; tocar especificamente no badge vermelho abre a Inbox filtrada pela surface.
Abrir a Inbox não marca nada como lido.

D-139 / NAV-T03 corrige a causa real do "cliquei e nada respondeu" no dashboard:
`WorldV2` entrava em loop com o `PilotProvider` ao registrar o contexto do Pilot
unificado. Registro de contexto de tela agora é imperativo via `ref`; registrar
fatos do dashboard não pode redesenhar a app shell. `npm run test:nav` cria uma
conta temporária, abre `/dashboard` e exige que Clima, Família, Preparação,
Comms, Círculos e Cenário mudem a URL.

D-140 / PILOT-T11 define o Pilot como superfície modal dismissible: o X continua,
mas tocar fora da janela também fecha. O scrim precisa ser `fixed` e acima do
app shell; a folha do Pilot fica acima do scrim. `node scripts/pilot-orb-test.mjs`
prova o comportamento junto com a consistência/arraste do orbe.

D-118 / LA-T04 fecha o draft antigo de rate-limit sem depender de Upstash:
Supabase/Postgres é o guardrail distribuído v1 via `consume_rate_limit`; memória
fica só como fallback de degradação. Rotas OpenAI caras (`/api/pilot/chat` e
`/api/weather-intelligence/custom-activity`) têm orçamento por minuto e por dia.
`custom-activity` exige login. Enquanto Sentry não tiver DSN, `error_log` guarda
erro sanitizado; `/api/health` mostra rate limit, error log, Sentry, OpenAI,
push e cron. Migration: `20260804180000_rate_limit_and_error_log.sql`.
O dono aplicou a migration em 2026-08-04; `node scripts/guardrails-test.mjs`
passou 5/5. O teste de rajada usa chamadas paralelas com JSON inválido de
propósito para provar o rate limit antes do parse e antes de gastar OpenAI.

`20260804015000_edu_view_count.sql` também está aplicado em produção: em
2026-08-04, `edu_content?select=id,view_count` respondeu 200 via service-role.
Isso libera o destaque v1 do vídeo EDU mais clicado.

D-119 / EDU-T05 fecha o primeiro loop EDU → Preparação: `/edu` extrai propostas
determinísticas de `summary + transcript`, mostra as ações ao usuário e só salva
após clique. Persistência v1: `checklists.kit_type='EDU_CONTENT'`. Não há nova
migration nem escrita automática; conteúdo link-only não gera ação.

D-120 / EDU-T06 corrige a qualidade dessas ações: antes de mostrar/salvar,
`/api/edu/actions` usa OpenAI para remover markdown, aspas decorativas,
minutagem de vídeo e descrições longas, além de traduzir para o idioma da UI
(`pt`/`en`). Se a IA falhar ou bater rate limit, o fallback local ainda limpa
asteriscos/timestamps e devolve ações curtas o bastante para checklist.

D-121 / PREP-T02 torna o checklist de `/preparedness` editável/removível. Regra:
excluir usa `checklists.id` e remove só aquela linha; não usa `canonical_key`,
porque o mesmo item pode existir em outra origem/kit. Editar nome recalcula
`canonical_key` no servidor para manter dedupe e toggle coerentes. Correção UX:
os controles precisam ser textuais e visíveis por linha (`Editar` / `Excluir`),
não apenas ícones discretos na extrema direita.

D-122 / EDU-T07 separa dois eventos de EDU no Inbox: `edu_content_saved` é
feedback administrativo para quem salvou qualquer rascunho/versão; destino
`/admin/edu?contentId=<id>`. `edu_content_approved` continua sendo a notificação
de conteúdo aprovado para usuários elegíveis; destino `/edu?contentId=<id>`.
Ambos caem na surface `preparedness`.

---

## EDU é catálogo aprovado antes de virar RAG (2026-08-03)

D-090 / EDU-T01 criou o caminho correto para conteúdo educativo do dono: primeiro
entra em `edu_content`, com fonte, URL, tags de cenário, resumo, transcript/notas,
status, versão e `rag_enabled`. Usuários veem conteúdo aprovado em `/edu`; o dono
alimenta e edita em `/admin/edu`.

Regra: **YouTube não entra direto no RAG**. O vídeo precisa virar item aprovado,
versionado e com transcript/summary antes de qualquer embedding. `rag_enabled`
significa elegível para ingestão futura, não ingestão feita. A próxima etapa
correta é um job que leia `edu_content` aprovado e grave `knowledge_base`
mantendo `edu_content.id` + `version` como proveniência.

Migration `20260803002000_edu_content.sql` aplicada pelo dono em 2026-08-03 e
verificada via service-role (`edu_content` responde 200; count=0). `/edu` e
`/admin/edu` podem persistir catálogo educativo; se a tabela ficar indisponível,
o fallback de conteúdo padrão continua sendo apenas degradação operacional.

D-101 / EDU-T02 adicionou consumo de vídeo no app: se um conteúdo aprovado tiver
`source_type='youtube'` e `source_url` reconhecida, `/edu` renderiza um player
embutido usando `youtube-nocookie.com` e mantém o link de fonte visível. Isso
não captura transcript, não marca progresso, não cria tarefas e não escreve no
RAG.

D-103 / EDU-T03 permite ingestão explícita no RAG pelo Admin EDU. O item precisa
estar `approved` e `rag_enabled=true`; o dono clica "Ingerir RAG". A rota
`POST /api/admin/edu/ingest` gera embeddings OpenAI `text-embedding-3-small`,
remove chunks antigos de `knowledge_base.source='edu:<id>'`, insere os novos e
marca `rag_ingested_at`. A proveniência é `source='edu:<edu_content.id>'` e
`source_version='v<edu_content.version>'`. Não há YouTube API nem transcript
automático.

D-104 adicionou o guardrail contra RAG vazio: título, URL e tags entram como
metadados/proveniência, mas não contam para liberar ingestão. O admin precisa de
pelo menos 160 caracteres instrucionais em `summary + transcript`; `/admin/edu`
mostra essa contagem e a API bloqueia link-only mesmo se chamada manualmente.

---

## Memória do Pilot exige confirmação e evento de auditoria (2026-08-03)

D-105 corrigiu uma lacuna importante: o Pilot conversacional não lia a ficha
master; recebia só agregados do cliente (`people`, bebê, condição médica,
mobilidade). Agora `/api/pilot/chat` busca server-side a ficha do usuário
autenticado (`profiles`: alergias, medicamentos, tipo sanguíneo, contato,
notas, local) e seus `family_members` detalhados antes de montar o prompt. Se um
campo estiver vazio, o prompt diz "não consta" e manda não inventar.

D-106 corrigiu a segunda metade da lacuna: membros reais do círculo não podem
ser tratados como inexistentes pelo Pilot. D-107 refinou isso imediatamente:
**membro do círculo não é membro da família íntima**. Círculo é coordenação ampla
(chat, plano, simulação, recursos, localização consentida). Família íntima é uma
camada dentro do círculo, registrada por
`circle_members.family_access_status`.

Regra D-107: o Pilot só lê ficha master médica/contato de outro usuário do
círculo quando `family_access_status='approved'`. `shared_fields.medical` voltou
a significar compartilhamento de recurso médico/estoque, não ficha master.
`location` segue separado e explícito. Se Daniela está no círculo, mas ainda não
foi aprovada como Família íntima, o Pilot deve dizer que ela está no círculo mas
a ficha master dela não está autorizada para o Pilot da família.

D-108 corrige a direção do fluxo: Paulo/Admin não "aprova" a ficha de Daniela.
Paulo convida Daniela para a Família íntima na linha dela; Daniela aceita ou
recusa na própria conta. O botão nunca deve aparecer como "Pedir Família íntima"
na linha do próprio Paulo, porque isso sugere pedir autorização a si mesmo. Na
linha do usuário logado, a UI deve comunicar controle da própria ficha; na linha
do outro membro, Admin pode enviar convite; no login do convidado, o convite vira
aceitar/recusar. Migration `20260804011000_circle_family_access_requested_by.sql`
registra quem iniciou o convite.

D-095 / UPP-03 criou o fluxo confirmado de memória. `/api/pilot/chat` pode
retornar propostas `memory[]`; a UI mostra título, motivo e Markdown exato. Só
depois do toque em "Salvar memória" a rota
`POST /api/profile/personalization/memory` chama a RPC
`confirm_pilot_memory(...)`.

A RPC atualiza `profile_personalization.pilot_memory_md` e insere
`pilot_memory_events` na mesma transação. Migration
`20260803003000_pilot_memory_events.sql` aplicada pelo dono em 2026-08-03 e
verificada via service-role (`pilot_memory_events` responde 200; count=0). Se a
tabela ou RPC ficarem indisponíveis em outro ambiente, a rota retorna 503 e não
altera a memória.

---

## Pilot revisa planos sem escrita silenciosa (2026-08-03)

D-096 / PLAN-T07 implementou a Revisão do Pilot em `/plan`. O Pilot gera
propostas pequenas de `trigger` e `role`, mostra motivo e conteúdo, e cada item
precisa ser aplicado ao rascunho individualmente. Nada persiste nesse clique; o
salvamento continua sendo o botão "Salvar plano", com versionamento, push e
acknowledgement. A lógica vive em `lib/plan-pilot-review.ts` e é determinística
para não inventar coordenadas, rotas ou membros. Se uma evolução usar modelo, o
provider de AI permanece OpenAI e a confirmação elemento a elemento continua
obrigatória.

---

## World v2 tem gate de produção reproduzível (2026-08-04)

D-097 / WV2-T05 criou `scripts/world-v2-validation.mjs` e `npm run
test:world-v2`. O teste sobe contra um app em execução, cria usuário Supabase
temporário, audita `/dashboard` em mobile 390x844 e desktop 1440x960, mede
load/recursos/bytes, valida equivalente textual, proveniência, `aria-hidden` do
mapa visual, nomes acessíveis e target size dos controles EOS, depois remove o
usuário. Última execução local: mobile 494ms/665KB, desktop 166ms/708KB, 0
console errors, 0 controles sem nome e 0 alvos pequenos em controles EOS.

Postura de custo registrada: dashboard load não chama OpenAI; OpenAI segue como
único provider de AI em fluxos submit-driven. Sem `NEXT_PUBLIC_MAPTILER_KEY`, a
base padrão é CARTO keyless e satélite usa ESRI com atribuição; weather/hazard
atual usa fontes keyless, enquanto adapters pagos permanecem `not_configured`.

---

## WV2-T07 foi absorvida por tarefas específicas (2026-08-04)

D-098 fechou WV2-T07 sem código novo. As features HWD v1 que ainda importavam já
estão na World v2 ou migraram para fluxos mais precisos: camadas ao vivo e base
dark/satellite vivem em `WorldV2.tsx`; notificar círculo não é mais botão
genérico do HUD, mas ação contextual em `MemberSheet` e no executor de plano;
marcadores de família pertencem à trilha FAM. Daqui para frente, não usar
"copiar HWD v1" como tarefa aberta: cada necessidade de mapa deve virar tarefa
específica no roadmap.

O próximo item PENDING virou bloqueio operacional até o dono definir parâmetros
de afiliado; isso foi resolvido em D-099.

---

## Afiliados são Stripe promotion codes + tracker (2026-08-04)

D-099 / LA-T06 implementou os parâmetros do dono: primeiro código
`EOSPARTNER`, tag `Teste Afiliado app`, válido para Family e Premium, limite
ilimitado por padrão mas customizável no admin, 100% off uma vez e comissão de
70% sobre o primeiro valor real pago. Gift code e afiliado não são a mesma
coisa: gift code dá acesso sem Stripe; afiliado passa por Checkout, usa Stripe
promotion code e só vira comissão quando o webhook recebe invoice com
`amount_paid > 0`. O admin não faz payout automático; apenas calcula o valor
owed para repasse manual. Migration `20260804000000_affiliate_codes.sql` precisa
foi aplicada pelo dono em 2026-08-04 e verificada via service-role: as três
tabelas respondem 200 e o seed `EOSPARTNER` está ativo. O próximo passo é o
dono abrir `/admin/affiliates` e sincronizar/criar `EOSPARTNER` para gravar os
IDs reais de Stripe coupon/promotion code.

Admin default: `ADMIN_EMAILS` permite override por env var, mas o fallback do
código inclui `eosoffgrid@gmail.com` e `paulolibanionetousa@gmail.com`.
Settings consulta `/api/admin/status`; quando `isAdmin=true`, mostra links para
`/admin/affiliates`, `/admin/gift-codes` e `/admin/edu`.
D-102 endureceu isso no middleware: `/admin` e `/admin/*` exigem usuário logado
e `isAdminEmail(user.email)`. Usuário autenticado comum é redirecionado para
`/dashboard` antes de carregar a página admin. As APIs admin continuam mantendo
403 próprio.

---

## Texto livre do simulador preenche painéis, não roda sozinho (2026-08-03)

D-094 / SIM-T09 adicionou `POST /api/simulation/parse`. A rota usa OpenAI para
converter a descrição livre em um patch validado de `SimulationConfig`.

Regra: inferência de texto livre é **pré-configuração revisável**, não comando
de execução. A tela aplica o patch nos painéis existentes, mostra notas de
inferência e o usuário ainda precisa revisar e tocar em iniciar.

Não usar output bruto do modelo como autoridade: o servidor valida threat,
severidade, horários, booleanos, fontes e faixas numéricas antes de devolver.

---

## Pilot educador também usa preparação confirmável (2026-08-03)

D-093 / PILOT-T08 aplicou ao Pilot o mesmo contrato de SIM-T11. As tasks vindas
de `/api/pilot/chat` agora têm tipo (`resource`, `task`, `plan_review`,
`comms_setup`), fonte definida pelo servidor e destino visível. A UI mostra isso
antes do toque de confirmação.

Persistência atual: `checklists.kit_type = PILOT_RECOMMENDATION`. A aba
Preparação mostra "Fonte: Recomendação do Pilot" para esses itens. O provider de
AI segue sendo OpenAI para Pilot/RAG.

Não transformar resposta do Pilot em escrita automática. Ele pode educar,
sequenciar, perguntar e propor; quem confirma é o usuário.

---

## Debrief vira preparação, mas só com confirmação (2026-08-03)

D-092 / SIM-T11 criou o contrato v1 para transformar resultado de simulação em
preparação persistente. O debrief classifica cada lacuna acionável como recurso,
tarefa, revisão de plano ou setup de Comms, mostra a fonte do cenário e só salva
quando o usuário confirma item a item.

Persistência atual: `checklists.kit_type = SIMULATION_DEBRIEF`. Não existe tabela
nova de Preparedness Items ainda. A aba Preparação mostra essa origem para que o
item salvo não pareça um checklist genérico.

Regra para próximas evoluções: Pilot/EDU/simulação podem propor, mas não podem
escrever em checklist, inventário, plano ou Comms sem confirmação explícita e
fonte visível.

---

## Onboarding por simulação preserva o motivo da chegada (2026-08-03)

D-091 / ONB-T01 corrige a aquisição por cenário simulado. `/sim/[token]` agora
carrega contexto antes de autenticar, salva o convite localmente e manda para
login/signup com `redirectTo`. Login e confirmação de signup preservam esse
destino. `/onboarding` mostra o cenário que trouxe a pessoa e, depois de salvar
perfil, devolve para `/sim/[token]`.

Regra: **convite é contexto, não autoridade**. O link nunca coloca ninguém em
simulação sozinho. Depois do onboarding, `/sim/[token]` só registra o usuário
como `invited`; o pop-up da simulação continua sendo a decisão explícita de
participar.

Não recolocar `/sim` no middleware protegido sem substituir essa ponte, senão o
fluxo volta a perder o motivo da aquisição no login.

---

## Rota EOS é compromisso; Google Maps é navegador por ruas (2026-07-31)

PLAN-T10 adicionou handoff multi-stop: a rota desenhada no plano (`LineString`)
vira um Google Maps URL com `origin`, `destination` e `waypoints` na ordem do
traçado. Isso resolve o caso "ponto 1 → ponto 2 → ponto 3" sem o EOS fingir que
tem um motor de ruas.

Regra: **o EOS guarda a intenção operacional e a sequência offline; o app de
mapas calcula ruas quando houver rede.** O Google pode pedir o toque final em
"Iniciar" e pode otimizar/ajustar ruas conforme trânsito/fechamentos. O EOS não
deve prometer auto-start silencioso nem que cada vértice desenhado será uma rua
exata.

Para não transformar todo clique do desenho em parada e não estourar URL em
mobile, o helper limita pontos intermediários e preserva a ordem. Se algum dia
quisermos paradas nomeadas explícitas ("buscar esposa", "escola", "casa da
tia"), isso deve virar modelo próprio de rota/etapas, não abuso dos vértices da
polilinha.

---

## Direção de tornado só com movimento oficial, nunca por geometria (2026-07-31)

WV2-T12 separou as camadas do mapa em Flood, Surge, Vento impacto e Tornado.
Flood/surge usam os polígonos oficiais de alerta que já chegam do NWS por
`/api/hazards`; impacto de vento é derivado do grid Open-Meteo existente e fica
rotulado como leitura EOS, não como aviso oficial.

A regra que importa: **não inferir direção provável de tornado pelo formato do
polígono, centroide, IA ou extrapolação visual.** O mapa só desenha seta quando
o próprio texto oficial do NWS traz movimento ("moving northeast at 40 mph").
Sem esse texto, mostrar nada é a resposta correta. Uma seta inventada num aviso
de tornado parece autoridade e pode colocar uma família indo para o lado errado.

NFHL/FEMA e Potential Storm Surge/NHC continuam como evolução de camada estática
de risco pré-evento. A primeira versão resolveu alertas ativos, que é o que
responde a pergunta operacional nos primeiros minutos.

---

## Executar Plano não é chat — é orquestração da versão aprovada (2026-07-31)

O dono colocou a lacuna correta: o Plano da Família só vira produto quando existe
um botão de **executar**. Em crise, a pessoa não quer reler o documento nem
conversar genericamente; quer que o EOS conduza a família, um passo por vez.

Regra que fica: **o Pilot host lê o plano aprovado; ele não inventa plano no
meio do evento.** A sequência do MVP é determinística: trava de segurança e
autoridade → alertar círculo → gatilhos → papéis → pontos de encontro → rotas →
encerramento com estado claro.

Active shooting perto da escola é o caso que fixa a cautela: o EOS coordena
comunicação, localização e responsabilidades, mas não improvisa instrução tática
nem manda familiar se aproximar da zona de risco. A fala padrão é seguir
escola/autoridades/emergência e bloquear deslocamento impulsivo.

MVP entregue sem tabela nova: execução local no painel da própria foto no mapa,
derivada de `/api/plans`, com push preset ao círculo. Próxima evolução real é
`family_plan_executions` + `family_plan_execution_events`, para timeline
compartilhada e retomada em outro aparelho. Antes disso, não fingir auditoria
multiusuário.

Correção D-080: a primeira versão colocou "Pare e confirme a fonte" como etapa
1, mas isso não vinha do plano editável. Isso é errado. Aviso fixo do EOS pode
existir, mas rotulado como aviso do sistema, fora da sequência numerada. A lista
de passos executáveis precisa vir do que a família consegue editar: gatilhos,
papéis, pontos, rotas e notas.

Também ficou claro que **um círculo tem vários planos**. "Sem luz", "sem
celular", "evento aglomerado" e "escola" são cenários diferentes, não seções de
um único documento. A migration `20260731000000_multiple_family_plans.sql`
remove o índice antigo de plano ativo único.

---

## Geolocalização: `maximumAge: 0` + alta precisão é pedir para expirar (2026-07-31)

Essa combinação recusa **qualquer** posição que o aparelho já tenha e exige uma trava de GPS nova. Dentro de casa, ou em laptop sem GPS, ela expira — foi exatamente o que o dono viu no seletor de endereço.

A referência certa estava no próprio repo: `RiskProvider` usa `enableHighAccuracy: false, timeout: 10000, maximumAge: 120000` e sempre funcionou.

O padrão que ficou, em dois estágios: **rápido primeiro** (aceita fix recente, sem exigir precisão) para colocar um ponto na tela em segundos, e **refino em paralelo** com `watchPosition` de alta precisão que só substitui o ponto quando a leitura melhora. Falha só se os dois falharem — e a mensagem sempre aponta uma saída que não depende de GPS.

## Erro calado esconde o bug de quem escreveu o código (2026-07-31)

O botão "Usar minha posição" tinha `() => {}` como tratador de erro. Ao trocar isso por uma mensagem de verdade, o dono viu um timeout **em minutos** — e o timeout era um segundo defeito, meu, na configuração do GPS.

Ou seja: engolir a falha não estava só escondendo o problema do usuário; estava escondendo de mim. Vale lembrar sempre que a tentação for silenciar um erro "para não poluir a tela".

## "Mapa offline" quase nunca é sobre baixar tiles (2026-07-30)

Baixar tiles de basemap parece o caminho óbvio e esbarra em duas paredes: o CARTO keyless (nosso padrão) não autoriza cache em massa nos termos, e o MapTiler, que tem oferta offline explícita, precisa de uma chave que não está configurada. Entregar um cache que viola o provedor seria pior que não entregar.

O que resolve o caso de uso é mais simples e mais robusto: **desenhar o próprio plano** a partir das coordenadas que já estão no aparelho — `PlanChart.tsx`, SVG puro, sem rede, sem chave, sem WebGL, sem biblioteca de mapa.

E a regra que ficou junto: **a carta não finge ser um mapa**. Sem ruas, sem prédios, sem rótulo de bairro. Tem norte, barra de escala e as distâncias escritas. Uma carta que insinuasse detalhe que não tem seria pior que nenhuma — a família seguiria um contorno inventado. É a mesma disciplina de [[Ausência de número parece "está tudo bem"]], do outro lado: não inventar o que não se sabe.

O envelope (`lib/plan-envelope.ts`) fica pronto para recortar um download no dia em que houver provedor com direito a cache.

## O endereço que o app tem é a CIDADE, não a casa (2026-07-30)

`profiles.location` é texto livre com placeholder "Cidade, Estado", e `geocodeLocation` devolve o **centroide**. O do dono é `"Parkland, FL"` → `26.3101, -80.2373`, que é o centro de Parkland e não a casa dele.

Isso serve para alerta meteorológico e para o mapa saber onde centralizar. **Não serve** para nada que afirme distância: "1,2 km até o ponto de encontro", "~16 min a pé". Apresentar as duas coisas com a mesma cara é como uma família conclui que chega num lugar aonde não chega — e é a mesma raiz de [[o centroide da cidade empilha todo mundo]].

Por isso o plano tem endereço de casa próprio, marcado por GPS ou busca de endereço, e a UI que oferece o endereço do perfil diz na mesma frase que é o centro da cidade.

## Ausência de número parece "está tudo bem" (2026-07-30)

O dono perguntou como o app sabia onde ele mora — e a resposta era que não sabia. Pior: quando não sabia, a linha de distância **simplesmente não era renderizada**. Nenhum erro, nenhuma pergunta, nenhuma pista. Dava para montar um plano inteiro sem nunca ver uma distância e sem descobrir por quê.

A regra que fica: **quando um cálculo não pode ser feito, a tela diz por que**, no lugar onde o número apareceria. Vale para o `plan-drill` também, que pula a checagem de alcance sem casa definida — o silêncio dele agora tem causa visível na tela do plano.

Isto é o mesmo princípio de [[Cache de API não pode servir dado cuja idade a tela afirma]], por outro caminho: o que a UI não diz, o usuário preenche com otimismo.

## `next-pwa` com `register: true` não registra nada no App Router (2026-07-30)

Essa opção injeta o script de registro no `_app` do **Pages Router**. Num app App Router, ela não faz absolutamente nada — e a configuração passa a impressão contrária.

Medido em navegador: `getRegistrations()` devolvia **0** em `/dashboard`, `/plan`, `/checklist`. O service worker só existia para quem tivesse aberto `/settings`, a única tela que registrava por conta própria (para o push). O app parecia PWA e não tinha cache offline nenhum, para ninguém.

Hoje quem registra é `components/ServiceWorkerRegistrar.tsx`, montado no layout autenticado. Ver [[D-075]].

## Cache de API não pode servir dado cuja idade a tela afirma (2026-07-30)

Com o service worker finalmente ativo, o cache genérico de API (`NetworkFirst`, 2 min) passou a responder `GET /api/plans` mesmo offline. `response.ok` vinha `true`, o código nunca caía no fallback, e a tela mostrava um plano velho **sem dizer que era velho** — a falha exata que o doc 18 §6 existe para evitar.

A regra que ficou: **sempre que a UI declarar frescor — posição da família, abrigos, plano — o dado tem que vir de um cache nosso, com carimbo, ou de uma rede que falhe de forma visível.** `/api/plans` é `NetworkOnly` de propósito; a cópia offline é a nossa, em IndexedDB, com versão e instante da sincronização, e rotulada na tela.

Isto vale como aviso ao adicionar qualquer regra de `runtimeCaching` nova: um cache silencioso é indistinguível de dado ao vivo para o código que o consome.

## Precache do Workbox é atômico: um 404 desliga o service worker inteiro (2026-07-29)

O `next-pwa` varre `.next/` e coloca **todo** arquivo que encontra no manifesto de precache — inclusive metadados de build que o Next **não serve por HTTP**. Como o precache é atômico, um único 404 rejeita a promessa do `install`, o worker vira `redundant`, e o navegador tenta de novo para sempre.

Efeito prático: `/_next/app-build-manifest.json` retornando 404 fez **todo o push do produto** nunca funcionar. Nada disso aparece como erro de push. Aparece como um botão em Ajustes que não muda de estado.

Duas coisas para lembrar:

1. **`buildExcludes` não é otimização, é correção.** Todo metadado de build tem que sair do precache. Ao subir a versão do Next ou do next-pwa, rodar `npm run test:push` — arquivos novos de metadado aparecem entre versões.
2. **Bug de service worker não se depura pelo console da página.** O erro de install não aparece lá. Só apareceu com `ServiceWorker.workerErrorReported` do CDP num Chrome real. Eu errei três hipóteses antes de instrumentar.

## `redundant` é estado normal de service worker — não é falha (2026-07-29)

O helper de Ajustes vigiava `installing`/`waiting` e **rejeitava ao ver `redundant`**, mostrando "Service Worker ficou redundante". Mas `redundant` só significa *substituído*, em geral por um worker bom; e o worker que se está vigiando não é necessariamente o que vai servir a página. Havia portanto um segundo bug, reportando falha por cima de um worker saudável — que mascarou o primeiro.

**Não escreva essa espera à mão.** `navigator.serviceWorker.ready` resolve com um registro que tem worker ativo, qualquer que seja a confusão no caminho. Ver [[D-074]].

## Web push não é automatizável contra o FCM (2026-07-29)

`pushManager.subscribe()` falha com `AbortError: Registration failed - permission denied` em **qualquer** Chrome ou Chromium automatizado — com permissão concedida e service worker ativo. No Chromium empacotado do Playwright é pior: `Notification.permission` fica `denied` mesmo com `grantPermissions`. Por isso `scripts/push-test.mjs` exige o **Google Chrome** instalado.

O contorno que mantém o teste real: fabricar a inscrição com as mesmas primitivas do navegador (ECDH P-256 + 16 bytes de auth), apontar o endpoint para um serviço de push local, e entregar ao worker com `ServiceWorker.deliverPushMessage` do CDP. Duas armadilhas dentro disso:

- O `web-push` **só fala HTTPS** — endpoint `http://` morre com `EPROTO`. O serviço falso precisa de TLS de verdade; o teste faz o `next start` confiar no CA por `NODE_EXTRA_CA_CERTS`, sem desligar verificação de certificado.
- O teste sobe o próprio servidor justamente por causa disso, na porta 3010.

## Um teste de regressão precisa do controle negativo (2026-07-29)

Depois de o `push-test.mjs` passar 6/6, reverti o `buildExcludes`, reconstruí e rodei de novo: falhou apontando `404 /_next/app-build-manifest.json`. Só então o teste valia algo. Um teste escrito depois da correção passa por construção; o que ele precisa provar é que **falharia com o bug de volta**.

## iOS Safari não responde `navigator.permissions` para geolocation (2026-07-29)

O `LocationReporter` exigia `permissions.query({name:'geolocation'}).state === 'granted'` antes de enviar. No iPhone isso lança ou devolve nada, e o `catch` fazia `return` — **a localização ao vivo ficava desligada em todo iPhone, em silêncio**. O mapa então caía no ponto de perfil, quilômetros longe.

Hoje o `RiskProvider` grava `localStorage['eos-geo-ok']` na primeira posição recebida, e o reporter aceita esse indício. A regra "nunca pedir permissão a partir do background" continua valendo: o flag só existe porque uma concessão já aconteceu.

## Ponto de perfil precisa PARECER aproximado (2026-07-29)

O dono viu a esposa 2 km fora do lugar. Estava correto: sem ponto ao vivo, o mapa mostra o endereço geocodificado, e o centroide da cidade fica longe da casa. O rótulo dizia "perfil", mas o marcador era **idêntico** a um ponto real.

Um ponto aproximado desenhado com a confiança de um ponto real é como uma família acredita que alguém está onde não está. Agora ele é tracejado, apagado e sem preenchimento sólido — a imprecisão está na forma, não só na legenda.

---

## Localização familiar: o centroide da cidade empilha todo mundo (2026-07-28)

Quando dois membros cadastram só o nome da cidade ("Parkland, Florida"), o geocoding devolve **o mesmo centroide** para os dois. Os marcadores caem no mesmo pixel e um esconde o outro — o mapa passa a mentir sobre quantas pessoas ele conhece, e o usuário conclui que a feature não funciona.

 agora agrupa por coordenada arredondada e espalha os co-locados num anel, em **pixels** (para o espalhamento sobreviver ao zoom). Se voltar a empilhar, é aqui.

Consequência de produto: enquanto o ponto for de perfil, todo mundo da mesma cidade fica no mesmo lugar. Só o ponto **ao vivo** distingue de verdade — mais um motivo para o GPS consentido importar.

---

## Onde as coisas moram agora (2026-07-29)

Depois da reconstrução, o mapa mental do app mudou. Para quem retomar:

| Superfície | Código | Rota |
|---|---|---|
| Dashboard (porta de entrada) | `components/world-v2/WorldV2.tsx` | `/dashboard` |
| Design system da v2 | `components/world-v2/world-v2.css` + `primitives.tsx` | — |
| Física de movimento | `components/world-v2/motion.ts` | — |
| Pilot (conversa) | `components/world-v2/Pilot.tsx` + `app/api/pilot/chat` | orbe na PilotBar |
| Pilot (motor local) | `components/world-v2/pilot-engine.ts` | — |
| Simulador | `components/world-v2/SimulatorPage.tsx` + `lib/simulation.ts` | `/scenario` |
| Estado global da simulação | `components/SimulationProvider.tsx` | montado no layout `(app)` |
| Debrief | `lib/simulation-debrief.ts` | modal pós-encerramento |
| Checklist | `components/world-v2/ChecklistPage.tsx` | `/checklist` |
| Plano da família | `components/world-v2/PlanPage.tsx` + `lib/family-plan.ts` | `/plan` |
| Registro do service worker | `components/ServiceWorkerRegistrar.tsx` | layout `(app)` |
| Mapa (compartilhado) | `components/world-dashboard/WorldMap.tsx` | usado por `/dashboard` e `/dashboard-world` |

Telas antigas preservadas: `/dashboard-legacy`, `/scenario-legacy`,
`/checklist-legacy`, `/dashboard-world`. Nenhuma está no nav; existem para
comparação e rollback.

**A simulação injeta no `RiskProvider`**, não nas telas. Se uma tela nova precisa
responder ao cenário, basta ela ler `useRisk()` — não há nada a ligar.

---

## Navegação client-side não remonta o layout (2026-07-28)

O convidado que entrava por link ficava até **20 segundos** olhando o dashboard sem o pop-up. Causa: o poller de convites vive no layout `(app)`, e `router.replace()` é navegação client-side — o layout não remonta, então o efeito não roda de novo e só o intervalo salvava. A página de convite agora usa `window.location.assign()` de propósito.

**Regra**: quando um fluxo depende de um efeito que mora no layout, uma navegação client-side não o dispara. Ou force navegação completa, ou exponha um gatilho no provider.

Também: `circles.invite_code` é `character(6)` — gerar 7 caracteres estoura com `22001`.

---

## Armadilha recorrente: estender só um lado (2026-07-28)

Cinco bugs desta sessão são o **mesmo erro**: adicionar um campo em uma ponta e esquecer a outra.

1. O Pilot respondia "não tenho acesso a dados em tempo real" — eu não mandava o clima no `context`.
2. **`shared_fields` aceitava `location` na UI e no gate de leitura, mas o `VALID_FIELDS` do `PATCH /api/circles/[id]/share` filtrava a string fora.** Resultado: ninguém num círculo conseguia ver ninguém. O toggle ligava, o servidor descartava, e voltava desligado no reload — uma feature que parecia funcionar e era no-op.
3. O campo de conversa do Pilot ficava sob o BottomNav (`fixed`, z-index 100).
4. `.w-mapmarker` tinha estilo só em `world-dashboard.css`, que a v2 nunca importa.
5. **Três endpoints de push liam `push_subscriptions.profile_id`; a coluna é `user_id`.** O `select` voltava vazio, o código concluía "nenhum dispositivo" e respondia `ok:false` sem erro nenhum no log. Escrevi o nome errado três vezes seguidas, em três arquivos.

**Antes de dar por pronta qualquer feature com whitelist, gate ou contexto: procure TODAS as listas que mencionam os irmãos do campo novo.** `grep` pelo nome de um campo vizinho (ex.: `emergency_contact`) encontra as listas que precisam do novo.

Teste de regressão: `scripts/circle-location-test.mjs` — dois navegadores, um círculo, prova que o toggle persiste e que o outro vê o pino. Para o caso 5: `scripts/push-test.mjs`, que lê a inscrição de volta do banco pelo mesmo caminho que os senders usam.

---

## Pilot conversacional (2026-07-28)

- **O Pilot só sabe o que o cliente envia em `context`.** Ele não lê o banco nem chama provedores. Quando perguntado a temperatura, respondeu "não tenho acesso a dados em tempo real" — não era alucinação nem fase faltante: eu simplesmente não estava mandando o snapshot de clima. Ao adicionar campo novo ao app, lembrar de estendê-lo em `app/api/pilot/chat/route.ts` **e** no `Pilot.tsx`, senão o especialista fica cego para ele.
- O system prompt agora contém uma instrução explícita **proibindo** o disclaimer padrão de "sem acesso em tempo real" e mandando responder com os números do bloco DADOS AO VIVO.
- **Posições da família VÃO ao modelo desde D-068**, mas apenas as que `/api/circles` já liberou pelo consentimento de D-064. O gate é único: quem não ativou o toggle não aparece nem no mapa nem para a IA.
- **O fallback do parser NUNCA pode mostrar JSON.** Uma resposta truncada pelo teto de tokens fez `JSON.parse` falhar e o fallback despejou `{"reply":...}` na conversa do usuário. Hoje: `response_format: json_object`, teto de 1400 tokens e `salvageReply()` que resgata o campo ou limpa o texto — nunca imprime a fonte.
- **O Pilot busca lugares reais antes de responder** (`findPlaces` com Nominatim, uma chamada por mensagem, limitada à área do usuário). Sem isso ele só conhecia abrigos e família, e respondia "não há Home Depot nos dados" — honesto e inútil.
- **O modelo nunca calcula geometria.** Distância e rumo são computados no aparelho (`lib/world/shelters.ts`) e enviados prontos; o prompt proíbe o modelo de calcular. Rumo errado em emergência aponta a família para o lado errado.

---

## Abrigos, rotas e planos (2026-07-27)

- **FEMA National Shelter System é público e sem chave**: `https://gis.fema.gov/arcgis/rest/services/NSS/OpenShelters/FeatureServer/0`. Geometria WGS84 direto no MapLibre; `shelter_status` confiável. **Mas** `evacuation_capacity`, `total_population` e `org_name` vêm frequentemente nulos e acessibilidade vem `UNK` — nunca prometer vaga nem acessibilidade a partir daí.
- **Zero abrigo aberto é o estado normal.** Verificado em 2026-07-27: 20 abertos no país inteiro (OR, WA, GU, MP, WI, CA, TX), nenhum na Flórida. Abrigo só abre em desastre ativo. A UI tem de dizer "nenhum aberto" sem inventar candidato.
- **OSM/Overpass não serve para abrigo de emergência.** `amenity=shelter` na prática são abrigos de ônibus e quiosques: perto de Parkland vieram 15, todos sem nome e sem `shelter_type`. Não repetir essa avaliação.
- **OpenFEMA (`fema.gov/api/open`) não tem dataset de abrigos** — 48 datasets, zero. Não confundir com o NSS.
- **Navegação turn-by-turn offline não é viável em PWA.** Exibir mapa offline é (PMTiles + MapLibre + Cache API); rodar motor de rotas com grafo empacotado no navegador não é. Navegação offline real depende do app nativo (fase M) com Valhalla/GraphHopper embarcados. Não prometer isso na web.
- **O plano da família é o que torna o download de mapas offline finito** (doc 18 §10): baixa-se o envelope do plano, não "o mundo". Por isso PLAN vem antes dos mapas offline.
- **Versão do plano é problema de segurança, não de UX** (doc 18 §6): duas pessoas executando versões diferentes vão para lugares diferentes. `family_plan_acks` existe por isso e não pode ser cortado do MVP.

---

## World v2 / entrada do app (2026-07-27)

- **A entrada real do app não é só `app/page.tsx`.** `signIn` e `updatePassword` em `lib/auth/actions.ts` fazem `redirect()` próprio depois de autenticar. Mudar apenas o redirect de `/` não muda onde o usuário cai ao logar — foi exatamente o que aconteceu ao promover o dashboard. Ao trocar a tela inicial, os três pontos precisam ser alterados juntos.
- **`AppActions` é `position: fixed`, canto superior direito, `z-index: 200`**, e é montado pelo layout `(app)` em todas as telas. Qualquer superfície full-screen que coloque controles nesse canto fica **por baixo** dele. Foi assim que o botão de GPS do World v2 sumiu — não estava quebrado, estava oculto.
- **O Pilot é local-first por decisão, não por limitação** (D-062.1). `pilot-engine.ts` é puro e síncrono de propósito: a premissa do produto é responder quando a rede caiu. Se algum dia um modelo entrar ali, tem de ser camada aditiva — nunca no caminho crítico da resposta.
- **O Pilot nunca infere evacuação.** Só repassa ordem oficial presente no alerta. E declara explicitamente quando a ficha da família ou o inventário não carregaram, em vez de assumir ausência de vulnerabilidade. Não "simplifique" isso depois.
- `WorldMap` (`components/world-dashboard/`) é compartilhado entre `/dashboard` (v2) e `/dashboard-world` (v1). Alterá-lo afeta as duas telas.
- **`next dev` e `next build` compartilham `.next/`.** Rodar o build de produção com o dev server ligado corrompe os chunks do dev (`Cannot find module './XXXX.js'`). Parar o dev antes, ou apagar `.next/` depois.

---

## North Star

The product exists for one moment: a family head in the first 15 minutes of a crisis.
Every feature decision must answer: "does this help in the next 15 minutes?"

## Ficha Master

- `profiles` is the only identity record; there is no separate Master Profile table.
- `/ficha` is the unified editor for identity, location, medical information, emergency contact, and public QR.
- Completion is a UI calculation over seven signals defined in `docs/13-ficha-master.md`; it is not persisted in the database.
- D-059 extends the authenticated Ficha Master with `profile_personalization` for avatar URL, user-authored Markdown preferences, Pilot memory, decision style, and risk tolerance. These fields are private/authenticated context and are **not** returned by public QR endpoints.
- `pilot_memory_md` is explicit/user-controlled in the MVP. Do not let Pilot silently mutate long-term memory until a confirmed-write/audit flow is specified.
- UPP-02 uses private Supabase Storage bucket `profile-photos`; canonical storage path lives in `profile_personalization.avatar_path`, and authenticated APIs return temporary signed URLs as `avatar_url`. Public QR endpoints must never expose the avatar path or signed URL.
- UPP-02 code is deployed through migration `20260721021000_profile_photo_storage.sql`; production upload will fail cleanly until that migration is applied in Supabase.
- Production persistence is active: the owner applied `supabase/migrations/20260721020000_profile_personalization.sql` on 2026-07-21 and service-role REST verification returned 200 for `profile_personalization`. `/api/profile/personalization` remains authenticated-only and returns 401 without a session.

---

## Intelligence Modes

There are three intelligence modes, not two. They are a **fallback chain**, not a feature toggle:

1. **CONNECTED** — OpenAI API + RAG from knowledge_base. Requires internet + auth.
2. **LOCAL_AI** — on-device model. Planned, blocked by native mobile readiness.
3. **SURVIVAL** — Rules Engine only. Always available. Cannot be disabled.

The Rules Engine runs **before** the LLM on every request. The LLM **cannot downgrade** the urgency level set by the Rules Engine. This is a safety guarantee, not a UX choice.

---

## Auth Pattern

The app uses `@supabase/ssr` with **SSR cookies**, not localStorage tokens.
- API routes must use `createClient()` from `@/lib/supabase/server` (async, reads cookies)
- Never use `createClient(url, anonKey)` with a Bearer token in API routes
- Never read `localStorage.getItem('supabase_token')` — it will always be empty
- Same-origin fetch calls do not need an Authorization header — cookies are automatic

---

## Knowledge Base

- **3850 chunks** stored in `knowledge_base` table (as of 2026-06-23)
- **14 source PDFs** covering: CDC, FEMA, IASC, John Seymour, Military FM, Navy SEAL, NCTSN, Red Cross, SAMHSA (3), SAS, WHO
- **Embedding model**: `text-embedding-3-small` (1536 dimensions), HNSW index, cosine similarity, threshold 0.78
- **Scenario type**: inferred from filename — all current PDFs map to `GENERAL` except CDC files (`PANDEMIC`)

### Ingest pipeline (two steps — order matters):

```
python3 scripts/pdf_to_text.py   # PDFs → docs/text/*.txt  (PyMuPDF)
npm run ingest                    # docs/text/*.txt → knowledge_base (native fetch)
```

**Why two steps**: Node.js OOM crashed on large PDFs (SAS 34MB, John Seymour 26MB) when using `pdf-parse`. PyMuPDF handles them trivially. The Node script uses zero heavy dependencies (no openai SDK, no supabase-js) — openai v6 alone is 13MB of JS that V8 can't compile without exhausting heap.

**Known skip**: 20 chunks from SAMHSA_Tips_for_Survivors_Managing_Stress skipped due to `\u0000` null bytes in extracted text (Postgres rejects them). Non-critical — 49/69 chunks stored.

To add new sources: drop PDF in `docs/`, re-run both commands.
PyMuPDF dependency: `pip install pymupdf`

---

## Supabase Free Tier

Supabase free tier projects **auto-pause after ~1 week of inactivity**. When paused:
- DNS still resolves but HTTP returns errors
- Actually: DNS may stop resolving entirely (ENOTFOUND)

Before any session involving Supabase (ingest, backend testing, schema changes):
1. Go to supabase.com → your project
2. Check status — if paused, click "Resume project"
3. Wait ~30 seconds for healthy status

---

## chunkText Bug (fixed 2026-06-23)

The `chunkText` function in `scripts/ingest.mjs` had an infinite loop:
when `breakAt >= clean.length` (last chunk of file), `nextStart = breakAt - CHUNK_OVERLAP`
was always less than `clean.length`, so the while loop never terminated.

Fix: `if (breakAt >= clean.length) break` after creating the last chunk.
Also: `if (nextStart <= start) break` as a safety guard against any future regression.

This bug existed in all previous versions of the ingest script and is the root cause of all historical OOM crashes (the heap filled with millions of duplicate chunks, not the PDF size).

---

## UI / Styling

- CSS custom properties (no Tailwind)
- No design system — raw CSS variables in globals.css
- PWA PNG icons are derived from the canonical `public/icon.svg`; update the SVG first if the app mark changes, then regenerate both PNG sizes.
- UI language is explicitly selected in `/settings`; `lib/i18n.tsx` is the canonical client-side PT/EN dictionary and persists the preference under `eos-language`.
- P1-T05 completed: authenticated screens, auth, landing, and the public Emergency Card support PT/EN. Client surfaces use `lib/i18n.tsx`; server-rendered public surfaces read the `eos-language` cookie.

---

## Platform Status

- **Web PWA**: active, deployed on Vercel, auto-deploys on push to main
- **Native mobile**: blocked by G-03; `/mobile/` has template/conceptual React Native files but no initialized app
- **Automotive**: blocked by G-06; future restricted companion mode only
- **LoRa firmware**: prototype exists, long-horizon, blocked by G-05 and mobile readiness

---

## Sentry

Sentry is wired up (`sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`) but requires `SENTRY_DSN` environment variable to be set in Vercel. Without it, errors are silently dropped.

---

## Vercel Deployment

- Auto-deploys on every push to `main`
- No staging environment — `main` is production
- Environment variables must be set in Vercel dashboard (not just `.env.local`)

---

## Círculos

- Roles: `Admin` / `Editor` / `Viewer` (migrado de `LEADER`/`MEMBER` em 2026-06-30)
- Admin pode: alterar roles, remover membros, enviar push, criar/editar planos de ação
- Editor pode: criar/editar planos de ação
- Viewer: só leitura
- `circle_members.shared_fields: text[]` — campos de inventário compartilhados por campo (`water`, `food`, `medical`, `comms`, `emergency_contact`)
- `circle_members.share_inventory: bool` — toggle geral de compartilhamento (pré-requisito para shared_fields ter efeito)
- Criador do círculo é inserido automaticamente com role `Admin`
- Novos membros (join por código) entram com role `Viewer`

---

## Sync Cross-Device

- Estratégia: 3 camadas (ver D-029)
- Snapshot cache: `sessionStorage` com prefixo `eos:snap:` — carregado imediatamente ao abrir a página, antes do fetch
- Fila offline: `localStorage['eos:offline_queue']` — escrita enfileirada quando `navigator.onLine === false`, flush automático no evento `online`
- Realtime: `useRealtimeSync(tables, cb)` — inscreve em `postgres_changes` para as tabelas especificadas; chama `cb(table)` em qualquer INSERT/UPDATE/DELETE
- Proteção de formulário: `isDirtyRef` impede Realtime de sobrescrever formulário com mudanças pendentes

---

## Feature Gates

- `lib/feature-gates.ts` — `canAccess(feature, userPlan)` retorna `boolean`
- `profiles.plan: 'free' | 'family' | 'premium'`
- Hierarquia: free < family < premium
- Free: análise IA básica, monitoramento clima+terremoto
- Família: círculos, monitoramento multi-local, QR emergência, AQI, FEMA, FIRMS
- Premium: CDC, FDA, push notifications, histórico 30 dias, múltiplos círculos, exportar ficha
- Ao adicionar feature nova, cadastrar em `FEATURE_GATES` antes de implementar a UI

---

## Service Role Key & rotas que dependem dela (D-035)

- Três lugares usam `SUPABASE_SERVICE_ROLE_KEY` (bypassa RLS): `app/ficha/[id]/page.tsx` (ficha pública/QR), `app/api/profile/ficha/route.ts` (POST leitura por socorristas), `lib/knowledge.ts` (RAG).
- **Se a chave faltar no ambiente**: página e rota POST agora degradam limpo (notFound / 503) em vez de 500 vazio; RAG retorna `[]` (Motor de Decisão degrada para modo sem base de conhecimento).
- Esta chave **estava ausente no Vercel** até 2026-07-05 — adicionada em Production + Preview. Ao reconfigurar o projeto Vercel, **sempre confirmar as 3 chaves não-públicas**: `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `VAPID_PRIVATE_KEY` (todas ✅ setadas em 2026-07-05).
- Verificar com `npx vercel env ls production`.
- **Pegadinha ao setar via CLI**: o valor no `.env.local` está entre aspas duplas e no formato novo `sb_secret_...` (41 chars). Grave SEM as aspas: `grep ... | cut -d= -f2- | tr -d '"' | tr -d '[:space:]'`, senão o Vercel armazena a chave com aspas literais → RLS aplicada → 404. Vars "Sensitive" não são lidas de volta por `vercel env pull` (validar pelo comportamento em produção). Após alterar env var, **é preciso um novo deploy** (`vercel --prod --yes`) — não afeta deploys já existentes.
- A **mesma classe de bug** atingiu `OPENAI_MODEL` (estava `"gpt-5\n"` no Vercel — aspas + newline). Para valores curtos/manuais, gravar via `printf 'valor' > /tmp/f; vercel env add NOME env < /tmp/f`. `getOpenAIModel()` faz `.trim()` defensivo (D-036).

## Push notifications / VAPID (D-036)

- **PUSH-403-001 (2026-11-27):** VAPID é lido SEMPRE por `lib/vapid.ts` (limpa `\n`/aspas, normaliza `VAPID_SUBJECT`, confere o par pública/privada). As variáveis na Vercel são Sensitive — ninguém lê o valor; o diagnóstico vem do código (`vapidProblem`, `providerReason`).
- **iOS: 201 da Apple e nada na tela = primeiro suspeito é a permissão de notificação do EOS no iPhone** (o app mostra "Notification permission was not granted"; o selo "Ativado" pode estar desatualizado). Foco "Personal" NÃO bloqueou o EOS no teste de 2026-11-27.
- Produção única: `eoss-projects/eos-app` → `eos-app-fawn.vercel.app`. Logs de runtime na Vercel Hobby duram **1 hora**.

- Env vars: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (client subscribe + server send, **inlined em build-time** → mudar exige redeploy), `VAPID_PRIVATE_KEY` (server send), `VAPID_SUBJECT` (mailto).
- Público e privado **devem ser um par** gerado junto (`npx web-push generate-vapid-keys`). Setar só um quebra o envio. O par atual foi gerado em 2026-07-05 e está no `.env.local` (gitignored) + Vercel Prod+Preview.
- Rotas: `app/api/push/subscribe` (salva subscription), `app/api/circles/[id]/push` (admin do círculo envia via `web-push`), toggle em `/settings`.
- Client subscribe must not await `navigator.serviceWorker.ready` without a timeout; if SW registration stalls, the Settings button can remain in loading. Settings should explicitly register `/sw.js` with scope `/` when no registration exists, wait for activation without losing already-fired state transitions, convert `NEXT_PUBLIC_VAPID_PUBLIC_KEY` from URL-safe base64 to `Uint8Array` before `pushManager.subscribe`, request `Notification` permission explicitly, and surface API errors in the UI.
- Do not cache authenticated pages like `/settings` with Service Worker `CacheFirst`. A stale cached Settings bundle can keep old push-registration code after a production deploy. Use `NetworkFirst` for authenticated app pages and keep API persistence tests separate from browser Push API tests.

---

## Hybrid World Dashboard (D-047 / D-050)

- **Rota isolada** `app/(app)/dashboard-world/page.tsx` (protegida no `middleware.ts`). **Não** substitui `/dashboard` (produção); reversível (doc 16 §26). Spec: `docs/16-hybrid-world-dashboard.md`.
- **Renderer = MapLibre GL** (`maplibre-gl`, lazy-loaded via `await import` para não pesar o bundle inicial). Config **provider-neutra** em `lib/world/providers.ts`: sem chave → **CARTO dark** (keyless, `basemaps.cartocdn.com`); com `NEXT_PUBLIC_MAPTILER_KEY` → **MapTiler hybrid (satélite) + terreno 3D** (raster-dem). Trocar de provider = mexer só nesse arquivo.
- **MapTiler key**: env var **pública** `NEXT_PUBLIC_MAPTILER_KEY` (inlined em build-time → mudar exige **redeploy fresco**, não só env var). A key em produção é **protegida por origem** (`eos-app-fawn.vercel.app`) no painel MapTiler → **não funciona em localhost nem em preview** (origem diferente) e **não dá para curl-testar** server-side (sem header `Origin`). Formato de origin no MapTiler é **só domínio** (sem `https://`, sem porta).
- **Base visual do mapa (D-052)**: `/dashboard-world` tem toggle local **Híbrido/Dark** no painel "Camadas ao vivo". Híbrido usa MapTiler hybrid + terreno quando configurado; Dark força CARTO dark keyless para recuperar o visual operacional anterior. A escolha persiste em `localStorage['eos-world-map-base']`; ao alternar, o MapLibre é remontado e reanexa rota, radar, hazards e marcadores.
- **Placas de fundo** em `public/world/parkland{,-safe,-storm}.webp` foram **geradas via Higgsfield MCP** (aerials limpos de Parkland, sem HUD embutido) e trocam por estado de risco. Servem de fallback quando o MapLibre/WebGL falha (§28). Nota: o modelo `nano_banana_2` às vezes é coagido para `nano_banana_flash` pelo servidor e a 1ª tentativa pode falhar — repetir.
- **HUD = componentes React reais** (`components/world-dashboard/`), nunca dados assados na imagem (§8.2). Cores de risco **reusam os tokens v2** (safe verde / watch violeta / warning âmbar / critical vermelho), não a prosa do §19.3.
- **RiskProvider** (`components/v2/RiskProvider.tsx`) agora expõe `coords` (além de `hasCoords`) — o World Dashboard centraliza o mapa na localização real. Suporta forçar estado via URL: `?risk=safe|watch|warning|critical` e `?esc=3:warning`.
- **HWD-03 entregue**: `/api/world/radar` normaliza o frame de radar mais recente do RainViewer keyless (`weather-maps.json`) e devolve um template raster MapLibre (`/256/{z}/{x}/{y}/2/1_1.png`, max zoom nativo 7). `WorldMap` adiciona essa camada como overlay raster com opacidade controlada. Se RainViewer falhar, o mapa continua sem radar.
- **Hazards no mapa**: `WorldMap` consome `/api/hazards?lat&lng`, renderiza eventos reais como fonte GeoJSON (`eos-hazard-polygons` e `eos-hazard-points`) e cria até 5 tags DOM geo-ancoradas. Tags usam `textContent` para texto vindo de provider; sem `innerHTML`. Falhas de hazard são aditivas e não afetam Risk Index/HUD/textual a11y.
- **Visibilidade de camadas**: radar RainViewer pode parecer invisível quando não há precipitação no viewport. `WorldDashboard` exibe uma faixa "Camadas ao vivo" com provider do radar, frame UTC, contagem de hazards e preview de alertas para tornar a integração verificável na tela.
- **HWD-04 prototype (D-051)**: família no mapa usa pontos exatos vindos de dados EOS/círculo quando disponíveis; sem histórico, apenas último ponto conhecido. Freshness visual no MVP é "agora" para o usuário atual via GPS/RiskProvider e "perfil" para coordenadas de perfil dos co-membros. `/api/world/guidance` usa OpenAI como inferência temporária para shelter/rota candidata, mas isso **não é fonte oficial** e deve ser revisado antes de qualquer rollout da `/dashboard-world` para `/dashboard`.
- **Map interaction**: `.world-hud` is full-screen above MapLibre but must have `pointer-events: none`; only concrete controls/panels re-enable pointer events. Otherwise click-drag on the map is blocked even when MapLibre `interactive: true`.
- **Pilot Capsule / HWD-05 (D-053)**: implementa estados determinísticos `GO/LIMITED/WAIT/AVOID/PRIORITY OVERRIDE` no `/dashboard-world` após escolha de atividade. `PRIORITY OVERRIDE` vence sempre quando `state==='critical'` ou alerta CRITICAL. Ações reais disponíveis: abrir `/scenario`, abrir `/checklist`, notificar família via `/api/circles/[id]/push` quando o usuário é Admin de círculo elegível, e focar rota/shelter candidata no MapLibre. Ainda não há persistência/aprendizado de preferências do Pilot.
- **Responsive HUD / HWD-06 pass (D-054)**: no mobile, não posicionar Status Rail, layers, alerts e ticker como painéis absolutos concorrentes; eles vivem em um bottom sheet com snap states `peek`/`half`/`full`, alça e scroll interno. O padrão foi inspirado no Drawer do 21st.dev, mas implementado com CSS/React locais sem dependência nova. Interações do MapLibre recolhem o sheet; no desktop, scroll/gesto de mapa colapsa rail/sensors/ticker e hover/foco reabre.
- **Status Rail / readiness card (D-055)**: o card esquerdo deve parecer um instrumento de "casa pronta", não uma lista administrativa. Hierarquia: conexão/estado, Risk Index grande, diagrama de casa, autonomia, barras de água/comida/energia/combustível, família e comms. A casa é SVG local no React para continuar dinâmica; energia vem de `battery_percent` e combustível de `fuel_liters` até refinarmos o modelo.
- **Center map text (D-056)**: não renderizar "Your Area/Sua área" no centro do `/dashboard-world`; o mapa deve ficar visualmente limpo entre o readiness card, Pilot e overlays. O resumo textual continua apenas para screen readers.
- **Alert counter + rail scroll (D-057)**: o contador de alertas não deve ficar no topo direito porque colide com controles globais e fica ilegível; manter no rodapé direito acima da bottom nav. O Status Rail desktop deve terminar acima da nav fixa (`bottom: calc(88px + safe-area)`) e ter scroll interno até o C/W/R.
- **HWD-06 validation status (D-058)**: `/dashboard-world` passou validação objetiva em 2026-07-21 (`type-check`, lint, Jest 45/45, build, full production journey 31/31, members/circles E2E 19/19, route protection, RainViewer, hazards). Ainda **não** substituir `/dashboard`: faltam aprovação visual/device do dono, browser UI E2E, a11y/perf, custos/providers, privacidade/proveniência e decisão explícita. Relatório: `docs/17-hwd-06-validation.md`.

## Gift codes + Admin (D-061)

- **Códigos-presente sem Stripe**: tabela `gift_codes` (RLS ON, **sem policies** → deny-all; só service-role). Resgate `POST /api/billing/redeem` (usuário logado, 1 uso via claim atômico `.is('redeemed_by', null)`, seta `plan`+`plan_status='gift'`+`plan_current_period_end`). **Expiração lazy** em `lib/plan.ts:reconcileGiftPlan`, chamada no `/api/profile/plan` (downgrade→free persiste). UI de resgate em Settings.
- **Criação = owner-only**: `lib/admin.ts:isAdminEmail` com allowlist `ADMIN_EMAILS` (default `eosoffgrid@gmail.com`). `GET/POST /api/admin/gift-codes` + tela `/admin/gift-codes` respondem 403 a não-admin. Rota `/admin` protegida no middleware. Obs: o e-mail admin precisa ser um usuário real do app.
- **Código A (afiliado Stripe)** ainda não feito: cupom "100% off · once" + promotion codes (checkout já tem `allow_promotion_codes: true`).

## Billing / Stripe (D-042)

- **Provedor**: Stripe. Self-serve: Checkout hospedado + Billing Portal + webhook como **fonte de verdade** de `profiles.plan`.
- **Preços NÃO são hardcoded**: `STRIPE_PRICE_FAMILY` / `STRIPE_PRICE_PREMIUM` (Price IDs) em env var. `lib/stripe.ts` faz o mapa preço↔plano nos dois sentidos. Trocar preço = trocar env var, sem deploy de código.
- **Fluxo**: `/api/billing/checkout` (POST `{plan}`) cria/reusa customer e abre Checkout → usuário paga → Stripe chama `/api/billing/webhook` → webhook escreve `profiles.plan` via service-role. `/api/billing/portal` abre o portal (gerenciar/cancelar). Downgrade → `free` em `customer.subscription.deleted` ou status não-ativo.
- **Webhook**: usa `req.text()` (raw body) + `stripe.webhooks.constructEvent` com `STRIPE_WEBHOOK_SECRET`. `runtime = 'nodejs'`. Resolve o perfil por `metadata.user_id` (preferido) ou `stripe_customer_id`.
- **Degrada limpo**: sem `STRIPE_SECRET_KEY`/secret, todas as rotas respondem **503** (não crasham) — a UI mantém o estado atual. Verificado local.
- **Ativação test mode (2026-07-20)**: migration Stripe aplicada; produtos/preços test criados; 4 env vars Stripe Production setadas; webhook test registrado e ACKando eventos reais. Pagamento teste logado validado: `BrightScale Group` ficou `plan=family`, `plan_status=active`, `stripe_subscription_id=sub_...`.
- **Live cutover (LA-T02, 2026-07-21)**: conta Live `acct_1TuL40IaCSStSVaq` (EOS, US, ativada); produtos/preços Live ($9.90/$19.90), webhook Live e 4 env vars Vercel Production trocadas para Live; deploy fresco em `0981f15`. IDs sandbox obsoletos limpos dos profiles para checkout/portal recriarem customer/subscription em Live. Statement descriptor: `EOS BRIGHTSCALE`. Dono deve rotacionar chaves expostas durante a operação.
- **Pegadinha de conta Stripe (2026-07-21)**: o Stripe CLI local pode ficar autenticado em outra conta Live (`acct_1SajtUIM02ulsUHv`, BrightScale Group LLC) e mostrar 0 produtos EOS ou webhook Supabase antigo. Antes de qualquer verificação/alteração Stripe, confirmar que a conta é `acct_1TuL40IaCSStSVaq` (EOS).
- **Env URL pegadinha (2026-07-19)**: o Checkout falhou com 500 porque Stripe recebeu `success_url` inválida (`url_invalid / Not a valid URL`) por formatação ruim de env URL. `lib/site-url.ts` agora normaliza aspas simples/duplas, whitespace, `\n` literal, barras finais e domínios sem protocolo; checkout/portal/auth usam esse helper. Ainda assim, grave env vars sem aspas/newline sempre que possível.
- **`profiles.plan`** continua sendo o único campo que o resto do app lê (gates via `lib/feature-gates.ts`). As colunas novas (`stripe_customer_id` etc.) são só para reconciliação/portal.

## App Spine status alignment (2026-07-20)

- Roadmap/build-status/gates were realigned after Stripe Checkout reached Live mode.
- Current phase is **Production Experience — EOS Pilot**, not Launch Activation. Phase 2 and LA-T02 are complete.
- Current actionable task is **PILOT-T01**: Dashboard complication prototype ("What's the plan?").
- **G-02 Landing Page** and **G-04 Monetization** are cleared. Landing v3 remains deferred (D-045); monetization business model is decided (D-042).
- **G-03 Mobile Readiness** and **G-05 LoRa Mesh Priority** remain open and block their respective phases.

## EOS Pilot (D-046)

- EOS Pilot is the daily-use contextual decision layer of EOS, documented in `docs/15-eos-pilot.md`.
- It starts with **"What's the plan?"** and learns through progressive options, not generic chat.
- First implementation should be a Dashboard complication/module, not a new permanent tab.
- Pilot recommendation states: `GO`, `LIMITED`, `WAIT`, `AVOID`, `PRIORITY OVERRIDE`.
- Critical rules and official alerts always override recreation and learned preferences.
- Sequencing: Pilot prototype is now unblocked because **LA-T02 Stripe Live cutover is complete**.

---

## Contratos de API (fáceis de errar em testes)

- `POST /api/checklist/generate` → `{ok:true, count:N}` (NÃO retorna os items; buscar via `GET /api/checklist`)
- `POST /api/checklist/toggle` → body `{canonicalKey, acquired}` (NÃO `{id}`)
- `GET /api/weather-intelligence?lat&lng` e `GET /api/ai/readiness` são **GET**
- `GET /api/monitor?lat&lng` exige lat/lng
- Teste E2E de referência: `scripts/full-journey.mjs` (jornada completa) e `scripts/e2e-agent.mjs` (endpoints core)

---

## Migrações — auditoria de produção (atualizada 2026-07-19)

Verificado por existência de tabela/coluna via service-role REST (`scripts/` ad-hoc):
- ✅ `20260630000100_circle_action_plans.sql` — tabela `circle_action_plans` **APLICADA**
- ✅ `20260630000200_push_subscriptions.sql` — tabela `push_subscriptions` **APLICADA**
- ✅ `20260630000300_family_member_link.sql` — coluna `family_members.linked_user_id` **APLICADA**
- ✅ `20260705000100` — tabela `circle_join_requests` (D-040) **APLICADA**
- ✅ `20260710000000_stripe_billing.sql` — colunas Stripe em `profiles` **APLICADA** (2026-07-17)
- ✅ `20260710010000_hazard_tables.sql` — tabelas de hazard **APLICADAS** (2026-07-17)
- ✅ `20260705000000_auto_create_profile.sql` — trigger `handle_new_user` **APLICADO** (2026-07-17; 0 usuários sem perfil)

Verificar via Supabase Dashboard → SQL Editor: `SELECT name FROM supabase_migrations.schema_migrations ORDER BY name DESC LIMIT 5;`


## Casa: nomes parecidos e convites (D-231, 2026-11-03)

- **Duas regras de nome convivem, de propósito.** `lib/household-names.ts` (regra 5 do HOUSEHOLD-FIX-001) decide quando PERGUNTAR "é a mesma pessoa?". `lib/same-person.ts` `podeFecharConvite` (nível `forte`) continua decidindo quando um convite de quem já entrou fecha sozinho. Não trocar uma pela outra.
- **O índice `household_invites_owner_name_idx` é a trava do "Desfazer"**: restaurar um convite cujo nome já foi recriado devolve 409 `name_taken`. Não remover o índice sem rever E6/E19.
- **`POST /api/household/address` nunca cria morador parecido sem `confirmDistinct`**: devolve em `skipped`. Cliente antigo que manda `hasPhone` continua funcionando (o servidor aceita `hasPhone` e `usesApp`).
- **O DELETE de dependente pelo cartão espera 8 s no cliente.** Sair da tela Cadastro pelo app dispara os pendentes na hora (keepalive); fechar o app não apaga ninguém.

- SIGNAL-002 (E15/E16, achados do Codex no PR #16): repetir a mesma resposta só é no-op quando a casa já lê essa resposta como minha; se outra conta respondeu depois, a gravação renova o `updated_at` da minha linha (`needsWrite`). Kit médico e rádio relêem o inventário da casa depois da resposta, porque a marca antiga também cobre o item em `protocolView()`.

- INVENTORY-001 (D-236): `holdings` é o estoque único; `resource_inventory` é a soma dele, recalculada a cada escrita, para que as telas que leem os 7 números (Painel, Pilot, análise, Família) vejam o estoque sem mudar. O índice único `(profile_id, location_id, resource_key)` do PREP-T04 impedia dois itens iguais no mesmo lugar e foi removido. Cada conta tem a sua Casa padrão; "sob a Casa" é sob qualquer uma delas. Comida: peso × kcal/kg do tipo ÷ (2.000 ÷ 3), arredondado para baixo; tipo desconhecido usa 1.500 kcal/kg de propósito (estimar para menos). Uma refeição é 666,67 kcal, não 667 — arredondar a constante muda o resultado (o arroz de 5 kg dá 27, não 26).

- INV-T02: a ordem de toda escrita no estoque é ler → reconciliar → escrever → recalcular. Reconciliar DEPOIS de escrever seria errado: apagar o único rádio faria a reconciliação recriar um rádio "informado" a partir da linha antiga. Na mudança de cobertura (dependente, casa), reconciliar com a cobertura ANTIGA, antes da mudança; com a nova, 90 refeições virariam 180. Dinheiro informado mantém a moeda do item (o backfill gravou BRL). Simulação com dados reais em 2026-11-07: uma conta tinha backfill de 26,5 L contra 75,71 L gravados hoje — sem a reconciliação, o primeiro toque derrubaria a água da casa.

- INV-T02 (achados do Codex no PR #18): escrita no estoque é serializada por conta com uma trava no banco (`stock_locks`, funções `acquire_/release_stock_lock`); sem ela, duas escritas juntas criavam dois "estoque informado" e somavam os pedidos. Toda leitura da casa com `known: false` bloqueia a escrita — presumir uma pessoa corta a comida informada de quem cobre dependentes.

- INV-T03: as telas do app rolam no `body` (html e body com 100% de altura e `overflow-x: hidden`), não na janela — um teste que usa `window.scrollBy` não mexe em nada. A faixa de seções da Preparação é sticky com fundo transparente (DomainNav), igual em todas as telas da Preparação. `HoldingsPage.tsx` (os seis editores) ficou sem uso depois da INV-T03.

- INV-T04: no Sinal, `requirements.status = met` virou histórico; o "tem" vem do estoque (`useSignalHouse` → `/api/holdings` → `coveringItems`). Antes da INV-T04 não existia nenhuma resposta PROTOCOL em produção (conferido em 2026-11-07), então não houve migração de respostas. O `saveAmount` (POST `/api/inventory` a partir do Sinal) saiu: água e comida se mudam no item do estoque.
- 2026-11-07 (dono, testando no iPhone): "Tenho" no Sinal grava e **fecha a folha**, como as outras respostas; o detalhe (marca, validade) fica a um toque, reabrindo o item. As folhas (Sinal e estoque) ficam acima da barra de navegação (z-index 900) e rolam por dentro com `dvh` — a barra cobria o fim da folha no iPhone.
- INV-T05: o Pilot passa a ver o estoque item a item (`pilotStockBlock`, até 40, vencidos primeiro). "Hoje" do Pilot é UTC; as telas usam a data local. Vencido continua no estoque e nos totais — o EOS avisa, não descarta. "Coberto por" no O que falta usa a mesma regra do Sinal (`coveringItems`), então as três telas (Sinal, O que tenho, O que falta) e o Pilot leem o mesmo estoque.

- SIGNAL-SHARE-001: compartilhar deve conter apenas um link EOS e nunca números da casa. Conteúdo editorial público é `/sinais/[slug]/compartilhar?lang=pt|en`, sem casca/app nem consulta de sessão; protocolo pessoal continua privado. Robôs precisam ler metadados e capa anonimamente. Cadastro usa `mode=signup` e `redirectTo` do Sinal. Imagem FORTRESS é promocional ilustrativa; fontes permanecem na página pública. Next 14 adiciona hash ao endpoint especial opengraph-image em grupos de rotas: a capa dinâmica usa endpoint explícito `/compartilhar/capa`.

- SHARE-T01 follow-up: callback já preservava redirectTo, mas onboarding só retomava /sim. `onboardingDestination` agora retoma também o protocolo /sinais/[slug] após salvar perfil. Cadastro da casa pode ser concluído pelo protocolo (sem supor o tamanho informado no onboarding, que é apenas dica para a tela Família). Teste atravessa signUp, emailRedirectTo, callback e destino após onboarding com autenticação simulada. Gancho compartilhado: "Sua família está pronta?".

- BRAND / D-237 (2026-11-08): o logo do EOS é a v0.7 — fonte em `public/brand/eos/v0.7` (com `build_v07.py`), arquivo Figma "EOS — Brand (logo v0.7)" nos rascunhos do dono. Regra de ouro: uma única direção de corte (45° descendo à esquerda); o topo do E e a base do S são terminais DESLIZADOS, não chanfrados. Signal `#00E5A0` só em fundo escuro; em fundo claro `#00805A`. A abertura (`BootSplash`) gira o O no PLANO, como botão de volume — o dono recusou o giro 3D em perspectiva porque deforma a letra. Ela vive no HTML inicial: o script só mexe em atributos do próprio `#eos-boot` (com `suppressHydrationWarning`) e em Web Animations, para não quebrar a hidratação. Todo release sobe a versão do `package.json`; o rodapé mostra versão e commit.

- D-238 (2026-11-08): a tela branca do app instalado no iPhone era espera de SERVIDOR (start_url dinâmico com Supabase + redirect), não da animação. O ícone abre `/abrir`, estática e fora do middleware — não coloque consulta de sessão no servidor nessa rota. As `apple-touch-startup-image` (`public/splash/`) desenham o primeiro quadro do BootSplash; se mudar o tamanho/posição da abertura, rode `scripts/gen-ios-splash.py` de novo. O iOS só lê start_url e telas de lançamento quando o ícone é adicionado — mudanças nelas exigem readicionar o ícone.

- D-239 / CONTENT-T07: a credencial `CONTENT_PIPELINE_AGENT_SECRET` só permite GET e PUT `review`. A original continua aceita; agente nunca arquiva nem publica. Se as duas chaves coincidirem, o escopo restrito vence. A variável de agente é cifrada e recuperável pela conexão autorizada Vercel para não depender de arquivo no Mac. Nenhum segredo vai ao Git.

- CONTENT-T08: packageState não pode ignorar result.error. Se a RPC receber mas a consulta falhar, o remetente deve receber 503 + received:true, nunca latestVersion:null como se não existisse. Pauta agua-cinco-metodos-filtro-dois-baldes está review v1; não reenviar com nova versão para tentar fazê-la aparecer.

- D-240 / PILOT-KNOW-T01: publicação visível não pode depender de embeddings. Pilot lê Sinais/EDU atuais a cada pergunta; vetores editoriais servem apenas para escolher IDs, nunca como corpo antigo. Linha arquivada do banco suprime fallback estático. `rag_enabled` continua sendo opção de ingestão, não de visibilidade de EDU aprovado no Pilot. Links são calculados pelo servidor e rotulados “Conteúdo consultado”. `/edu` perde query no redirect; link de aula deve ser `/preparedness/aprender?contentId=...`.

- D-241: links editoriais do Pilot usam `--ac` global (Signal), não `--accent` de risco nem azul padrão do navegador. Fontes usam tinta secundária; link visitado preserva a cor da marca.


## EOS Alerts — handoff iPhone PWA / push — 2026-11-23

**Important:** iPhone user installed EOS from Safari to Home Screen and it opens standalone/fullscreen. In EOS More > Alertas Push the user sees **ATIVADO** / “Push alerts enabled on this device.” A newly created Apple Web Push subscription appeared in EOS Supabase `public.push_subscriptions` at **2026-11-23 17:53:05.962833+00**, same minute as the user's screenshot. This is a correlation, not definitive proof that this exact subscription belongs to the user's device. Earlier counts: 5 Apple subscriptions; after activation: 6 Apple, plus 1 FCM. Do not expose user identifiers, endpoint, p256dh, auth or VAPID keys.

Historical push log check: 21 failed `web_push_status=403`, 19 `no_subscription`, 1 `sent` in the queried 48h. `sent` does not prove delivery. `provider_health` was empty. **No TESTE EOS push has actually been sent to this iPhone yet.** Do not claim otherwise. Next LLM must implement or find a narrowly authenticated self-test push route and send a single explicitly labeled benign test to the verified user device, then obtain on-device confirmation. Never broadcast or simulate official warnings as real. Code paths: `app/api/push/subscribe/route.ts`, `lib/push.ts`, `lib/hazards/scan.ts`. The source `lib/hazards/scan.ts` sends Web Push directly and may differ from `lib/push.ts`; investigate both. PR #32 is diagnostics only; PR #33 (branch `feat/eos-tornado-emergency-ux-20261121`) has tornado watch/warning UX integration, preview READY, but is not merged. Detailed next-action handoff: `docs/09-build-status.md` (section dated 2026-11-23).

User explicitly dislikes being told work is continuing in the background when no automation is running. Report completed actions and pending work separately, with “test push sent/not sent” plainly stated. No need to ask again for general authorization to work on the feature.

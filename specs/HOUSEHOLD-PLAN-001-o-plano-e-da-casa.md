# SPEC — HOUSEHOLD-PLAN-001: O Plano é da casa
Version: 1.6 | Status: **Ready** (aprovado pelo dono em 2026-11-28, D-243; v1.1 aprovada em 2026-11-29: ligação pela raiz, §3.3a, D-P7; v1.2: §11 — `/api/checklist` muda junto com as escritas; v1.3: §4.3a — onde cada escrita grava, achados da HPLAN-T06; v1.4 aprovada em 2026-11-29: §3.8a e §4.7 — como a revisão do plano antigo grava, achados da HPLAN-T08, D-P8; v1.5: §3.3 — item sem unidade conta na unidade da raiz, achado da HPLAN-T09; v1.6: §3.3b, §4.8 — como o Pilot, o EDU e os outros geradores entregam tipo e raiz, achados da HPLAN-T10, D-P9, aprovada em 2026-11-30) | Author: Paulo Neto
Depende de: INVENTORY-001 (estoque único), SIGNAL-002 (Ready), docs/12 (Círculos), docs/37 §15–§19 e §28

> Regra 3: os edge cases estão aqui (§7) e não devem ser descobertos no código.
> Regra 4: se a implementação revelar algo que este spec não cobre, **pare** e atualize o spec antes de continuar.
> Este spec é o "spec próprio" que o SIGNAL-002 §10 deixou fora do escopo: as contas da casa enxergarem as linhas de `requirements` umas das outras no app inteiro.

---

## 1. Objetivo

### 1.1 O defeito que o dono encontrou (2026-11-28)

A mesma casa (Paulo, Daniela e Paola, confirmados no mesmo círculo), com os mesmos 4,0 dias de autonomia, aparece de dois jeitos:

| Conta | Plano que a tela lê | % | Faixa do World mostra |
|---|---|---|---|
| Paulo | 2 requisitos da conta dele (1 `met`) | 50% | **índice de risco** (clima) |
| Daniela | 0 requisitos | 0% | **4.0 dias** (casa) |

Causa: `restingVerdict` decide entre casa e clima usando `checklistPct`, e `checklistPct` vem de `/api/checklist`, que lê **só a conta de quem pede**. O estoque virou da casa no INVENTORY-001; o Plano ficou por conta. Isso contraria o `docs/12`: "Checklist de preparação — todos veem, Admin + Editors editam" e "ninguém re-cadastra o que o líder já configurou".

Segundo defeito, na mesma faixa: logo depois do login, enquanto `/api/household` não respondeu, `useWorldData` devolve `autonomyDays = 0` e a faixa mostra **"0.0 dias · reabasteça hoje"** em vermelho. Não medido virou catástrofe, o contrário de "não medido não vale" (D-128, D-174).

### 1.2 A visão (dono, 2026-11-28)

A casa tem **dois livros**, e nenhum é de uma pessoa só:

| Livro | Pergunta | Tabela |
|---|---|---|
| **Plano** | O que a casa **precisa** | `requirements` (leitura somada das contas confirmadas) |
| **Estoque** | O que a casa **tem** | `holdings` (já é da casa, INVENTORY-001) |

EDU, Sinais e Pilot **não são donos de nada**. São portas de entrada; cada linha guarda de onde veio em `provenance`.

Exemplo do dono — usina solar básica:

1. Alguém aprende pelo EDU, pelo Sinal ou pelo Pilot. A lista de materiais vem do autor/editor do conteúdo.
2. A lista entra no Plano da casa como **proposta** (`proposed`). Nada vira obrigação sozinho (D-171).
3. Admin ou Editor **adota**: os itens passam a `needed`.
4. Quem comprar — qualquer morador, inclusive Viewer — registra no Estoque. O item passa a **coberto para a casa toda**.
5. Coberto tudo, a casa tem a capacidade.

### 1.3 O que este spec entrega

1. Um **Plano da casa** único, lido igual por todas as contas confirmadas.
2. **"Feito" de item físico passa a ser derivado do Estoque**, não marcado à mão (docs/37 §19; PREP-T10c previa isso "quando holdings tiver dado" — hoje tem).
3. Permissões do docs/12: **adotar é de Admin/Editor; registrar no Estoque é de qualquer morador**.
4. A faixa do World com **o mesmo número para todos** e sem o falso 0.0 no carregamento.
5. A **saída de um morador**: o Admin decide o que fica; o que está nas **mochilas pessoais** vai com a pessoa.

**Nada é desfeito.** `requirements` continua gravando por conta (RLS `profile_id = auth.uid()`); o Plano da casa é uma **leitura**, como o estoque é montado hoje em `loadHouse`.

---

## 2. O que já existe e é reusado

| Peça | Onde | Papel aqui |
|---|---|---|
| Casa | `lib/household.ts` (`getHousehold`) | Contas com `household_status = 'confirmed'` no mesmo círculo. |
| Estoque da casa | `lib/inventory-server.ts` (`loadHouse`, `withStockWrite`) | Itens de todas as contas confirmadas; qualquer morador edita (D-I5). |
| Cobertura | `lib/coverage.ts` (PREP-T06) | `Requirement × Holdings → covered/partial/missing/unknown/not_applicable`; pior-vence; `unknown` nunca sobe para `covered`. |
| Transições | `lib/acquisition.ts` | `proposed → needed → met`, `not_applicable` reversível. |
| Estado da casa nos Sinais | `GET /api/signals/house-state` (SIGNAL-002) | Já lê todas as contas; "a última palavra da casa vale". |
| Papéis | `circle_members.role` (`Admin` / `Editor` / `Viewer`) | Já gravado. Na casa do dono: Paulo Admin, Daniela Editor, Paola Viewer. |
| Mochilas | `locations.holding_id` (INVENTORY-001: "mochila = item + lugar") | A mochila é um item do dono e um lugar ao mesmo tempo. |
| Faixa | `components/world-v2/resting-verdict.ts` | Continua decidindo "o pior dos dois". Muda só **de onde** vem o `checklistPct`. |

---

## 3. Comportamento

### 3.1 O Plano da casa

- O Plano é a união dos `requirements` de **todas as contas confirmadas** da casa.
- Linhas com a mesma chave natural sem a conta — `(resource_key, kit, cenário)` — são **um item só** no Plano.
- O estado de um item que aparece em mais de uma conta segue o SIGNAL-002: **vale a resposta mais recente** (`updated_at`), de qualquer conta, mostrando quem e quando.
- Toda tela que hoje lê o plano da conta (`/preparedness/o-que-falta`, Pilot, World, Sinais) passa a ler o Plano da casa.

### 3.2 Dois tipos de linha no Plano

| Tipo | Exemplo | Como fica "feito" |
|---|---|---|
| **ITEM** — coisa física | lanterna, painel solar, pomada, tanque galvanizado | **Derivado do Estoque**: coberto quando a casa tem o item (§3.3). |
| **AÇÃO** — algo a fazer | "Ativar o compartilhamento de localização da Paola", "Acompanhar a tempestade Cristobal" | Marcado à mão por qualquer morador. Conta na porcentagem do Plano; **não** é item do Estoque (D-P4). |

**Conhecimento não é linha do Plano** (decisão do dono, D-P2). "Como construir uma usina solar" vive no EDU e na base offline. O que entra no Plano são os **materiais** que o conteúdo lista. Aprender não conta como item adquirido.

### 3.3 "Feito" de ITEM vem do Estoque

- O status de um ITEM `needed` passa a `met` **pela cobertura** (`por: 'derived'`, que `lib/acquisition.ts` já prevê), quando `lib/coverage.ts` diz `covered` para os itens da casa sob a Casa (inclui mochilas, ver §3.6).
- Cobertura `partial` (2 de 3 lanternas) mostra "2 de 3" e **não** conta como feito.
- Se o item sai do Estoque (consumido, apagado, levado por quem saiu), o ITEM volta a `needed` sozinho.
- "Tenho" no Sinal (SIGNAL-002) e "Já tenho" no Plano **criam o item no Estoque** em vez de só mudar o status (docs/11: "quando `met` for derivado, a folha do Sinal passa a criar o holding"). Quem não informa quantidade grava 1 unidade.
- (v1.5, achado da HPLAN-T09) **Sem unidade, conta na unidade da raiz** — a mesma que o "Tenho" grava. Vale para a linha do Plano e para o item do Estoque. Nos dados de 2026-11-29 a Loratadine do Paulo (sem unidade) e os remédios da casa (`un`) davam "não dá para medir", e o Plano da casa aparecia em 0% com o remédio em casa. Unidades de medidas diferentes (litros × quilos) continuam sem conversão e nunca contam como coberto.
- `not_applicable` continua sendo decisão manual (de Admin/Editor, §3.4) e tira o item do denominador.

### 3.3a A ligação Plano ↔ Estoque é a **raiz** (v1.1, D-P7)

Achado na HPLAN-T03: itens criados pelo Pilot têm nome livre ("Garantir 7 dias de Loratadine"), e o "feito" de um ITEM vem do Estoque pela `resource_key`. Com nome livre, o item **nunca** ficaria coberto, mesmo com o remédio registrado.

- A **raiz** é o nome canônico de "o que a coisa é", sem marca nem tamanho. Hoje é a `key` de `lib/resource-catalog.ts` (`remedios-reserva`, `pilhas`, `comida`…).
- Todo ITEM do Plano aponta para uma raiz. Um item do Estoque cobre o ITEM quando é da **mesma raiz**.
- **Até o curador existir:** o Pilot e o EDU propõem ITENS já com a raiz do catálogo (HPLAN-T10). Quando não houver raiz que sirva, quem registra a compra escolhe "isto cobre aquele item do Plano", e a ligação fica gravada.
- **Depois:** o curador por LLM (STOCK-ROOT-001, com leitura de código de barras) classifica qualquer entrada na raiz — duas marcas de feijão viram "feijão enlatado" — e amplia o catálogo em árvore. Confiança baixa pergunta; raiz nova passa pela curadoria do dono; remédio sempre confirma; a classificação de um código de barras fica guardada para funcionar offline. **Fora deste spec.**
- As linhas que já existem são ligadas à raiz pela revisão do dono na HPLAN-T03 (`scripts/plan-kind-overrides.json`), nunca por inferência automática.

### 3.3b Tipo e raiz vêm de quem propõe (v1.6, achados da HPLAN-T10)

Achados no código de 2026-11-30: cinco portas gravam no Plano pela mesma rota (`/api/checklist/save-items`): o **Pilot**, o **EDU** ("Salvar no plano"), os **Alertas** ("itens para levar" de uma atividade), o **Debrief da simulação** e o **gerador de kit** (`/api/checklist/generate`). Nenhuma manda o tipo nem a raiz: a chave sai do nome ("comprar-baterias-…") e o tipo cai no padrão do banco, **ITEM**. Resultado: AÇÃO do Pilot ("Acompanhar a tempestade") vira ITEM que nunca fica feito, e ITEM de nome livre nunca é coberto pelo Estoque (E22).

1. **Todo item proposto carrega o tipo** (ITEM ou AÇÃO) e, se ITEM, **a raiz**. Quem escolhe é quem propõe — o "autor" do §1.2 —, nunca o app por nome parecido (D-P7).
2. **Geradores por IA** (Pilot, EDU, gerador de kit): o pedido ao modelo leva a lista das raízes do catálogo (hoje 21) e pede `kind` e `root` em cada item; `root` só pode ser uma raiz da lista ou vazio. O Pilot já devolve `kind: resource | task | plan_review | comms_setup`: `resource` → ITEM, o resto → AÇÃO.
3. **Geradores sem IA** declaram no próprio código: o Debrief já sabe que "Combustível de reserva" é `combustivel`; os Alertas mandam "itens para levar" como ITEM.
4. **O servidor decide a chave**, na mesma regra para todas as portas:
   - AÇÃO → chave do nome (como hoje).
   - ITEM com raiz do catálogo → a chave é a raiz.
   - ITEM sem raiz válida → se o nome **é** o de uma raiz (chave ou nome PT/EN, sem contar acento, maiúscula e o "s" do plural: "Lanterna", "Lanternas", "Água potável", "Pilha"), essa raiz; senão a raiz própria `custom:<nome>` — a mesma chave que o Estoque grava quando alguém registra uma coisa com esse nome. Nome mais específico ("Lanterna de cabeça", "Pilhas recarregáveis AA") **não** liga sozinho: o erro possível é só para o lado seguro ("a casa ainda não tem"), e o "isto cobre" (item 6) corrige com um toque.
   - Sem tipo (cliente antigo em cache): ITEM, com a regra acima. Lado conservador: só fica feito com o Estoque.
   - Raiz inventada pelo modelo (fora da lista) é tratada como vazia.
5. **Mesma chave na casa não duplica** (já é a regra da escrita por chave + kit). Duas propostas de "pilhas" em dias diferentes são um item só.
6. **"Isto cobre aquele item do Plano"** (E23): na folha de registrar no Estoque, além das sugestões do catálogo, aparecem os **ITENS do Plano da casa ainda não cobertos com raiz própria** (`custom:`), com o nome do Plano. Tocar num deles grava o item do Estoque com aquela raiz; a ligação é a própria raiz do item, e o Plano mostra coberto. Itens do Plano com raiz do catálogo não precisam disso: o catálogo já aparece pelo nome.
7. Linhas que já existem não são reclassificadas por esta tarefa (as da casa do dono já foram, na T03).

### 3.4 Quem pode o quê (decisão do dono, D-P1)

| Ação | Admin | Editor | Viewer |
|---|---|---|---|
| Ver o Plano e o Estoque da casa | ✅ | ✅ | ✅ |
| Registrar, editar ou apagar item no Estoque | ✅ | ✅ | ✅ |
| Marcar AÇÃO como feita / desfazer | ✅ | ✅ | ✅ |
| Fazer proposta (pelo Pilot, EDU, Sinal) | ✅ | ✅ | ✅ |
| **Adotar** proposta (`proposed → needed`) | ✅ | ✅ | ❌ |
| Marcar "Não se aplica à casa" / reverter | ✅ | ✅ | ❌ |
| Editar ou apagar linha do Plano | ✅ | ✅ | ❌ |
| Decidir o que fica quando alguém sai (§3.7) | ✅ | ❌ | ❌ |

O Viewer vê o botão "Adotar" desabilitado, com a frase "Quem adota é o Admin ou Editor da casa".

### 3.5 A faixa do World

- `checklistPct` = **(ITENS cobertos + AÇÕES feitas) ÷ (ITENS adotados + AÇÕES adotadas)** do Plano da casa, sem `not_applicable` e sem `proposed`. O mesmo número para todas as contas (D-P4).
- AÇÃO entra **só na porcentagem**: marcar uma AÇÃO como feita **nunca** cria, altera ou apaga item no Estoque, e nunca mexe na autonomia.
- A folha mostra as duas partes separadas, para ninguém confundir fazer com ter: "Itens: 7 de 10 · Ações: 1 de 2".
- **Enquanto a casa não respondeu, a autonomia é `null`**, não 0. A faixa mostra "— · Medindo a casa…" em cor neutra. Se a casa não puder ser lida depois do carregamento, mostra "Autonomia não medida" (o caminho que `restingVerdict` já tem para `null`).
- O fallback para o inventário da própria conta (`/api/inventory`) **sai** da faixa: ele produz um número da conta apresentado como número da casa.

### 3.6 Mochilas pessoais (decisão do dono, D-P3)

- Qualquer morador pode ter **mochilas pessoais**: a mochila é um item **dele** e um lugar (já é assim no INVENTORY-001).
- O que está dentro da mochila de uma pessoa é **dela**: segue com ela se ela sair da casa.
- Enquanto ela mora na casa, a mochila pessoal **conta para a casa** (cobertura e autonomia), como hoje.

### 3.7 Quando alguém sai da casa (decisão do dono, D-P3)

1. No momento em que a conta deixa de estar `confirmed`, o app tira um **retrato** dos itens dela que estavam na **Casa** (fora de mochilas pessoais).
2. Esses itens saem da soma da casa na hora (lado conservador: a autonomia cai, nunca sobe sozinha).
3. O Admin vê "Daniela saiu da casa — 6 itens dela estavam na Casa. O que fica?". Para cada item: **Fica com a casa** ou **Vai com ela**.
4. **Fica com a casa**: o item passa para a conta do Admin que decidiu, na Casa dele, com `updated_by` = Admin. Volta a contar.
5. **Vai com ela**: nada muda; o item continua na conta dela.
6. Itens dentro das mochilas pessoais dela **não aparecem na lista**: vão com ela, sempre.
7. Requisitos da conta que saiu deixam de compor o Plano da casa. Os que ela adotou e a casa ainda precisa, o Admin pode adotar de novo com um toque ("Manter no plano da casa").

### 3.8 O plano antigo do dono

O backfill de agosto (PREP-T10c) copiou o checklist antigo para `requirements`, mas hoje a conta do Paulo tem só 2 linhas, e a tabela congelada `checklists` ainda tem 13 (7 marcadas). Não se sabe se as outras foram apagadas pelo usuário ou por código.

Este spec **não** restaura nada automaticamente. Entrega uma tela única **"Revisar plano antigo"**, só para Admin, que lista as linhas de `checklists` sem correspondente em `requirements`, já separadas em ITEM e AÇÃO, com **Trazer para o plano** ou **Descartar**. Item marcado como "tenho" no antigo, ao ser trazido, pergunta "Ainda tem? Registrar no Estoque".

### 3.8a Como a revisão funciona (v1.4, achados da HPLAN-T08)

Achados nos dados de 2026-11-29: as 13 linhas antigas são da conta do Paulo, todas com nome livre (nenhuma é raiz do catálogo) e sem cenário. 7 estão marcadas: 5 vieram do EDU como "adquira/compre/garanta" e 2 do EDU são conhecimento ("Avoid cars…", "Get behind a sturdy barrier…"). A Loratadine antiga tem outra chave e não casa com a Loratadine que já está no plano.

1. **Quem vê:** só o Admin da casa, e só as linhas **da conta dele**. Conta sem casa (mora sozinha) é Admin de si mesma. Editor e Viewer não veem a entrada; a rota responde 403.
2. **Onde:** na tela do Plano, uma linha "Revisar plano antigo · 13", visível só quando há linhas pendentes. Abre uma lista, uma linha por vez, em português. A lista mostra se a linha estava marcada no antigo ("marcado como tenho/feito").
3. **Pendente** = linha de `checklists` do Admin que (a) não foi revisada e (b) cuja `canonical_key` não está no Plano da casa (em `requirements` de qualquer conta confirmada). A ligação é só pela chave, nunca por nome parecido: a Loratadine antiga aparece, e o Admin descarta.
4. **Trazer para o plano** pede duas escolhas, **sem nada pré-marcado** (o app não adivinha, D-P7):
   - **Item** ou **Ação**. Conhecimento (D-P2) não é item: o Admin traz como Ação ou descarta.
   - Se Item, **a raiz**: uma do catálogo do Estoque ou "Outro nome", que vira a raiz própria `custom:<nome>` (é a mesma chave que o Estoque grava quando alguém registra um item com esse nome).
   - O nome pode ser editado antes de trazer ("Adquira fio de feno de polipropileno para amarrações…" → "Fio de polipropileno").
5. A linha nova é do Admin: `status = needed` (trazer é adotar), quantidade, unidade e nível do antigo, procedência pela regra do backfill (`splitKitType`: `EDU_CONTENT` → EDU, `PILOT_RECOMMENDATION` → PILOT).
6. **Já marcado no antigo:**
   - Item → depois de trazer, pergunta "Ainda tem? Registrar no Estoque". Sim = a mesma escrita do "Já tenho" (§4.3): cria 1 unidade no Estoque, na Casa do Admin. Não = fica "a casa ainda não tem".
   - Ação → pergunta "Já foi feita?". Sim = `done`. Não = fica a fazer.
7. **Descartar** só grava a revisão: nada vai para o Plano nem para o Estoque, e a linha não volta mais.
8. `checklists` **nunca** é alterada (regra 9). A revisão fica numa tabela própria (§4.7).
9. Linha trazida que depois é apagada do Plano **não** volta para a revisão: já foi revisada.

---

## 4. Data Contract

### 4.1 Migração (aditiva)

```sql
-- Tipo da linha do Plano (§3.2)
ALTER TABLE requirements
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'ITEM'
  CHECK (kind IN ('ITEM','ACTION'));

-- Retrato da saída (§3.7)
CREATE TABLE IF NOT EXISTS household_departure_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id     uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  departed_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  holding_id    uuid NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
  label         text NOT NULL,          -- retrato: o nome no momento da saída
  quantity      numeric NOT NULL,
  unit          text,
  decision      text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','stays','goes')),
  decided_by    uuid REFERENCES profiles(id),
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (departed_id, holding_id)
);
ALTER TABLE household_departure_items ENABLE ROW LEVEL SECURITY;
-- Sem policy para anon/authenticated: só service role, depois de conferir que quem pede é Admin do círculo.
```

A classificação ITEM/AÇÃO das linhas existentes é feita por script **a seco por padrão** (`--apply` escreve), com a lista para o dono revisar antes. Regra do script: `resource_key` que existe no catálogo de recursos do Estoque → ITEM; o resto → ACTION.

`docs/06` e `docs/37` §17–§19 citam `kind` e `household_departure_items` no mesmo PR da migração.

### 4.2 `GET /api/plan`

Autenticado. Service role **só** depois de montar a casa por `getHousehold` (mesma regra do D-123).

```json
{
  "known": true,
  "pct": 67,
  "items": [
    {
      "key": "lanterna",
      "kind": "ITEM",
      "label": "Lanternas, uma por pessoa",
      "status": "met",
      "coverage": { "state": "covered", "have": 3, "need": 3 },
      "by": { "name": "Daniela", "isMe": false },
      "updatedAt": "2026-11-28T18:00:00Z",
      "provenance": "PROTOCOL"
    }
  ],
  "itemsDone": 7, "itemsTotal": 10,
  "actionsDone": 1, "actionsTotal": 2,
  "proposals": 4,
  "myRole": "Admin"
}
```

`known: false` quando a casa não pôde ser lida; nesse caso `pct` e `items` vêm `null`, nunca vazios.

### 4.3 Escritas no Plano

| Rota | Quem | Faz |
|---|---|---|
| `POST /api/plan/{key}/adopt` | Admin, Editor | `proposed → needed` |
| `POST /api/plan/{key}/not-applicable` e `.../reopen` | Admin, Editor | `not_applicable` ↔ `needed` |
| `PATCH /api/plan/{key}` / `DELETE` | Admin, Editor | editar / apagar |
| `POST /api/plan/{key}/done` e `.../undone` | qualquer morador | só AÇÃO; ITEM responde 422 |
| `POST /api/plan/{key}/have` | qualquer morador | só ITEM: cria o item no Estoque via `withStockWrite` |

Respostas: 200 com o novo estado do item; 401 sem login; 403 papel sem permissão; 404 chave fora do Plano da casa; 422 tipo errado; 503 casa não lida.

A escrita grava sempre na linha **da conta de quem age** (cria se não existir), nunca na linha de outra conta, como o SIGNAL-002 §5.3. A leitura junta.

### 4.3a Onde cada escrita grava (v1.3, achados da HPLAN-T06)

- **Estado e edição** gravam na linha **de quem age** (cria se não existir, copiando o item da casa). Como a casa lê a linha mais recente, a última palavra aparece com o nome certo ("marcado por Paola").
- **Apagar** tira o item do Plano da casa: apaga a linha de **todas** as contas (só Admin/Editor). Apagar só a própria linha deixaria o item vivo pela linha de outra conta. É o mesmo princípio do D-I5 (a casa toda edita o estoque).
- **Editar o nome não muda a raiz** (`resource_key`). Antes, renomear recalculava a chave pelo nome e desligava o item do Estoque (D-244).
- **"Tenho" de ITEM** cria o item no Estoque (1 unidade sem quantidade informada), com a casa inteira travada, como o "Tenho" do Sinal. "Ainda não tenho" com item na casa responde 409 com os itens — remover do estoque é sempre explícito.
- **Viewer que salva ou gera checklist** (save-items, generate) cria só **propostas**, e só de itens que o Plano da casa ainda não tem: a linha dele, sendo a mais recente, rebaixaria um item adotado.
- **Rotas legadas:** o `id` de `/api/checklist` passa a ser a chave do item no Plano (codificada); uuid de linha antigo, de resposta em cache, continua aceito se a linha for da casa.

### 4.4 `/api/checklist` continua

> **v1.2 (HPLAN-T05):** `/api/checklist` passa a servir a casa **na T06, junto com as escritas**. Achado na implementação: as telas que leem `/api/checklist` escrevem pelo `id` da linha (`toggle`, `PATCH`, `DELETE`); servir linhas de outras contas antes de as escritas respeitarem papéis faria o toque da Daniela numa linha do Paulo falhar na RLS. Na T05 só o World lê o Plano da casa, por `GET /api/plan`.

A rota mantém a forma da resposta (telas legadas) e passa a servir o Plano da casa. `kit_type` sintetizado continua.

### 4.5 Saída

- `GET /api/household/departures` (Admin): itens `pending` do círculo.
- `POST /api/household/departures/{id}` `{ "decision": "stays" | "goes" }` (Admin).
- O retrato é gravado no mesmo caminho que hoje chama `beginCoverageChange` / `endCoverageChange` quando a conta deixa a casa.

### 4.7 Revisão do plano antigo (v1.4)

```sql
CREATE TABLE IF NOT EXISTS legacy_plan_reviews (
  checklist_id  uuid PRIMARY KEY REFERENCES checklists(id) ON DELETE CASCADE,
  profile_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  decision      text NOT NULL CHECK (decision IN ('brought','discarded')),
  plan_key      text,                    -- a chave do Plano criada ao trazer (resource_key|kit|cenário)
  decided_by    uuid NOT NULL REFERENCES profiles(id),
  decided_at    timestamptz NOT NULL DEFAULT now(),
  CHECK ((decision = 'brought') = (plan_key IS NOT NULL))
);
ALTER TABLE legacy_plan_reviews ENABLE ROW LEVEL SECURITY;
-- Sem policy; REVOKE de anon/authenticated. Só service role, depois de conferir que quem pede é Admin (§3.8a.1).
```

- `GET /api/plan/legacy` → `{ items: [{ id, label, kind_hint: null, wasMarked, tier, quantity, unit, source: 'EDU'|'PILOT'|'MANUAL' }], roots: [catálogo] }`. 403 para não-Admin.
- `POST /api/plan/legacy/:id` com `{ action: 'bring', kind, root?, label? }` ou `{ action: 'discard' }`.
  - `bring` sem `kind`, ou ITEM sem raiz, ou raiz fora do catálogo e sem `custom:` → 422.
  - Linha já revisada → 409 "Já revisada". Linha de outra conta → 404.
  - Se a chave escolhida **já está no Plano da casa** (ex.: Loratadine → `remedios-reserva`), nada é criado: a revisão grava `brought` com a chave existente e a resposta diz "Já está no plano da casa".
  - **Uma transação só** (função `bring_legacy_plan_row`, executável só pelo service role): a revisão e a linha do Plano entram juntas ou nenhuma entra. Linha do Plano que falha não deixa a revisão gravada (o Admin tenta de novo).
  - **Unidade do Item:** a do antigo se a raiz aceita; senão a primeira unidade da raiz, a mesma que "Ainda tem? Sim" grava no Estoque. Unidade nula numa raiz consumível deixaria a cobertura em `unknown` e o item nunca coberto (achado da revisão do PR #45).
  - A resposta de `bring` devolve a `key` do Plano; a pergunta "Ainda tem?"/"Já foi feita?" usa as escritas que já existem (`have` / `done` em `/api/plan/:key/:op`).

### 4.8 Escrita por proposta (v1.6)

`POST /api/checklist/save-items` (e as linhas do `/api/checklist/generate`) aceitam por item:

```json
{ "name": "Comprar baterias AA", "tier": "ESSENTIAL", "quantity": 1, "unit": null,
  "kind": "ITEM", "root": "pilhas" }
```

- `kind` ausente = ITEM; `root` ausente, vazia ou fora do catálogo = sem raiz.
- A função pura `proposalKey({ name, kind, root })` → `{ resourceKey, kind }` (§3.3b.4) é a única regra; `requirementRowFor` grava `kind` (só quando veio: escrita que não diz o tipo não mexe no gravado).
- A unidade do ITEM passa por `proposalUnit`: o gerador escreve "litros"/"unidade", a raiz aceita "L"/"un". Sinônimo reconhecido vira a unidade da raiz; qualquer outra unidade fica como veio, e a cobertura diz "não dá para medir", nunca "coberto" (anular faria "3 dias" de comida virar 3 g, achado da revisão do PR #47). Nunca troca de medida: 6 "litros" nunca vira 6 "gal".
- Item ligado ao Estoque guarda o **total** que a casa precisa, nunca o que faltou: o que já existe no Estoque cobriria a falta (Debrief: água em litros do cenário inteiro; comida em dias-pessoa).
- A folha do Estoque lê os ITENS `custom:` não cobertos de `GET /api/plan` (já existe); nenhuma rota nova.

### 4.6 Funções puras (com teste)

- `housePlan(rowsPorConta, holdingsDaCasa, papeis, me)` → itens do Plano, `pct` (ITENS + AÇÕES), `itemsDone/itemsTotal`, `actionsDone/actionsTotal`.
- `derivedStatus(requirement, coverage)` → `met` / `needed` (nunca mexe em `not_applicable` nem em `proposed`).
- `canDo(role, action)` → a tabela do §3.4, uma cópia só.
- `departureSnapshot(holdings, locations, departedId)` → os itens na Casa fora de mochilas pessoais.

---

## 5. Regras de Negócio

1. **Um Plano por casa.** Todas as contas confirmadas leem o mesmo Plano e a mesma porcentagem.
2. **Escrita na própria conta, leitura somada.** Ninguém escreve na linha de outra conta (RLS). A casa enxerga junto porque a leitura soma.
3. **"Feito" de ITEM é fato do Estoque.** Ninguém marca ITEM como feito à mão; quem tem a coisa registra a coisa.
4. **Adotar é decisão; registrar é fato.** Decisão é de Admin/Editor; fato é de qualquer morador.
5. **Conhecimento não é item.** Lição aprendida não entra no Plano nem no Estoque.
6. **Não medido não é zero.** A faixa nunca mostra número antes da casa responder.
7. **A autonomia nunca sobe sozinha.** Saída de morador tira os itens dele da soma antes de o Admin decidir.
8. **Mochila pessoal é da pessoa.** Vai com ela; a casa não fica com o que está dentro.
9. **Nada é apagado por migração.** `checklists` continua congelada; o plano antigo volta só pela revisão do Admin.

---

## 6. Interface

- Mesma linguagem visual das telas atuais; nenhum redesenho entra aqui.
- Cada linha do Plano mostra quem registrou e quando ("Registrado por Daniela, há 2 dias").
- ITEM mostra a cobertura em palavras: "A casa tem 3 de 3", "A casa tem 2 de 3", "A casa ainda não tem".
- Botões com 56 px de altura no mínimo, texto de 17 px ou mais ("precisa respirar").
- Faixa no carregamento: "— · Medindo a casa…", sem vermelho.

---

## 7. Edge cases

| # | Situação | Comportamento |
|---|---|---|
| E1 | Paulo e Daniela têm a mesma lanterna no Plano, cada um na sua conta | Um item só no Plano; estado = o mais recente. |
| E2 | Daniela registra 3 lanternas no Estoque | O ITEM "lanterna" fica `met` para as três contas, sem ninguém marcar nada. |
| E3 | Paola (Viewer) toca em "Adotar" | Botão desabilitado; a rota responde 403 se chamada direto. |
| E4 | Paola registra um painel solar no Estoque | Permitido; o ITEM fica coberto para a casa. |
| E5 | A casa tem 2 de 3 lanternas | "2 de 3", não conta como feito na porcentagem. |
| E6 | Uma lanterna é apagada do Estoque | O ITEM volta a `needed` na próxima leitura. |
| E7 | Plano só com AÇÕES (nenhum ITEM adotado) | `pct` = AÇÕES feitas ÷ AÇÕES adotadas. O Estoque e a autonomia não mudam. |
| E8 | Plano vazio (nada adotado) | `pct` = `null`; a faixa não usa o plano para decidir, sem rebaixar a casa para "atenção" por 0%. Hoje 0 itens vira 0% — é o caso da Daniela. |
| E20 | Paulo marca "Encher o tanque do carro" como feita | A porcentagem da casa sobe para as três contas; nenhuma linha de `holdings` é criada; a autonomia não muda. |
| E21 | Uma AÇÃO feita é desmarcada | A porcentagem volta; o Estoque continua igual. |
| E9 | `/api/household` ainda não respondeu | Faixa: "— · Medindo a casa…". |
| E10 | `/api/household` falhou (rede, 401, 503) | Faixa: "Autonomia não medida". Nunca o inventário da conta. |
| E11 | Daniela sai da casa com 6 itens na Casa e 1 mochila pessoal com 8 itens | O Admin vê só os 6. A mochila e os 8 vão com ela. A autonomia cai na hora. |
| E12 | Admin decide "Fica com a casa" para a água dela | O item passa para a conta do Admin, na Casa dele; a autonomia volta a contar essa água. |
| E13 | Quem saiu volta a confirmar a casa antes da decisão | Os `pending` dela somem da lista; os itens voltam a contar porque a conta voltou. |
| E14 | Dois Admins decidem o mesmo item ao mesmo tempo | Vale a primeira gravação; a segunda recebe 409 "Já decidido por <nome>". |
| E15 | Requisito `proposed` vindo do Pilot | Aparece em "Propostas", fora da porcentagem, até alguém com papel adotar. |
| E16 | "Tenho" no Sinal para um ITEM | Cria o item no Estoque (1 unidade se não houver quantidade); o Sinal e o Plano mostram coberto. |
| E17 | Item antigo da `checklists` sem correspondente | Só aparece em "Revisar plano antigo", para Admin. |
| E18 | Conta sem casa (mora sozinha) | O Plano da casa é o plano dela; tudo igual a hoje. |
| E22 | ITEM de nome livre do Pilot ("Garantir 7 dias de Loratadine") | Sem raiz, nunca seria coberto. Linhas existentes: ligadas à raiz pelo dono (HPLAN-T03). Novas: o Pilot propõe já com a raiz (HPLAN-T10). |
| E23 | Compra registrada sem raiz que sirva | Quem registra escolhe qual ITEM do Plano ela cobre; a ligação fica gravada. |
| E24 | Admin traz a Loratadine antiga e escolhe a raiz `remedios-reserva`, que já está no Plano | Nada é criado; a linha some da revisão; aviso "Já está no plano da casa". |
| E25 | Dois toques no mesmo "Trazer" (rede lenta) | A primeira gravação vale; a segunda recebe 409 e nenhuma segunda linha é criada. |
| E26 | Admin traz "Avoid cars, mobile homes…" | Só pode vir como Ação ou ser descartada se ele escolher; o app não sugere Item. |
| E27 | Daniela (Editor) abre `/api/plan/legacy` | 403; a entrada não aparece na tela dela. |
| E28 | Linha antiga marcada como "tenho" trazida como Item, e o Admin responde "Não" a "Ainda tem?" | O Item entra como "a casa ainda não tem"; nada no Estoque. |
| E29 | Pilot propõe "Acompanhar atualizações da tempestade" (`kind: task`) | Entra como AÇÃO; marcada à mão; nunca vira item do Estoque. |
| E30 | Pilot propõe "Comprar baterias AA" com `root: pilhas` | Entra como ITEM `pilhas`; fica coberto quando a casa tem pilhas. |
| E31 | O modelo devolve `root: "feijao-enlatado"` (fora da lista) | Tratado como sem raiz: `custom:comprar-feijao…`, ou a raiz do catálogo se o nome for exatamente o dela. |
| E32 | Alguém registra "Fio de polipropileno 50 m" no Estoque e toca em "Cobre: Fio de polipropileno" do Plano | O item do Estoque grava a raiz `custom:fio-de-polipropileno`; o Plano mostra coberto. |
| E33 | Proposta de "Lanterna" quando a casa já tem "Lanternas, uma por pessoa" (`lanterna`) | Mesma chave: não duplica. |
| E19 | Mesma chave como ITEM numa conta e AÇÃO em outra | Vale o `kind` da linha mais recente; o script de classificação lista o conflito para o dono. |

---

## 8. Critérios de Aceitação

1. Com Paulo, Daniela e Paola confirmados, `GET /api/plan` devolve **o mesmo `pct` e os mesmos itens** para as três contas.
2. Com os dados de 2026-11-28, a faixa do World mostra **a mesma coisa** (o mesmo lado — casa ou clima — e o mesmo número) nas três contas.
3. Registrar 3 lanternas no Estoque pela conta da Daniela deixa o ITEM "lanterna" `met` na leitura das três contas, sem nenhum toque no Plano.
4. Apagar uma das 3 lanternas mostra "2 de 3" e o ITEM sai da contagem de feitos.
5. Viewer chamando `adopt`, `not-applicable`, `PATCH` ou `DELETE` recebe 403 e nada é gravado.
6. Viewer chamando `have` num ITEM cria o item no Estoque e recebe 200.
7. `done` num ITEM responde 422; `have` numa AÇÃO responde 422.
8. Plano vazio: `pct = null` e a faixa **não** entra em "atenção" por causa do plano. Plano com 7 de 10 ITENS cobertos e 1 de 2 AÇÕES feitas: `pct = 67` (8 ÷ 12, arredondado) nas três contas.
9. Antes de `/api/household` responder, a faixa mostra "Medindo a casa…" e **nunca** "0.0 dias".
10. Com `/api/household` falhando, a faixa mostra "Autonomia não medida" e não lê `/api/inventory`.
11. Quando uma conta deixa a casa, os itens dela na Casa saem da autonomia na mesma requisição, e os itens das mochilas pessoais dela não aparecem na lista do Admin.
12. "Fica com a casa" transfere o item para a conta do Admin e a autonomia volta a contar; "Vai com ela" não muda nenhuma linha de `holdings`.
13. Só o Admin vê e decide a lista de saída; Editor e Viewer recebem 403.
14. "Revisar plano antigo" lista exatamente as linhas de `checklists` do Admin sem correspondente em `requirements`, e nenhuma linha é criada sem o toque dele.
15. `/api/checklist` mantém a forma da resposta e passa a servir o Plano da casa (telas legadas não quebram).
16. A migração roda duas vezes sem erro e não altera nenhuma linha existente; o script de classificação roda a seco por padrão.
17. `docs/06`, `docs/37` §17–§19 e `docs/12` (tabela de incrementos) atualizados no mesmo PR da migração.
18. Marcar ou desmarcar uma AÇÃO muda o `pct` e **não** cria, altera nem apaga nenhuma linha de `holdings`, nem muda `autonomyDays`.
19. (v1.4) Trazer uma linha cria **exatamente uma** linha em `requirements` da conta do Admin, com o tipo e a raiz que ele escolheu, e grava a revisão; descartar grava só a revisão. Nenhuma linha de `checklists` muda.
20. (v1.4) Linha revisada (trazida ou descartada) nunca mais aparece na revisão, mesmo se a linha do Plano for apagada depois.
21. (v1.4) "Ainda tem? Sim" cria 1 unidade no Estoque e o Item fica coberto; "Já foi feita? Sim" marca a Ação; "Não" não escreve nada além da linha do Plano.
22. (v1.4) A migração `legacy_plan_reviews` roda duas vezes sem erro, sem policy para `anon`/`authenticated`.
23. (v1.6) As cinco portas (Pilot, EDU, Alertas, Debrief, gerador de kit) gravam `kind` em toda linha nova; nenhuma AÇÃO nova entra como ITEM.
24. (v1.6) ITEM proposto com raiz do catálogo grava `resource_key` = a raiz; sem raiz válida grava a raiz do catálogo de nome idêntico ou `custom:<nome>`; nunca a chave livre do nome.
25. (v1.6) Raiz fora do catálogo vinda do modelo nunca é gravada.
26. (v1.6) Na folha do Estoque, tocar num ITEM `custom:` do Plano grava o item com essa raiz, e o Plano da casa o mostra coberto na leitura seguinte, nas três contas.

---

## 9. Decisões do dono

| # | Pergunta | Decisão (2026-11-28) |
|---|---|---|
| D-P1 | Viewer pode registrar no Estoque? | **Sim.** Adotar continua sendo de Admin/Editor. |
| D-P2 | Conhecimento aprendido conta como item? | **Não.** Não é bem palpável; pode estar na base offline, mas não conta como item adquirido. |
| D-P3 | O que acontece quando alguém sai da casa? | **O Admin decide** o que fica. O que está nas **mochilas pessoais** da pessoa segue com ela. |
| D-P4 | AÇÕES entram na porcentagem da faixa? | **Sim, só na porcentagem.** AÇÃO não é item do Estoque. |
| D-P5 | Item que "fica com a casa" vai para a conta de quem? | **Do Admin** que decidiu. |
| D-P6 | O plano antigo (13 itens) volta como? | **Revisão um a um**, na tela "Revisar plano antigo". |
| D-P8 | (v1.4, aprovada em 2026-11-29) Como a revisão do plano antigo grava? | Tabela própria `legacy_plan_reviews`; trazer pede Item/Ação e raiz, sem pré-marcar; linha marcada no antigo pergunta "Ainda tem?"/"Já foi feita?". |
| D-P9 | (v1.6, aprovada em 2026-11-30) Quem dá o tipo e a raiz de um item proposto? | Quem propõe (o modelo, escolhendo da lista do catálogo, ou o código do gerador). O servidor só aceita raiz do catálogo; sem raiz, nome idêntico ao do catálogo ou `custom:`. Nome idêntico ao do catálogo, sem contar acento, maiúscula e plural, liga sozinho (melhor experiência: "Lanterna" encontra as lanternas que a casa já tem). Sem tipo = ITEM. No Estoque, "Cobre: <item do Plano>" liga a compra a um item `custom:`. |
| D-P7 | Como um item de nome livre se liga ao Estoque? (2026-11-29) | Pela **raiz**. Hoje, a raiz do catálogo; depois, o curador por LLM do STOCK-ROOT-001 (com código de barras). As 2 linhas do Paulo foram ligadas à mão: Loratadine → `remedios-reserva`, baterias → `pilhas`, ambas ITEM. |

Todas as perguntas respondidas. Spec aprovado como **Ready** pelo dono em 2026-11-28 (D-243).

---

## 10. Fora do Escopo

- O curador por LLM e a leitura de código de barras (STOCK-ROOT-001): a classificação de qualquer entrada numa raiz, o catálogo em árvore e a curadoria de raízes novas.
- Registrar conhecimento ou habilidade da casa ("a Daniela sabe purificar água").
- Notificar a casa quando alguém registra, adota ou sai.
- Histórico de aquisições na linha do tempo (HOLDING-HISTORY-001).
- Mudar papéis (Admin/Editor/Viewer) ou a tela de Círculos.
- Redesenho visual das telas do Plano (vai com a frente do tema claro).
- Aposentar `checklists` (PREP-T10e continua pendente).

---

## 11. Tarefas

| Task | Entrega |
|---|---|
| HPLAN-T01 | Faixa sem falso 0.0 (§3.5, E9–E10, CA 9–10). Independe do resto; pode ir primeiro. |
| HPLAN-T02 | Migração `kind` + `household_departure_items` + docs 06/37/12 |
| HPLAN-T03 | Script de classificação ITEM/AÇÃO (a seco → revisão do dono → `--apply`) |
| HPLAN-T04 | Funções puras (§4.6) com testes |
| HPLAN-T05 | `GET /api/plan`; World lendo o `pct` da casa (v1.2: `/api/checklist` e Pilot passam para a T06) |
| HPLAN-T06 | Escritas do Plano com papéis (§4.3) e "Tenho" criando item no Estoque; `/api/checklist` e o Pilot passam a servir o Plano da casa |
| HPLAN-T07 | Saída de morador (§3.7, §4.5) |
| HPLAN-T08 | "Revisar plano antigo" (§3.8, §3.8a, §4.7, E24–E28, CA 19–22) — migração `legacy_plan_reviews` |
| HPLAN-T09 | Conferência nas três contas da casa do dono; critérios 1–18 |
| HPLAN-T10 | As cinco portas mandam tipo e raiz; "isto cobre aquele item" no registro da compra (§3.3a, §3.3b, §4.8, E22–E23, E29–E33, CA 23–26) |

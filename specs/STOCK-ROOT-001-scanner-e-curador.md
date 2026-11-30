# SPEC — STOCK-ROOT-001: Scanner de produtos e curador da raiz
Version: 1.6 | Status: **Ready** (aprovado pelo dono em 2026-11-30, D-247; v1.1 detalha §4.4 na ROOT-T02, D-248; v1.2 detalha §4.5 na ROOT-T03, D-249; v1.3 detalha §4.6 na ROOT-T04, D-250; v1.4 detalha §4.7 na ROOT-T05, D-251; v1.5 detalha §4.8 na ROOT-T06, D-252; v1.6 reforça o aviso de leitura no iPhone, D-253) | Author: Paulo Neto
Depende de: INVENTORY-001 (estoque único), HOUSEHOLD-PLAN-001 v1.6 (§3.3a raiz, §3.3b tipo e raiz na origem, D-P7, D-P9)

> Regra 3: os edge cases estão aqui (§7) e não devem ser descobertos no código.
> Regra 4: se a implementação revelar algo que este spec não cobre, **pare** e atualize o spec antes de continuar.

---

## 1. Objetivo

### 1.1 O problema

Registrar o Estoque hoje é digitar: nome, quantidade, unidade, lugar. Depois de uma compra de mercado são 20 itens digitados, e cada nome livre ("Feijão Camil 1 kg") vira um item que nada no app reconhece. O dono quer (2026-11-29, D-P7):

- **escanear o código de barras quando a coisa entra e quando sai**;
- que duas marcas de feijão sejam **a mesma coisa** para o app — a **raiz** ("feijão enlatado"), não a marca;
- que um **curador por IA** classifique qualquer produto na raiz, e que isso também sirva para itens de nome livre.

### 1.2 O que este spec entrega

1. Uma **folha de scanner** que cobre a tela inteira, por cima do Estoque, para ler códigos **em sequência**, com **Entrada** e **Saída**.
2. A cadeia que transforma um código em produto: **memória da casa → memória do EOS → bancos públicos → curador por IA → pergunta à pessoa**.
3. A **memória do EOS**: código → produto → raiz, **compartilhada entre as famílias**, sem nenhum dado de quem escaneou.
4. O **curador**: decide a raiz de um produto, com confiança; pergunta quando tem dúvida; **remédio sempre confirma**.

---

## 2. Decisões do dono (2026-11-30)

| # | Pergunta | Decisão |
|---|---|---|
| D-S1 | Popup pequeno ou tela cheia? | **Folha de tela cheia** por cima do Estoque, aberta por ícone; fecha arrastando para baixo ou no X. |
| D-S2 | Um produto por vez ou em sequência? | **Em sequência**, com uma lista ("carrinho") embaixo da câmera; **Concluir** grava tudo de uma vez. |
| D-S3 | Saída: tira 1 direto ou pergunta? | **Tira 1 direto**, com o número editável na lista antes de concluir. |
| D-S4 | Para onde vai o que entra? | **Casa** por padrão; o lugar (mochila, carro) é trocável no topo da folha, antes ou durante a leitura. |
| D-S5 | A memória código → produto é de quem? | **Compartilhada entre todas as famílias do EOS**, guardando só código, produto e raiz — nunca quem escaneou, quanto tem ou onde mora. |
| D-S6 | Quando o curador grava sozinho? | Com **confiança ≥ 0,85** e não sendo remédio. Abaixo disso, pergunta. |
| D-S7 | Foto do produto? | **Só comida, do Open Food Facts**, guardando apenas o **link** (nunca cópia do arquivo) e com o crédito visível ("Foto: Open Food Facts", CC BY-SA). UPCitemdb (fotos de lojas, licença não aberta) e openFDA (sem foto): **ícone do tipo de item**, como o Estoque já faz. Sem rede: ícone, ou a foto se já estiver no cache do aparelho. |
| D-S8 | Produto sem código de barras? | **Buscar pelo nome** dentro do scanner: catálogo → memória do EOS → "Buscar mais" nos bancos abertos → "Usar este nome" pelo curador (§3.10). |

---

## 3. Comportamento

### 3.1 Onde o scanner abre

- **Ícone de scanner no topo do Estoque** (uso principal: chegou da compra).
- **Botão "Escanear"** dentro da folha "Novo item".
- (Fora deste spec, registrado para depois: o "Já tenho" de um item do Plano abrir o scanner já sabendo o item.)

### 3.2 A folha do scanner, de cima para baixo

1. **Topo:** `Entrada | Saída` (começa em Entrada), o **lugar** ("Casa ▾") e o X.
2. **Câmera** ocupando a maior parte da tela, com a moldura do código e o botão da **lanterna** do celular.
3. **A cada leitura:** bip curto + vibração; o produto entra na **lista** embaixo.
4. **Lista:** uma linha por produto lido — a foto (D-S7) ou o ícone do tipo, nome, marca, a raiz em que ele conta ("→ Comida não perecível · feijão"), quantidade com −/+. Ler o mesmo código de novo soma 1 na mesma linha.
5. **Rodapé:** "Concluir (N)" grava tudo; "Digitar o código" e **"Sem código? Buscar pelo nome"** (§3.10), que põe o produto achado na mesma lista.

Botões com 56 px e texto de 17 px no mínimo (mesma regra do HOUSEHOLD-PLAN-001 §6).

### 3.3 O que cada leitura mostra na lista

| Situação | Linha na lista |
|---|---|
| Código que a casa ou o EOS já conhece | Entra pronto, sem rede. |
| Código novo, curador com confiança alta | Entra pronto com a raiz escolhida; tocar na raiz troca. |
| Código novo, curador em dúvida | "Confirme o que é" com 2–3 opções de raiz + "Outra". Não grava até a pessoa escolher. |
| Remédio | **Sempre** "Confirme o que é", mesmo com confiança alta. |
| Nenhum banco conhece o código | "Não conheço este código — qual o nome?" (um campo); o curador classifica o nome. |
| Sem internet e código novo | "A classificar" — fica na lista; resolve quando a rede voltar. Concluir grava o que está pronto e mantém os pendentes na folha. |

### 3.4 Entrada

- Cada linha vira um item do Estoque **da conta de quem escaneou**, no lugar escolhido, com a raiz, o nome do produto e o código.
- **Comida:** a quantidade é o **peso da embalagem** que o banco informa (ex.: 1 kg) × a quantidade da linha, com o tipo de comida que o curador deu (feijão, arroz, enlatado…) — é o que alimenta a estimativa de refeições do INVENTORY-001 (D-I6). Sem peso conhecido, a linha pede o peso.
- **Água:** o volume da embalagem (ex.: 1 gal) × a quantidade.
- **Os demais:** unidades.
- Se a casa já tem um item **do mesmo código no mesmo lugar e da mesma conta**, a entrada **soma** nele em vez de criar outro.

### 3.5 Saída

- Ler um código em Saída tira **1 embalagem** (D-S3) do item da casa com **o mesmo código** no lugar escolhido.
- Sem item com esse código no lugar, procura em toda a casa; se houver mais de um, a linha pergunta "De onde saiu?" com os lugares.
- Sem nenhum item com esse código, procura pela **mesma raiz** ("Saiu do feijão da Casa?") — nunca tira sem confirmar.
- A quantidade nunca fica negativa: tirar mais do que há zera o item e avisa.
- Item que chega a zero continua no Estoque com 0 (o INVENTORY-001 já trata zero como "acabou"), para a pessoa ver o que acabou.

### 3.6 A cadeia de resolução de um código

1. **Memória da casa** (`household_product_choices`, §4.1): se alguém da casa já corrigiu a raiz deste código, vale a correção da casa.
2. **Memória do EOS** (`product_codes`): código já classificado por alguma família.
3. **Bancos públicos**, nesta ordem, até um responder:
   - **Open Food Facts** (alimentos; gratuito, sem chave; exige crédito e User-Agent descritivo; licença ODbL);
   - **openFDA NDC** (remédios dos EUA; o código de barras de remédio com NDC começa com 3/03);
   - **UPCitemdb** (outros produtos; plano gratuito de 100 consultas/dia, 6/min).
4. **Curador por IA** (§3.7) com o nome, a marca e as categorias que o banco devolveu.
5. **Pergunta à pessoa:** nome (e opcionalmente foto, fora deste spec) → curador.

Cada resultado novo é gravado na memória do EOS para que a próxima leitura, de qualquer família, pare no passo 2.

### 3.7 O curador

- Recebe: nome, marca, categorias, quantidade da embalagem, e a **lista das raízes do catálogo** (`rootListForPrompt`).
- Devolve: `root` (uma raiz do catálogo **ou** uma raiz própria genérica, sem marca e sem tamanho — "feijão enlatado", "fio de nylon"), `generic_name`, `food_type` (só comida), `confidence` (0–1), `is_medicine`.
- **Raiz própria genérica** vira `custom:<nome genérico>`: duas marcas de feijão enlatado viram a mesma `custom:feijao-enlatado`… **mas** feijão é comida, então a raiz é `comida` com `food_type` e o nome genérico guardado à parte (§4.1) — a raiz própria só existe quando nenhuma raiz do catálogo serve.
- Raiz fora do catálogo que não seja genérica (com marca, com tamanho) é recusada pelo servidor e a linha pede confirmação.
- **Confiança alta** = `confidence ≥ 0.85` e não é remédio → entra pronto. Abaixo disso, ou remédio → "Confirme o que é".
- O curador **nunca** decide sozinho que algo é remédio "não remédio": `is_medicine` vindo do openFDA ou do curador basta para pedir confirmação.

### 3.8 A memória do EOS é compartilhada, mas protegida

- Guarda **só**: código, nome do produto, marca, tamanho da embalagem, raiz, tipo de comida, nome genérico, origem (qual banco / curador / pessoa) e quantas casas confirmaram.
- **Nunca** guarda conta, casa, lugar, quantidade que alguém tem, nem data por pessoa.
- **Correção de uma casa vale para a casa na hora** (`household_product_choices`). A entrada compartilhada só muda quando **2 casas diferentes** corrigirem para a mesma raiz — uma pessoa sozinha não consegue "envenenar" a memória de todos.
- Remédio confirmado por uma casa não vira confirmação para as outras: cada casa confirma o seu (segurança acima de conveniência).

### 3.9 Item sem código e nome livre

O mesmo curador classifica **nomes livres** (D-P7): quando alguém registra "Fio de polipropileno 50 m" na folha Novo item sem escolher sugestão, o curador propõe a raiz ("fio/corda" → `custom:corda`) e a folha mostra "Conta como: corda ✕". A pessoa aceita ou troca. Sem rede, grava como hoje (`custom:<nome>`).

### 3.10 Produto sem código de barras: buscar pelo nome

Arroz a granel, feijão de feira, remédio fracionado, ferramenta antiga, coisa feita em casa. A pessoa digita o nome ("feijão carioca") e a folha mostra resultados **em três grupos, nesta ordem**:

1. **Do catálogo do EOS** — as raízes ("Comida não perecível", "Lanterna"…), sempre disponíveis, sem rede.
2. **Produtos que o EOS já conhece** — da memória compartilhada (`product_codes`), pelo nome e pela marca ("Feijão Carioca Kicaldo 1 kg"). Funciona sem rede para o que está em cache.
3. **Busca nos bancos abertos** — só com rede, só quando a pessoa toca em "Buscar mais" (a busca por texto dos bancos é mais lenta e tem limite: Open Food Facts pede no máximo ~10 buscas/min; UPCitemdb grátis, 20 buscas/dia).

Tocar num resultado põe o produto na lista do carrinho como se tivesse sido escaneado (com raiz, tamanho da embalagem e tipo de comida). Nenhum resultado serve → **"Usar este nome"**: o curador classifica o nome (§3.9) e a linha entra com a raiz proposta, que a pessoa confirma ou troca. Item sem código não grava `barcode`; na Saída, ele é achado pela raiz e pelo lugar (§3.5).

---

## 4. Data Contract

### 4.1 Migração (aditiva, idempotente)

```sql
-- Memória do EOS: código → produto → raiz (compartilhada, sem dado pessoal; §3.8)
CREATE TABLE IF NOT EXISTS product_codes (
  code            text PRIMARY KEY,                 -- GTIN normalizado para 14 dígitos
  name            text NOT NULL,
  brand           text,
  package_qty     numeric,                          -- tamanho da embalagem (ex.: 1000)
  package_unit    text,                             -- g, kg, L, gal, un
  root_key        text NOT NULL,                    -- raiz do catálogo ou custom:<genérico>
  generic_name    text,                             -- "feijão enlatado"
  food_type       text,                             -- só comida (FOOD_TYPES)
  is_medicine     boolean NOT NULL DEFAULT false,
  image_url       text,                             -- só Open Food Facts (D-S7): link, nunca cópia
  image_credit    text,                             -- "Open Food Facts (CC BY-SA)"
  source          text NOT NULL CHECK (source IN ('OFF','OPENFDA','UPCITEMDB','CURATOR','PERSON')),
  confidence      numeric CHECK (confidence BETWEEN 0 AND 1),
  confirmations   integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE product_codes ENABLE ROW LEVEL SECURITY;
-- Sem policy: só o service role (a rota do scanner) lê e escreve.

-- A escolha de uma casa (vale na hora para ela; 2 casas iguais mudam a compartilhada)
CREATE TABLE IF NOT EXISTS household_product_choices (
  household_key   text NOT NULL,                    -- o círculo da casa, ou a conta de quem mora sozinho
  code            text NOT NULL REFERENCES product_codes(code) ON DELETE CASCADE,
  root_key        text NOT NULL,
  food_type       text,
  decided_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  decided_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_key, code)
);
ALTER TABLE household_product_choices ENABLE ROW LEVEL SECURITY;

-- O item do Estoque guarda o código (para somar na entrada e achar na saída)
ALTER TABLE holdings ADD COLUMN IF NOT EXISTS barcode text;
CREATE INDEX IF NOT EXISTS holdings_barcode_idx ON holdings (barcode) WHERE barcode IS NOT NULL;
```

### 4.2 API

| Rota | Faz |
|---|---|
| `POST /api/scan/resolve` `{ code, format?, name? }` | Roda a cadeia §3.6 e devolve o produto, a raiz, se está pronto e as opções (formato em §4.6). `format` é o que o leitor informou (só `UPC_E` muda algo, §4.4); `name` é a resposta da pessoa a "qual o nome?" (S6). Limite por conta (rate limit) para não esgotar os bancos públicos. |
| `POST /api/scan/commit` `{ mode: 'in'|'out', locationId?, lines: [...] }` | Grava entradas/saídas no Estoque **dentro de `withStockWrite`** (trava da casa), grava as escolhas da casa e as confirmações. Devolve o que gravou e o que ficou pendente (formato em §4.7). |
| `POST /api/scan/curate-name` `{ label }` | O curador para nome livre (§3.9). |
| `GET /api/scan/search?q=&more=0|1` | Busca por nome (§3.10): catálogo + memória do EOS; com `more=1`, também os bancos abertos. Limite por conta. |

Respostas: 401 sem login; 422 código inválido (dígito verificador errado); 429 limite; 503 sem rede para os bancos (o cliente mostra "a classificar").

### 4.3 Cliente

- Leitura com `html5-qrcode` (já é dependência do projeto, em `components/QRScanner.tsx`), restrita a EAN-13, EAN-8, UPC-A, UPC-E — funciona no Safari do iPhone.
- O carrinho vive na folha (memória da tela) até Concluir; fechar com itens não gravados pergunta "Descartar N leituras?".

### 4.4 Funções puras (com teste)

Todas em `lib/scan-rules.ts`, sem rede e sem banco (v1.1, D-248).

- **`normalizeGtin(raw, format?)`** → 14 dígitos ou `null`.
  - Aceita só dígitos (espaço e hífen são retirados); 8, 12, 13 ou 14 dígitos; completa com zeros à esquerda até 14.
  - Confere o dígito verificador GS1 (módulo 10). Errado → `null` (S3). Só zeros → `null`.
  - **UPC-E** (`format = 'UPC_E'`, 8 dígitos, começando com 0 ou 1) é **expandido para UPC-A** antes: a mesma lata impressa em UPC-E e em UPC-A tem de ser o mesmo código. Sem `format`, 8 dígitos são EAN-8. `UPC_E` com outro tamanho que não 8 é ignorado: o código já veio expandido (a folha manda o código já normalizado, ROOT-T06).
- **`resolveOrder({ code, household, shared, online })`** → o próximo passo da cadeia §3.6:
  - escolha da casa → `HOUSEHOLD`; senão entrada do EOS → `SHARED`; senão, com rede → `LOOKUP` com os bancos na ordem **OFF → openFDA → UPCitemdb**; sem rede → `OFFLINE` ("a classificar", S8).
  - **openFDA só entra na lista se o código for de remédio dos EUA** (UPC-A com sistema 3, ou seja, o código de 14 dígitos começa com `003`); para os demais, consultar seria gasto à toa.
  - Depois dos bancos vem sempre o curador (§3.7); isso não é decisão desta função.
- **`readyToSave(result)`** → `{ ready, reason? }`, com `reason` ∈ `NO_ROOT | MEDICINE | LOW_CONFIDENCE`:
  - sem raiz → não pronto;
  - **remédio** → pronto **só** se a raiz veio da **escolha desta casa** (§3.8: a confirmação de uma casa não vale para outra);
  - escolha desta casa (`HOUSEHOLD`) ou escolha da pessoa agora (`PERSON`) → pronto;
  - **memória do EOS (`SHARED`)** → pronto se `confidence ≥ 0,85` **ou** pelo menos 1 casa já confirmou (`confirmations ≥ 1`). Entrada do EOS com confiança baixa que ninguém confirmou **não** entra pronta em outra casa (Regra 4);
  - curador (`CURATOR`) → pronto se `confidence ≥ 0,85`. Confiança ausente conta como baixa.
- **`entryQuantity(product, qty)`** → `{ ok: true, quantity, unit, foodType }` ou `{ ok: false, needs }`. `qty` = embalagens, inteiro ≥ 1 (senão `needs: 'quantity'`).
  - Raiz medida em **peso** (comida): embalagem em g, kg, lb ou oz (sinônimos aceitos) → `package_qty × qty` na unidade da embalagem; `foodType` só se for um de `FOOD_TYPES`, senão `null`. Sem peso, ou embalagem em volume (leite em L) → `needs: 'mass'` (S16).
  - Raiz medida em **volume** (água, combustível): L ou gal ficam como vieram; **ml e cl viram L; fl oz vira L** (garrafa americana "16.9 fl oz"). Sem volume → `needs: 'volume'` (mesma regra da comida; v1.0 não dizia).
  - **Dinheiro** não se escaneia → `needs: 'money'`.
  - **Os demais** (contagem e `custom:`): `un`. Se a embalagem diz `N un` (pacote com 4 pilhas), conta `N × qty`; senão `qty`.
  - Arredonda em 3 casas.
- **`entryTarget(holdings, code, locationId, profileId)`** → o item onde a Entrada **soma** (§3.4): mesmo código, **exatamente** o mesmo lugar, mesma conta; senão `null` (cria item novo). Item sem código nunca soma por esta regra.
- **`exitTarget({ holdings, locations, code, root, foodType, locationId, profileId })`** → `ITEM` (com `elsewhere` quando não está no lugar escolhido), `ASK` (opções), `CONFIRM_ROOT` (opções) ou `NONE` (S9). "O lugar" inclui os lugares dentro dele (a despensa está na Casa). Ordem:
  1. Itens com o código no lugar. Entre eles, **prefere os que têm quantidade > 0**; desses, o **da própria conta** se for um só; se sobrar um, é ele; se sobrar mais de um → `ASK`.
  2. Nenhum no lugar → itens com o código **na casa toda**, mesma escolha; um só → `ITEM` com `elsewhere`; mais → `ASK`.
  3. Nenhum com o código → itens da **mesma raiz** (na comida, do mesmo `foodType` quando houver) → **sempre `CONFIRM_ROOT`**, mesmo com um só; os do lugar primeiro.
  4. Nada → `NONE`.
  - **Produto sem código (§3.10):** itens da raiz **do mesmo tipo de comida** no lugar seguem a regra 1 (um só → `ITEM`); nenhum no lugar → regra 3. Item de **outro tipo** (pediu feijão, só há arroz) **nunca sai direto**: vai para `CONFIRM_ROOT`.
- **`applyExit(holding, take)`** → `{ quantity, removed, short }` na unidade do item: converte g/kg/lb/oz entre si e L/gal entre si (unidade nula conta como a da raiz, HOUSEHOLD-PLAN-001 v1.5); **nunca negativo**: tirar mais do que há zera e `short` diz quanto faltou (S10, "Saíram 3, havia 2"). Medidas que não se convertem → `null` (a linha pergunta a quantidade). A mesma conversão serve para somar na Entrada (`applyEntry`).
- **`sharedUpdate(entry, choices)`** → `{ root_key, food_type, confirmations, changed }`. "Raiz" aqui é o par **(raiz, tipo de comida)**: corrigir feijão para arroz é mudar de raiz (S11).
  - `confirmations` = quantas casas escolheram exatamente a raiz da entrada.
  - A entrada **muda** para outra raiz só se **≥ 2 casas** a escolheram **e** ela tem **mais** casas do que a raiz atual. Empate não muda (quem chegou primeiro fica).
  - O tipo de comida da nova raiz é o que essas casas escolheram; remédio continua remédio (a prontidão segue `readyToSave`).

### 4.5 Bancos públicos e a cadeia no servidor (v1.2, D-249)

Em `lib/scan-banks.ts` (clientes e leitura das respostas) e `lib/scan-resolve.ts` (a cadeia). A rota `POST /api/scan/resolve` e o curador ficam na ROOT-T04; esta parte entrega o que eles chamam.

**A casa.** `household_key` = `circle:<id>` do círculo onde a pessoa **confirmou morar** (`circle_members.household_status = 'confirmed'`, o mesmo de `getHousehold`); quem mora sozinho é `user:<id>`.

**Código enviado a cada banco.** O código guardado é sempre o de 14 dígitos (§4.4). Para o banco vai o formato que ele conhece: **13 dígitos** para Open Food Facts e UPCitemdb (o de 14 sem o zero da frente; um código de caixa que começa com outro dígito vai com 14); **12 dígitos (UPC-A)** para openFDA, procurado em `openfda.upc` como `"<12>"` ou `"<13>"`.

**Cada banco responde uma de quatro coisas:** `FOUND` (produto), `NOT_FOUND` (404, outro 4xx, ou resposta sem produto com nome), `LIMITED` (limite nosso ou dele: 429) ou `UNAVAILABLE` (sem resposta em **4 s**, erro de rede, 5xx, resposta que não é JSON).
- **Open Food Facts:** `GET https://world.openfoodfacts.org/api/v2/product/<13>.json` só com os campos usados, com `User-Agent: EOS Emergency Operating System/1.0 (+https://eos-app-fawn.vercel.app)` (o formato que eles pedem: nome/versão e URL ou contato). Nome: `product_name_pt`, senão `product_name`, senão `product_name_en`, senão `generic_name`; **sem nome = `NOT_FOUND`**. Embalagem: `product_quantity` + `product_quantity_unit` (o banco já dá o total do fardo, S15); sem eles, lê o texto `quantity`. Foto: `image_front_url`, **só se for `https` em `*.openfoodfacts.org`**, com o crédito "Open Food Facts (CC BY-SA)" (D-S7). Categorias: `categories_tags`.
- **openFDA:** `GET https://api.fda.gov/drug/label.json?search=openfda.upc:(...)&limit=1`. Nome: `openfda.brand_name`; marca: `openfda.manufacturer_name`; nome genérico: `openfda.generic_name`; categorias: `openfda.product_type` e `openfda.route`. **`is_medicine = true` sempre.** Sem foto e sem embalagem. Chave opcional `OPENFDA_API_KEY`. 404 = `NOT_FOUND`.
- **UPCitemdb (plano grátis):** `GET https://api.upcitemdb.com/prod/trial/lookup?upc=<13>`. Nome: `title`; marca: `brand`; categoria: `category`; embalagem: `size`, senão o próprio `title`. **Nunca guarda foto** (D-S7). Lista vazia = `NOT_FOUND`; 429 (`EXCEED_LIMIT` ou `TOO_FAST`) = `LIMITED`.

**Texto da embalagem → tamanho** (`parsePackage`): número com vírgula ou ponto e uma unidade (g, kg, mg, lb, oz, **fl oz**, ml, cl, L, gal, ct/count/pack/un). `"6 x 500 ml"` = 3000 ml. Medida **e** contagem no mesmo texto (`"16.9 fl oz, 24 count"`) = contagem × medida. Só contagem (`"24 ct"`) = `24 un`. Nada reconhecível = sem tamanho (a linha pede, S16).

**A cadeia** (`resolveCode`), seguindo `resolveOrder` (§4.4):
1. Escolha da casa → `HOUSEHOLD` (com a entrada do EOS ao lado). Entrada do EOS → `SHARED`. Nenhum banco é chamado.
2. Sem rede para os bancos é decisão do aparelho (S8, ROOT-T06); o servidor sempre tenta.
3. Senão, **limite da conta** para ir aos bancos: **20 por minuto e 100 por dia** por conta. Passou → `LIMITED` (a rota responde 429).
4. Bancos na ordem de `resolveOrder`, um por vez, parando no primeiro `FOUND`. Antes de cada um, o **limite do EOS** para aquele banco, contado no Postgres como em `lib/rate-limit.ts` (cada instância do servidor tem a própria memória, então um contador em memória não limitaria nada):
   - Open Food Facts: 90 por minuto (o deles é 100);
   - openFDA: 200 por minuto e 900 por dia (sem chave, o deles é 1000 por dia);
   - UPCitemdb: 6 por minuto e 95 por dia (o deles é 100 por dia, 1 a cada 10 s).
   Limite do EOS atingido conta como `LIMITED` para aquele banco.
5. Resultado:
   - algum `FOUND` → `FOUND` com o produto (vai para o curador, ROOT-T04);
   - nenhum `FOUND` e algum `UNAVAILABLE` → `PENDING` (503, "a classificar"; a linha também oferece "Digitar o nome", ROOT-T06);
   - senão (`NOT_FOUND` ou `LIMITED` em todos) → `NOT_FOUND` ("Não conheço este código — qual o nome?", S6 e S12).
6. **Cache de curta duração:** `FOUND` e `NOT_FOUND` de cada código ficam **15 minutos** na memória da instância (até 500 códigos), para não repetir a consulta quando a mesma lata é lida de novo ou o curador falha. `LIMITED` e `UNAVAILABLE` não entram no cache, **nem um `NOT_FOUND` em que algum banco foi pulado por limite** (o banco pulado pode conhecer o código quando o limite voltar). O cache que dura é a memória do EOS (`product_codes`), gravada depois do curador (ROOT-T04).

Nesta tarefa, nenhuma resposta de banco é gravada no banco de dados.

### 4.6 O curador e a rota `POST /api/scan/resolve` (v1.3, D-250)

Em `lib/scan-curator.ts` (pedido ao modelo e conferência da resposta), `lib/scan-service.ts` (o que a rota faz, com as dependências por parâmetro) e `app/api/scan/resolve/route.ts`.

**O pedido ao curador.** Modelo de `getOpenAIModel()`, resposta só JSON, temperatura 0, até **8 s**. Recebe: nome, marca, categorias, tamanho da embalagem, se o banco disse que é remédio, e a lista de raízes (`rootListForPrompt`) com os tipos de comida (`FOOD_TYPES`). Instruções:
- prefira uma raiz do catálogo; comida é sempre `comida` com o tipo; remédio é `remedios-reserva` com `is_medicine: true`;
- raiz própria só quando nada do catálogo serve, como `custom:<nome genérico>`: sem marca, sem tamanho, sem número;
- até 2 raízes alternativas; confiança honesta de 0 a 1.

**A conferência do servidor** (`checkCurator`, pura, é o que vale — o modelo só sugere):
- `root` do catálogo → aceita. `custom:` (ou nome solto) → vira `customKey(nome)`; se o nome for **idêntico** a uma raiz do catálogo (`catalogRootByName`), vira essa raiz.
- **Raiz própria recusada** (S17, CA 12) se tiver: algarismo; unidade (g, kg, mg, ml, l, oz, lb, gal, ct, pack, un); **alguma palavra da marca** com 3 letras ou mais; mais de 4 palavras ou mais de 40 caracteres. Recusada → `root = null`.
- `food_type` só fica se a raiz for `comida` e o tipo estiver em `FOOD_TYPES`; `comida` sem tipo válido → `outro`.
- `is_medicine` = o do banco **ou** o do curador **ou** a raiz aceita ser `remedios-reserva`: o curador nunca transforma "remédio" em "não remédio" (§3.7), nem classifica como remédio dizendo que não é.
- `confidence` fora de 0–1 ou não-número → 0. `generic_name` até 60 caracteres.
- Alternativas: mesma conferência, sem repetir a raiz, no máximo 2.

**A rota**, depois do login (401) e do código válido (`normalizeGtin`; inválido → 422):
1. **Limite por conta: 60 leituras por minuto** (429).
2. `resolveCode` (§4.5) para a casa de quem pede.
   - `HOUSEHOLD` → raiz e tipo da casa, produto da memória do EOS, `source: HOUSEHOLD`. O nome genérico do EOS só rotula a raiz quando a casa escolheu a mesma raiz; correção para outra raiz própria usa as palavras da chave dela.
   - `SHARED` → a entrada do EOS, `source: SHARED`.
   - `FOUND` → curador com os dados do banco.
   - `NOT_FOUND` sem `name` → `status: ASK_NAME`. **Com `name`** (1 a 120 caracteres) → curador só com o nome; os bancos não são consultados de novo.
   - `PENDING` → 503 `{ status: 'PENDING' }`. `LIMITED` → 429.
   - Código já conhecido ignora `name`.
3. **Orçamento do curador por conta: 30 por minuto e 300 por dia** (`enforceAiBudget`); passou → 429.
4. **Grava na memória do EOS** (`product_codes`) o produto com a raiz conferida, **só se a raiz não for nula**: `source` = o banco que achou, ou `PERSON` quando veio do nome; `confidence` do curador; `confirmations = 0`; foto só do Open Food Facts. **Nunca sobrescreve**: se outra casa gravou o mesmo código no mesmo instante, vale a que chegou primeiro, e a resposta é a dela (como `SHARED`).
5. **Curador falhou** (erro, tempo, JSON inválido) ou raiz recusada → `status: CONFIRM`, `root: null`, nada gravado; as opções vêm das alternativas conferidas ou, sem elas, do banco (Open Food Facts → `comida`; openFDA → `remedios-reserva`). A pessoa escolhe ou toca em "Outra".

**A resposta (200):**
```
{ status: 'READY' | 'CONFIRM' | 'ASK_NAME',
  code,
  product: { name, brand, generic_name, package: { qty, unit } | null, image_url, image_credit, is_medicine } | null,
  root: { key, pt, en } | null, food_type, source: 'HOUSEHOLD' | 'SHARED' | 'CURATOR' | null,
  reason?: 'NO_ROOT' | 'MEDICINE' | 'LOW_CONFIDENCE',
  options: Array<{ key, pt, en }> }
```
`READY` ou `CONFIRM` vêm de `readyToSave` (§4.4): o recém-classificado conta como `CURATOR`. `options` tem a raiz atual primeiro e no máximo 3 (o cliente põe "Outra"). Rótulo de raiz própria = o nome genérico, ou as palavras da chave.

### 4.7 Gravar a lista: `POST /api/scan/commit` (v1.4, D-251)

Em `lib/scan-commit.ts` (o plano, puro: o que gravar para cada linha) e `app/api/scan/commit/route.ts` (executa o plano dentro de `withStockWrite`). O servidor **não confia no cliente** para o que é perigoso: relê o produto na memória do EOS, recalcula se a linha está pronta e confere o Estoque depois da trava.

**Pedido.** `{ mode: 'in' | 'out', locationId?, lines }`, de 1 a **50 linhas**. `locationId` ausente = a Casa de quem grava (`defaultHomeOf`); fora da casa → 403. Cada linha:
- `code` (ou `null` para produto sem código, §3.10), `root`, `food_type?`, `qty` (embalagens, inteiro de 1 a **99**);
- `confirmed` — a pessoa confirmou o que é (tocou numa opção, ou "Confirme o que é");
- Entrada: `name` e `brand?` (usados só quando o código não está na memória do EOS, ou não há código), `size?` (`{ qty, unit }` por embalagem, quando a linha pediu o peso ou o volume);
- Saída: `holdingId?` (a resposta a "De onde saiu?"), `amount?` (`{ qty, unit }`, quando a linha pediu quanto saiu).

**Limite:** 30 gravações por minuto por conta (429). Login (401) e corpo (400/422) como as outras rotas do Estoque.

**Para cada linha de Entrada:**
1. **Raiz** conferida com `checkRoot` (§4.6): inválida → pendente `INVALID`.
2. **Tipo de comida** (raiz `comida`): o da linha; senão o da **escolha desta casa**; senão o da memória do EOS; senão `outro`. A correção da casa vale antes da memória de todos (§3.6, §3.8), também na Saída.
3. **Produto:** com código, o da memória do EOS. **Sem entrada lá** (o curador falhou e a pessoa escolheu a raiz), cria a entrada com `name` (1 a 120 caracteres; sem nome → `INVALID`), `source: PERSON`, `confidence` nula. Sem código: nome, marca e tamanho da linha.
4. **Pronta?** `readyToSave` (§4.4) com o que o servidor sabe, não com o que o cliente diz:
   - escolha desta casa igual à raiz → `HOUSEHOLD`;
   - raiz igual à do EOS → `SHARED`;
   - raiz diferente (a pessoa trocou) ou produto sem código → `PERSON`;
   - remédio = o da memória do EOS **ou** raiz `remedios-reserva`.
   Não pronta e sem `confirmed` → pendente `NEEDS_CONFIRM` (CA 5, CA 6). Com `confirmed`, grava.
5. **Quantidade:** `entryQuantity` (§4.4) com o tamanho da embalagem (o `size` da linha vence o do banco). Faltou peso ou volume → pendente `NEEDS_SIZE` com `needs`.
6. **Onde:** `entryTarget` (mesmo código, mesmo lugar, mesma conta) → **soma** com `applyEntry`; medidas que não se convertem → cria item novo. Senão **cria** o item: dono = quem grava; nome = nome do produto (até 80 caracteres); `brand`; `barcode`; `food_type`; `kind` e categoria do catálogo (`categoryOf`, como a folha Novo item); `provenance: MANUAL` com `provenance_ref: 'scanner'` (a pessoa registrou; nenhuma migração para uma origem nova).
7. **Escolha da casa e memória do EOS** (só na Entrada e só com código): grava ou troca `household_product_choices` da casa (raiz, tipo, quem decidiu). **Depois** de gravar a escolha, relê a entrada do EOS e **todas** as escolhas daquele código, recalcula com `sharedUpdate` (§4.4) e grava raiz, tipo e `confirmations` se mudaram, **com conferência de versão** (`updated_at`): se outra casa mudou a entrada no meio, relê e recalcula, até 3 vezes. Assim duas casas gravando o mesmo código ao mesmo tempo nunca perdem uma a escolha da outra (as travas do Estoque são por conta e não protegem casas diferentes). Se as 3 tentativas falharem, a escolha da casa fica gravada, o erro vai para o registro, e a próxima gravação daquele código recalcula.

**Para cada linha de Saída:**
1. `holdingId` informado: tem de ser item da casa **com o mesmo código ou da mesma raiz**; senão → 403.
2. Sem `holdingId`: `exitTarget` (§4.4) no Estoque relido depois da trava. `ITEM` → sai dele; `ASK` / `CONFIRM_ROOT` → pendente com as `options`; `NONE` → pendente `NONE` (S9).
3. **Quanto:** `amount` da linha; senão a embalagem pela memória do EOS × `qty` (`entryQuantity`); senão, com item em unidades, `qty un`. Nada disso → pendente `NEEDS_AMOUNT`.
4. `applyExit`: grava a nova quantidade (nunca negativa; o item fica com 0, §3.5) e devolve `short` (S10). Medidas que não se convertem → pendente `NEEDS_AMOUNT`.
5. Saída não grava escolha da casa nem mexe na memória do EOS.

**Trava:** Entrada trava a conta de quem grava; Saída trava todas as contas da casa (pode sair de item de outra conta, INVENTORY-001 D-I5). Linhas são gravadas em ordem; uma linha pendente não impede as outras (CA 11).

**Resposta (200):**
```
{ written: Array<{ index, action: 'CREATED' | 'ADDED' | 'REMOVED', holdingId, quantity, unit, short? }>,
  pending: Array<{ index, reason: 'INVALID' | 'NEEDS_CONFIRM' | 'NEEDS_SIZE' | 'ASK' | 'CONFIRM_ROOT' | 'NONE' | 'NEEDS_AMOUNT',
                   needs?: 'mass' | 'volume' | 'money' | 'quantity', options?: Array<{ holdingId, label, locationId, quantity, unit }> }>,
  house }
```
`index` é a posição da linha no pedido; o cliente mantém as pendentes na folha.

### 4.8 A folha no aparelho (v1.5, D-252)

Em `lib/scan-cart.ts` (a lista, pura: o que cada leitura e cada toque fazem, com testes) e `components/stock/ScannerSheet.tsx` (a tela). Segue o desenho aprovado (canvas "EOS — Folha do scanner de produtos": Entrada e Saída; a Busca é da ROOT-T07).

**Abrir e fechar.** Ícone de scanner no topo do Estoque; botão "Escanear" na folha Novo item (fecha a Novo item e abre o scanner). Fecha no X ou arrastando o topo para baixo. Com linhas não gravadas, fechar **ou trocar Entrada/Saída** pergunta "Descartar N leituras?" (S13). O lugar ("Casa ▾", os lugares da casa) troca a qualquer hora e vale para a lista inteira ao Concluir.

**Leitura.**
- `html5-qrcode`, câmera traseira, só EAN-13, EAN-8, UPC-A e UPC-E.
- Cada leitura passa por `normalizeGtin(texto, formato)`: inválida é ignorada **sem bip** (S3). Mesmo código em menos de **2 s** não conta (S2).
- **Leitura válida tem de ser percebida sem olhar a lista** (v1.6, D-253: no teste do dono, o iPhone leu e ele continuou apontando porque nada avisou). Três sinais juntos:
  - **na câmera:** a moldura fica verde com "✓ Lido" (ou "✓ +1" quando somou numa linha que já existia) por cerca de 1 s, e a linha da lista pisca;
  - **bip:** o som é **liberado no toque que abre a folha** (o Safari do iPhone só toca áudio da web depois de um toque da pessoa; sem isso o bip fica mudo). Com o iPhone no silencioso, o Safari não toca, e a moldura e a vibração continuam avisando;
  - **vibração curta:** pela API de vibração quando o aparelho tem (Android). O Safari do iPhone não tem essa API; ali a folha usa o toque leve do iOS 18 ou mais novo (o mesmo de ligar um interruptor). Em iOS mais antigo não há vibração pela web, e a moldura verde avisa.
  - Leitura repetida em menos de 2 s, que não conta (S2), não dá nenhum desses sinais.
- Lanterna só aparece quando a câmera suporta (o Safari do iPhone geralmente não).
- Câmera negada ou indisponível → o campo "Digitar o código" fica em destaque com como liberar a câmera (S1). "Digitar o código" passa pelas mesmas regras; código inválido digitado mostra "Código inválido" (ao contrário da câmera, aqui alguém digitou).

**A lista** (uma linha por código). Ler de novo o mesmo código soma 1 na linha (até 99). Estados da linha:

| Estado | Vem de | A linha mostra |
|---|---|---|
| Lendo | leitura nova | nome provisório (o código) e "Consultando…" |
| Pronta | `READY` | foto ou ícone, nome, marca, "→ raiz · tipo", −/+ |
| Confirme | `CONFIRM` | as opções de raiz + "Outra"; remédio diz "Remédio — confirme o que é" |
| Qual o nome? | `ASK_NAME` | um campo; enviar resolve de novo com `name` |
| A classificar | sem rede, 503 | "A classificar — sem conexão" e "Digitar o nome"; resolve sozinha quando a rede volta |
| Erro | 429, 500 | a mensagem e "Tentar de novo" |

- **Trocar a raiz:** tocar na raiz de uma linha pronta, ou numa opção, escolhe a raiz e marca `confirmed`. "Outra" abre a lista do catálogo e um campo para um nome genérico, que vira `custom:` e é conferido pelo servidor. Raiz `comida` sem tipo pede o tipo (os tipos de comida da folha Novo item).
- **Uma chamada a `/api/scan/resolve` por código**, não por leitura, com o código **já normalizado** (14 dígitos) e **sem `format`**. A linha guarda o produto, a raiz, o tipo e as opções.

**Sem rede** (S7, S8, CA 11):
- O aparelho guarda as respostas já vistas (`READY` e `CONFIRM` com raiz) em `localStorage`, por conta (`eos.scan.known.v1.<conta>`), até **300 códigos** (o mais antigo sai). Ficam só código, produto e raiz; nada do Estoque.
- Sem rede, o código guardado entra como da última vez e o novo fica "A classificar". Quando a rede volta (evento `online`), as linhas "A classificar" consultam de novo.
- Concluir precisa de rede: sem rede o botão diz "Sem conexão" e a lista continua na folha.

**Saída antes de Concluir.** A folha calcula com o Estoque que já tem as mesmas regras do servidor (`exitTarget`, `entryQuantity`, `applyExit`):
- um item → "Lugar · fica X → Y";
- vários → "De onde saiu?" com cada item (nome, lugar, quanto tem);
- pela raiz → "Saiu do *nome* de *lugar*?" com as opções;
- nada → "A casa não tem isto no Estoque" (S9).
A escolha vai como `holdingId`. O servidor confere de novo ao gravar.

**Concluir.**
- Envia **só as linhas que podem ir**:
  - pronta;
  - confirmada;
  - na Saída, com o item decidido;
  - com o peso, o volume ou a quantidade que faltava, quando o servidor pediu.
- O botão diz "Concluir (N prontos)"; as outras ficam.
- Depois:
  - as linhas gravadas saem da lista. **O que foi lido enquanto gravava não se perde:** a lista guarda a quantidade enviada de cada linha, e se a mesma linha ganhou leituras durante a gravação, ela fica só com o que veio depois;
  - as pendentes ganham a pergunta do servidor (§4.7): `NEEDS_SIZE` pede o peso ou o volume de cada embalagem; `ASK` e `CONFIRM_ROOT` mostram as opções; `NEEDS_AMOUNT` pede quanto saiu; `NONE` diz "A casa não tem isto";
  - o Estoque atrás da folha atualiza.
- Mensagem: "N gravados"; na Saída, o que faltou: "Saíram 3, havia 2" (S10).

**Foto** só quando o produto tem `image_url` (Open Food Facts), com "Foto: Open Food Facts" na linha (CA 16); os outros produtos mostram o ícone da categoria.

**Acessibilidade.** Botões com 56 px e texto com 17 px ou mais; linha nova anunciada (`aria-live`); tudo em português e inglês.

---

## 5. Regras de Negócio

1. **A raiz é o que a coisa é; a marca é detalhe.** Duas marcas do mesmo produto contam juntas.
2. **Nada entra no Estoque sem Concluir.** Ler não grava; a lista é revisável.
3. **Remédio sempre confirma.**
4. **Dúvida pergunta; não adivinha.** Confiança abaixo de 0,85 nunca grava sozinha.
5. **A memória compartilhada não sabe quem você é.** Nenhuma coluna pessoal em `product_codes`.
6. **Uma casa não muda a memória de todas sozinha.** Precisa de 2 casas concordando.
7. **Saída nunca tira sem saber de onde.** Ambíguo pergunta; quantidade nunca negativa.
8. **Sem rede, o conhecido funciona e o novo espera.**
9. **Crédito aos bancos abertos** (Open Food Facts, ODbL) na tela "Sobre/Fontes".

---

## 6. Interface

- Mesma linguagem visual do Estoque; folha de tela cheia (D-S1).
- Português e inglês, como o resto do app.
- Acessibilidade: o bip tem equivalente visual (a linha nova pisca) e tátil; leitura também por "Digitar o código".

---

## 7. Edge cases

| # | Situação | Comportamento |
|---|---|---|
| S1 | Câmera negada | A folha mostra "Digitar o código" e explica como liberar a câmera nos Ajustes. |
| S2 | Código lido duas vezes sem querer (a câmera vê a mesma lata) | Mesma leitura em menos de 2 s não soma; depois disso soma 1. |
| S3 | Código com dígito verificador errado | Ignorado sem bip (leitura falsa). |
| S4 | Duas marcas de feijão | A mesma raiz `comida` · feijão; contam juntas na comida da casa. |
| S5 | Remédio com confiança 0,99 | "Confirme o que é" assim mesmo. |
| S6 | Código que nenhum banco conhece | Pede o nome uma vez; o curador classifica; a memória do EOS guarda. |
| S7 | Sem rede, código já conhecido | Entra pronto (memória da casa/EOS em cache no aparelho). |
| S8 | Sem rede, código novo | "A classificar"; Concluir grava os prontos e mantém os pendentes. |
| S9 | Saída de um código que a casa não tem | Procura pela raiz e pergunta; se nada, "A casa não tem isto no Estoque". |
| S10 | Saída maior do que há | Zera e avisa "Saíram 3, havia 2". |
| S11 | Uma casa corrige "feijão" para "arroz" | Vale para ela na hora; a memória compartilhada só muda se outra casa corrigir igual. |
| S12 | Limite do UPCitemdb atingido no dia | Código novo sem comida/remédio vira "Não conheço — qual o nome?"; nada quebra. |
| S13 | Fechar a folha com 5 leituras não gravadas | "Descartar 5 leituras?" — Sim/Não. |
| S14 | Viewer escaneia | Pode (registrar no Estoque é de qualquer morador, HOUSEHOLD-PLAN-001 D-P1). |
| S15 | Embalagem múltipla (fardo com 6 garrafas, código do fardo) | O banco informa a quantidade total quando sabe; senão a linha mostra o tamanho e a pessoa ajusta. |
| S16 | Produto sem peso no banco (comida) | A linha pede o peso antes de gravar. |
| S18 | Busca "feijão" sem rede | Mostra o catálogo e os produtos do EOS em cache; "Buscar mais" fica desabilitado com "sem conexão". |
| S19 | Limite de busca do banco aberto atingido | "Buscar mais" responde "tente daqui a pouco"; o catálogo e a memória do EOS continuam. |
| S17 | Curador devolve raiz com marca ("custom:feijao-camil") | Servidor recusa; a linha pede confirmação. |

---

## 8. Critérios de Aceitação

1. O ícone do Estoque abre a folha de tela cheia; o X e arrastar para baixo fecham; com leituras pendentes, pergunta antes de descartar.
2. Ler 3 códigos seguidos sem fechar a câmera mostra 3 linhas; o mesmo código lido de novo (após 2 s) soma 1 na linha.
3. Concluir em Entrada cria/soma itens no Estoque com `barcode`, raiz e quantidade corretas (comida em peso com `food_type`); nada é gravado antes de Concluir.
4. Concluir em Saída tira 1 por leitura do item com o mesmo código; ambíguo pergunta; nunca fica negativo.
5. Remédio nunca é gravado sem confirmação explícita, qualquer que seja a confiança.
6. Confiança < 0,85 nunca grava sem confirmação.
7. Duas marcas de feijão escaneadas aparecem na mesma raiz e somam na comida da casa.
8. Um código resolvido por uma casa, escaneado por outra casa, responde pela memória do EOS sem chamar banco público nem curador.
9. `product_codes` não tem nenhuma coluna que identifique conta, casa ou lugar.
10. Uma correção de uma casa vale para ela na hora e não muda a memória compartilhada; a segunda casa concordando muda.
11. Sem rede, códigos já conhecidos entram prontos; novos ficam "a classificar" e não impedem gravar os prontos.
12. Raiz devolvida pelo curador com marca ou tamanho é recusada pelo servidor.
13. Funciona no Safari do iPhone (leitura de EAN-13 e UPC-A).
14. A migração roda duas vezes sem erro, com RLS ligada e sem policy em `product_codes` e `household_product_choices`.
15. Buscar pelo nome mostra catálogo e memória do EOS sem rede; tocar num resultado põe o produto no carrinho com raiz e embalagem; "Usar este nome" passa pelo curador.
16. Foto aparece só para produto do Open Food Facts, como link, com "Foto: Open Food Facts" visível no detalhe; nenhum arquivo de imagem é copiado para o servidor do EOS; os demais mostram o ícone do tipo.

---

## 9. Perguntas do dono (respondidas em 2026-11-30)

- **P1.** Limite de confiança → **0,85** (D-S6).
- **P2.** Foto → **só comida, link do Open Food Facts com crédito** (D-S7).

---

## 10. Fora do Escopo

- Foto da embalagem para o curador ler (quando nenhum banco conhece o código).
- Catálogo em árvore completo (raiz → sub-raiz → produto) e a curadoria de raízes novas pelo dono — este spec usa as raízes do catálogo + `custom:` genérico.
- O "Já tenho" do Plano abrindo o scanner.
- Preço, lista de compras e validade lida do código (GS1 DataMatrix).
- Leitura de QR Code de produtos.

---

## 11. Tarefas

| Task | Entrega |
|---|---|
| ROOT-T01 | Migração (§4.1) + teste SQL + docs 06/37 |
| ROOT-T02 | Funções puras (§4.4) com testes |
| ROOT-T03 | Cadeia de resolução e clientes dos bancos (OFF, openFDA, UPCitemdb) com cache e limites (§4.5) |
| ROOT-T04 | Curador (prompt, validação da raiz, confiança, remédio) e a rota `POST /api/scan/resolve`, que grava o resultado na memória do EOS (§4.6) |
| ROOT-T05 | `POST /api/scan/commit` (entrada e saída dentro de `withStockWrite`) (§4.7) |
| ROOT-T06 | Folha do scanner (§3.2–3.5, §4.8) com `html5-qrcode` |
| ROOT-T07 | Curador para nome livre na folha Novo item (§3.9) e busca por nome no scanner (§3.10) |
| ROOT-T08 | Conferência no iPhone do dono: compra real de mercado, entrada e saída |

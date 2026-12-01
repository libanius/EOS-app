# OFFICIAL-EVAC-001 — Official Evacuation Alerts

D-254, P0. Adiciona ingestão determinística ao agendador do EOS. A API retorna registros por estado e, opcionalmente, por condado. A leitura pública contém somente dados públicos e nunca personaliza por GPS. A publicação automática de alertas usa a base Web Push/VAPID existente após validação isolada.

## Contrato

Cada fonte mantém um snapshot completo e a saúde da última tentativa. A persistência atômica guarda revisões de conteúdo e rejeita a conclusão de coletas antigas que perderam uma corrida. Uma falha conserva o último snapshot íntegro. Quando não há vencimento publicado, a vigência observada só se sustenta enquanto a fonte íntegra e recente continua sinalizando o evento. Desaparecimento de registro não é cancelamento explícito. Horas de edição e de coleta são distintas da emissão. A lista preserva avisos oficiais de levantamento e cancelamento quando a fonte os publica.

Classificação por valores oficiais exatos, incluindo ordem, obrigatória, aviso, voluntária, abrigo no local, levantamento, cancelamento e expiração. Meteorologia recebe classificação própria. Nenhum status é inferido de texto livre. Geometria de zona oficial é preservada. Limites administrativos de relatórios da FDEM não descrevem o perímetro da evacuação.

ACTIVE ALERT só conta registros vigentes e frescos. NO ACTIVE ALERTS exige cobertura verificada para a consulta e nenhuma ação vigente. Cobertura incompleta, fonte indisponível, dado desatualizado e modo offline são estados distintos. Uma resposta pode exibir um alerta ativo e cobertura parcial simultaneamente.

## Liberação

Verificar as duas fontes estaduais e a fonte federal, revisão histórica, pesquisa, mapa, Pilot, cache e entrega dirigida controlada sem broadcast. Expandir cobertura local separadamente e exibir o vínculo com a autoridade original. Matriz em [docs](../docs/official-evacuation-coverage.md).

## Interface da primeira entrega

A consulta de Alertas usa seletor de estado e filtro exato de condado opcionais, sem GPS. A consulta permanece montada quando a localização está ausente, atrasada ou muda. A localização só habilita o painel meteorológico abaixo. Signals aponta para essa consulta. O mapa usa somente polígonos de ações atuais e rotula a respectiva camada. Cópia local conserva horário da última coleta e, fora de rede, não afirma vigência. Links locais acompanham as consultas parciais. O feed RSS geral do LAFD não se mostrou uma fonte de avisos recentes. A validação e o monitoramento de uma integração LAFD/LA County independente continuam no EVAC-T02.

O mapa de emergência do condado de Los Angeles expõe um FeatureServer público de zonas Genasys. O adaptador aceita somente registros públicos, operacionais e ativos com rótulo explícito de evacuação. Cal OES e LA County com a mesma zona e mesma ação aparecem uma vez, conservando a proveniência de ambas. A cobertura LAFD por endereço continua distinta da cobertura zonal.

### Boletins por endereço

O índice público do LAFD publica ordens por endereço sem necessariamente indicar validade estruturada, geometria ou cancelamento correlacionável. A leitura complementar cobre os primeiros 20 boletins do índice. O EOS mostra título, data publicada no título e link direto como boletim, com vigência a confirmar. Boletins desse canal nunca disparam push, nunca são interpolados em um polígono e nunca sustentam uma afirmação de ausência ou vigência. Se o índice mudar de formato, a coleta falha de forma explícita.

### Entrega Web Push

O primeiro acionamento usa ordem, obrigatória ou abrigo no local com zona poligonal vigente e atual. Exige preferência explícita do usuário, Web Push autorizado por conta e posição consentida registrada nos últimos 15 minutos. Assinaturas válidas são resolvidas pelo serviço de push existente. Revisões são identificadas por zona, ação e atualização estruturada, com reivindicação atômica antes do envio. Uma tentativa ambígua não é repetida automaticamente. Encerramentos/avisos voluntários continuam visíveis na consulta. O gate de operação permanece desligado até haver teste dirigido em dispositivo autorizado.

A leitura de snapshots usa uma RPC `security invoker`, disponível apenas para `service_role`. A RPC devolve um objeto indexado pelos IDs da fonte referente ao estado. A API permanece pública e apresenta indisponibilidade quando a leitura falha.

A política de cache da API e a requisição PostgREST de leitura usam `no-store`. A confirmação de frescor compara a hora da resposta da API com o snapshot mais recente registrado no Supabase.

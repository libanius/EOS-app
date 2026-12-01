# Cobertura de evacuações oficiais

## Evidências de 1º de dezembro de 2026

- LAFD publicou [a ordem de 30/11 às 11h17](https://lafd.org/alert/update-evacuation-order-palisadeshurstsunset-burn-scars-11302026) para endereços específicos em Palisades/Hurst/Sunset por risco de fluxo de detritos. O [condado](https://lacounty.gov/emergency/response/active-incident/) indica Genasys Protect. A verificação não estabelece a vigência de cada endereço em 01/12.
- [Cal OES](https://www.arcgis.com/home/item.html?id=3ba86748155e4582954d6a0c217ecd3c) identifica a camada pública como agregação de serviços locais e Genasys. Reconstrói a cada cinco minutos, com janela de cerca de dez segundos de resultados incompletos. Limite de 2.000 registros por resposta. Na amostra de 81 registros, 64 avisos tinham condado Los Angeles e nenhuma ordem tinha esse condado. A amostra não cobre todos os emissores locais.
- [FDEM](https://www.floridadisaster.org/evacuation-orders/) publica um dashboard cujo mapa aponta para [SERT Evacuations Curfew 2026](https://www.arcgis.com/home/item.html?id=8ff86a0bc6ed4da2bd3ce7f2a2b86968), camada pública com limite de 1.000 por resposta. A amostra retornou os 67 condados, 22 em Not Reporting, 35 em No Evacuations, oito em Evacuation Lifted, um em Information e Seminole em Voluntary. Os polígonos do serviço são administrativos e aproximados. A URL do serviço contém o ano. Conferir o dashboard oficial quando o ano mudar.
- [FEMA](https://emilms.fema.gov/is_0247c/assets/CE638937-95C5-B4E1-544B-4E2366AEF63D.pdf#page=21) descreve o MOA para acesso ao feed All-Hazards. O adaptador em main é um stub mesmo quando sinalizado como configurado. Nenhum acesso ao feed em tempo real foi comprovado. Não usar o arquivo histórico para vigência.

| Região | Cobertura identificada | Lacunas |
|---|---|---|
| CA | Agregação Cal OES; [inventário do provedor](https://experience.arcgis.com/experience/26648d73314e432aa5e0255e0a9890e6) | Municípios e condados participantes variam; não assumir todos os condados ou ordens por endereço |
| CA / Los Angeles | Cal OES, [LAFD](https://lafd.org/alerts), [LA County](https://lacounty.gov/emergency/) | FeatureServer público de zonas Genasys do condado integrado. Índice LAFD integrado para boletins por endereço com vigência a confirmar. Acesso contratual separado ao Genasys pendente |
| FL / todos os 67 condados | FDEM / SERT, [diretório individual oficial](https://www.floridadisaster.org/counties) | Status depende do reporte local, pode estar desatualizado e não expressar zonas efetivas |
| FL / Broward, Palm Beach e Miami-Dade | Registros distintos na FDEM e autoridades locais no diretório | Miami-Dade com Not Reporting na amostra. Integração independente municipal/condal pendente |
| Outros 48 estados | Pesquisa por código estadual prevista. NOAA/NWS meteorológico já existe em EOS | Cobertura civil local não demonstrada |
| Federal | NWS e NOAA/NHC no subsistema de hazards; FEMA declarations é outro produto | IPAWS Live Feed depende de acesso autorizado; alertas meteorológicos não substituem ordens locais |

Em main (`879bb028`), `getHazardNetwork` consulta NWS por ponto, mais USGS, NHC, Open-Meteo e outros canais. O PR #33 cobre a experiência de tornado e permanece separado. Os handoffs do iPhone de 27/11 documentam a permissão do iOS e o caminho compartilhado `lib/vapid.ts`. A busca nova não deve depender dos alvos geográficos da varredura de push.

### Fontes locais e federais adicionais

O [mapa oficial de LA County](https://lacounty.maps.arcgis.com/apps/webappviewer/index.html?id=695f0c805ba046b28c84da79bbf252dc) aponta para o [FeatureServer Genasys do condado](https://www.arcgis.com/home/item.html?id=e8285c6509ec4269b5cd2aef02f41c8f). O adaptador consultou 64 avisos poligonais públicos e operacionais. Nessas duas amostras os 64 avisos também estavam no Cal OES. O mapa do condado avisa que cobre emergências regionais. O RSS do LAFD respondeu com matérias antigas. A leitura complementar do índice oficial recuperou dois boletins, incluindo a ordem de 30/11, sem inferir vigência. A página de incidentes ativos do condado oferece o Genasys, inclusive quando mostra nenhuma ativação regional. As duas observações impedem usar essas páginas para afirmar ausência de ordens locais.

As fontes federais NWS e NOAA/NHC responderam com sucesso. A consulta NWS com os eventos civis selecionados estava vazia. O [NWS](https://www.weather.gov/pca/) informa que não dissemina CAP para Non-Weather Emergency Messages. [Evacuation Immediate](https://www.weather.gov/meg/nonwxrelatedemergmesg) abrange recomendações e ordens. A presença desse código por si só não determina obrigação. O EOS mantém a consulta meteorológica existente e o portal NWS como referência. A ingestão civil nacional permanece parcial.

Em Miami-Dade, a [página de ativação](https://www.miamidade.gov/global/emergency/activation/home.page) distingue explicitamente ordens de zonas de planejamento. O item ArcGIS da camada de ordens está vinculado à página, mas a API de configuração respondeu erro de acesso 403. Em Palm Beach, os boletins e ordens anteriores estão no [portal de furacões](https://discover.pbc.gov/oem/Pages/Hurricane.aspx) e o DART lista ordens como recurso. Broward mantém o [portal oficial](https://www.broward.org/emergency/Pages/Default.aspx). Nesta etapa não foi demonstrado um feed local de produção, acessível e com vigência estruturada para os três condados. Os três links acompanham a consulta FL.

## Auditoria pontual dos 67 condados FL

Status do campo de evacuação da FDEM na coleta de 01/12/2026. A situação pode mudar a qualquer momento.

| Condado | Status publicado |
|---|---|
| Alachua County | No Evacuations |
| Baker County | Not Reporting |
| Bay County | Evacuation Lifted |
| Bradford County | No Evacuations |
| Brevard County | Information |
| Broward County | No Evacuations |
| Calhoun County | No Evacuations |
| Charlotte County | Not Reporting |
| Citrus County | No Evacuations |
| Clay County | Not Reporting |
| Collier County | Not Reporting |
| Columbia County | Not Reporting |
| Desoto County | No Evacuations |
| Dixie County | No Evacuations |
| Duval County | No Evacuations |
| Escambia County | Evacuation Lifted |
| Flagler County | Not Reporting |
| Franklin County | Evacuation Lifted |
| Gadsden County | No Evacuations |
| Gilchrist County | Not Reporting |
| Glades County | Not Reporting |
| Gulf County | Evacuation Lifted |
| Hamilton County | No Evacuations |
| Hardee County | Not Reporting |
| Hendry County | No Evacuations |
| Hernando County | No Evacuations |
| Highlands County | No Evacuations |
| Hillsborough County | Not Reporting |
| Holmes County | No Evacuations |
| Indian River County | Not Reporting |
| Jackson County | Not Reporting |
| Jefferson County | No Evacuations |
| Lafayette County | No Evacuations |
| Lake County | No Evacuations |
| Lee County | No Evacuations |
| Leon County | No Evacuations |
| Levy County | No Evacuations |
| Liberty County | No Evacuations |
| Madison County | Not Reporting |
| Manatee County | Not Reporting |
| Marion County | No Evacuations |
| Martin County | No Evacuations |
| Miami-Dade County | Not Reporting |
| Monroe County | No Evacuations |
| Nassau County | No Evacuations |
| Okaloosa County | Evacuation Lifted |
| Okeechobee County | Not Reporting |
| Orange County | Not Reporting |
| Osceola County | Not Reporting |
| Palm Beach County | No Evacuations |
| Pasco County | No Evacuations |
| Pinellas County | Not Reporting |
| Polk County | Not Reporting |
| Putnam County | No Evacuations |
| Santa Rosa County | Evacuation Lifted |
| Sarasota County | Not Reporting |
| Seminole County | Voluntary |
| St. Johns County | No Evacuations |
| St. Lucie County | No Evacuations |
| Sumter County | Not Reporting |
| Suwannee County | No Evacuations |
| Taylor County | No Evacuations |
| Union County | No Evacuations |
| Volusia County | No Evacuations |
| Wakulla County | Evacuation Lifted |
| Walton County | Evacuation Lifted |
| Washington County | No Evacuations |

## Matriz dos 50 estados

O EOS mantém NOAA/NWS no serviço meteorológico. O portal NWS não indica cobertura civil verificada na matriz.

| Estado | Cobertura civil confirmada |
|---|---|
| AL | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| AK | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| AZ | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| AR | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| CA | Cal OES parcial. LA County OEM/Genasys e boletins LAFD. Cobertura municipal variável. |
| CO | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| CT | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| DE | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| FL | FDEM/SERT com 67 registros. Frescor e reporte dependem de cada condado. |
| GA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| HI | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| ID | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| IL | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| IN | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| IA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| KS | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| KY | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| LA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| ME | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MD | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MI | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MN | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MS | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MO | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| MT | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NE | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NV | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NH | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NJ | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NM | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NY | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| NC | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| ND | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| OH | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| OK | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| OR | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| PA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| RI | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| SC | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| SD | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| TN | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| TX | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| UT | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| VT | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| VA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| WA | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| WV | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| WI | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |
| WY | Consulta disponível. Fonte civil estadual ou municipal ainda não verificada. |

### Referências históricas para testes isolados

A [tabela IPAWS Archive da FEMA](https://gis.fema.gov/arcgis/rest/services/FEMA/IPAWS_Archive/FeatureServer/1) identificou o boletim real de LA City Public Alerts “Evacuation Warning Lifted (Rain Storm)”, emitido em 20/11/2026 00:08:11 UTC. O evento CAP é “Local Area Emergency”. Isso confirma que o título e o tipo CAP podem comunicar dimensões diferentes. A [FEMA documenta um atraso de 24 horas](https://gis.fema.gov/arcgis/rest/services/FEMA/IPAWS_Archive/FeatureServer). O arquivo é material para validação histórica isolada.

## Inventário dos 58 condados CA

Em 01/12/2026, o inventário registrava 51 condados em uso, três fontes desabilitadas e quatro sem dados. Os campos abaixo medem disponibilidade no inventário. Vigência e completude exigem consulta aos emissores locais. [California Evacuation Inventory, Cal OES](https://www.arcgis.com/home/item.html?id=c685585b99da416fa6ab70027597ad47)

| Condado | Fonte registrada | Uso pelo Cal OES | Aquisição |
|---|---|---|---|
| Alameda | Zonehaven | Yes | Acquired |
| Alpine | County | No | Disabled |
| Amador | County | Yes | Acquired |
| Butte | County | Yes | Acquired |
| Calaveras | Zonehaven | Yes | Acquired |
| Colusa | County | Yes | Acquired |
| Contra Costa | Zonehaven | Yes | Acquired |
| Del Norte | Zonehaven | Yes | Acquired |
| El Dorado | County | Yes | Acquired |
| Fresno | County | Yes | Acquired |
| Glenn | County | Yes | Acquired |
| Humboldt | Zonehaven | Yes | Acquired |
| Imperial | — | No | No Data |
| Inyo | Zonehaven | Yes | Acquired |
| Kern | Zonehaven | Yes | Acquired |
| Kings | — | No | No Data |
| Lake | Zonehaven | Yes | Acquired |
| Lassen | Zonehaven | Yes | Acquired |
| Los Angeles | Zonehaven | Yes | Acquired |
| Madera | Zonehaven | Yes | Acquired |
| Marin | Zonehaven | Yes | Acquired |
| Mariposa | County | Yes | Acquired |
| Mendocino | Zonehaven | Yes | Acquired |
| Merced | — | No | No Data |
| Modoc | Zonehaven | Yes | Acquired |
| Mono | Zonehaven | Yes | Acquired |
| Monterey | Zonehaven | Yes | Acquired |
| Napa | Zonehaven | Yes | Acquired |
| Nevada | Zonehaven | Yes | Acquired |
| Orange | County | Yes | Acquired |
| Placer | County | Yes | Acquired |
| Plumas | Zonehaven | Yes | Acquired |
| Riverside | Zonehaven | Yes | Acquired |
| Sacramento | County | No | Disabled |
| San Benito | County | Yes | Acquired |
| San Bernardino | County | Yes | Acquired |
| San Diego | Zonehaven | Yes | Acquired |
| San Francisco | — | No | No Data |
| San Joaquin | County | Yes | Acquired |
| San Luis Obispo | County | Yes | Acquired |
| San Mateo | Zonehaven | Yes | Acquired |
| Santa Barbara | Zonehaven | Yes | Acquired |
| Santa Clara | Zonehaven | Yes | Acquired |
| Santa Cruz | Zonehaven | Yes | Acquired |
| Shasta | Zonehaven | Yes | Acquired |
| Sierra | Zonehaven | Yes | Acquired |
| Siskiyou | Zonehaven | Yes | Acquired |
| Solano | Zonehaven | Yes | Acquired |
| Sonoma | County | Yes | Acquired |
| Stanislaus | County | No | Disabled |
| Sutter | Zonehaven | Yes | Acquired |
| Tehama | Zonehaven | Yes | Acquired |
| Trinity | Zonehaven | Yes | Acquired |
| Tulare | Zonehaven | Yes | Acquired |
| Tuolumne | County | Yes | Acquired |
| Ventura | County | Yes | Acquired |
| Yolo | Zonehaven | Yes | Acquired |
| Yuba | Zonehaven | Yes | Acquired |

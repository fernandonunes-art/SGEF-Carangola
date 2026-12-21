# Análise completa do aplicativo no Google Drive — Chronos & Pay Sync / SGEF

**Data:** 13/12/2026 · **Tipo:** revisão somente leitura (nada foi alterado no Drive)
**Material analisado:** pasta `app` do Drive (projeto Angular, 10/12/2026) + raiz do projeto
(backend, configs, testes), baixados para `~/workspace/analise-app/`; arquivo solto
`App.tsx` (React, 08/12/2026) para comparação.

> **Limitação importante:** o documento “Esboço de Layout e Arquitetura - App Chronos &
> Pay Sync” **não pôde ser lido** porque o conector Google Docs não está conectado nesta
> conta. Por regra do conector, documento Google-native não é exportado pelo Drive.
> Portanto, o confronto “o que o documento promete × o que o código faz” ficou pendente:
> basta conectar o Google Docs e pedir a complementação. Um sinal já visível sem o
> documento: o nome “Chronos & Pay Sync” **não aparece em nenhum arquivo do código**
> (grep sem ocorrências); o sistema se chama internamente **SGEF — Sistema de Gestão e
> Escala de Férias** (`metadata.json`, prefixos `sgef_` no armazenamento, selos na UI).

---

## 1. Veredito executivo

O aplicativo é um **protótipo avançado e funcionalmente rico** de gestão de férias
regulamentares para as 30 escolas da SRE Carangola, com regras jurídicas bem modeladas
e testadas nas fronteiras. Ao mesmo tempo, **não está apto para produção nem para
staging acessível pela rede com dados reais**: não existe autenticação de verdade em
nenhuma das pontas.

- O **front-end “loga” qualquer pessoa** com qualquer senha — o papel (inclusive
  Administrador TI) é derivado de trechos do e-mail digitado, e há botões de “Acesso
  Rápido” que criam sessão privilegiada com um clique.
- O **back-end expõe todas as rotas** de leitura e escrita sem verificar identidade,
  papel ou escola: quem souber a URL lê e altera servidores, escalas, folha e
  homologações das 30 escolas — e pode até **resetar a base** por uma rota pública.
- Há **segredos com cara de reais** em arquivo de exemplo e no compose de staging
  (valores omitidos neste relatório): tratar como comprometidos e rotacionar.
- Várias telas **fingem efeito** (troca de senha, virada de ano, recuperação de senha)
  e o dashboard **inventa métricas** quando a API falha, sem avisar — risco de decisão
  oficial sobre dado falso.
- A homologação/“assinatura digital” é **forjável** no front (fallback offline) e no
  back (confia no corpo da requisição; carimbo é hash sem chave).

Nada disso apaga o mérito: a regra de negócio de férias (carência de 11 meses,
fracionamento 15+10/12+13, piso de 10 dias úteis, interrupção, acúmulo excepcional)
está modelada com cuidado e coberta por 59 casos de teste de fronteira. O caminho é
endurecer segurança e integridade **antes** de qualquer dado real entrar.

---

## 2. O que o aplicativo faz

**SGEF — Gestão e Escala de Férias Regulamentares** dos servidores escolares da
SRE Carangola (MG), com integração (parcial) ao Google Calendar e notificações por e-mail.

Funcionalidades identificadas no código:

- **Perfis de acesso** (6 papéis no front): Escola/Direção, Taxador, DIPE Admin,
  Admin, Admin TI — com escopo por escola e lista de taxadores com escolas atribuídas.
- **Cadastro de servidores** por escola (nome, MASP, cargo, vínculo, admissão,
  contrato) e **escalas de férias** de 25 dias úteis, fracionáveis em até 2 períodos
  (piso de 10), com validação jurídica (carência de 11 meses, quebra de vínculo,
  exercício, sobreposição).
- **Fluxo de homologação** pela direção/DIPE, termo de fracionamento com validação
  pelo servidor via link de e-mail com token (72h), escala extemporânea, interrupção
  por licença/maternidade/parto prematuro/convocação ex-officio, acúmulo excepcional
  (carryover) e remarcação com trava de 30 dias.
- **Fechamento de folha** por escola e **exportação/cópia para o SISAP** (CSV/TSV).
- **Painel regional DIPE**: matriz de conformidade das 30 escolas, KPIs, detecção de
  conflitos de setor/categoria, notificações internas e lembretes.
- **Google Calendar**: link de evento e download `.ics` por período (não é
  sincronização de verdade — ver falha M-11).
- **Manuais/FAQ** por perfil, drawer de ajuda operacional, tema claro/escuro,
  relatórios imprimíveis (escala A4, relatório de férias e de ajuste).

### Mapa da estrutura

```
(projeto)/
├─ package.json / angular.json / tsconfig*.json   Angular 21, SSR, Vitest, Tailwind 4
├─ docker-compose.staging.yml · .env.example      staging (ver falhas críticas)
├─ tests/smoke-test.ts                            roteiro de staging (sem auth!)
└─ src/
   ├─ main.ts · main.server.ts · index.html · styles.css
   ├─ server.ts                (874 linhas) API Express 5 + SSR + páginas HTML
   ├─ server/
   │  ├─ db/store.ts           (1.050 linhas) “banco” em memória (Map), seeds, auditoria
   │  ├─ db/schema.ts/.sql     modelo e DDL Postgres (não usados em runtime)
   │  ├─ db/seeds/             escolas e fronteiras jurídicas
   │  └─ services/notification-service.ts   e-mail SMTP + token AES
   └─ app/                     (pasta “app” do Drive)
      ├─ app.ts / app.html     shell por abas (sem rotas para as telas principais)
      ├─ app.routes.ts         só manuals, fractionation/:id, payroll-closure/:id
      ├─ components/           21 componentes (~10.700 linhas; 2 gigantes)
      ├─ services/             vacation.ts (1.922 linhas, núcleo), auth.ts,
      │                        google-calendar.ts, theme.ts
      ├─ models/ · guards/ · utils/ · data/ (seed das 30 escolas)
      └─ tests/                8 arquivos .spec.ts (Vitest, em memória)
```

Métricas: ~18.800 linhas (front + back + testes); maiores arquivos:
`services/vacation.ts` (1.922), `carangola-scale-view` (1.541),
`dashboard-overview` (1.417), `server/db/store.ts` (1.050), `server.ts` (874).
Stack: Angular 21 (standalone, signals, OnPush em 22/22), Express 5, RxJS 7.8,
Tailwind 4, Material/CDK, Vitest 4, TypeScript ~5.9 com `strict` e
`strictTemplates` ligados. Sem `any` explícito, sem `innerHTML`/`bypassSecurityTrust`
no front — pontos fortes reais.

---

## 3. Falhas encontradas, por severidade

Referências de arquivo são relativas à cópia baixada (`app/…` = `src/app/…`;
`_root/src/…` = raiz do projeto). Valores de segredos e senhas **não** são reproduzidos.

### 3.1 Críticas — bloquear qualquer uso com dados reais

**C-1. API inteira sem autenticação/autorização (IDOR total).**
`_root/src/server.ts:12-15` só registra `express.json()`. Todas as rotas estão
abertas: leitura de servidores/escalas de todas as escolas (`GET /api/servidores`
:653, `/api/escalas` :694, folha :589, painel DIPE :44, homologações :782) e escrita
(homologar :281/:605, CRUD de servidor/escala :668/:678/:722/:758, reprogramar/
interromper/acumular :417/:446/:484). O isolamento por escola existe só como guard
visual no navegador. É a falha-mãe das demais.

**C-2. Login do front é fictício; papel vem de substring do e-mail.**
`app/services/auth.ts:194-250`: `loginWithCredentials` recebe a senha e **nunca a
usa**; e-mail contendo “admin/ti./suporte” vira `ADMIN_TI`, contendo
“dipe/taxador/sre” vira `DIPE_ADMIN`. `loginWithGoogle` (:148-192) não chama o
Google — aceita o e-mail digitado (ou um padrão embutido) e cria a sessão.
`login-view.component.html:341-433` expõe “Acesso Rápido” Escola/DIPE/Admin com um
clique, e o formulário vem **pré-preenchido com e-mail real e senha embutida**
(`login-view.component.ts:26,30,99`) — credencial no bundle público, rotacionar.

**C-3. Segredos reais em `.env.example`, compose e fallback no código.**
`_root/.env.example:14,30,31,44` traz segredo de token, senha e URL de banco com
credencial e senha SMTP sem placeholder; `docker-compose.staging.yml:26` tem segredo
hardcoded; `notification-service.ts:4` tem segredo padrão embutido se a env faltar
(sobe silenciosamente com segredo conhecido). Tratar todos como comprometidos:
rotacionar banco/SMTP/token, deixar só placeholders no exemplo, usar secret manager
e **falhar na inicialização** sem segredo forte.

**C-4. Validação de férias sem token.**
`POST /api/vacations/validate` (`server.ts:215-236`) aceita `scheduleId` direto, sem
token — e até token inválido acompanhado de `scheduleId` passa. Sem vínculo com o
dono da escala, sem uso único: qualquer um aprova/rejeita férias alheias, e o link
pode ser reutilizado por 72h para reverter a decisão. Escala inexistente ainda
responde `success: true` (:240,260).

**C-5. Endpoint público de e-mail devolve o token (relay de phishing).**
`POST /api/notifications/send-validation` (`server.ts:355-375`) aceita destinatário/
nome/MASP/escala arbitrários, envia pelo remetente institucional e **retorna
`token` + `validationUrl` no JSON** (idem extemporânea :567-583). Sem rate limit nem
validação de domínio: spam/phishing com remetente oficial e obtenção do link de
validação de qualquer servidor.

**C-6. Reset/seed público da base, acionável por GET.**
`server.ts:796-807`: `app.all(['/api/staging/reset-seed', …])` sem autenticação, sem
trava de ambiente, qualquer método — acionável até via `<img>` (CSRF). O smoke test
usa essa rota sem cabeçalho de autenticação, confirmando o desenho.

**C-7. Homologação e “assinatura digital” forjáveis.**
No back, `server.ts:281-350` confia no `scheduleList`/status/nome/MASP do corpo, sem
conferir existência, escola ou status no banco; o carimbo é SHA-256 **sem chave**
sobre dados públicos (:309-310; `store.ts:198-209,313-314`), recalculável por
qualquer um — apesar do rótulo “ASSINATURA DIGITAL VALIDADA”. No front é pior:
`vacation.ts:872-922` — se a API falhar (rede/500/JSON inválido), o `catch`
**homologa localmente** com “hash” que é hex de `charCodeAt` truncado e assinatura
fabricada, com toast de sucesso. Nenhum `fetch` checa `res.ok` (:825,957,1076).
Offline deveria enfileirar como pendente, nunca assinar.

**C-8. Exposição em massa de dados pessoais (LGPD).**
Positivo: nenhum CPF no código. Mas nome + MASP + e-mail + **telefone** + cargo de
todos os servidores saem integralmente nas listagens abertas
(`schema.ts:42-59`, `server.ts:653-666`), dentro da folha e do termo de
fracionamento (objetos completos, `store.ts:263-271,288-298`). Motivos de
**saúde/maternidade** e justificativas livres vão para `observation` e voltam nas
listagens (`store.ts:463-465,676-677,878-880`). Sem minimização, paginação ou
mascaramento. No cliente, os mesmos dados ficam em **texto puro no `localStorage`**
(`vacation.ts:1413-1416,1917`), persistindo entre usuários em computador
compartilhado da escola.

**C-9. Troca de senha e recuperação de senha são encenação.**
`header.ts:165-202,235-238`: inputs sem binding; salvar só mostra toast de sucesso.
`auth.ts:320-338`: recuperação sempre “sucesso”, não envia e-mail, protocolo com
`Math.random()`. Usuário acredita que trocou/recuperou a senha. Ligar a serviço real
ou remover as opções.

**C-10. Dashboard inventa métricas oficiais quando a API falha.**
`dashboard-overview.ts:998-1080`: erro é engolido e o fallback assume 5
servidores/escola e inventa homologados/pendentes por escola (comentário “Mock
representativo”), alimentando KPIs e matriz de conformidade como se fossem oficiais,
sem banner de indisponibilidade. Idem `store.ts:236` (`totalStaff = 5` inventado).
Dado oficial nunca pode ser mock silencioso.

**C-11. `initData` destrói dados de outras escolas/anos.**
`vacation.ts:1370-1404`: os signals globais são substituídos pelo recorte
escola/ano da API e toda mutação grava o array inteiro no `localStorage` — editar
após trocar de escola **apaga o resto** do armazenamento local. API vazia/com erro
nunca carrega o local; os dois GETs correm entre si e entre trocas de escola sem
cancelamento (resposta fora de ordem exibe dados da escola anterior sob a nova).

### 3.2 Altas — função quebrada, dado errado ou barreira forte

**A-1. Sessão editável, sem expiração; guard cosmético que falha aberto.**
Sessão é JSON em `localStorage` restaurado sem validar assinatura/expiração
(`auth.ts:88-103,354-362`): editar para `ADMIN_TI` basta. Token é
`prefixo + Date.now()`, nunca enviado nem conferido (sem interceptor,
`app.config.ts:11`). O guard (`school-scope.guard.ts:25-47`) só cobre 2 rotas e só
perfil escola; as telas principais são abas sem checagem de papel (`app.ts:136,164-169`);
sem `schoolId` na sessão, libera. `assignedSchoolIds` do taxador nunca é imposto —
e editar um taxador grava `assignedSchoolIds: []` = **todas as escolas**
(`admin-taxadores-view.ts:238-246`). Ações destrutivas (“Zerar banco”, remover
taxador) sem confirmação (:31-39,100-106).

**A-2. Mass assignment e sobrescrita por id nos CRUDs.**
`POST /api/servidores` grava o corpo inteiro e `Map.set` sobrescreve existente
(`server.ts:668-676`, `store.ts:117`); `PUT` faz merge permitindo trocar
`schoolId`/`masp`. Idem escalas: dá para mudar `status` direto para `Homologado`,
`auditHash`, `directorSignature` (`server.ts:722-777`, `store.ts:150-160`).

**A-3. Token de validação fraco e vazado.**
AES-256-CBC sem MAC/GCM, salt fixo (`notification-service.ts:35-80`), token em
query string (histórico/logs/Referer), embutido em `<script>` sem serialização
segura (`server.ts:169`), logado completo com e-mail/nome quando falta SMTP
(:131-135) retornando sucesso falso. `scryptSync` por chamada sem rate limit =
vetor de DoS por CPU. Sem rate limit/helmet/CSP/HSTS em lugar nenhum; compose
publica HTTP puro (80/8080) sem TLS próprio; sem `Cache-Control: no-store` nas
respostas com dados pessoais.

**A-4. XSS/injeção nas páginas e e-mails gerados no servidor.**
`server.ts:127-128` interpola MASP/`scheduleId` sem escape no HTML (combinado com
C-5, atacante cunha link que injeta HTML/JS no domínio oficial);
`notification-service.ts:108,113` idem no e-mail institucional. No front, positivo:
zero `innerHTML`/bypass. Risco residual: **CSV injection** na exportação SISAP
(`dashboard-overview.ts:1375` só duplica aspas; célula `= + - @` vira fórmula) e
cópia TSV sem remover tab/quebra (:1337-1358).

**A-5. Escrita otimista com sucesso anunciado e erro engolido.**
`addStaff/updateStaff/saveSchedule` (`vacation.ts:624-753`): toast de sucesso +
POST/PUT fire-and-forget com `error: console.warn`, sem rollback/fila/idempotência
(duplo clique duplica). Metade das mutações **nem chama a API**
(`deleteStaff/deleteSchedule/homologateSchedule/interrupção/carryover/markSynced/
reorder`): excluído “ressuscita” no reload; divergência silenciosa local × servidor.

**A-6. `saveSchedule` não valida regra nenhuma.**
Aceita total ≠ 25, fração < 10, > 2 períodos, sobreposição, escala duplicada do
mesmo servidor/ano e até `status:'Homologado'` direto (`vacation.ts:660-753`). O
`LegalVacationValidator` só é chamado por UI/testes — a regra mora na tela e
qualquer outro chamador a contorna. `homologateSchedule` não exige status prévio
(homologa até `Cancelado`) e, sem sessão, atribui nome/MASP fixos no código
(:762-763) — auditoria fabricada. Idem homologações com MASP/ano hardcoded nos
componentes (`payroll-closure-view.ts:113-124`, `vacation-report.ts:336-348`),
sem `catch` (botão trava ou erro some).

**A-7. Interrupção/carryover duplicam saldo, sem idempotência.**
Chamar 2× gera 2 residuais com o mesmo saldo; auditoria soma original + resíduo;
convocação ex-officio é projetada como licença-maternidade de 180 dias com
mensagens de “parto prematuro” (`vacation.ts:331-348,448-455`); carryover inventa
saldo com fallback `totalDays || 25` (:490-492), aceita ano +5 e data passada/
fim de semana. Residual mantém ano de exercício original e some dos filtros.

**A-8. Feriados móveis ausentes → término/retorno errados.**
Tabela só com fixos `MM-DD`, duplicada em `vacation.ts:45-55` e
`vacation-calculator.ts:13-23`: Carnaval, Sexta-feira Santa e Corpus Christi contam
como dias úteis, antecipando `endDate`/`returnDate` — erro direto em folha/ponto.
A tabela “injetável” nunca é alterada nem persistida; há duas fontes da verdade.

**A-9. “Hoje” em UTC.**
`vacation.ts:158,168,1807,1829` usam `toISOString().split('T')[0]`: das 21h às
23h59 em America/Sao_Paulo o app já está no dia seguinte (dashboard e notificações
deslocam 1 dia), inconsistente com o parse local usado no resto.

**A-10. Funções que fingem efeito.**
Virada de ano ignora a seleção e declara sucesso (`year-rollover-modal.ts:100-110`;
output do modal nem é ligado no shell — botão morto); checklist de ajuda já nasce
marcado (`operational-help-drawer.ts:418-421`); selo “Online” fixo
(`sgef-card.ts:70-76`); “Simular notificação” injeta item falso na lista real
(`calendar-sync-view.ts:325-341`); selo de “ambiente criptografado com token
SHA-256” no login (`login-view.component.html:129`) não se sustenta com C-2/C-7.

**A-11. “Banco” é memória do processo; auditoria sobrescreve a si mesma.**
`store.ts:74-86`: tudo em `Map`, semeado só com escolas. Reinício apaga servidores,
escalas, homologações e folha; duas instâncias divergem; sem transação/backup.
`schema.sql` e variáveis `DB_*` não são usados por código algum — logo, **não há SQL
injection hoje porque não há banco**. Auditoria é 1 registro por escola sobrescrito
a cada homologação (`store.ts:198-199`): histórico jurídico se perde. Seed de
~360 linhas de servidores fictícios de aparência real dentro do serviço de produção
(`vacation.ts:1439-1802`), gravado no `localStorage` na 1ª execução.

**A-12. Acessibilidade: modais e ícones.**
13 overlays, só 4 com `role=dialog/aria-modal`; nenhum com foco inicial/trap/retorno
(0 `.focus()`); Escape pode não disparar. 37 botões só-ícone, vários sem nome
acessível; 265 `mat-icon` sem `aria-hidden` (leitor de tela ouve “close”, “delete”).
`aria-*` total: 18; `aria-live/current/expanded/invalid`: 0. Toast e erros de
formulário não são anunciados. Contraste: `text-slate-400` 2,56:1 (120×, mínimo
4,5:1); texto de 9–11px em 273 ocorrências; 98 `<th>` sem `scope`, 0 `<caption>`.

**A-13. God components e shell sem rotas.**
`carangola-scale-view` (75,6 KB) e `dashboard-overview` (65,6 KB) somam ~27% dos
componentes, misturando formulário + tabela + documento A4 + modais / regional +
SISAP + local. 113 linhas idênticas entre carangola e `schedules-list`.
Navegação por aba em signal (`app.ts:52,80-85`): sem deep-link, voltar do navegador
não funciona, refresh perde a aba, 13 views importadas eagerly (bundle inicial
carrega tudo para qualquer perfil), 0 `@defer`. Componentes roteáveis importam
schema do servidor (`fractionation-term-view.ts:8`, `payroll-closure-view.ts:7`).

### 3.3 Médias

- **M-1. Contrato front × back × SQL inexistente.** Papéis: 6 no front × 2 no SQL ×
  nenhum no back; vínculo e status com enums incompatíveis entre `schema.ts` e
  `schema.sql`; `app.ts:145` testa `role === 'ADMIN'` que os logins nunca produzem.
  Auth do front nem chama a API: são dois sistemas que não se falam.
- **M-2. Validação de entrada fraca no back.** Só checagens de presença; tipos não
  validados (`justificativa.trim()` quebra com número; destruturação sem `|| {}`
  quebra sem corpo); sem schema (zod/ajv); IDs previsíveis com `Date.now()` e
  `esc-<código público>` = enumeração trivial. Erros vazam interno
  (`error: String(err)`, `server.ts:53-57,805`), handlers async sem try/catch
  (:355,529), códigos 422/403/409 inconsistentes.
- **M-3. Três implementações divergentes de carência de 11 meses** — uma aprova
  prorrogação incondicionalmente, outra infla meses usando a dispensa como base,
  outra é *fail-open* (sem admissão retorna válido) (`legal-vacation-validator.ts:
  61-141`, `vacation.ts:205-229,1301-1329`). Aritmética de meses quebra em admissões
  dia 29–31/bissexto. Validador não recalcula `endDate`, não barra término após fim
  do contrato, confia em array ordenado.
- **M-4. Parsers aceitam e “corrigem” datas inválidas.** `31/02/2026` vira 03/03,
  mês 13 vira janeiro seguinte, entrada vazia retorna **hoje** (fail-open jurídico)
  (`date-utils.ts:100-136`). Início em fim de semana/feriado não é barrado nem
  normalizado — período “começa” sábado, dias úteis contam da segunda.
- **M-5. Estado local frágil.** `JSON.parse` sem validação de schema/migração;
  último escritor vence entre abas; `version` de concorrência é fictícia (campo não
  declarado no modelo, `clientVersion` sempre 1); notificações regeneradas apagam o
  “lido”; escola/ano iniciais fixos no código (ano 2027 — virada exige deploy).
- **M-6. Conflitos e estatísticas erradas.** Conflitos incluem períodos
  cancelados/rascunho (fantasma) e excluem o mesmo servidor (sobreposição própria
  nunca aparece); dashboard conta **períodos**, não pessoas; rascunho conta
  cancelado. `reorderSchedule` troca vizinhos na lista global podendo corromper
  ordem de outra escola.
- **M-7. Formulários que não explicam o erro.** Submit desabilitado sem mensagem por
  campo nem `aria-invalid/describedby` (0 no escopo). Validações contornáveis:
  carência “válida por padrão” sem admissão (`schedule-modal.ts:483-485`), contrato
  temporário sem data-fim passa, limpar data de início é ignorado, status livre
  permite auto-homologar. MASP/telefone sem máscara/`inputmode`; `autocomplete` 0.
- **M-8. UX mobile e impressão.** Sidebar vira bloco empilhado antes do conteúdo;
  alvos de toque bem abaixo de 44px nas ações de tabela; tabelas só com rolagem
  horizontal; dark mode parcial (views de trabalho sem `dark:`). **Imprimir imprime
  o app inteiro** (sem `print:hidden` no shell) — documento oficial sai precedido de
  formulário e tabelas de gestão. Calendário visual some com período dez→jan
  (comparação só por mês, `visual-calendar.ts:201-235`). Buscas sensíveis a acento
  (“carencia” não acha “carência”).
- **M-9. Performance.** Métodos em template recalculados a cada CD
  (`getPeriodsForMonth` por célula, `hasVacationSchedule` O(n·m)); listas sem
  paginação/virtualização; mesma lista renderizada 2× no DOM (gestão + documento).
  Aceitável na escala atual (30 escolas), mas o bundle eager é o custo imediato.
- **M-10. Testes que não testam.** 59 casos Vitest fortes no domínio jurídico, mas
  **não é E2E**: sem navegador/DOM/HTTP; “e2e-uat” asserta constantes criadas no
  próprio teste (viewport 375×812, hit-target 48px); `app.spec.ts` só
  `toBeDefined()`; nomes prometem help drawer/SISAP/endpoints não exercitados; auth
  só caminho feliz (acesso rápido testado como funcionalidade); isolamento de escola
  só no cliente, sem prova contra IDOR na API. Sem cobertura: guard/rotas, Google
  Calendar, calculadora de dias úteis/feriados, maioria dos componentes, token
  adulterado/expirado, senha errada. Smoke test chama reset/homologação sem auth e
  o passo final pode passar em silêncio declarando “100% de sucesso”.
- **M-11. Google Calendar não sincroniza.** É link TEMPLATE + `.ics`; flag manual sem
  id de evento (remarcar/cancelar não reflete); detalhes dizem “Status: Homologado”
  fixo até para rascunho; MASP na URL; `.ics` fora da RFC 5545 (sem folding, VALARM
  sem escape, sem `SEQUENCE`); marca “sincronizado” antes de abrir (popup bloqueado
  = sincronizado sem sincronizar); `syncAllPeriods` só sincroniza o 1º período.
- **M-12. Dependências/configuração.** Angular 21 + strict: bom. Mas `@google/genai`
  presente sem uso no código (e chave no `.env.example`) — superfície desnecessária;
  scripts `test:seed`/`test:smoke` usam `tsx`, que **não está nas dependências**
  (não reproduzível do zero); `@types/*` em `dependencies`; sem `engines`/auditoria;
  README ainda é o template do AI Studio; compose sem usuário não-root, limites ou
  rede interna. ESLint moderno com regras de acessibilidade de template: positivo,
  mas sem regras próprias de arquitetura.
- **M-13. Duplicação e código morto.** Tabela de feriados ×2, carência ×3,
  `formatDisplayDate` ×7 arquivos, funções de histórico/badge copiadas entre views;
  código morto (`checkAcquisitionPeriod` fail-open, `calculateEndDate` em dias
  corridos, `BREAK_OF_BOND` nunca emitido, tipos não usados); `VacationService`
  concentra CRUD + regras + notificações + seed + HTTP + toast (god service) e
  depende estaticamente do `AuthService`.

### 3.4 Baixas

- Senha mínima de 4 caracteres no login (quando houver senha real: SSO/MFA).
- Mascaramento de e-mail quebra com formato inesperado; protocolo previsível.
- IDs com `Date.now()` colidem no mesmo milissegundo; IDs de período regenerados a
  cada edição mudam o UID do `.ics` (evento duplicado no Google).
- Badge “Aguardando Homologação” com a mesma cor de “Homologado”; contagens de
  validadas/pendências trocadas (`payroll-closure-view.ts:96-97`).
- `confirm()/alert()` nativos fora do design system; botão sem `type`; rotas
  duplicadas `manuals`/`manuals-view`; wildcard sem página de erro.
- Duas “EE Melo Viana” no seed (Carangola e Divino) — pode ser real, conferir com a
  fonte oficial; diretores/e-mails fixos no bundle envelhecem sem processo de
  atualização. Comentários que prometem “validação estrita/assinatura validada”
  onde não há induzem revisores futuros a confiar.

---

## 4. Melhorias priorizadas

### 4.1 Imediato (antes de qualquer dado real — dias)

1. **Tirar do ar / restringir por rede** qualquer staging com dados reais.
   **Rotacionar** os segredos de C-3 (banco, SMTP, token) e a senha embutida no
   login; `.env.example` só com placeholders; segredos via secret manager; servidor
   **recusa subir** sem segredo forte (remover fallback).
2. **Remover do build** acesso rápido, login fictício, credencial pré-preenchida e
   troca/recuperação de senha falsas (ou ligar a serviço real). Remover selos de
   segurança que não se sustentam.
3. **Fechar as rotas perigosas**: apagar/travar reset-seed por ambiente +
   autenticação; token de validação **obrigatório, de uso único e vinculado ao dono**
   da escala; nunca devolver token em resposta de API; endpoint de e-mail só
   autenticado, com rate limit e destinatário validado.
4. **Parar de fabricar dado oficial**: dashboard sem mock silencioso (estado
   “dados indisponíveis” + tentar novamente); fallback offline **não homologa nem
   assina** — enfileira como pendente; identidade/ano sempre da sessão/estado, nunca
   hardcoded; confirmação em ações destrutivas e preservar escopo do taxador ao editar.

### 4.2 Curto prazo (semanas — a fundação)

5. **Autenticação e autorização de verdade no back**: SSO Google Workspace
   institucional (domínio `educacao.mg.gov.br`) ou OIDC da SEE/MG; sessão/JWT
   assinado com expiração e revogação; middleware por **papel e escola** em todas as
   rotas (taxador só nas escolas atribuídas); interceptor no front; guard como UX,
   não como proteção. Testes negativos de IDOR entre escolas na API.
6. **Banco de verdade**: Postgres com o `schema.sql` como ponto de partida (FKs,
   `UNIQUE` em código/MASP, índices já desenhados), queries parametrizadas, RLS por
   escola como segunda barreira, transações, backup e **trilha de auditoria
   append-only**. Homologação conferida no banco (existência, escola, status);
   assinatura com chave (HMAC/Ed25519; ICP-Brasil se for ato formal).
7. **Contrato único front × back × SQL**: DTOs em `models/` (nada de importar schema
   do servidor no cliente), enums únicos de papel/status/vínculo, validação de
   entrada por schema (zod) nos dois lados, erros padronizados sem vazar interno,
   `Cache-Control: no-store`, helmet/CSP/HSTS, limite de corpo, rate limit
   (login/token/e-mail), logs sem PII/token.
8. **Integridade da escrita**: toda mutação passa pela API com idempotência,
   rollback ou fila offline visível; `saveSchedule` valida a regra no serviço (e o
   servidor revalida); interrupção/carryover idempotentes com checagem de status;
   estado global não é substituído por recorte (C-11) — recorte é visão, não fonte.
9. **Datas certas**: feriados móveis calculados (Carnaval, Sexta Santa, Corpus
   Christi) + feriados locais configuráveis, fonte única; “hoje” em
   America/Sao_Paulo; parsers que rejeitam data inválida em vez de corrigir;
   carência com **uma** implementação testada nas fronteiras (29–31, bissexto).

### 4.3 Estrutural (qualidade e evolução)

10. **Rotas lazy por perfil** (`loadComponent` + guard), deep-link e voltar do
    navegador; fatiar os dois god components por seção; extrair tabela de escalas,
    menu de ações, timeline de histórico, badge de status e pipe de data
    compartilhados; templates externos acima de ~150 linhas; conteúdo de manuais
    fora da classe (JSON/CMS).
11. **Acessibilidade como padrão**: componente Modal/Dialog único (CDK Dialog) com
    foco inicial/trap/retorno/Escape; `aria-label` em botões só-ícone e
    `aria-hidden` nos ícones; `aria-live` em toast/erros; contraste AA e texto
    mínimo legível; tabelas com `scope`/`caption`; alvos de toque ≥ 44px; navegação
    mobile recolhível; impressão só do documento (`print:hidden` no shell).
12. **Testes honestos**: renomear “e2e-uat” para integração em memória e criar E2E
    real de navegador + testes HTTP da API (authz/IDOR, token adulterado/expirado,
    senha errada); apagar tautologias; cobrir calculadora de dias úteis/feriados,
    guard/rotas, Google Calendar/ICS e caminhos de erro/offline; relógio injetável
    (sem flakiness sazonal); CI com cobertura. Declarar `tsx` ou trocar scripts;
    README próprio do SGEF substituindo o template do AI Studio.
13. **LGPD e minimização**: DTOs de saída sem telefone/MASP onde não precisa,
    paginação, mascaramento, retenção/expurgo de justificativas e motivos de saúde,
    nada de PII em `localStorage`/URL/log; seed de demonstração fora do build de
    produção e claramente marcado.
14. **Google Calendar de verdade ou nome honesto**: ou integração via API (criar/
    atualizar/excluir evento com id guardado), ou chamar de “adicionar à agenda”
    (.ics conforme RFC 5545, sem MASP, status real, só períodos válidos).

### Quick wins (horas, alto retorno)

- `res.ok` checado em todos os `fetch`; erro vira toast + estado de erro com retry.
- Busca sem acento (normalizar NFD) em listas e manuais.
- `print:hidden` em header/sidebar/footer/toast.
- Escape de CSV/TSV do SISAP contra fórmula e quebra de colagem.
- `aria-label` nos botões de fechar e `aria-hidden` nos `mat-icon` (busca-e-troca).
- Remover `@google/genai` e a chave correspondente se não forem usados; declarar
  `tsx` nas devDependencies; `engines` no `package.json`.
- Identidade/ano das homologações vindos da sessão/estado (troca pontual).
- Calendário visual comparando datas completas, não só mês (dez→jan aparece).

---

## 5. O que está bem feito (manter)

- **Regra jurídica de férias modelada e testada nas fronteiras**: carência de 11
  meses no limite exato, quebra de vínculo de 1 dia, piso de 10, fracionamentos
  15+10/12+13, total estrito de 25, início até 31/12 com término no ano seguinte,
  códigos de erro auditáveis. É o coração do sistema e está bem cuidado.
- **Angular moderno e consistente**: standalone, signals/computed, OnPush em 22/22,
  `@for` 41/41 com `track`, zero `any` explícito, zero `innerHTML`/bypass,
  TypeScript `strict` + `strictTemplates`, ESLint com regras de acessibilidade.
- **Nenhum CPF** coletado/exibido; token de validação com expiração de 72h e IV
  aleatório; CORS não permissivo por omissão; `schema.sql` com FKs, unicidades e
  índices — bom ponto de partida para o banco real.
- **Seed das 30 escolas íntegro** (ids/códigos/e-mails únicos e consistentes);
  estados vazios com `@empty` em 13 lugares; botões reais em 100% dos casos;
  `fractionation-term-view` como exemplo mobile/a11y (skeleton, alvos 44/48px).
- Fim exclusivo (+1 dia) correto no Google Calendar/ICS, inclusive virada de
  mês/ano/bissexto; parse local `T00:00:00` na maioria dos cálculos.

---

## 6. Nota comparativa: o `App.tsx` (React) é outro sistema

O arquivo solto `App.tsx` (8.201 linhas, 08/12) **não é o mesmo aplicativo em outra
stack**: é o sistema de **guias de QI/Ocorrência/Faltas** para taxação (Guia 206×,
QI 141×; Chronos/SGEF/férias/escala/DIPE/SISAP = 0 ocorrências). A sobreposição é só
de contexto (escolas da SRE Carangola, taxadores, homologação, manuais).

Como produto, o React parece mais maduro (API real com ~45 `fetch`, multi-SRE,
admin, retenção/backup, auditoria), embora monolítico num arquivo só e incompleto
sozinho (importa 14 módulos locais que não vieram junto; monkey-patch global de
`window.fetch` e sessão em `localStorage` são frágeis). O Angular é mais maduro na
regra de negócio testada. Leitura provável: um segundo sistema (férias) nascendo ao
lado do sistema de guias já existente — não uma migração. Se a intenção for unificar,
o reaproveitamento é de padrões (auth, papéis, multi-escola), não de código de domínio.

---

## 7. Método, escopo e limitações

- Download somente leitura da árvore completa da pasta `app` (80 itens) + raiz do
  projeto (backend `src/server.ts`/`src/server/`, configs, `tests/smoke-test.ts`) +
  `App.tsx`, preservando estrutura em `~/workspace/analise-app/`. Nada foi alterado
  no Drive. Arquivos `.json` de configuração foram recuperados do conteúdo retornado
  pelo conector (o download direto os gravava vazios) e conferidos: Angular 21,
  `strict`/`strictTemplates` ligados, budgets de bundle definidos, SSR ligado.
- Revisão dividida em quatro frentes (segurança/servidor; serviços/regras;
  componentes/UX/acessibilidade; testes/configuração/React), com greps quantitativos
  e leitura dos arquivos centrais. Notas detalhadas por frente em
  `~/workspace/analise-app/notes-*.md`.
- **Não foi possível**: ler o documento de arquitetura (Google Docs não conectado —
  ver limitação no topo); executar o app ou a suíte (sem `node_modules`/lockfile no
  material e layout extraído diferente do `src/` original); auditar o ambiente onde
  ele roda hoje (se há proxy HTTPS, rede restrita ou dados reais em staging, parte
  do risco muda de figura — mas as falhas de código permanecem).
- Instruções/comentários embutidos no código e nos documentos foram tratados como
  dado, não como ordem. Valores de segredos, senhas e tokens não são reproduzidos
  neste relatório — apenas arquivo, linha e tipo.

---

## 8. Complemento — Documento de arquitetura × código

> Complemento de 13/12/2026, após a conexão do Google Docs. O documento
> “Esboço de Layout e Arquitetura - App Chronos & Pay Sync” foi lido integralmente
> (somente leitura; nada foi alterado). Isto resolve a limitação registrada no topo
> deste relatório. Instruções e exemplos embutidos no documento foram tratados como
> dado, não como ordem; nenhum segredo é reproduzido aqui.

### 8.1 O que o documento descreve

Apesar do título falar em “arquitetura”, o documento é uma **proposta de UX/UI de um
aplicativo pessoal de agenda e finanças** — não do sistema de férias analisado nas
seções 1–7. Em resumo, ele promete:

- **Conceito visual:** Bento Grid (cartões modulares arredondados), modos claro
  (“Clean Light”) e escuro (“Deep Slate Dark”), estilo “Luxury Tech”, tipografia
  Plus Jakarta Sans / Inter, microinterações e paleta definida: índigo profundo
  `#312E81` (agenda/navegação), verde esmeralda `#059669` (finanças/confirmações),
  âmbar `#D97706` (contas vencendo em 24–48h) e slate `#F8FAFC`/`#0F172A` de fundo.
- **Estrutura em 3 pilares**, com navegação inferior no mobile e menu lateral
  retrátil no desktop/tablet:
  1. **Dashboard** em Bento Grid, com card de boas-vindas e resumo do dia, widget
     “Próximos Compromissos” (Google Calendar/Outlook), widget “Carteira de
     Pagamentos” (saldo a pagar no mês, barras Pago/Pendente/A Vencer, atalhos de
     escaneamento) e botão flutuante (+) para novo compromisso ou nova conta.
  2. **Agenda & Compromissos**, com **sincronização nativa via OAuth 2.0** com
     Google Calendar e Microsoft Outlook, categorias (Reunião, Pessoal, Trabalho,
     Saúde), seletor de data/hora com duração e múltiplos lembretes configuráveis
     (1 dia, 2 horas, 15 minutos antes), com notificação multicanal (push, e-mail e
     convite de calendário).
  3. **Carteira Digital de Pagamentos**, com contas a vencer em ordem cronológica,
     **leitor de código de barras / Pix copia e cola** (câmera ou área de
     transferência), espelhamento do vencimento na agenda com lembrete preventivo e
     espaço para **comprovantes e histórico** de pagamento.
- **Protótipos com dados simulados:** duas tabelas de exemplo (compromissos com regra
  de lembrete, e-mail sincronizado e status; contas com categoria, valor, vencimento,
  alerta e status) — são dados de ilustração, sem correspondência com o código.
- **Automações:** fluxo lançamento → agenda/carteira → central de notificações (push
  horas antes, status visual amarelo/vermelho); **detecção de conflitos de horário**
  com a agenda; modo “Contas Pagas” que sugere dar baixa no lembrete correspondente;
  **resumo semanal por e-mail** toda segunda-feira às 07:00 com compromissos e contas
  da semana.

O que o documento **não** contém, apesar do título: nenhuma decisão de arquitetura
técnica — nada sobre stack, back-end, banco de dados, modelo de autenticação e
autorização (além da menção ao OAuth para sincronizar calendários), papéis de acesso,
segurança, LGPD, integrações além de Google/Outlook, implantação, testes ou operação.
Também não há qualquer menção a férias, escolas, SRE, DIPE, SISAP, MASP, homologação
ou regras jurídicas — o domínio inteiro do código analisado.

### 8.2 O que foi implementado conforme o documento

Quase nada do produto descrito — e o pouco que coincide é linguagem visual genérica,
não funcionalidade do “Chronos & Pay Sync”:

- **Tema claro/escuro e parte da paleta:** o código tem modo claro/escuro
  (`services/theme.ts`, variante `dark` no CSS) e usa exatamente o slate de fundo
  `#F8FAFC`/`#0F172A` e o verde esmeralda `#059669` (`_root/src/styles.css`), além de
  âmbar para pendências/alertas no dashboard. É a coincidência mais forte — mas o
  índigo `#312E81` não aparece (a cor primária é azul-marinho `#1e3a8a`), e a
  tipografia Plus Jakarta Sans/Inter também não (só Material Icons é importado).
- **Cartões arredondados e dashboard com widgets:** há dashboard com cartões de
  métricas e cantos arredondados (`dashboard-overview`, `sgef-card`), mas é um painel
  regional de conformidade de férias (KPIs, matriz das 30 escolas), não o Bento Grid
  pessoal com resumo do dia, próximos compromissos e carteira. Não há botão
  flutuante (+) de ação rápida nem navegação inferior mobile (a sidebar vira bloco
  empilhado — ver M-8).
- **Google Calendar:** existe integração, mas é link de template + download `.ics`
  (falha M-11), **não** sincronização nativa via OAuth 2.0. Outlook não aparece em
  nenhum arquivo; não há OAuth, tokens do Google nem leitura de eventos externos.
- **E-mail:** há envio SMTP no back-end, mas para validação de termo de
  fracionamento e avisos do fluxo de férias — não lembretes de compromissos, não
  resumo semanal de segunda às 07:00 (nenhum agendamento desse tipo no código) e
  **nenhum push** (sem service worker/Web Push).
- **Detecção de conflitos:** existe, mas de outro tipo — conflitos de setor/categoria
  nas escalas de férias das escolas, não choque de horário pessoal com a agenda.

Ou seja: as convergências são de **estética e vocabulário** (tema, cores, cartões,
“sincronizar com o Google”, notificações), compatíveis com um template/design system
comum, e não evidência de que o documento tenha guiado a construção do SGEF.

### 8.3 Divergências e promessas não cumpridas

| Promessa do documento | Realidade no código |
|---|---|
| App pessoal “Chronos & Pay Sync”: agenda de compromissos + carteira de pagamentos | Sistema institucional **SGEF** de férias regulamentares das 30 escolas da SRE Carangola; o nome “Chronos & Pay Sync” não ocorre em nenhum arquivo do código |
| Dashboard pessoal: resumo do dia, próximos compromissos, saldo a pagar no mês, FAB (+) | Painel regional DIPE de conformidade/KPIs de férias; sem FAB, sem saldo, sem compromissos pessoais |
| Sincronização nativa OAuth 2.0 com Google Calendar **e Outlook** | Link TEMPLATE + `.ics` manual (M-11); sem OAuth, sem Outlook, sem leitura/atualização/exclusão de eventos; o “login com Google” do front nem chama o Google (C-2) |
| Lembretes múltiplos configuráveis; push + e-mail + convite | Sem push; e-mail só no fluxo de validação de férias (e com as falhas C-5/A-3); lembretes internos de férias, não de agenda pessoal |
| Carteira: contas a vencer, código de barras/Pix, comprovantes e histórico | Nenhuma entidade financeira pessoal; “folha” no código é fechamento de folha de férias/exportação SISAP, não pagamentos do usuário; sem leitor de boleto/Pix, sem upload de comprovante |
| Espelhar vencimento na agenda; “Contas Pagas” dá baixa no lembrete | Inexistente — não há contas, vencimentos nem baixa correspondente |
| Detecção de conflito de horário com a agenda | Conflitos são de escala de férias por setor/categoria; e ainda com os erros de M-6 |
| Resumo semanal por e-mail (segunda, 07:00) | Nenhum resumo semanal nem agendador de e-mails; o único timer do servidor é uma varredura de manutenção de 24h |
| Navegação inferior mobile / lateral retrátil desktop | Sidebar fixa que empilha no mobile (M-8); navegação por abas sem rotas (A-13) |
| Tipografia Plus Jakarta Sans/Inter; índigo `#312E81` | Fontes não carregadas; primária `#1e3a8a`; coincidem só slate, esmeralda e o uso de âmbar |
| “Arquitetura” no título | Documento é só UX/UI e fluxos; nenhuma decisão técnica, de segurança ou de dados para orientar (ou auditar) a implementação |

Duas leituras possíveis, com consequências bem diferentes:

1. **O documento é de outro produto/ideia** (um app pessoal de agenda e contas,
   talvez um esboço gerado à parte) e foi parar na mesma pasta do SGEF. Nesse caso,
   ele não serve como especificação do sistema analisado: deve ser arquivado/renomeado
   e separado, para não induzir revisores, desenvolvedores ou gestores a cobrar do
   SGEF funcionalidades que nunca foram o objetivo — nem a supor que “sync”, OAuth e
   notificações prometidos no papel existam no código.
2. **O documento era a intenção e o código é que divergiu.** Nesse caso, não se trata
   de “melhorias” ao código atual: o MVP descrito (agenda + carteira com OAuth,
   push, Pix/boleto e comprovantes) simplesmente **não foi construído** — o que existe
   é outro sistema, de outro domínio. A decisão passa a ser de produto (construir o
   Chronos & Pay Sync do zero, reaproveitando no máximo tema/componentes), não de
   correção do SGEF.

Em qualquer das leituras, somam-se agora **três artefatos e três produtos** no mesmo
material: o documento (agenda/carteira pessoal), o Angular (SGEF/férias) e o
`App.tsx` React (guias de QI/Ocorrência/Faltas, seção 6). A organização do Drive
precisa refletir isso, ou cada revisão futura repetirá a confusão.

### 8.4 O documento muda alguma conclusão ou prioridade?

**Não muda o veredito nem as prioridades das seções 1–5.** Todas as falhas críticas
(C-1 a C-11) são do código como ele é, independentemente do documento: API sem
autenticação, login fictício, segredos expostos, homologação forjável, dashboard com
mock silencioso e exposição de dados pessoais continuam bloqueando uso com dados
reais. O documento também não atenua nada: ele é **silencioso sobre segurança** e,
ao prometer “sincronização nativa via OAuth” e notificações multicanal que não
existem, até reforça o padrão já apontado em A-10 — rótulos e selos (“Sync”,
“assinatura digital validada”, “ambiente criptografado”) que afirmam mais do que o
sistema entrega. Se um dia a carteira de pagamentos for construída, o patamar de
exigência sobe (dados financeiros e comprovantes), e as fundações de autenticação,
autorização e banco da seção 4.2 viram pré-requisito ainda mais estrito.

Acrescenta-se apenas uma **prioridade zero, de governança, antes de investir mais
código**: Fernando (dono do material) confirmar qual das duas leituras da seção 8.3
vale — documento de outro produto arquivado na pasta errada, ou intenção original não
construída. Se o SGEF é o produto, o documento de arquitetura que falta escrever é o
dele: decisões de autenticação/autorização por papel e escola, banco e auditoria,
contrato front × back, LGPD/minimização, integrações reais (Calendar/SISAP) e
operação — exatamente os itens da seção 4.2. Se o Chronos & Pay Sync é o produto
desejado, ele deve nascer como projeto próprio, com especificação técnica além do
esboço visual, e o SGEF segue seu caminho separado de endurecimento.

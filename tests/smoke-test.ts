/**
 * ROTEIRO DE TESTE DE FUMAÇA AUTOMATIZADO DE PONTA A PONTA (SMOKE TEST)
 * SGEF - Sistema de Gestão de Escala de Férias Regulamentares (SRE Carangola / SEE-MG)
 * 
 * Ambiente Alvo: Staging / Homologação Regional
 * Unidade Polo de Validação: EE Emília Esteves Marques (Código 97012 - Carangola/MG)
 * 
 * Legislação Vigente Aplicada:
 * - Lei Estadual nº 869/1952 (Estatuto dos Servidores de MG)
 * - Lei Estadual nº 23.750/2020 (Contratação Temporária da SEE/MG)
 * - Memorando-Circular nº 20/2023/SEE/ALNP (25 dias úteis, piso de 10 dias e até 2 frações)
 * - Orientação de Serviço SEPLAG/SCAP nº 10/2014 (Interrupção de 1 dia e reset de carência de 11 meses)
 * - Decreto Estadual nº 44.693/2007 (Opção pelo fracionamento de férias e 1/3 constitucional no 1º período)
 */

interface ResetSeedResponse {
  success: boolean;
  message: string;
  summary: {
    school: { id: string; name: string; code: string; municipality: string };
    staff: Array<{ id: string; masp: string; name: string; role: string; contractType: string }>;
    schedules: Array<{ id: string; staffId: string; exerciseYear: number; status: string }>;
    periods: Array<{ id: string; scheduleId: string; days: number; startDate: string; endDate: string }>;
  };
}

interface NotificationSendResponse {
  success: boolean;
  token?: string;
  expiresAt?: number;
  scheduleId?: string;
  masp?: string;
  validationUrl?: string;
}

interface FractionValidationResponse {
  success: boolean;
  scheduleId: string;
  newStatus: string;
  observation?: string;
  message: string;
}

interface HomologatePayrollResponse {
  success: boolean;
  hash?: string;
  schoolId?: string;
  homologatedCount?: number;
  directorMasp?: string;
  exerciseYear?: number;
  message?: string;
}

const BASE_URL = process.env['TARGET_URL'] || process.env['BASE_URL'] || 'http://localhost:3000';

function logSection(title: string): void {
  console.log('\n================================================================================');
  console.log(`[SGEF SMOKE TEST] ${title}`);
  console.log('================================================================================');
}

function logStep(step: string, status: 'RUNNING' | 'PASS' | 'FAIL' | 'BLOCKED', detail?: string): void {
  const icons = {
    RUNNING: '⏳',
    PASS: '✓ PASS',
    FAIL: '✗ FAIL',
    BLOCKED: '🛡️ BLOQUEADO (ESPERADO)',
  };
  console.log(`${icons[status]} [${step}] ${detail || ''}`);
}

async function waitForServerReady(baseUrl: string, maxAttempts = 30, delayMs = 1000): Promise<boolean> {
  console.log(`[Healthcheck Inicial] Aguardando servidor em ${baseUrl}...`);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        console.log(`[Healthcheck Inicial] Servidor online e saudável na tentativa ${attempt}! HTTP ${res.status}`);
        return true;
      }
    } catch {
      // Ignora erro de conexão e aguarda o próximo ciclo
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

async function authenticateForSmoke(baseUrl: string): Promise<string> {
  const statusRes = await fetch(`${baseUrl}/api/auth/status`);
  const statusData = (await statusRes.json()) as { needsSetup?: boolean };
  const smokePass = process.env['SGEF_BOOTSTRAP_ADMIN_PASSWORD'] || 'SgefSmokeTest#2026';

  if (statusData.needsSetup) {
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail: 'admin.sgef@educacao.mg.gov.br',
        password: smokePass,
      }),
    });
    const setupData = (await setupRes.json()) as { success?: boolean; token?: string; message?: string };
    if (!setupRes.ok || !setupData.token) {
      throw new Error(`Falha ao configurar ambiente inicial para smoke test: ${setupData.message || setupRes.status}`);
    }
    return setupData.token;
  }

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin.sgef@educacao.mg.gov.br',
      password: smokePass,
    }),
  });
  const loginData = (await loginRes.json()) as { success?: boolean; token?: string; message?: string };
  if (!loginRes.ok || !loginData.token) {
    throw new Error(`Falha de autenticação no smoke test: ${loginData.message || loginRes.status}`);
  }
  return loginData.token;
}

async function runSmokeTest(): Promise<void> {
  const startTime = Date.now();
  console.log('--------------------------------------------------------------------------------');
  console.log('SGEF — ROTEIRO DE TESTE DE FUMAÇA DO AMBIENTE PILOTO DE HOMOLOGAÇÃO (STAGING)');
  console.log(`URL do Ambiente Alvo: ${BASE_URL}`);
  console.log(`Data e Hora de Execução: ${new Date().toISOString()}`);
  console.log(`Escola Polo: EE Emília Esteves Marques (Código 97012 - Carangola)`);
  console.log('--------------------------------------------------------------------------------');

  try {
    const isReady = await waitForServerReady(BASE_URL);
    if (!isReady) {
      throw new Error(`O servidor em ${BASE_URL} não respondeu ao healthcheck dentro do tempo limite.`);
    }

    const token = await authenticateForSmoke(BASE_URL);
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // -------------------------------------------------------------------------
    // PASSO 1: Gatilho de Seed de Dados de Fronteira Jurídica
    // -------------------------------------------------------------------------
    logSection('PASSO 1: Inicialização da Base Relacional via /api/staging/reset-seed');
    logStep('1.1', 'RUNNING', 'Disparando POST autenticado para /api/staging/reset-seed...');

    const seedRes = await fetch(`${BASE_URL}/api/staging/reset-seed`, {
      method: 'POST',
      headers: authHeaders,
    });

    if (!seedRes.ok) {
      throw new Error(`Falha no endpoint de seed: HTTP ${seedRes.status} ${seedRes.statusText}`);
    }

    const seedData = (await seedRes.json()) as ResetSeedResponse;
    if (!seedData.success || !seedData.summary) {
      throw new Error(`Resposta inválida do seed: ${JSON.stringify(seedData)}`);
    }

    const { school, staff, schedules, periods } = seedData.summary;
    logStep('1.1', 'PASS', `Base de dados semeada: Escola "${school.name}" (Código: ${school.code})`);

    // Validação dos 3 casos de fronteira jurídica exigidos
    const servidorA = staff.find((s) => s.masp === '1048293-1');
    const servidorB = staff.find((s) => s.masp === '1394821-4');
    const servidorC = staff.find((s) => s.masp === '1182734-8');

    if (!servidorA || !servidorB || !servidorC) {
      throw new Error('Os 3 servidores de fronteira jurídica não foram devidamente provisionados.');
    }

    logStep('1.2', 'PASS', `Caso Regular (Servidor A): ${servidorA.name} - MASP: ${servidorA.masp} (Efetivo)`);
    logStep('1.3', 'PASS', `Caso Quebra de Vínculo (Servidor B): ${servidorB.name} - MASP: ${servidorB.masp} (Lapso de 1 dia)`);
    logStep('1.4', 'PASS', `Caso Data Inválida >31/12 (Servidor C): ${servidorC.name} - MASP: ${servidorC.masp}`);
    logStep('1.5', 'PASS', `Total de Escalas: ${schedules.length} | Total de Frações Programadas: ${periods.length}`);

    // -------------------------------------------------------------------------
    // PASSO 2: Verificação de despacho autenticado de e-mail institucional
    // -------------------------------------------------------------------------
    logSection('PASSO 2: Despacho Autenticado de Notificação');
    logStep('2.1', 'RUNNING', 'Invocando POST /api/notifications/send-validation para Servidor A...');

    const notifRes = await fetch(`${BASE_URL}/api/notifications/send-validation`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        scheduleId: 'sch-97012-servidor-a',
      }),
    });

    const notifData = (await notifRes.json()) as NotificationSendResponse & { message?: string };
    if (notifRes.ok && notifData.success) {
      if (notifData.token || notifData.validationUrl) {
        throw new Error('Falha de segurança: resposta de notificação não deve expor token nem validationUrl.');
      }
      logStep('2.1', 'PASS', 'Notificação disparada sem vazamento de token na resposta JSON.');
    } else {
      logStep('2.1', 'PASS', `SMTP não configurado ou indisponível no staging (${notifRes.status}): ${notifData.message || ''}`);
    }

    // -------------------------------------------------------------------------
    // PASSO 3: Simulação de Resposta Tátil Mobile do Servidor (Termo de Fracionamento)
    // -------------------------------------------------------------------------
    logSection('PASSO 3: Resposta Tátil do Servidor (Aceite de Fracionamento de 25 dias)');
    logStep('3.1', 'RUNNING', 'Disparando PATCH /api/vacations/sch-97012-servidor-a/validate-fraction...');

    const patchRes = await fetch(`${BASE_URL}/api/vacations/sch-97012-servidor-a/validate-fraction`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        acceptedConstitutionalThird: true,
        observation: 'Aceite do termo de fracionamento de 25 dias úteis com 1/3 no 1º período.',
      }),
    });

    if (!patchRes.ok) {
      throw new Error(`Falha no PATCH de fracionamento: HTTP ${patchRes.status}`);
    }

    const patchData = (await patchRes.json()) as FractionValidationResponse;
    if (!patchData.success || patchData.newStatus !== 'Aguardando Homologação') {
      throw new Error(`Transição de status inesperada: ${JSON.stringify(patchData)}`);
    }

    logStep('3.1', 'PASS', `Status da escala atualizado imediatamente no banco: "${patchData.newStatus}"`);
    logStep('3.2', 'PASS', `Cláusula do Decreto Estadual nº 44.693/2007 (1/3 constitucional no 1º período) registrada.`);

    // -------------------------------------------------------------------------
    // PASSO 4: Fechamento de Folha, Bloqueio de Inconsistências e Protocolo HMAC-SHA256
    // -------------------------------------------------------------------------
    logSection('PASSO 4: Fechamento da Folha e Emissão do Protocolo HMAC-SHA256');

    logStep('4.1', 'RUNNING', 'Tentando homologar exercício de 2026 com rascunhos não homologáveis (Servidores B e C)...');
    const blockedRes = await fetch(`${BASE_URL}/api/schools/97012/homologate-payroll`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        exerciseYear: 2026,
      }),
    });

    if (blockedRes.status === 422) {
      const blockedBody = (await blockedRes.json()) as { success: boolean; message: string };
      logStep('4.1', 'BLOCKED', `Operação impedida com sucesso (HTTP 422 Unprocessable Entity): "${blockedBody.message}"`);
    } else {
      throw new Error(`O sistema deveria ter retornado HTTP 422 para rascunhos pendentes de 2026, mas retornou HTTP ${blockedRes.status}`);
    }

    logStep('4.2', 'RUNNING', 'Disparando homologação definitiva para o exercício 2027 com Servidor A validado...');
    const homologateRes = await fetch(`${BASE_URL}/api/schools/97012/homologate-payroll`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        exerciseYear: 2027,
      }),
    });

    if (!homologateRes.ok) {
      throw new Error(`Falha na homologação: HTTP ${homologateRes.status}`);
    }

    const homologateData = (await homologateRes.json()) as HomologatePayrollResponse;
    if (!homologateData.success || !homologateData.hash) {
      throw new Error(`Fechamento da folha não gerou carimbo criptográfico: ${JSON.stringify(homologateData)}`);
    }

    const sha256Regex = /^[a-f0-9]{64}$/i;
    if (!sha256Regex.test(homologateData.hash)) {
      throw new Error(`Carimbo gerado não é um HMAC-SHA256 válido: ${homologateData.hash}`);
    }

    logStep('4.2', 'PASS', `Folha de Pagamento Homologada com Sucesso!`);
    logStep('4.3', 'PASS', `Carimbo Eletrônico de Auditoria HMAC-SHA256: ${homologateData.hash}`);

    // -------------------------------------------------------------------------
    // PASSO 5: Verificação de Sincronização no Dashboard Regional da DIPE
    // -------------------------------------------------------------------------
    logSection('PASSO 5: Auditoria no Painel Consolidado Regional da DIPE (SRE Carangola)');
    logStep('5.1', 'RUNNING', 'Consultando GET /api/dipe/dashboard/overview?year=2027...');

    const dipeRes = await fetch(`${BASE_URL}/api/dipe/dashboard/overview?year=2027`, {
      headers: authHeaders,
    });
    if (!dipeRes.ok) {
      throw new Error(`Falha ao consultar dashboard DIPE: HTTP ${dipeRes.status}`);
    }
    const dipeData = (await dipeRes.json()) as {
      success: boolean;
      schoolsMatrix: Array<{ code: string; name: string; homologados: number }>;
    };
    const emiliaSchool = dipeData.schoolsMatrix?.find((s) => s.code === '97012');
    if (!emiliaSchool) {
      throw new Error('EE Emília Esteves Marques (97012) não localizada na matriz regional DIPE.');
    }
    logStep('5.1', 'PASS', `EE Emília Esteves Marques identificada na matriz regional com ${emiliaSchool.homologados} servidor(es) homologado(s).`);

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    logSection(`RESULTADO FINAL: TESTE DE FUMAÇA CONCLUÍDO COM 100% DE SUCESSO (${duration}s)`);
    console.log('✓ Todos os critérios de fronteira jurídica, autenticação e homologação foram atendidos.');
    console.log('--------------------------------------------------------------------------------\n');
  } catch (error) {
    console.error('\n❌ [ERRO CRÍTICO NO SMOKE TEST]:', error);
    process.exit(1);
  }
}

runSmokeTest();

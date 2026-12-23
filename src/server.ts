import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import crypto from 'node:crypto';
import express from 'express';
import { join } from 'node:path';
import { LegalVacationValidator } from './app/utils/legal-vacation-validator.js';
import { dbStore } from './server/db/store.js';
import { seedLegalFrontierData } from './server/db/seeds/legal-frontier-seed.js';
import { sendVacationValidationEmail, verifySecureToken } from './server/services/notification-service.js';
import {
  AuthenticatedRequest,
  createRateLimiter,
  extractBearerToken,
  isAdminRole,
  isSchoolRole,
  isTaxadorOrDipeRole,
  requireAuth,
  requireRole,
  serverAuthService,
} from './server/services/auth-service.js';
import { escapeHtml, getRuntimeSecret } from './server/services/runtime-secret.js';
import { getPublicSupabaseConfig, verifySupabaseAccessToken } from './server/services/supabase-auth.js';
import { isPostgresConfigured } from './server/db/index.js';

const browserDistFolder = join(import.meta.dirname, '../browser');

export const app = express();
let angularApp: AngularNodeAppEngine | null = null;

function getAngularApp(): AngularNodeAppEngine {
  if (!angularApp) {
    angularApp = new AngularNodeAppEngine();
  }
  return angularApp;
}

// Cabeçalhos de segurança HTTP e proteção contra cache de PII
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  const supabaseConfig = getPublicSupabaseConfig();
  const connectSrc = supabaseConfig.origin
    ? `'self' ${supabaseConfig.origin}`
    : "'self'";
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src ${connectSrc}; frame-ancestors 'self';`
  );

  if (process.env['NODE_ENV'] === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }

  next();
});

app.use(express.json({ limit: '512kb' }));

// Tratamento seguro para JSON malformado no corpo da requisição
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ success: false, message: 'Corpo da requisição JSON inválido.' });
    return;
  }
  next(err);
});

const authRateLimiter = createRateLimiter(25, 60_000);
const mailRateLimiter = createRateLimiter(15, 60_000);
const tokenValidationLimiter = createRateLimiter(30, 60_000);

function getParam(param: string | string[] | undefined): string {
  if (Array.isArray(param)) return param[0] || '';
  return param || '';
}

function getQueryString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim();
  return '';
}

// =========================================================================
// HEALTHCHECK E AUTENTICAÇÃO
// =========================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    status: 'healthy',
    service: 'sgef-sre-carangola',
    databaseConfigured: isPostgresConfigured(),
    supabaseAuthEnabled: getPublicSupabaseConfig().enabled,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/auth/supabase/config', (_req, res) => {
  const config = getPublicSupabaseConfig();
  res.json({
    success: true,
    enabled: config.enabled,
    url: config.url,
    anonKey: config.anonKey,
  });
});

app.get('/api/auth/status', (req, res) => {
  const token = extractBearerToken(req);
  const user = token ? serverAuthService.verifyBearerToken(token) : null;
  res.json({
    success: true,
    needsSetup: serverAuthService.isSetupNeeded(),
    supabaseEnabled: getPublicSupabaseConfig().enabled,
    authenticated: user !== null,
    user,
  });
});

app.post('/api/auth/setup', authRateLimiter, (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const password = typeof body['password'] === 'string' ? body['password'] : '';
  const adminEmail = typeof body['adminEmail'] === 'string' ? body['adminEmail'] : undefined;
  const adminName = typeof body['adminName'] === 'string' ? body['adminName'] : undefined;

  const result = serverAuthService.completeInitialSetup({ password, adminEmail, adminName });
  res.status(result.status).json({
    success: result.success,
    message: result.message,
    user: result.user,
    token: result.token,
  });
});

app.post('/api/auth/login', authRateLimiter, (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const email = typeof body['email'] === 'string' ? body['email'] : '';
  const password = typeof body['password'] === 'string' ? body['password'] : '';
  const schoolId = typeof body['schoolId'] === 'string' ? body['schoolId'] : undefined;

  const result = serverAuthService.authenticate(email, password, schoolId);
  res.status(result.status).json({
    success: result.success,
    message: result.message,
    user: result.user,
    token: result.token,
  });
});

app.post('/api/auth/supabase', authRateLimiter, async (req, res) => {
  const supabaseConfig = getPublicSupabaseConfig();
  if (!supabaseConfig.enabled) {
    res.status(503).json({
      success: false,
      message: 'Supabase Auth não está configurado neste servidor. Defina SUPABASE_URL e SUPABASE_ANON_KEY nas variáveis de ambiente.',
    });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const accessToken = typeof body['accessToken'] === 'string' ? body['accessToken'] : '';
  const schoolId = typeof body['schoolId'] === 'string' ? body['schoolId'] : undefined;

  if (!accessToken) {
    res.status(400).json({
      success: false,
      message: 'Token de autenticação do Google/Supabase ausente.',
    });
    return;
  }

  const verified = await verifySupabaseAccessToken(accessToken);
  if (!verified) {
    res.status(401).json({
      success: false,
      message: 'Não foi possível validar sua conta Google junto ao Supabase Auth ou o e-mail não está confirmado.',
    });
    return;
  }

  const result = await serverAuthService.authenticateVerifiedEmail(
    verified.email,
    schoolId,
    verified.name
  );
  res.status(result.status).json({
    success: result.success,
    message: result.message,
    user: result.user,
    token: result.token,
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authToken) {
    serverAuthService.revokeToken(req.authToken);
  }
  res.json({ success: true, message: 'Sessão encerrada com segurança.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ success: true, user: req.authUser });
});

app.post('/api/auth/change-password', requireAuth, authRateLimiter, (req: AuthenticatedRequest, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const currentPassword = typeof body['currentPassword'] === 'string' ? body['currentPassword'] : '';
  const newPassword = typeof body['newPassword'] === 'string' ? body['newPassword'] : '';

  const result = serverAuthService.changePassword(req.authUser!.id, currentPassword, newPassword);
  res.status(result.status).json({ success: result.success, message: result.message });
});

// =========================================================================
// ADMINISTRAÇÃO DE TAXADORES (EXCLUSIVO ADMIN TI)
// =========================================================================

app.get('/api/admin/taxadores', requireAuth, requireRole(isAdminRole), (_req, res) => {
  res.json({ success: true, data: serverAuthService.listTaxadores() });
});

app.post('/api/admin/taxadores', requireAuth, requireRole(isAdminRole), (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const result = serverAuthService.upsertTaxador({
    id: typeof body['id'] === 'string' ? body['id'] : undefined,
    name: typeof body['name'] === 'string' ? body['name'] : '',
    email: typeof body['email'] === 'string' ? body['email'] : '',
    assignedSchoolIds: Array.isArray(body['assignedSchoolIds']) ? body['assignedSchoolIds'].map(String) : [],
    active: body['active'] !== false,
    initialPassword: typeof body['initialPassword'] === 'string' ? body['initialPassword'] : undefined,
  });
  res.status(result.status).json({ success: result.success, message: result.message, data: result.data });
});

app.put('/api/admin/taxadores/:id', requireAuth, requireRole(isAdminRole), (req, res) => {
  const id = getParam(req.params['id']);
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const result = serverAuthService.upsertTaxador({
    id,
    name: typeof body['name'] === 'string' ? body['name'] : '',
    email: typeof body['email'] === 'string' ? body['email'] : '',
    assignedSchoolIds: Array.isArray(body['assignedSchoolIds']) ? body['assignedSchoolIds'].map(String) : [],
    active: body['active'] !== false,
  });
  res.status(result.status).json({ success: result.success, message: result.message, data: result.data });
});

app.delete('/api/admin/taxadores/:id', requireAuth, requireRole(isAdminRole), (req, res) => {
  const id = getParam(req.params['id']);
  const deleted = serverAuthService.deleteTaxador(id);
  if (!deleted) {
    res.status(404).json({ success: false, message: 'Taxador não encontrado.' });
    return;
  }
  res.json({ success: true, id });
});

// =========================================================================
// PAINEL REGIONAL DA DIPE / TAXADORES
// =========================================================================

app.get(
  '/api/dipe/dashboard/overview',
  requireAuth,
  requireRole(isTaxadorOrDipeRole, 'Acesso restrito ao perfil Taxador/DIPE ou Admin.'),
  (req: AuthenticatedRequest, res) => {
    const yearQuery = getQueryString(req.query['year']);
    const year = yearQuery ? parseInt(yearQuery, 10) : 2027;
    const allowedSchoolIds = serverAuthService.getAccessibleSchoolIds(req.authUser!);

    try {
      const overview = dbStore.getDipeRegionalOverview(isNaN(year) ? 2027 : year, allowedSchoolIds);
      res.json(overview);
    } catch {
      res.status(500).json({
        success: false,
        message: 'Falha ao processar consolidado regional da DIPE.',
      });
    }
  }
);

// =========================================================================
// VALIDAÇÃO POR LINK DE TOKEN ÚNICO (USO EXCLUSIVO DO SERVIDOR VIA E-MAIL)
// =========================================================================

app.get('/api/vacations/validate', tokenValidationLimiter, (req, res) => {
  const token = getQueryString(req.query['token']);
  if (!token) {
    res.status(400).send(`
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 40px auto; padding: 24px; border: 1px solid #fecaca; background: #fff5f5; border-radius: 8px;">
        <h2 style="color: #dc2626; margin-top:0;">Link Inválido</h2>
        <p>Token de verificação ausente. Utilize o link recebido em seu e-mail institucional.</p>
      </div>
    `);
    return;
  }

  const payload = verifySecureToken(token);
  if (!payload) {
    res.status(401).send(`
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 40px auto; padding: 24px; border: 1px solid #fecaca; background: #fff5f5; border-radius: 8px;">
        <h2 style="color: #dc2626; margin-top:0;">Link Expirado ou Inválido</h2>
        <p>Este link institucional de validação já expirou (validade de 72h) ou não é autêntico. Solicite novo envio junto à Direção Escolar.</p>
      </div>
    `);
    return;
  }

  if (payload.jti && dbStore.isValidationTokenConsumed(payload.jti)) {
    res.status(409).send(`
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 40px auto; padding: 24px; border: 1px solid #fed7aa; background: #fffbeb; border-radius: 8px;">
        <h2 style="color: #b45309; margin-top:0;">Link Já Utilizado</h2>
        <p>Este link de validação funcional já foi utilizado anteriormente e foi invalidado por segurança.</p>
      </div>
    `);
    return;
  }

  const schedule = dbStore.getScheduleById(payload.scheduleId);
  if (!schedule) {
    res.status(404).send(`
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 40px auto; padding: 24px; border: 1px solid #fecaca; background: #fff5f5; border-radius: 8px;">
        <h2 style="color: #dc2626; margin-top:0;">Escala Não Localizada</h2>
        <p>A escala associada a este link não existe mais ou foi removida pela unidade escolar.</p>
      </div>
    `);
    return;
  }

  const safeMasp = escapeHtml(payload.masp);
  const safeScheduleId = escapeHtml(payload.scheduleId);
  const safeJsonToken = JSON.stringify(token).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

  res.send(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>SGEF — Validação de Férias Regulamentares</title>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0">
      <style>
        * { box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; background: #f8fafc; margin: 0; padding: 12px; color: #0f172a; -webkit-font-smoothing: antialiased; }
        .card { max-width: 580px; margin: 16px auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px -2px rgba(15, 23, 42, 0.08); }
        .header { background: #1e3a8a; color: #ffffff; padding: 20px 16px; text-align: center; border-bottom: 2px solid #1e293b; }
        .content { padding: 20px 16px; }
        .meta { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin: 16px 0; font-size: 13px; line-height: 1.5; }
        .btn-group { display: flex; flex-direction: column; gap: 10px; margin-top: 20px; }
        @media (min-width: 480px) { .btn-group { flex-direction: row; } }
        .btn { min-height: 48px; min-width: 48px; padding: 14px 16px; border-radius: 12px; font-weight: 700; cursor: pointer; border: none; font-size: 15px; text-align: center; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s; touch-action: manipulation; }
        .btn-approve { background: #059669; color: white; flex: 1; }
        .btn-reject { background: #fff1f2; color: #be123c; border: 1px solid #fecdd3; flex: 1; }
        .reason-box { display: none; margin-top: 18px; background: #fff5f5; border: 1px solid #fed7d7; border-radius: 12px; padding: 14px; }
        .error-banner { display: none; margin-top: 14px; padding: 12px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; }
        textarea { width: 100%; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; font-size: 16px !important; resize: vertical; outline: none; }
        .footer { background: #f8fafc; padding: 14px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; }
        .success-view { display: none; text-align: center; padding: 32px 16px; }
      </style>
    </head>
    <body>
      <div class="card" id="formCard">
        <div class="header">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #93c5fd; font-weight: 700; margin-bottom: 4px;">SRE Carangola • SEE/MG</div>
          <h2 style="margin:0; font-size: 19px; font-weight: 800;">Validação de Férias Regulamentares</h2>
        </div>
        <div class="content" id="mainContent">
          <p style="font-size: 15px; margin-top: 0; line-height: 1.5; color: #334155;">Prezado(a) servidor(a), confirme abaixo o seu planejamento de férias regulamentares para o exercício fiscal.</p>
          <div class="meta">
            <div>MASP do Servidor: <strong>${safeMasp}</strong></div>
            <div style="margin-top: 4px;">Protocolo da Escala: <strong style="font-family: monospace;">${safeScheduleId}</strong></div>
            <div style="margin-top: 4px; color: #1e3a8a; font-weight: 600;">Fundamento Legal: Memorando-Circular nº 20/2023/SEE/ALNP</div>
          </div>

          <form id="decisionForm">
            <div class="btn-group">
              <button type="button" class="btn btn-approve" id="approveBtn">Confirmar Férias</button>
              <button type="button" class="btn btn-reject" id="rejectToggleBtn">Solicitar Alteração</button>
            </div>

            <div class="reason-box" id="rejectBox">
              <label for="justificativaInput" style="display:block; font-size:13px; font-weight:bold; margin-bottom:6px; color:#be123c;">
                Justificativa para a Direção Escolar: *
              </label>
              <textarea id="justificativaInput" rows="3" placeholder="Ex: Solicito inversão da 1ª fração de férias para agosto por motivo acadêmico..."></textarea>
              <button type="button" class="btn btn-reject" id="rejectBtn" style="width: 100%; margin-top: 10px;">Confirmar e Enviar Recusa</button>
            </div>
            <div id="errorBanner" class="error-banner" role="alert"></div>
          </form>
        </div>

        <div class="success-view" id="successView">
          <h3 id="successTitle" style="color: #0f172a; margin: 12px 0 6px 0; font-size: 20px;">Decisão Registrada!</h3>
          <p id="successMessage" style="font-size: 14px; color: #475569; line-height: 1.5;"></p>
          <div style="margin-top: 24px;">
            <a href="/" style="display: inline-block; min-height: 48px; line-height: 48px; background:#1e3a8a; color:white; padding: 0 24px; border-radius: 12px; text-decoration:none; font-size:14px; font-weight:bold;">Acessar Portal SGEF</a>
          </div>
        </div>

        <div class="footer">
          Secretaria de Estado de Educação de Minas Gerais (SEE/MG) • Lei Estadual nº 869/1952
        </div>
      </div>

      <script>
        const token = ${safeJsonToken};
        const errorBanner = document.getElementById('errorBanner');
        function showError(msg) {
          errorBanner.innerText = msg;
          errorBanner.style.display = 'block';
        }
        document.getElementById('rejectToggleBtn').addEventListener('click', function () {
          document.getElementById('rejectBox').style.display = 'block';
        });
        document.getElementById('approveBtn').addEventListener('click', function () {
          submitDecision('APROVADO');
        });
        document.getElementById('rejectBtn').addEventListener('click', function () {
          submitDecision('REJEITADO');
        });

        async function submitDecision(decision) {
          errorBanner.style.display = 'none';
          let justificativa = '';
          if (decision === 'REJEITADO') {
            justificativa = document.getElementById('justificativaInput').value.trim();
            if (!justificativa) {
              showError('A justificativa é obrigatória para a recusa da escala planejada.');
              return;
            }
          }

          try {
            const response = await fetch('/api/vacations/validate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token, decision, justificativa })
            });

            const result = await response.json();
            if (response.ok && result.success) {
              document.getElementById('mainContent').style.display = 'none';
              document.getElementById('successView').style.display = 'block';
              document.getElementById('successTitle').innerText = decision === 'APROVADO'
                ? 'Férias Validadas com Sucesso!'
                : 'Recusa Registrada com Sucesso!';
              document.getElementById('successMessage').innerText = result.message;
            } else {
              showError(result.message || 'Erro ao processar a validação.');
            }
          } catch {
            showError('Falha na comunicação com o servidor.');
          }
        }
      </script>
    </body>
    </html>
  `);
});

app.post('/api/vacations/validate', tokenValidationLimiter, (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const token = typeof body['token'] === 'string' ? body['token'].trim() : '';
  const decision = typeof body['decision'] === 'string' ? body['decision'].trim() : '';
  const justificativa = typeof body['justificativa'] === 'string' ? body['justificativa'].trim() : '';

  if (!token || !decision) {
    res.status(400).json({ success: false, message: 'Token e decisão são obrigatórios.' });
    return;
  }

  const payload = verifySecureToken(token);
  if (!payload) {
    res.status(401).json({ success: false, message: 'Token expirado ou inválido (validade máxima de 72h).' });
    return;
  }

  const schedule = dbStore.getScheduleById(payload.scheduleId);
  if (!schedule) {
    res.status(404).json({ success: false, message: 'Escala de férias não localizada.' });
    return;
  }

  const staff = dbStore.getStaffById(schedule.staffId);
  if (staff && staff.masp !== payload.masp) {
    res.status(403).json({ success: false, message: 'Token incompatível com a titularidade funcional da escala.' });
    return;
  }

  if (decision !== 'APROVADO' && decision !== 'REJEITADO') {
    res.status(400).json({ success: false, message: 'Decisão inválida. Utilize APROVADO ou REJEITADO.' });
    return;
  }

  if (decision === 'REJEITADO' && !justificativa) {
    res.status(400).json({ success: false, message: 'A justificativa é obrigatória para registrar a recusa do período.' });
    return;
  }

  const tokenNonce = payload.jti || `${payload.scheduleId}:${payload.expiresAt}`;
  if (!dbStore.consumeValidationToken(tokenNonce)) {
    res.status(409).json({
      success: false,
      message: 'Este link de validação de uso único já foi utilizado anteriormente.',
    });
    return;
  }

  if (decision === 'APROVADO') {
    dbStore.updateScheduleStatus(payload.scheduleId, 'Aguardando Homologação');
    res.json({
      success: true,
      decision: 'APROVADO',
      scheduleId: payload.scheduleId,
      masp: payload.masp,
      newStatus: 'Aguardando Homologação',
      statusMessage: 'VALIDADO PELO SERVIDOR',
      message: `O servidor MASP ${payload.masp} aprovou o planejamento de férias. A escala está pronta para homologação pela Direção Escolar.`,
    });
    return;
  }

  dbStore.updateScheduleStatus(payload.scheduleId, 'Rascunho', justificativa);
  res.json({
    success: true,
    decision: 'REJEITADO',
    scheduleId: payload.scheduleId,
    masp: payload.masp,
    newStatus: 'Rascunho',
    statusMessage: `REJEITADO PELO SERVIDOR: ${justificativa}`,
    justificativa,
    message: `A solicitação foi devolvida para 'Rascunho'. A Direção Escolar foi notificada da justificativa: "${justificativa}".`,
  });
});

// =========================================================================
// HOMOLOGAÇÃO ESCOLAR AUTENTICADA (COM VERIFICAÇÃO NO BANCO E HMAC-SHA256)
// =========================================================================

app.post('/api/schools/:schoolId/homologate', requireAuth, (req: AuthenticatedRequest, res) => {
  const schoolId = getParam(req.params['schoolId']);
  const resolvedSchoolId = dbStore.resolveSchoolId(schoolId);
  const school = dbStore.getSchoolById(resolvedSchoolId);
  if (!school) {
    res.status(404).json({ success: false, message: 'Unidade escolar não encontrada.' });
    return;
  }

  if (!serverAuthService.canAccessSchool(req.authUser!, resolvedSchoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para homologar esta unidade escolar.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const exerciseYear = Number(body['exerciseYear'] || 2027);
  const requestedList = Array.isArray(body['scheduleList']) ? body['scheduleList'] : [];
  if (requestedList.length === 0) {
    res.status(400).json({ success: false, message: 'Nenhuma escala fornecida para homologação.' });
    return;
  }

  const requestedIds = Array.from(
    new Set(
      requestedList
        .map((item) => (item && typeof item === 'object' ? String((item as Record<string, unknown>)['id'] || '') : ''))
        .filter(Boolean)
    )
  ).sort();

  const dbSchedules = [];
  for (const id of requestedIds) {
    const existing = dbStore.getScheduleById(id);
    if (!existing) {
      res.status(404).json({ success: false, message: `Escala ${id} não encontrada no servidor.` });
      return;
    }
    if (existing.schoolId !== resolvedSchoolId) {
      res.status(403).json({ success: false, message: `A escala ${id} não pertence à unidade escolar informada.` });
      return;
    }
    if (!isNaN(exerciseYear) && existing.exerciseYear !== exerciseYear) {
      res.status(422).json({ success: false, message: `A escala ${id} pertence a outro exercício fiscal (${existing.exerciseYear}).` });
      return;
    }
    dbSchedules.push(existing);
  }

  const nonEligible = dbSchedules.filter(
    (item) => item.status !== 'Aguardando Homologação' && item.status !== 'Homologado'
  );
  if (nonEligible.length > 0) {
    const pendentes = nonEligible.map((s) => `${s.id} (${s.status})`).join(', ');
    res.status(422).json({
      success: false,
      message: `A grade escolar não pode ser homologada. Todos os servidores devem estar validados com o status 'Aguardando Homologação'. Registros pendentes: ${pendentes}.`,
      nonEligible: nonEligible.map((s) => ({ id: s.id, status: s.status })),
    });
    return;
  }

  const timestamp = new Date().toISOString();
  const effectiveDirectorName = req.authUser!.directorName || req.authUser!.name;
  const effectiveDirectorMasp = req.authUser!.masp;
  const targetYear = isNaN(exerciseYear) ? 2027 : exerciseYear;

  const rawAuditPayload = `${resolvedSchoolId}|${targetYear}|${requestedIds.join(',')}|${effectiveDirectorName}|${effectiveDirectorMasp}|${timestamp}`;
  const auditHash = crypto.createHmac('sha256', getRuntimeSecret()).update(rawAuditPayload).digest('hex');

  const directorSignature = `ASSINATURA DIGITAL VALIDADA: ${effectiveDirectorName} (MASP: ${effectiveDirectorMasp}) - CERTIFICADO INSTITUCIONAL SEE/MG - PROTOCOLO ${auditHash.substring(0, 16).toUpperCase()}`;

  dbStore.registerHomologation(
    {
      id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      schoolId: resolvedSchoolId,
      exerciseYear: targetYear,
      directorName: effectiveDirectorName,
      directorMasp: effectiveDirectorMasp,
      auditHash,
      schedulesCount: requestedIds.length,
      homologatedAt: timestamp,
    },
    requestedIds
  );

  res.json({
    success: true,
    schoolId: resolvedSchoolId,
    newStatus: 'Homologado',
    homologatedCount: requestedIds.length,
    auditHash,
    directorSignature,
    directorName: effectiveDirectorName,
    directorMasp: effectiveDirectorMasp,
    homologatedAt: timestamp,
    message: `Escala da unidade escolar homologada com sucesso. Gerado carimbo eletrônico de auditoria HMAC (${auditHash.substring(0, 12)}...).`,
  });
});

// =========================================================================
// DISPARO DE NOTIFICAÇÃO POR E-MAIL (SEM RETORNAR TOKEN NA RESPOSTA)
// =========================================================================

app.post('/api/notifications/send-validation', requireAuth, mailRateLimiter, async (req: AuthenticatedRequest, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const scheduleId = typeof body['scheduleId'] === 'string' ? body['scheduleId'].trim() : '';

  if (!scheduleId) {
    res.status(400).json({ success: false, message: 'O identificador da escala (scheduleId) é obrigatório.' });
    return;
  }

  const schedule = dbStore.getScheduleById(scheduleId);
  if (!schedule) {
    res.status(404).json({ success: false, message: 'Escala de férias não localizada.' });
    return;
  }

  if (!serverAuthService.canAccessSchool(req.authUser!, schedule.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para enviar notificações desta escola.' });
    return;
  }

  const staff = dbStore.getStaffById(schedule.staffId);
  if (!staff || !staff.email) {
    res.status(404).json({ success: false, message: 'Servidor associado ou e-mail institucional não localizado.' });
    return;
  }

  const sent = await sendVacationValidationEmail(staff.email, staff.name, schedule.id, staff.masp);
  if (!sent) {
    res.status(503).json({
      success: false,
      message: 'Serviço de envio de e-mail indisponível ou destinatário inválido.',
    });
    return;
  }

  res.json({
    success: true,
    scheduleId: schedule.id,
    masp: staff.masp,
    message: `Notificação institucional enviada com sucesso para o servidor MASP ${staff.masp}.`,
  });
});

// =========================================================================
// TERMO DE FRACIONAMENTO E DECISÕES AUTENTICADAS
// =========================================================================

app.get('/api/vacations/:scheduleId/fractionation-term', requireAuth, (req: AuthenticatedRequest, res) => {
  const scheduleId = getParam(req.params['scheduleId']);
  const data = dbStore.getFractionationTermData(scheduleId);
  if (!data) {
    res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, data.schedule.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para acessar esta unidade escolar.' });
    return;
  }
  res.json({ success: true, data });
});

app.patch(
  ['/api/vacations/:scheduleId/validate-fraction', '/api/vacations/:scheduleId/fractionation-term'],
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const scheduleId = getParam(req.params['scheduleId']);
    const schedule = dbStore.getScheduleById(scheduleId);
    if (!schedule) {
      res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
      return;
    }
    if (!serverAuthService.canAccessSchool(req.authUser!, schedule.schoolId)) {
      res.status(403).json({ success: false, message: 'Sem permissão para alterar esta escala.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const acceptedConstitutionalThird = Boolean(body['acceptedConstitutionalThird']);
    const observation = typeof body['observation'] === 'string' ? body['observation'].trim() : undefined;

    const success = dbStore.validateFractionationStatus(scheduleId, { acceptedConstitutionalThird, observation });
    if (!success) {
      res.status(404).json({ success: false, message: 'Não foi possível validar o fracionamento.' });
      return;
    }
    const updated = dbStore.getScheduleById(scheduleId);
    res.json({
      success: true,
      scheduleId,
      newStatus: updated?.status || 'Aguardando Homologação',
      observation: updated?.observation,
      message: 'Termo de fracionamento validado com sucesso.',
    });
  }
);

app.post('/api/vacations/:scheduleId/reject-fraction', requireAuth, (req: AuthenticatedRequest, res) => {
  const scheduleId = getParam(req.params['scheduleId']);
  const schedule = dbStore.getScheduleById(scheduleId);
  if (!schedule) {
    res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, schedule.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para alterar esta escala.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const justificativa = typeof body['justificativa'] === 'string' ? body['justificativa'].trim() : '';
  if (!justificativa) {
    res.status(400).json({ success: false, message: 'A justificativa é obrigatória para registrar a recusa do período.' });
    return;
  }

  dbStore.updateScheduleStatus(scheduleId, 'Rascunho', justificativa);
  res.json({
    success: true,
    decision: 'REJEITADO',
    scheduleId,
    newStatus: 'Rascunho',
    statusMessage: `REJEITADO PELO SERVIDOR: ${justificativa}`,
    justificativa,
    message: `A solicitação foi devolvida para 'Rascunho'. Justificativa registrada: "${justificativa}".`,
  });
});

// =========================================================================
// REPROGRAMAÇÃO, INTERRUPÇÃO E ACÚMULO EXCEPCIONAL
// =========================================================================

app.patch('/api/vacations/:scheduleId/reschedule', requireAuth, (req: AuthenticatedRequest, res) => {
  const scheduleId = getParam(req.params['scheduleId']);
  const existing = dbStore.getScheduleById(scheduleId);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Agendamento de férias não encontrado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para reprogramar esta escala.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const newStartDate = typeof body['newStartDate'] === 'string' ? body['newStartDate'].trim() : '';
  if (!newStartDate) {
    res.status(400).json({ success: false, message: 'Nova data de início é obrigatória.' });
    return;
  }

  const result = dbStore.rescheduleVacation(scheduleId, {
    periodNumber: body['periodNumber'] ? Number(body['periodNumber']) : 1,
    newStartDate,
    reason: typeof body['reason'] === 'string' ? body['reason'].trim() : undefined,
    licenseType: typeof body['licenseType'] === 'string' ? body['licenseType'].trim() : undefined,
  });

  if (!result.success) {
    res.status(422).json(result);
    return;
  }

  res.json(result);
});

app.post('/api/vacations/:scheduleId/interrupt', requireAuth, (req: AuthenticatedRequest, res) => {
  const scheduleId = getParam(req.params['scheduleId']);
  const existing = dbStore.getScheduleById(scheduleId);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Agendamento de férias não localizado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para interromper esta escala.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const interruptionDate = typeof body['interruptionDate'] === 'string' ? body['interruptionDate'].trim() : '';
  const reason = typeof body['reason'] === 'string' ? body['reason'].trim() : '';

  if (!interruptionDate || !reason) {
    res.status(400).json({
      success: false,
      message: 'Parâmetros obrigatórios ausentes (interruptionDate, reason).',
    });
    return;
  }

  const result = dbStore.interruptVacation(scheduleId, {
    periodNumber: body['periodNumber'] ? Number(body['periodNumber']) : undefined,
    interruptionDate,
    reason: reason as 'PREMATURE_BIRTH' | 'HEALTH_LEAVE' | 'EX_OFFICIO_CALL',
    maternityDays: body['maternityDays'] ? Number(body['maternityDays']) : undefined,
    justification: typeof body['justification'] === 'string' ? body['justification'].trim() : undefined,
  });

  if (result.blockedByLaw) {
    res.status(403).json(result);
    return;
  }

  if (!result.success) {
    res.status(422).json(result);
    return;
  }

  res.json(result);
});

app.post('/api/vacations/:scheduleId/carryover', requireAuth, (req: AuthenticatedRequest, res) => {
  const scheduleId = getParam(req.params['scheduleId']);
  const existing = dbStore.getScheduleById(scheduleId);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Agendamento de férias de origem não localizado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para transportar saldo desta escala.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const targetYear = Number(body['targetYear']);
  const reason = typeof body['reason'] === 'string' ? body['reason'].trim() : '';
  const licenseEndDate = typeof body['licenseEndDate'] === 'string' ? body['licenseEndDate'].trim() : '';
  const preferredStartDate = typeof body['preferredStartDate'] === 'string' ? body['preferredStartDate'].trim() : undefined;

  if (!targetYear || !reason || !licenseEndDate) {
    res.status(400).json({
      success: false,
      message: 'Parâmetros obrigatórios ausentes (targetYear, reason, licenseEndDate).',
    });
    return;
  }

  if (reason !== 'HEALTH_LEAVE' && reason !== 'MATERNITY_LEAVE') {
    res.status(400).json({ success: false, message: 'Motivo de acúmulo inválido.' });
    return;
  }

  const result = dbStore.carryoverVacationAcrossYears(scheduleId, {
    targetYear,
    reason,
    licenseEndDate,
    preferredStartDate,
  });

  if (!result.success) {
    res.status(422).json(result);
    return;
  }

  res.json(result);
});

app.get('/api/staff/:staffId/available-days', requireAuth, (req: AuthenticatedRequest, res) => {
  const staffId = getParam(req.params['staffId']);
  const staff = dbStore.getStaffById(staffId);
  if (!staff) {
    res.status(404).json({ success: false, message: 'Servidor não localizado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, staff.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para consultar este servidor.' });
    return;
  }

  const yearQuery = getQueryString(req.query['year']);
  const year = yearQuery ? parseInt(yearQuery, 10) : 2027;
  const data = dbStore.getStaffAvailableWorkingDays(staffId, isNaN(year) ? 2027 : year);
  res.json({ success: true, staffId, year: isNaN(year) ? 2027 : year, data });
});

app.post('/api/vacations/extemporaneous', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const staffId = typeof body['staffId'] === 'string' ? body['staffId'].trim() : '';
  const schoolId = typeof body['schoolId'] === 'string' ? body['schoolId'].trim() : '';
  const period1StartDate = typeof body['period1StartDate'] === 'string' ? body['period1StartDate'].trim() : '';
  const period1Days = Number(body['period1Days']);
  const period2StartDate = typeof body['period2StartDate'] === 'string' ? body['period2StartDate'].trim() : undefined;
  const period2Days = body['period2Days'] ? Number(body['period2Days']) : undefined;
  const reason = typeof body['reason'] === 'string' ? body['reason'].trim() : undefined;
  const exerciseYear = body['exerciseYear'] ? Number(body['exerciseYear']) : 2027;
  const sendEmailNotification = Boolean(body['sendEmailNotification']);

  if (!staffId || !schoolId || !period1StartDate || !period1Days || isNaN(period1Days)) {
    res.status(400).json({
      success: false,
      message: 'Parâmetros obrigatórios ausentes (staffId, schoolId, period1StartDate, period1Days).',
    });
    return;
  }

  if (!serverAuthService.canAccessSchool(req.authUser!, schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para cadastrar escala nesta escola.' });
    return;
  }

  const result = dbStore.addExtemporaneousSchedule({
    staffId,
    schoolId,
    period1StartDate,
    period1Days,
    period2StartDate,
    period2Days,
    reason,
    exerciseYear: isNaN(exerciseYear) ? 2027 : exerciseYear,
  });

  if (!result.success) {
    res.status(422).json(result);
    return;
  }

  if (sendEmailNotification && result.schedule) {
    const staff = dbStore.getStaffById(staffId);
    if (staff) {
      await sendVacationValidationEmail(staff.email, staff.name, result.schedule.id, staff.masp);
    }
  }

  res.json(result);
});

// =========================================================================
// FECHAMENTO DE FOLHA ESCOLAR
// =========================================================================

app.get('/api/schools/:schoolId/payroll', requireAuth, (req: AuthenticatedRequest, res) => {
  const schoolId = getParam(req.params['schoolId']);
  const resolved = dbStore.resolveSchoolId(schoolId);
  if (!serverAuthService.canAccessSchool(req.authUser!, resolved)) {
    res.status(403).json({ success: false, message: 'Sem permissão para consultar folha desta unidade escolar.' });
    return;
  }
  const yearQuery = getQueryString(req.query['year']);
  const year = yearQuery ? parseInt(yearQuery, 10) : 2027;
  const data = dbStore.getSchoolPayrollData(resolved, isNaN(year) ? 2027 : year);
  if (!data.school) {
    res.status(404).json({ success: false, message: 'Escola não encontrada.' });
    return;
  }
  res.json({ success: true, data });
});

app.post('/api/schools/:schoolId/homologate-payroll', requireAuth, (req: AuthenticatedRequest, res) => {
  const schoolId = getParam(req.params['schoolId']);
  const resolved = dbStore.resolveSchoolId(schoolId);
  if (!serverAuthService.canAccessSchool(req.authUser!, resolved)) {
    res.status(403).json({ success: false, message: 'Sem permissão para homologar a folha desta unidade escolar.' });
    return;
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const year = body['exerciseYear'] ? parseInt(String(body['exerciseYear']), 10) : 2027;
  const directorMasp = req.authUser!.masp;
  const result = dbStore.homologatePayroll(resolved, isNaN(year) ? 2027 : year, directorMasp);

  if (!result.success) {
    res.status(422).json({
      success: false,
      message: result.error,
      errorCode: 'DRAFT_PENDING',
      schoolId: resolved,
    });
    return;
  }

  res.json({
    success: true,
    hash: result.hash,
    schoolId: result.schoolId || resolved,
    homologatedCount: result.count,
    directorMasp,
    exerciseYear: isNaN(year) ? 2027 : year,
    message: `Folha de férias homologada com sucesso. Carimbo Eletrônico HMAC-SHA256 gerado: ${result.hash}`,
  });
});

// =========================================================================
// ESCOLAS, SERVIDORES E ESCALAS (COM CONTROLE DE ESCOPO POR ESCOLA)
// =========================================================================

app.get(['/api/escolas', '/api/schools'], requireAuth, (req: AuthenticatedRequest, res) => {
  const allowedSchoolIds = serverAuthService.getAccessibleSchoolIds(req.authUser!);
  const schools = dbStore.getAllSchools().filter((sc) => !allowedSchoolIds || allowedSchoolIds.includes(sc.id));
  res.json({ success: true, count: schools.length, data: schools });
});

app.get(['/api/escolas/:id', '/api/schools/:id'], requireAuth, (req: AuthenticatedRequest, res) => {
  const id = getParam(req.params['id']);
  const school = dbStore.getSchoolById(id);
  if (!school) {
    res.status(404).json({ success: false, message: 'Escola não encontrada.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, school.id)) {
    res.status(403).json({ success: false, message: 'Sem permissão para acessar esta unidade escolar.' });
    return;
  }
  res.json({ success: true, data: school });
});

app.get('/api/servidores', requireAuth, (req: AuthenticatedRequest, res) => {
  const schoolId = getQueryString(req.query['schoolId']);
  const yearQuery = getQueryString(req.query['year']);
  const year = yearQuery ? parseInt(yearQuery, 10) : undefined;
  const parsedYear = year !== undefined && !isNaN(year) ? year : undefined;

  if (schoolId) {
    const resolved = dbStore.resolveSchoolId(schoolId);
    if (!serverAuthService.canAccessSchool(req.authUser!, resolved)) {
      res.status(403).json({ success: false, message: 'Sem permissão para listar servidores desta unidade escolar.' });
      return;
    }
    const staff = dbStore.getStaffBySchool(resolved, parsedYear);
    res.json({ success: true, data: staff });
    return;
  }

  const allowedSchoolIds = serverAuthService.getAccessibleSchoolIds(req.authUser!);
  const schools = dbStore.getAllSchools().filter((sc) => !allowedSchoolIds || allowedSchoolIds.includes(sc.id));
  const allStaff: unknown[] = [];
  for (const sc of schools) {
    allStaff.push(...dbStore.getStaffBySchool(sc.id, parsedYear));
  }
  res.json({ success: true, data: allStaff });
});

app.post('/api/servidores', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const id = typeof body['id'] === 'string' ? body['id'].trim() : '';
  const masp = typeof body['masp'] === 'string' ? body['masp'].trim() : '';
  const name = typeof body['name'] === 'string' ? body['name'].trim() : '';
  const rawSchoolId = typeof body['schoolId'] === 'string' ? body['schoolId'].trim() : '';

  if (!id || !masp || !name || !rawSchoolId) {
    res.status(400).json({ success: false, message: 'Dados obrigatórios do servidor ausentes.' });
    return;
  }

  const resolvedSchoolId = dbStore.resolveSchoolId(rawSchoolId);
  if (!dbStore.getSchoolById(resolvedSchoolId)) {
    res.status(404).json({ success: false, message: 'Unidade escolar não encontrada.' });
    return;
  }

  if (!serverAuthService.canAccessSchool(req.authUser!, resolvedSchoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para cadastrar servidor nesta unidade escolar.' });
    return;
  }

  if (dbStore.getStaffById(id)) {
    res.status(409).json({ success: false, message: 'Já existe um servidor registrado com este identificador.' });
    return;
  }

  const staffRecord = {
    id,
    masp,
    name,
    adm: Number(body['adm'] || 1),
    email: typeof body['email'] === 'string' ? body['email'].trim() : '',
    role: typeof body['role'] === 'string' ? body['role'].trim() : 'ATB',
    cargoFormal: typeof body['cargoFormal'] === 'string' ? body['cargoFormal'].trim() : '',
    roleCategory: typeof body['roleCategory'] === 'string' ? body['roleCategory'].trim() : 'Administrativo',
    department: typeof body['department'] === 'string' ? body['department'].trim() : 'Secretaria Escolar',
    schoolId: resolvedSchoolId,
    admissionDate: typeof body['admissionDate'] === 'string' ? body['admissionDate'].trim() : '',
    lastDischargeDate: typeof body['lastDischargeDate'] === 'string' ? body['lastDischargeDate'].trim() : undefined,
    contractType: (body['contractType'] === 'Efetivo' ? 'Efetivo' : 'Designado/Convocado Temporário') as
      | 'Efetivo'
      | 'Designado/Convocado Temporário',
    phone: typeof body['phone'] === 'string' ? body['phone'].trim() : undefined,
    exerciseYear: body['exerciseYear'] ? Number(body['exerciseYear']) : 2027,
    sourceStaffId: typeof body['sourceStaffId'] === 'string' ? body['sourceStaffId'].trim() : undefined,
  };

  dbStore.addStaffMember(staffRecord);
  res.status(201).json({ success: true, data: staffRecord });
});

app.put('/api/servidores/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = getParam(req.params['id']);
  const existing = dbStore.getStaffById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Servidor não encontrado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para editar servidor desta unidade escolar.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const updated = {
    ...existing,
    name: typeof body['name'] === 'string' ? body['name'].trim() : existing.name,
    masp: typeof body['masp'] === 'string' ? body['masp'].trim() : existing.masp,
    adm: body['adm'] !== undefined ? Number(body['adm']) : existing.adm,
    email: typeof body['email'] === 'string' ? body['email'].trim() : existing.email,
    role: typeof body['role'] === 'string' ? body['role'].trim() : existing.role,
    cargoFormal: typeof body['cargoFormal'] === 'string' ? body['cargoFormal'].trim() : existing.cargoFormal,
    roleCategory: typeof body['roleCategory'] === 'string' ? body['roleCategory'].trim() : existing.roleCategory,
    department: typeof body['department'] === 'string' ? body['department'].trim() : existing.department,
    admissionDate: typeof body['admissionDate'] === 'string' ? body['admissionDate'].trim() : existing.admissionDate,
    lastDischargeDate:
      typeof body['lastDischargeDate'] === 'string' ? body['lastDischargeDate'].trim() : existing.lastDischargeDate,
    phone: typeof body['phone'] === 'string' ? body['phone'].trim() : existing.phone,
    id,
    schoolId: existing.schoolId,
  };
  dbStore.updateStaffMember(updated);
  res.json({ success: true, data: dbStore.getStaffById(id) });
});

app.delete('/api/servidores/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = getParam(req.params['id']);
  const existing = dbStore.getStaffById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Servidor não encontrado.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para remover servidor desta unidade escolar.' });
    return;
  }
  dbStore.deleteStaffMember(id);
  res.json({ success: true, id });
});

app.get('/api/escalas', requireAuth, (req: AuthenticatedRequest, res) => {
  const schoolId = getQueryString(req.query['schoolId']);
  const yearQuery = getQueryString(req.query['year']);
  const year = yearQuery ? parseInt(yearQuery, 10) : 2027;
  const parsedYear = isNaN(year) ? 2027 : year;

  if (schoolId) {
    const resolved = dbStore.resolveSchoolId(schoolId);
    if (!serverAuthService.canAccessSchool(req.authUser!, resolved)) {
      res.status(403).json({ success: false, message: 'Sem permissão para listar escalas desta unidade escolar.' });
      return;
    }
    const schedules = dbStore.getSchedulesBySchool(resolved, parsedYear);
    const result = schedules.map((sch) => ({
      ...sch,
      periods: dbStore.getPeriodsByScheduleId(sch.id),
    }));
    res.json({ success: true, data: result });
    return;
  }

  const allowedSchoolIds = serverAuthService.getAccessibleSchoolIds(req.authUser!);
  const schools = dbStore.getAllSchools().filter((sc) => !allowedSchoolIds || allowedSchoolIds.includes(sc.id));
  const allSchedules: unknown[] = [];
  for (const sc of schools) {
    const schs = dbStore.getSchedulesBySchool(sc.id, parsedYear);
    for (const sch of schs) {
      allSchedules.push({
        ...sch,
        periods: dbStore.getPeriodsByScheduleId(sch.id),
      });
    }
  }
  res.json({ success: true, data: allSchedules });
});

app.post('/api/escalas', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const schedule = body['schedule'] as Record<string, unknown> | undefined;
  const periods = Array.isArray(body['periods']) ? (body['periods'] as Record<string, unknown>[]) : [];

  if (!schedule || typeof schedule['id'] !== 'string' || typeof schedule['staffId'] !== 'string' || typeof schedule['schoolId'] !== 'string') {
    res.status(400).json({ success: false, message: 'Dados obrigatórios da escala incompletos.' });
    return;
  }

  const resolvedSchoolId = dbStore.resolveSchoolId(String(schedule['schoolId']));
  if (!serverAuthService.canAccessSchool(req.authUser!, resolvedSchoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para lançar escala nesta unidade escolar.' });
    return;
  }

  if (dbStore.getScheduleById(String(schedule['id']))) {
    res.status(409).json({ success: false, message: 'Já existe uma escala registrada com este identificador.' });
    return;
  }

  const staff = dbStore.getStaffById(String(schedule['staffId']));
  const exerciseYear = Number(schedule['exerciseYear'] || 2027);

  if (staff && periods.length > 0) {
    const validation = LegalVacationValidator.validateCompleteSchedule(
      {
        masp: staff.masp,
        contractType: staff.contractType,
        admissionDate: staff.admissionDate,
        lastDischargeDate: staff.lastDischargeDate,
      },
      periods.map((p, idx) => ({
        order: (idx + 1) as 1 | 2,
        startDate: String(p['startDate'] || ''),
        endDate: p['endDate'] ? String(p['endDate']) : undefined,
        workingDays: Number(p['days'] || 0),
      })),
      exerciseYear
    );

    if (!validation.isValid) {
      res.status(422).json({
        success: false,
        message: validation.message,
        errorCode: validation.errorCode || 'LEGAL_VALIDATION_FAILED',
      });
      return;
    }
  }

  const requestedStatus = String(schedule['status'] || 'Aguardando Homologação');
  const safeStatus =
    isSchoolRole(req.authUser!.role) && requestedStatus === 'Homologado'
      ? 'Aguardando Homologação'
      : (requestedStatus as 'Rascunho' | 'Aguardando Homologação' | 'Homologado');

  const safeSchedule = {
    id: String(schedule['id']),
    staffId: String(schedule['staffId']),
    schoolId: resolvedSchoolId,
    adm: Number(schedule['adm'] || 1),
    acquisitionPeriod: String(schedule['acquisitionPeriod'] || `${exerciseYear - 1}/${exerciseYear}`),
    exerciseYear,
    fractionType: String(schedule['fractionType'] || 'integral_25') as
      | 'integral_25'
      | 'fracionado_10_15'
      | 'fracionado_15_10'
      | 'fracionado_12_13',
    totalDays: periods.reduce((acc, p) => acc + Number(p['days'] || 0), 0),
    status: safeStatus,
    observation: typeof schedule['observation'] === 'string' ? schedule['observation'] : undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const safePeriods = periods.map((p, idx) => ({
    id: String(p['id'] || `prd-${idx + 1}-${Date.now()}`),
    scheduleId: safeSchedule.id,
    periodNumber: ((Number(p['order'] || idx + 1) === 2 ? 2 : 1) as 1 | 2),
    startDate: String(p['startDate'] || ''),
    endDate: String(p['endDate'] || ''),
    returnDate: String(p['returnDate'] || ''),
    days: Number(p['days'] || 0),
    isSyncedGoogleCalendar: Boolean(p['calendarSynced']),
    createdAt: new Date().toISOString(),
  }));

  dbStore.addSchedule(safeSchedule, safePeriods);
  res.status(201).json({ success: true, data: { schedule: safeSchedule, periods: safePeriods } });
});

app.put('/api/escalas/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = getParam(req.params['id']);
  const existing = dbStore.getScheduleById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Escala não encontrada.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para editar escala desta unidade escolar.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const updates = (body['updates'] && typeof body['updates'] === 'object' ? body['updates'] : {}) as Record<string, unknown>;
  const clientVersion = body['clientVersion'] !== undefined ? Number(body['clientVersion']) : undefined;
  const periods = Array.isArray(body['periods']) ? (body['periods'] as Record<string, unknown>[]) : undefined;

  const result = dbStore.updateSchedule(id, updates, clientVersion);
  if (!result.success) {
    res.status(result.errorCode === 'OPTIMISTIC_CONCURRENCY_CONFLICT' ? 409 : 404).json({
      success: false,
      message: result.error,
      errorCode: result.errorCode,
    });
    return;
  }

  if (periods) {
    for (const p of periods) {
      dbStore.addPeriod({
        id: String(p['id'] || `prd-${Date.now()}`),
        scheduleId: id,
        periodNumber: ((Number(p['order'] || p['periodNumber'] || 1) === 2 ? 2 : 1) as 1 | 2),
        startDate: String(p['startDate'] || ''),
        endDate: String(p['endDate'] || ''),
        returnDate: String(p['returnDate'] || ''),
        days: Number(p['days'] || 0),
        isSyncedGoogleCalendar: Boolean(p['calendarSynced'] || p['isSyncedGoogleCalendar']),
      });
    }
  }
  const updatedPeriods = dbStore.getPeriodsByScheduleId(id);
  res.json({ success: true, data: { schedule: result.schedule, periods: updatedPeriods } });
});

app.delete('/api/escalas/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = getParam(req.params['id']);
  const existing = dbStore.getScheduleById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Escala não encontrada.' });
    return;
  }
  if (!serverAuthService.canAccessSchool(req.authUser!, existing.schoolId)) {
    res.status(403).json({ success: false, message: 'Sem permissão para excluir escala desta unidade escolar.' });
    return;
  }
  dbStore.deleteSchedule(id);
  res.json({ success: true, id });
});

app.get('/api/homologacoes', requireAuth, (req: AuthenticatedRequest, res) => {
  const schoolId = getQueryString(req.query['schoolId']);
  if (!schoolId) {
    res.status(400).json({ success: false, message: 'Parâmetro schoolId obrigatório.' });
    return;
  }
  const resolved = dbStore.resolveSchoolId(schoolId);
  if (!serverAuthService.canAccessSchool(req.authUser!, resolved)) {
    res.status(403).json({ success: false, message: 'Sem permissão para consultar auditoria desta unidade escolar.' });
    return;
  }
  const audit = dbStore.getAuditBySchool(resolved);
  const history = dbStore.getAuditHistoryBySchool(resolved);
  res.json({ success: true, data: audit || null, history });
});

// =========================================================================
// SEED / RESET RESTRITO A AMBIENTE NÃO-PRODUTIVO + ADMIN TI + MÉTODO POST
// =========================================================================

app.post(
  ['/api/staging/reset-seed', '/api/test/seed-legal-frontier'],
  requireAuth,
  requireRole(isAdminRole, 'Somente o Administrador TI pode resetar dados de homologação.'),
  (_req, res) => {
    if (process.env['NODE_ENV'] === 'production') {
      res.status(403).json({
        success: false,
        message: 'Reinicialização de base de teste desabilitada em ambiente de produção.',
      });
      return;
    }

    try {
      const summary = seedLegalFrontierData(dbStore);
      res.json({
        success: true,
        message: 'Base de dados de staging resetada com sucesso para EE Emília Esteves Marques (Código 97012).',
        summary,
      });
    } catch {
      res.status(500).json({ success: false, message: 'Falha ao semear dados de teste.' });
    }
  }
);

// Garante que qualquer rota /api/* inexistente ou método não suportado retorne JSON (nunca HTML/SSR)
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint da API não encontrado (${req.method} ${req.originalUrl}).`,
  });
});

// Tratamento de erros em JSON para rotas /api/*
app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  console.error('[SGEF API Error]', err instanceof Error ? err.message : 'erro desconhecido');
  res.status(500).json({
    success: false,
    message: 'Erro interno no servidor ao processar a requisição da API.',
  });
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  if (process.env['VITEST']) {
    next();
    return;
  }
  getAngularApp()
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Rotina de Manutenção Automática e Expiração de Tokens (Executada a cada 24 horas)
 */
function runAutomatedMaintenanceSweep(): void {
  try {
    const result = dbStore.expireDraftTokensSweep();
    console.log(
      `[SGEF Manutenção] Varredura diária concluída em ${result.timestamp}: ${result.invalidatedCount} agendamentos em rascunho com prazo expirado foram invalidados.`
    );
  } catch (error) {
    console.error('[SGEF Manutenção] Falha ao executar varredura:', error instanceof Error ? error.message : 'erro desconhecido');
  }
}

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  const maintenanceInterval = setInterval(runAutomatedMaintenanceSweep, TWENTY_FOUR_HOURS_MS);
  if (maintenanceInterval.unref) {
    maintenanceInterval.unref();
  }

  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
    runAutomatedMaintenanceSweep();
  });
}

export const reqHandler = createNodeRequestHandler(app);

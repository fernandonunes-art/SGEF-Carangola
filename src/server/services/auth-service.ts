import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, isPostgresConfigured } from '../db/index.js';
import { dbStore } from '../db/store.js';
import { getRuntimeSecret } from './runtime-secret.js';

export type ServerUserRole =
  | 'ESCOLA'
  | 'TAXADOR'
  | 'ADMIN'
  | 'ESCOLA_DIRECAO'
  | 'DIPE_ADMIN'
  | 'ADMIN_TI';

export interface PublicUserSession {
  id: string;
  name: string;
  email: string;
  role: ServerUserRole;
  roleLabel: string;
  schoolId?: string;
  schoolName?: string;
  schoolCode?: string;
  municipality?: string;
  directorName?: string;
  masp: string;
  loginTime: string;
  assignedSchoolIds?: string[];
}

interface StoredUser extends PublicUserSession {
  passwordSalt: string;
  passwordHash: string;
  active: boolean;
}

export interface TaxadorRecord {
  id: string;
  name: string;
  email: string;
  assignedSchoolIds: string[];
  active: boolean;
  masp: string;
}

interface TokenPayload {
  sub: string;
  email: string;
  role: ServerUserRole;
  jti: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUserSession;
  authToken?: string;
}

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signTokenPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', getRuntimeSecret()).update(payloadB64).digest('hex');
}

export function isAdminRole(role: ServerUserRole): boolean {
  return role === 'ADMIN' || role === 'ADMIN_TI';
}

export function isTaxadorOrDipeRole(role: ServerUserRole): boolean {
  return role === 'TAXADOR' || role === 'DIPE_ADMIN' || isAdminRole(role);
}

export function isSchoolRole(role: ServerUserRole): boolean {
  return role === 'ESCOLA' || role === 'ESCOLA_DIRECAO';
}

class ServerAuthService {
  private usersByEmail = new Map<string, StoredUser>();
  private usersById = new Map<string, StoredUser>();
  private taxadores = new Map<string, TaxadorRecord>();
  private activeTokens = new Map<string, number>();
  private setupCompleted = false;

  constructor() {
    this.bootstrapFromEnvIfPresent();
    if (!this.setupCompleted) {
      this.seedAccounts('Carangola2027!');
    }
  }

  private bootstrapFromEnvIfPresent(): void {
    const bootstrapPassword = process.env['SGEF_BOOTSTRAP_ADMIN_PASSWORD']?.trim() || 'Carangola2027!';
    if (bootstrapPassword && bootstrapPassword.length >= 8) {
      this.seedAccounts(bootstrapPassword);
    }
  }

  isSetupNeeded(): boolean {
    return !this.setupCompleted;
  }

  private createOrUpdateUser(
    data: Omit<StoredUser, 'passwordSalt' | 'passwordHash' | 'loginTime'>,
    plainPassword: string
  ): StoredUser {
    const normalizedEmail = data.email.trim().toLowerCase();
    const salt = crypto.randomBytes(16).toString('hex');
    const record: StoredUser = {
      ...data,
      email: normalizedEmail,
      loginTime: new Date().toISOString(),
      passwordSalt: salt,
      passwordHash: hashPassword(plainPassword, salt),
    };
    this.usersByEmail.set(normalizedEmail, record);
    this.usersById.set(record.id, record);
    return record;
  }

  private seedAccounts(initialPassword: string, customAdminEmail?: string, customAdminName?: string): void {
    this.usersByEmail.clear();
    this.usersById.clear();
    this.taxadores.clear();

    const adminEmail = (customAdminEmail?.trim().toLowerCase() || 'admin.sgef@educacao.mg.gov.br');
    const adminName = customAdminName?.trim() || 'Administrador SGEF / SRE Carangola';

    this.createOrUpdateUser(
      {
        id: 'usr-admin-root',
        name: adminName,
        email: adminEmail,
        role: 'ADMIN_TI',
        roleLabel: 'Perfil Admin — Gestão SRE Carangola',
        masp: '1.099.340-1',
        active: true,
      },
      initialPassword
    );

    if (adminEmail !== 'admin.ti@educacao.mg.gov.br') {
      this.createOrUpdateUser(
        {
          id: 'usr-admin-ti',
          name: 'Administrador Geral TI SGEF',
          email: 'admin.ti@educacao.mg.gov.br',
          role: 'ADMIN_TI',
          roleLabel: 'Perfil Admin — Gestão SRE Carangola',
          masp: '1.099.340-2',
          active: true,
        },
        initialPassword
      );
    }

    this.createOrUpdateUser(
      {
        id: 'usr-dipe-admin',
        name: 'Analista Taxador DIPE SRE Carangola',
        email: 'sre.carangola.dipe@educacao.mg.gov.br',
        role: 'DIPE_ADMIN',
        roleLabel: 'Perfil Taxador / DIPE Carangola',
        masp: '1.145.890-4',
        assignedSchoolIds: [],
        active: true,
      },
      initialPassword
    );

    this.createOrUpdateUser(
      {
        id: 'usr-dipe-taxador',
        name: 'Taxador Regional DIPE Carangola',
        email: 'sre.carangola.taxador@educacao.mg.gov.br',
        role: 'TAXADOR',
        roleLabel: 'Perfil Taxador / DIPE Carangola',
        masp: '1.145.890-5',
        assignedSchoolIds: [],
        active: true,
      },
      initialPassword
    );

    this.taxadores.set('tax-1', {
      id: 'tax-1',
      name: 'Equipe de Pessoal DIPE',
      email: 'sre.carangola.dipe@educacao.mg.gov.br',
      assignedSchoolIds: [],
      active: true,
      masp: '1.145.890-4',
    });

    const schools = dbStore.getAllSchools();
    for (const sc of schools) {
      const codeSuffix = sc.code.replace(/[^0-9]/g, '') || sc.id;
      const numericCode = parseInt(codeSuffix, 10) || 97012;
      const maspBase = String(1040000 + (numericCode % 90000));
      const maspFormatted = `${maspBase[0]}.${maspBase.slice(1, 4)}.${maspBase.slice(4, 7)}-${numericCode % 9}`;

      this.createOrUpdateUser(
        {
          id: `usr-school-${sc.code}`,
          name: sc.director,
          email: sc.email.toLowerCase(),
          role: 'ESCOLA_DIRECAO',
          roleLabel: `Perfil Escola — ${sc.name}`,
          schoolId: sc.id,
          schoolName: sc.name,
          schoolCode: sc.code,
          municipality: sc.municipality,
          directorName: sc.director,
          masp: maspFormatted,
          active: true,
        },
        initialPassword
      );
    }

    this.setupCompleted = true;
  }

  /**
   * Inicializa contas institucionais em ambiente de teste/desenvolvimento ou via fluxo de primeiro acesso.
   */
  resetForTests(bootstrapPassword: string): void {
    this.activeTokens.clear();
    this.seedAccounts(bootstrapPassword);
  }

  completeInitialSetup(params: {
    password: string;
    adminEmail?: string;
    adminName?: string;
  }): { success: boolean; status: number; message: string; user?: PublicUserSession; token?: string } {
    if (this.setupCompleted) {
      return {
        success: false,
        status: 403,
        message: 'O ambiente SGEF já possui configuração inicial ativa. Efetue login normalmente.',
      };
    }

    const password = typeof params.password === 'string' ? params.password : '';
    if (password.length < 8) {
      return {
        success: false,
        status: 400,
        message: 'A senha inicial de configuração deve conter no mínimo 8 caracteres.',
      };
    }

    const email = params.adminEmail?.trim().toLowerCase() || 'admin.sgef@educacao.mg.gov.br';
    if (!email.includes('@')) {
      return {
        success: false,
        status: 400,
        message: 'Informe um e-mail institucional válido.',
      };
    }

    this.seedAccounts(password, email, params.adminName);
    const loginRes = this.authenticate(email, password);
    if (!loginRes.success || !loginRes.user || !loginRes.token) {
      return {
        success: false,
        status: 500,
        message: 'Falha ao inicializar sessão administrativa.',
      };
    }

    return {
      success: true,
      status: 201,
      message: 'Credenciais institucionais iniciais configuradas com sucesso.',
      user: loginRes.user,
      token: loginRes.token,
    };
  }

  private toPublicSession(user: StoredUser, loginTime?: string): PublicUserSession {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      roleLabel: user.roleLabel,
      schoolId: user.schoolId,
      schoolName: user.schoolName,
      schoolCode: user.schoolCode,
      municipality: user.municipality,
      directorName: user.directorName,
      masp: user.masp,
      loginTime: loginTime || new Date().toISOString(),
      assignedSchoolIds: user.assignedSchoolIds ? [...user.assignedSchoolIds] : undefined,
    };
  }

  private issueToken(user: StoredUser): string {
    const now = Date.now();
    const jti = crypto.randomBytes(16).toString('hex');
    const payload: TokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      jti,
      iat: now,
      exp: now + TOKEN_TTL_MS,
    };
    const payloadB64 = base64UrlEncode(JSON.stringify(payload));
    const sig = signTokenPayload(payloadB64);
    this.activeTokens.set(jti, payload.exp);
    return `${payloadB64}.${sig}`;
  }

  authenticate(
    emailInput: string,
    passwordInput: string,
    requestedSchoolId?: string
  ): { success: boolean; status: number; message: string; user?: PublicUserSession; token?: string } {
    if (!this.setupCompleted) {
      return {
        success: false,
        status: 503,
        message: 'Sistema aguardando definição da senha inicial de administração no primeiro acesso.',
      };
    }

    const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
    const password = typeof passwordInput === 'string' ? passwordInput : '';

    if (!email || !password) {
      return { success: false, status: 400, message: 'E-mail e senha são obrigatórios.' };
    }

    const user = this.usersByEmail.get(email);
    if (!user || !user.active) {
      return { success: false, status: 401, message: 'Credenciais inválidas ou usuário inativo.' };
    }

    if (!verifyPasswordHash(password, user.passwordSalt, user.passwordHash)) {
      return { success: false, status: 401, message: 'Credenciais inválidas.' };
    }

    if (isSchoolRole(user.role) && requestedSchoolId) {
      const resolvedReq = dbStore.resolveSchoolId(requestedSchoolId);
      if (user.schoolId && dbStore.resolveSchoolId(user.schoolId) !== resolvedReq) {
        return {
          success: false,
          status: 403,
          message: 'A conta informada não pertence à unidade escolar selecionada.',
        };
      }
    }

    const loginTime = new Date().toISOString();
    const publicUser = this.toPublicSession(user, loginTime);
    const token = this.issueToken(user);

    return {
      success: true,
      status: 200,
      message: `Autenticado com sucesso: ${publicUser.name}`,
      user: publicUser,
      token,
    };
  }

  /**
   * Emite sessão SGEF para um e-mail já verificado por provedor externo confiável (Supabase Auth / Google OAuth),
   * exigindo que o e-mail esteja pré-cadastrado e ativo no servidor ou na tabela PostgreSQL `usuarios`.
   */
  async authenticateVerifiedEmail(
    emailInput: string,
    requestedSchoolId?: string,
    displayName?: string
  ): Promise<{ success: boolean; status: number; message: string; user?: PublicUserSession; token?: string }> {
    const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      return { success: false, status: 400, message: 'E-mail verificado inválido.' };
    }

    let user = this.usersByEmail.get(email);

    if ((!user || !user.active) && isPostgresConfigured()) {
      try {
        const result = await db.query<{
          id: string;
          nome: string | null;
          email: string;
          masp: string | null;
          perfil: string;
          escola_id: string | null;
          ativo: boolean | null;
        }>(
          'SELECT id, nome, email, masp, perfil, escola_id, ativo FROM usuarios WHERE LOWER(email) = $1 LIMIT 1',
          [email]
        );

        const row = result.rows[0];
        if (row && row.ativo !== false) {
          const allowedRoles: ServerUserRole[] = [
            'ESCOLA',
            'ESCOLA_DIRECAO',
            'TAXADOR',
            'DIPE_ADMIN',
            'ADMIN',
            'ADMIN_TI',
          ];
          const normalizedRole = allowedRoles.includes(row.perfil as ServerUserRole)
            ? (row.perfil as ServerUserRole)
            : 'ESCOLA_DIRECAO';

          const school = row.escola_id ? dbStore.getSchoolById(row.escola_id) : undefined;
          const roleLabel = isAdminRole(normalizedRole)
            ? 'Perfil Admin — Gestão SRE Carangola'
            : normalizedRole === 'TAXADOR' || normalizedRole === 'DIPE_ADMIN'
              ? 'Perfil Taxador / DIPE Carangola'
              : school
                ? `Perfil Escola — ${school.name}`
                : 'Perfil Escola — Unidade Vinculada';

          const randomSecret = crypto.randomBytes(24).toString('hex');
          user = this.createOrUpdateUser(
            {
              id: row.id,
              name: row.nome?.trim() || displayName?.trim() || school?.director || email.split('@')[0],
              email: row.email.trim().toLowerCase(),
              role: normalizedRole,
              roleLabel,
              schoolId: school?.id || row.escola_id || undefined,
              schoolName: school?.name,
              schoolCode: school?.code,
              municipality: school?.municipality,
              directorName: school?.director,
              masp: row.masp?.trim() || 'Não informado',
              assignedSchoolIds: [],
              active: true,
            },
            randomSecret
          );
        }
      } catch (err) {
        console.error(
          '[SGEF Auth] Falha ao consultar tabela usuarios no PostgreSQL:',
          err instanceof Error ? err.message : 'erro desconhecido'
        );
      }
    }

    if (!user || !user.active) {
      return {
        success: false,
        status: 403,
        message: `O e-mail ${email} ainda não está pré-cadastrado ou ativo no SGEF. Solicite ao administrador o cadastro com o perfil correspondente (Secretário, Diretor, Taxador ou Admin).`,
      };
    }

    if (isSchoolRole(user.role) && requestedSchoolId) {
      const resolvedReq = dbStore.resolveSchoolId(requestedSchoolId);
      if (user.schoolId && dbStore.resolveSchoolId(user.schoolId) !== resolvedReq) {
        return {
          success: false,
          status: 403,
          message: 'A conta informada não pertence à unidade escolar selecionada.',
        };
      }
    }

    const loginTime = new Date().toISOString();
    const publicUser = this.toPublicSession(user, loginTime);
    const token = this.issueToken(user);

    return {
      success: true,
      status: 200,
      message: `Autenticado via Google com sucesso: ${publicUser.name}`,
      user: publicUser,
      token,
    };
  }

  verifyBearerToken(token: string): PublicUserSession | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 2) return null;

      const [payloadB64, sigHex] = parts;
      if (!payloadB64 || !sigHex || !/^[0-9a-f]+$/i.test(sigHex)) return null;

      const expectedSig = signTokenPayload(payloadB64);
      const actualBuf = Buffer.from(sigHex, 'hex');
      const expectedBuf = Buffer.from(expectedSig, 'hex');
      if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
        return null;
      }

      const payload = JSON.parse(base64UrlDecode(payloadB64)) as TokenPayload;
      if (!payload || !payload.jti || !payload.sub || !payload.exp) return null;
      if (Date.now() > payload.exp) {
        this.activeTokens.delete(payload.jti);
        return null;
      }

      const storedExpiry = this.activeTokens.get(payload.jti);
      if (!storedExpiry || Date.now() > storedExpiry) {
        return null;
      }

      const user = this.usersById.get(payload.sub);
      if (!user || !user.active) return null;

      return this.toPublicSession(user, new Date(payload.iat).toISOString());
    } catch {
      return null;
    }
  }

  revokeToken(token: string): void {
    try {
      const [payloadB64] = token.split('.');
      if (!payloadB64) return;
      const payload = JSON.parse(base64UrlDecode(payloadB64)) as Partial<TokenPayload>;
      if (payload.jti) {
        this.activeTokens.delete(payload.jti);
      }
    } catch {
      // Ignora token malformado
    }
  }

  changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): { success: boolean; status: number; message: string } {
    const user = this.usersById.get(userId);
    if (!user || !user.active) {
      return { success: false, status: 404, message: 'Usuário não localizado.' };
    }

    if (!currentPassword || !verifyPasswordHash(currentPassword, user.passwordSalt, user.passwordHash)) {
      return { success: false, status: 401, message: 'A senha atual informada está incorreta.' };
    }

    if (!newPassword || newPassword.length < 8) {
      return {
        success: false,
        status: 400,
        message: 'A nova senha deve ter no mínimo 8 caracteres.',
      };
    }

    if (currentPassword === newPassword) {
      return {
        success: false,
        status: 400,
        message: 'A nova senha deve ser diferente da senha atual.',
      };
    }

    const newSalt = crypto.randomBytes(16).toString('hex');
    user.passwordSalt = newSalt;
    user.passwordHash = hashPassword(newPassword, newSalt);

    return {
      success: true,
      status: 200,
      message: 'Senha alterada com segurança no servidor.',
    };
  }

  // Gestão de Taxadores (ADMIN_TI)
  listTaxadores(): TaxadorRecord[] {
    return Array.from(this.taxadores.values()).map((t) => ({
      ...t,
      assignedSchoolIds: [...t.assignedSchoolIds],
    }));
  }

  upsertTaxador(
    input: {
      id?: string;
      name: string;
      email: string;
      assignedSchoolIds: string[];
      active: boolean;
      initialPassword?: string;
    }
  ): { success: boolean; status: number; message: string; data?: TaxadorRecord } {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    if (!name || !email || !email.includes('@')) {
      return { success: false, status: 400, message: 'Nome e e-mail institucional válidos são obrigatórios.' };
    }

    const assignedSchoolIds = Array.isArray(input.assignedSchoolIds)
      ? Array.from(new Set(input.assignedSchoolIds.map((id) => dbStore.resolveSchoolId(String(id)))))
      : [];

    if (input.id && this.taxadores.has(input.id)) {
      const existingTaxador = this.taxadores.get(input.id)!;
      const oldEmail = existingTaxador.email;
      const updated: TaxadorRecord = {
        ...existingTaxador,
        name,
        email,
        assignedSchoolIds,
        active: Boolean(input.active),
      };
      this.taxadores.set(updated.id, updated);

      const userAccount = this.usersByEmail.get(oldEmail);
      if (userAccount) {
        if (oldEmail !== email) {
          this.usersByEmail.delete(oldEmail);
        }
        userAccount.name = name;
        userAccount.email = email;
        userAccount.assignedSchoolIds = [...assignedSchoolIds];
        userAccount.active = Boolean(input.active);
        this.usersByEmail.set(email, userAccount);
      }
      return { success: true, status: 200, message: 'Taxador atualizado com sucesso.', data: updated };
    }

    const id = `tax-${crypto.randomBytes(4).toString('hex')}`;
    const masp = `1.${Math.floor(100 + Math.random() * 899)}.${Math.floor(100 + Math.random() * 899)}-${Math.floor(Math.random() * 9)}`;
    const record: TaxadorRecord = {
      id,
      name,
      email,
      assignedSchoolIds,
      active: Boolean(input.active),
      masp,
    };
    this.taxadores.set(id, record);

    const password =
      (input.initialPassword && input.initialPassword.length >= 8 ? input.initialPassword : null) ||
      crypto.randomBytes(12).toString('hex');

    if (!this.usersByEmail.has(email)) {
      this.createOrUpdateUser(
        {
          id: `usr-${id}`,
          name,
          email,
          role: 'DIPE_ADMIN',
          roleLabel: 'Perfil Taxador / DIPE Carangola',
          masp,
          assignedSchoolIds: [...assignedSchoolIds],
          active: Boolean(input.active),
        },
        password
      );
    }

    return { success: true, status: 201, message: 'Taxador cadastrado com sucesso.', data: record };
  }

  deleteTaxador(id: string): boolean {
    const existing = this.taxadores.get(id);
    if (!existing) return false;
    this.taxadores.delete(id);
    const user = this.usersByEmail.get(existing.email);
    if (user && !isAdminRole(user.role)) {
      user.active = false;
    }
    return true;
  }

  canAccessSchool(user: PublicUserSession, targetSchoolId: string): boolean {
    if (!targetSchoolId) return false;
    const resolvedTarget = dbStore.resolveSchoolId(targetSchoolId);

    if (isAdminRole(user.role)) return true;

    if (user.role === 'TAXADOR' || user.role === 'DIPE_ADMIN') {
      if (!user.assignedSchoolIds || user.assignedSchoolIds.length === 0) {
        return true;
      }
      return user.assignedSchoolIds.some((id) => dbStore.resolveSchoolId(id) === resolvedTarget);
    }

    if (isSchoolRole(user.role)) {
      return Boolean(user.schoolId && dbStore.resolveSchoolId(user.schoolId) === resolvedTarget);
    }

    return false;
  }

  getAccessibleSchoolIds(user: PublicUserSession): string[] | null {
    if (isAdminRole(user.role)) return null; // Todas
    if (user.role === 'TAXADOR' || user.role === 'DIPE_ADMIN') {
      if (!user.assignedSchoolIds || user.assignedSchoolIds.length === 0) return null;
      return user.assignedSchoolIds.map((id) => dbStore.resolveSchoolId(id));
    }
    if (isSchoolRole(user.role) && user.schoolId) {
      return [dbStore.resolveSchoolId(user.schoolId)];
    }
    return [];
  }
}

export const serverAuthService = new ServerAuthService();

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Autenticação obrigatória. Token de acesso ausente.',
    });
    return;
  }

  const user = serverAuthService.verifyBearerToken(token);
  if (!user) {
    res.status(401).json({
      success: false,
      message: 'Sessão expirada ou token de autenticação inválido.',
    });
    return;
  }

  req.authUser = user;
  req.authToken = token;
  next();
}

export function requireRole(allowedCheck: (role: ServerUserRole) => boolean, deniedMessage?: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ success: false, message: 'Não autenticado.' });
      return;
    }
    if (!allowedCheck(req.authUser.role)) {
      res.status(403).json({
        success: false,
        message: deniedMessage || 'Seu perfil funcional não possui permissão para executar esta operação.',
      });
      return;
    }
    next();
  };
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || req.socket.remoteAddress || 'local'}:${req.path}`;
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      res.status(429).json({
        success: false,
        message: 'Limite de requisições excedido. Aguarde alguns instantes e tente novamente.',
      });
      return;
    }

    next();
  };
}

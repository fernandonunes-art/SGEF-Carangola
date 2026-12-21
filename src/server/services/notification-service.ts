import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { escapeHtml, getRuntimeSecret } from './runtime-secret.js';

const APP_URL = process.env['SGEF_APP_URL'] || process.env['APP_URL'] || 'https://educacao.mg.gov.br';

export interface VacationTokenPayload {
  scheduleId: string;
  masp: string;
  expiresAt: number;
  jti?: string;
}

// Configuração do Transportador SMTP (Infraestrutura institucional Google Workspace / SEE-MG)
const smtpHost = process.env['SMTP_HOST']?.replace(/^:\/\/|^https?:\/\//, '') || 'smtp.gmail.com';
const smtpPort = parseInt(process.env['SMTP_PORT'] || '587', 10);
const institutionalEmail = process.env['INSTITUTIONAL_EMAIL'] || 'sre.carangola.dipe@educacao.mg.gov.br';
const institutionalPass = process.env['INSTITUTIONAL_PASS'] || '';

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: institutionalPass
    ? {
        user: institutionalEmail,
        pass: institutionalPass,
      }
    : undefined,
});

let cachedKeySource: string | null = null;
let cachedAesKey: Buffer | null = null;

function getDerivedAesKey(): Buffer {
  const secret = getRuntimeSecret();
  if (cachedAesKey && cachedKeySource === secret) {
    return cachedAesKey;
  }
  const salt = crypto.createHash('sha256').update(`sgef_crg_token_key_v2:${secret}`).digest().subarray(0, 16);
  cachedAesKey = crypto.scryptSync(secret, salt, 32);
  cachedKeySource = secret;
  return cachedAesKey;
}

/**
 * Cria um token criptografado autenticado (AES-256-GCM) com nonce único (jti) para uso único.
 */
export function generateSecureToken(payload: VacationTokenPayload): string {
  const iv = crypto.randomBytes(12);
  const key = getDerivedAesKey();
  const normalizedPayload: VacationTokenPayload = {
    scheduleId: payload.scheduleId,
    masp: payload.masp,
    expiresAt: payload.expiresAt,
    jti: payload.jti || crypto.randomBytes(16).toString('hex'),
  };

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(JSON.stringify(normalizedPayload), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decodifica e valida autenticidade (GCM AuthTag) e expiração do token seguro recebido.
 */
export function verifySecureToken(token: string): VacationTokenPayload | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split(':');
    if (parts.length !== 3) return null;

    const [ivHex, authTagHex, encryptedHex] = parts;
    if (!/^[0-9a-f]{24}$/i.test(ivHex) || !/^[0-9a-f]{32}$/i.test(authTagHex) || !/^[0-9a-f]+$/i.test(encryptedHex)) {
      return null;
    }

    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const key = getDerivedAesKey();

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    const payload = JSON.parse(decrypted) as VacationTokenPayload;
    if (!payload || !payload.scheduleId || !payload.masp || typeof payload.expiresAt !== 'number') {
      return null;
    }

    if (Date.now() > payload.expiresAt) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Dispara e-mail contendo o link exclusivo de validação para o servidor (somente com SMTP configurado em produção).
 */
export async function sendVacationValidationEmail(
  serverEmail: string,
  serverName: string,
  scheduleId: string,
  masp: string
): Promise<boolean> {
  if (!serverEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(serverEmail.trim())) {
    return false;
  }

  const expiresAt = Date.now() + 72 * 60 * 60 * 1000;
  const token = generateSecureToken({ scheduleId, masp, expiresAt });
  const validationLink = `${APP_URL}/api/vacations/validate?token=${encodeURIComponent(token)}`;

  const safeName = escapeHtml(serverName);
  const safeMasp = escapeHtml(masp);
  const safeLink = escapeHtml(validationLink);

  const mailOptions = {
    from: `"SGEF - Gestão de Férias (SRE Carangola)" <${institutionalEmail}>`,
    to: serverEmail.trim(),
    subject: 'SGEF - Confirmação da Escala de Férias Regulamentares',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
        <div style="background-color: #007a4d; padding: 20px; text-align: center; color: #ffffff;">
          <h1 style="margin: 0; font-size: 20px; font-weight: bold;">SGEF — SRE Carangola</h1>
          <p style="margin: 4px 0 0 0; font-size: 13px; color: #d1fae5;">Secretaria de Estado de Educação de Minas Gerais (SEE/MG)</p>
        </div>
        <div style="padding: 24px; color: #334155; line-height: 1.6;">
          <h2 style="color: #0f172a; font-size: 16px; margin-top: 0;">Olá, ${safeName} (MASP: ${safeMasp})</h2>
          <p>A sua unidade escolar inseriu o seu planejamento anual de férias regulamentares no sistema <strong>SGEF</strong>.</p>
          <p>Conforme determinação legal (Memorando-Circular nº 20/2023/SEE/ALNP), é necessário validar as datas planejadas para o encaminhamento da grade homologada à Diretoria de Pessoal (DIPE).</p>
          
          <div style="text-align: center; margin: 32px 0;">
            <a href="${safeLink}" style="background-color: #007a4d; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block; font-size: 14px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
              Analisar e Validar Meu Período de Férias
            </a>
          </div>

          <div style="background-color: #f8fafc; border-left: 4px solid #007a4d; padding: 12px; margin-top: 20px; font-size: 12px; color: #64748b;">
            <p style="margin: 0;"><strong>Atenção:</strong> Este link institucional possui validade de <strong>72 horas</strong> e uso único. Se você rejeitar o período, o sistema solicitará que justifique a recusa para retificação junto à Direção Escolar.</p>
          </div>
        </div>
        <div style="background-color: #f1f5f9; padding: 12px 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
          Superintendência Regional de Ensino de Carangola • Diretoria de Pessoal - DIPE • SEE/MG
        </div>
      </div>
    `,
  };

  try {
    if (!institutionalPass) {
      if (process.env['NODE_ENV'] === 'production') {
        console.warn(`[SGEF Mailer] SMTP não configurado em produção; envio não efetuado para escala ${scheduleId}.`);
        return false;
      }
      console.info(`[SGEF Mailer Dev] Notificação preparada para escala ${scheduleId} (sem SMTP configurado).`);
      return true;
    }

    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error('Falha crítica ao disparar e-mail de validação:', error instanceof Error ? error.message : 'erro desconhecido');
    return false;
  }
}

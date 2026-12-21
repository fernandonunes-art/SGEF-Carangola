import crypto from 'node:crypto';

let cachedRuntimeSecret: string | null = null;
let warnedProductionEphemeral = false;

/**
 * Resolve o segredo criptográfico do servidor para HMAC e AES-256-GCM.
 * Nunca utiliza literais fixos no código-fonte: exige `SGEF_JWT_SECRET`
 * ou gera chave efêmera aleatória de 256 bits por execução do processo.
 */
export function getRuntimeSecret(): string {
  const configured = process.env['SGEF_JWT_SECRET']?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }

  if (!cachedRuntimeSecret) {
    cachedRuntimeSecret = crypto.randomBytes(32).toString('hex');
  }

  if (process.env['NODE_ENV'] === 'production' && !warnedProductionEphemeral) {
    warnedProductionEphemeral = true;
    console.warn(
      '[SGEF Security] SGEF_JWT_SECRET ausente ou curto em produção; usando chave efêmera de processo (tokens serão invalidados ao reiniciar).'
    );
  }

  return cachedRuntimeSecret;
}

/**
 * Escapa caracteres especiais HTML para prevenir XSS em páginas e e-mails gerados no servidor.
 */
export function escapeHtml(value: unknown): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

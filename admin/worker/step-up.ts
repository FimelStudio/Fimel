import { TOTP } from 'otpauth';
import { actorKey } from './audit';
import { ApiError } from './http';

export type StepUpEnv = {
  PRIVATE: R2Bucket;
  ADMIN_TOTP_KEYS?: string;
  ADMIN_STEP_UP_ENABLED?: string;
  STEP_UP_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
};

// Only the server configuration may opt in. Treat a typo as a configuration error.
export function stepUpEnabled(value?: string): boolean {
  if (value === undefined || value === 'false') return false;
  if (value === 'true') return true;
  throw new ApiError(503, '操作验证开关配置无效，请联系维护者。');
}

export function sensitive(pathname: string, method: string) {
  if (['GET','HEAD','OPTIONS'].includes(method)) return false;
  const [, area, action] = pathname.split('/').filter(Boolean);
  return ['publish','unpublish','restore','download-corrections','recalls'].includes(area)
    || (['site','docs'].includes(area) && action === 'publish')
    || (area === 'library' && action === 'order' && method === 'POST')
    || (area === 'uploads' && action === 'cleanup')
    || (area === 'storage' && ['policy','delete','recovery'].includes(action));
}

export async function stepUp(request: Request, env: StepUpEnv, email: string) {
  const actor = await actorKey(email);
  let secret: unknown;
  try { secret = JSON.parse(env.ADMIN_TOTP_KEYS ?? '{}')[email.toLowerCase()]; } catch { /* deny below */ }
  if (!env.STEP_UP_LIMITER || typeof secret !== 'string' || !/^[A-Z2-7]{32}$/.test(secret)) {
    throw new ApiError(403, '此账号尚未配置操作验证，请联系维护者。');
  }
  const token = request.headers.get('x-fimel-otp');
  if (!token) throw new ApiError(428, '请使用身份验证器确认本次操作。', { kind:'step-up' });
  if (!(await env.STEP_UP_LIMITER.limit({key:actor})).success) throw new ApiError(429, '验证次数过多，请稍后重试。');
  const timestamp = Date.now();
  const delta = /^\d{6}$/.test(token) ? new TOTP({secret}).validate({token, timestamp, window:1}) : null;
  // Atomic consumption across all locations. No token or secret is recorded.
  if (delta === null || !await env.PRIVATE.put('security/otp/'+actor+'/'+(Math.floor(timestamp/30000)+delta), '1', {
    onlyIf:{etagDoesNotMatch:'*'},
  })) throw new ApiError(403, '验证码无效或已使用，请等待下一组验证码。');
}

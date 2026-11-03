export function loginErrorMessage(error: unknown): string {
  const message = error instanceof Error
    ? error.message.toLowerCase()
    : typeof error === 'object' && error && 'message' in error
      ? String(error.message).toLowerCase()
      : String(error).toLowerCase();

  if (message.includes('invalid login credentials') || message.includes('invalid credentials')) {
    return '邮箱或密码不正确';
  }
  if (message.includes('email not confirmed')) return '请先完成邮箱验证';
  if (message.includes('too many requests') || message.includes('rate limit')) {
    return '尝试次数过多，请稍后再试';
  }
  if (message.includes('failed to fetch') || message.includes('network') || message.includes('fetch')) {
    return '网络连接失败，请检查网络后重试';
  }
  return '登录暂时失败，请稍后重试';
}

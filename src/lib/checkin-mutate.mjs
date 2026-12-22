/** Şarj kaydı güncelleme / silme için ortak doğrulama. */

export function canManageCheckin(record) {
  return Boolean(record && record.mine && record.id);
}

export function assertOwnCheckinId(id) {
  const value = String(id || '').trim();
  if (!value) throw new Error('Kayıt bulunamadı');
  return value;
}

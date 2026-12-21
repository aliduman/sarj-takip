/**
 * Check-in birim fiyatı ve soket türü türetme.
 * SQL tetikleyicisiyle aynı kuralları uygular.
 */

export function computeUnitPriceTry({ unitPriceTry, totalCostTry, energyKwh }) {
  if (unitPriceTry !== null && unitPriceTry !== undefined && unitPriceTry !== '') {
    const explicit = Number(unitPriceTry);
    return Number.isFinite(explicit) ? explicit : null;
  }

  if (totalCostTry === null || totalCostTry === undefined || energyKwh === null || energyKwh === undefined) {
    return null;
  }

  const total = Number(totalCostTry);
  const energy = Number(energyKwh);
  if (!Number.isFinite(total) || !Number.isFinite(energy) || energy <= 0) {
    return null;
  }

  return Math.round((total / energy) * 10000) / 10000;
}

export function inferSocketType(socketType, connectorType) {
  if (socketType !== null && socketType !== undefined && String(socketType).trim() !== '') {
    return String(socketType).trim();
  }

  if (connectorType === null || connectorType === undefined) {
    return null;
  }

  const connector = String(connectorType).trim().toUpperCase();
  if (connector.startsWith('AC')) return 'AC';
  if (connector.startsWith('DC')) return 'DC';
  return null;
}

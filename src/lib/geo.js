'use strict';
// Promien dzialania liczony w linii prostej (pkt 5 specyfikacji)
const R = 6371; // km

function toRad(deg) { return (deg * Math.PI) / 180; }

function distanceKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => v === null || v === undefined || Number.isNaN(Number(v)))) {
    return null;
  }
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Zapis obszaru w formie "Rybnik + 109 km"
function formatArea(city, radiusKm) {
  if (!city) return 'obszar nieustawiony';
  return `${city} + ${radiusKm} km`;
}

function parseArea(text) {
  if (!text) return null;
  const m = String(text).match(/^\s*(.+?)\s*\+\s*(\d{1,4})\s*km\s*$/i);
  if (!m) return null;
  return { city: m[1].trim(), radiusKm: Number(m[2]) };
}

module.exports = { distanceKm, formatArea, parseArea };

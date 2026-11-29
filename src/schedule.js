// Zamanlama kuralları: vm.schedule = { autostart, rules: [{ days: [1..7] (1=Pzt … 7=Paz), time: 'HH:MM', action }] }
'use strict';
const ACTIONS = ['start', 'acpi', 'save', 'off', 'snapshot'];

/** Verilen anda tetiklenmesi gereken işler (her biri için tekrar engelleme anahtarı ile) */
function dueRules(vms, now = new Date()) {
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const day = now.getDay() === 0 ? 7 : now.getDay();
  const out = [];
  for (const vm of vms) {
    ((vm.schedule && vm.schedule.rules) || []).forEach((r, i) => {
      if (r.time === hhmm && (r.days || []).includes(day) && ACTIONS.includes(r.action)) out.push({ vm, action: r.action, keep: r.keep, rule: r, key: `${vm.id}|${i}|${now.toDateString()}|${hhmm}` });
    });
  }
  return out;
}

/** Q192: haftalık otomatik yedek zamanı geldi mi (kaçırılan yedek de sayılır) */
function backupDue(ab, now = new Date()) {
  if (!ab || !ab.enabled || !ab.folder) return false;
  const day = now.getDay() === 0 ? 7 : now.getDay(); const [hh, mm] = String(ab.time || '12:00').split(':').map(Number);
  const slot = new Date(now); slot.setHours(hh, mm, 0, 0); slot.setDate(slot.getDate() - ((day - (+ab.day || 7) + 7) % 7));
  if (slot > now) slot.setDate(slot.getDate() - 7);
  return !(ab.last >= slot.getTime()); // kaçırılan yedek de RetroVM açılınca yapılır
}

module.exports = { dueRules, ACTIONS, backupDue };

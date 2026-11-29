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

module.exports = { dueRules, ACTIONS };

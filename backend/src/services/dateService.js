const { BadRequestError } = require('../utils/errors');

function startOfDayUTC(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function endOfDayUTC(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

function formatDateKey(date) {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateStrict(input, label = 'Date') {
  if (!input) {
    throw new BadRequestError(`${label} is required`);
  }
  const str = String(input).trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  let parsed;
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const m = Number(dateOnly[2]) - 1;
    const d = Number(dateOnly[3]);
    parsed = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m || parsed.getUTCDate() !== d) {
      throw new BadRequestError(`Invalid ${label.toLowerCase()}`);
    }
    return parsed;
  }
  parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestError(`Invalid ${label.toLowerCase()}`);
  }
  return parsed;
}

function getDateRange(preset = 'this_month', customStart = null, customEnd = null, nowRef = new Date()) {
  const now = new Date(nowRef);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  const dayOfWeek = now.getUTCDay(); // 0=Sun

  let start;
  let end = endOfDayUTC(now);
  let label = 'This Month';
  const normalized = String(preset || 'this_month').toLowerCase();

  switch (normalized) {
    case 'today':
      start = startOfDayUTC(now);
      end = endOfDayUTC(now);
      label = 'Today';
      break;
    case 'this_week': {
      const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      start = new Date(Date.UTC(year, month, day + mondayOffset, 0, 0, 0, 0));
      end = endOfDayUTC(now);
      label = 'This Week';
      break;
    }
    case 'this_month':
      start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
      label = 'This Month';
      break;
    case 'last_month':
      start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
      label = 'Last Month';
      break;
    case 'last_3_months':
      start = new Date(Date.UTC(year, month - 2, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
      label = 'Last 3 Months';
      break;
    case 'last_6_months':
      start = new Date(Date.UTC(year, month - 5, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
      label = 'Last 6 Months';
      break;
    case 'this_year':
      start = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
      label = 'This Year';
      break;
    case 'custom': {
      if (!customStart || !customEnd) {
        throw new BadRequestError('Both startDate and endDate are required for custom date range');
      }
      start = startOfDayUTC(parseDateStrict(customStart, 'Start date'));
      end = endOfDayUTC(parseDateStrict(customEnd, 'End date'));
      if (start > end) {
        throw new BadRequestError('Start date cannot be after end date');
      }
      label = `${formatDateKey(start)} to ${formatDateKey(end)}`;
      break;
    }
    default:
      throw new BadRequestError(`Unsupported date range preset: ${preset}`);
  }

  return {
    preset: normalized,
    start,
    end,
    label
  };
}

function getPreviousPeriod(start, end) {
  const durationMs = end.getTime() - start.getTime() + 1;
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs + 1);
  return { start: prevStart, end: prevEnd };
}

function advanceDueDate(date, frequency) {
  const d = new Date(date);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  switch (frequency) {
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case 'monthly': {
      const targetDay = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(targetDay, lastDay));
      break;
    }
    case 'quarterly': {
      const targetDay = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + 3);
      const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(targetDay, lastDay));
      break;
    }
    case 'yearly': {
      const targetDay = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(targetDay, lastDay));
      break;
    }
    default:
      throw new BadRequestError(`Unsupported frequency: ${frequency}`);
  }
  return next;
}

function getMonthBounds(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  return { start, end };
}

function monthsBetweenInclusive(fromDate, toDate) {
  const from = new Date(fromDate);
  const to = new Date(toDate);
  const diff = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  return Math.max(1, diff + (to.getUTCDate() >= from.getUTCDate() ? 0 : 0) || 1);
}

module.exports = {
  startOfDayUTC,
  endOfDayUTC,
  formatDateKey,
  parseDateStrict,
  getDateRange,
  getPreviousPeriod,
  advanceDueDate,
  getMonthBounds,
  monthsBetweenInclusive
};

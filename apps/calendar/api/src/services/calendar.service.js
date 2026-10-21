const calendarRepo = require('../repositories/calendar.repository');

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function parseYear(value) {
  const year = Number.parseInt(value, 10);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    throw badRequest('year must be between 1900 and 2200');
  }
  return year;
}

function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${field} is required`);
  }
  return value.trim();
}

function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw badRequest('date must use YYYY-MM-DD format');
  }
  return value;
}

function validateSpecialType(value) {
  const allowed = ['birthday', 'anniversary', 'personal', 'custom'];
  if (!allowed.includes(value)) {
    throw badRequest('type must be birthday, anniversary, personal, or custom');
  }
  return value;
}

async function listHolidays(yearValue) {
  const year = parseYear(yearValue || new Date().getFullYear());
  return { data: await calendarRepo.findHolidaysByYear(year), year };
}

async function saveHoliday(body) {
  const date = validateDate(body.date);
  const name = requireText(body.name, 'name');
  const type = requireText(body.type, 'type');
  const year = parseYear(body.year || date.slice(0, 4));
  return { data: await calendarRepo.upsertHoliday({ date, name, type, year }) };
}

async function removeHoliday(id) {
  const result = await calendarRepo.deleteHoliday(id);
  if (!result) {
    const error = new Error('Holiday not found');
    error.statusCode = 404;
    throw error;
  }
}

async function listSpecialDays(userId, yearValue) {
  const year = parseYear(yearValue || new Date().getFullYear());
  return { data: await calendarRepo.findSpecialDaysByUser(userId, year), year };
}

async function createSpecialDay(userId, body) {
  const date = validateDate(body.date);
  const name = requireText(body.name, 'name');
  const type = validateSpecialType(body.type);
  const dateObject = new Date(`${date}T12:00:00Z`);
  const year = Number.parseInt(body.year, 10) || dateObject.getUTCFullYear();
  const month = Number.parseInt(body.month, 10) || dateObject.getUTCMonth() + 1;
  const day = Number.parseInt(body.day, 10) || dateObject.getUTCDate();
  const repeatYearly = body.repeatYearly !== false;

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw badRequest('month and day are invalid');
  }

  return {
    data: await calendarRepo.createSpecialDay(userId, {
      date,
      name,
      type,
      year,
      month,
      day,
      repeatYearly,
      icon: body.icon,
      color: body.color,
    }),
  };
}

async function removeSpecialDay(id, userId) {
  const result = await calendarRepo.deleteSpecialDay(id, userId);
  if (!result) {
    const error = new Error('Special day not found');
    error.statusCode = 404;
    throw error;
  }
}

module.exports = {
  listHolidays,
  saveHoliday,
  removeHoliday,
  listSpecialDays,
  createSpecialDay,
  removeSpecialDay,
};

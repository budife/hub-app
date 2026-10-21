const calendarService = require('../services/calendar.service');

async function listHolidays(req, res) {
  res.json(await calendarService.listHolidays(req.query.year));
}

async function saveHoliday(req, res) {
  res.status(201).json(await calendarService.saveHoliday(req.body));
}

async function removeHoliday(req, res) {
  await calendarService.removeHoliday(req.params.id);
  res.status(204).end();
}

async function listSpecialDays(req, res) {
  res.json(await calendarService.listSpecialDays(req.user.sub, req.query.year));
}

async function createSpecialDay(req, res) {
  res.status(201).json(await calendarService.createSpecialDay(req.user.sub, req.body));
}

async function removeSpecialDay(req, res) {
  await calendarService.removeSpecialDay(req.params.id, req.user.sub);
  res.status(204).end();
}

module.exports = {
  listHolidays,
  saveHoliday,
  removeHoliday,
  listSpecialDays,
  createSpecialDay,
  removeSpecialDay,
};

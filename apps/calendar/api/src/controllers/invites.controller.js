const invitesService = require('../services/invites.service');

async function createInvite(req, res) {
  const { expiresInDays } = req.body;
  const adminUserId = req.user.sub;

  const result = await invitesService.createInvite(adminUserId, expiresInDays || 7);
  res.status(201).json(result);
}

async function listInvites(req, res) {
  const invites = await invitesService.listInvites();
  res.json({ data: invites });
}

async function revokeInvite(req, res) {
  await invitesService.revokeInvite(req.params.id);
  res.json({ message: 'Invitation code revoked' });
}

module.exports = { createInvite, listInvites, revokeInvite };
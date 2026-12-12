import { Context } from 'hono';
import userApprovalsRepo from '../repositories/user-approvals.repository';
import usersRepo from '../repositories/users.repository';

function getUserId(c: Context) {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

function getUserRole(c: Context) {
  const user = c.get('user') as any;
  return user ? user.role : null;
}

async function listPending(c: Context) {
  const userId = getUserId(c);
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  const approvals = await userApprovalsRepo.findPending();
  return c.json({ data: approvals });
}

async function approveUser(c: Context) {
  const userId = getUserId(c);
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  const approvalId = c.req.param('id');

  try {
    const approval = await userApprovalsRepo.updateStatus(
      approvalId,
      'approved',
      userId
    );

    if (!approval) {
      return c.json(
        { error: { message: 'Approval not found' } },
        404
      );
    }

    // Update user approval_status
    await usersRepo.updateApprovalStatus(approval.userId, 'approved');

    return c.json({ data: approval });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

async function rejectUser(c: Context) {
  const userId = getUserId(c);
  const role = getUserRole(c);

  if (role !== 'admin') {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Admin only' } },
      403
    );
  }

  const approvalId = c.req.param('id');
  const body = await c.req.json();
  const { reason } = body;

  try {
    // Set status to rejected
    const approval = await userApprovalsRepo.updateStatus(
      approvalId,
      'rejected',
      userId
    );

    if (!approval) {
      return c.json(
        { error: { message: 'Approval not found' } },
        404
      );
    }

    // Update user approval_status
    await usersRepo.updateApprovalStatus(approval.userId, 'rejected');

    return c.json({ data: approval });
  } catch (err: any) {
    const status = err.statusCode || 400;
    return c.json({ error: { message: err.message } }, status);
  }
}

export default {
  listPending,
  approveUser,
  rejectUser,
};

export const canSetStatus = (user, status) => user.perms.statuses.includes(status);
export const allowedStatuses = user => user.perms.statuses;

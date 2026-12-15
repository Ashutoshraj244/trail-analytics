const tokens = new Map();

export function getDashboardToken(projectId) {
  return tokens.get(projectId);
}

export function setDashboardToken(projectId, token) {
  if (token) tokens.set(projectId, token);
  else tokens.delete(projectId);
}

export function clearDashboardTokens() {
  tokens.clear();
}

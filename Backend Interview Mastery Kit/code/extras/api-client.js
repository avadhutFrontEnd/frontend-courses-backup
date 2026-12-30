// #region apiClient
// Browser side: add the token, and on a 401 refresh once and repeat the request
export function createApiClient({ baseUrl, fetchFn = fetch, onLoggedOut = () => {} }) {
  let accessToken = null;   // in memory only: localStorage can be read by any injected script
  let refreshing = null;

  function refresh() {
    // Ten requests can fail together. They must share one refresh call, because the
    // server treats a refresh token that is used twice as stolen.
    refreshing ??= fetchFn(`${baseUrl}/auth/refresh`, { method: 'POST', credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Session ended');
        accessToken = (await response.json()).data.accessToken;
      })
      .finally(() => { refreshing = null; });
    return refreshing;
  }

  const send = (path, options, token) => fetchFn(`${baseUrl}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers, ...(token && { Authorization: `Bearer ${token}` }) },
  });

  return {
    setToken(token) { accessToken = token; },
    async request(path, options = {}) {
      const usedToken = accessToken;
      const response = await send(path, options, usedToken);
      if (response.status !== 401) return response;
      try {
        if (accessToken === usedToken) await refresh(); // else another request already refreshed
      } catch (error) {
        onLoggedOut(); // show the login page
        throw error;
      }
      return send(path, options, accessToken); // once only: a second 401 goes to the caller
    },
  };
}
// #endregion

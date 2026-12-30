// #region processErrors
// Last resort only: log it, then leave. The process may be in a broken state.
process.on('uncaughtException', (error, origin) => {
  console.error('fatal', origin, error.message); // origin says if it was a throw or a rejection
  process.exit(1); // the supervisor (Docker, Kubernetes, PM2) starts a clean process
});
// #endregion
if (process.argv[2] === 'throw') setTimeout(() => { throw new Error('bug'); }, 1);
else Promise.reject(new Error('forgotten'));

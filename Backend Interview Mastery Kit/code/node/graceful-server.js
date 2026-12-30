// #region graceful
import http from 'node:http';

const server = http.createServer((req, res) => {
  if (req.url === '/health/ready') {
    res.statusCode = shuttingDown ? 503 : 200;
    return res.end();
  }
  setTimeout(() => res.end('finished'), 300); // a slow request
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return; // a second signal must not start this twice
  shuttingDown = true;
  console.log(`${signal}: draining`);

  // Safety net: if something hangs, leave before the platform sends SIGKILL
  setTimeout(() => {
    console.error('forced exit');
    process.exit(1);
  }, 10_000).unref();

  // Real deployments: wait a few seconds here, so the load balancer sees /health/ready fail
  await new Promise((resolve) => server.close(resolve)); // no new connections, finish current ones

  // Then close what the requests were using, in this order:
  // await worker.close();  await pool.end();  await redis.quit();
  console.log('closed cleanly');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM')); // Docker, Kubernetes, ECS
process.on('SIGINT', () => shutdown('SIGINT'));   // Ctrl+C

server.listen(process.env.PORT ?? 3000, () => console.log('listening'));
// #endregion

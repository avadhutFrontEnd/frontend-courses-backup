// #region cluster
import cluster from 'node:cluster';
import http from 'node:http';
import { availableParallelism } from 'node:os';

if (cluster.isPrimary) {
  const count = Number(process.env.WORKERS) || availableParallelism();
  for (let i = 0; i < count; i++) cluster.fork();

  cluster.on('exit', (worker, code, signal) => {
    if (worker.exitedAfterDisconnect) return; // we asked it to stop
    console.error(`worker ${worker.process.pid} died (${signal ?? code}), starting a new one`);
    cluster.fork();
  });
} else {
  http.createServer((req, res) => {
    if (req.url === '/crash') process.exit(1);
    res.end(String(process.pid));
  }).listen(process.env.PORT ?? 3000);
}
// #endregion

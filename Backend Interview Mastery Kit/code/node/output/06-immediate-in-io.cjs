// #region code
const fs = require('node:fs');

fs.readFile(__filename, () => {
  console.log('file read');
  setTimeout(() => console.log('timeout'), 0);
  setImmediate(() => console.log('immediate'));
  Promise.resolve().then(() => console.log('promise'));
  process.nextTick(() => console.log('nextTick'));
});
// #endregion
/*
// #region output
file read
nextTick
promise
immediate
timeout
// #endregion
*/

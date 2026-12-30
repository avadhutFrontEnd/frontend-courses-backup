// #region code
const { EventEmitter } = require('node:events');
const bus = new EventEmitter();

bus.on('order', async () => {
  console.log('listener');
  await null;
  console.log('async part');
});

console.log('before');
bus.emit('order');
console.log('after');
// #endregion
/*
// #region output
before
listener
after
async part
// #endregion
*/

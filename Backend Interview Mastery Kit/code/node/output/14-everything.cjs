// #region code
console.log('1 sync');
setTimeout(() => {
  console.log('2 timeout');
  Promise.resolve().then(() => console.log('3 promise in timeout'));
}, 0);
Promise.resolve().then(() => {
  console.log('4 promise');
  process.nextTick(() => console.log('7 tick from promise'));
});
process.nextTick(() => console.log('5 nextTick'));
queueMicrotask(() => console.log('6 microtask'));
console.log('8 sync end');
// #endregion
/*
// #region output
1 sync
8 sync end
5 nextTick
4 promise
6 microtask
7 tick from promise
2 timeout
3 promise in timeout
// #endregion
*/

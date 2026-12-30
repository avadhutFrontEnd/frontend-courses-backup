// #region code
setTimeout(() => console.log('timeout'), 0);
Promise.resolve().then(() => console.log('promise'));

process.nextTick(() => {
  console.log('tick 1');
  process.nextTick(() => console.log('tick nested'));
});
process.nextTick(() => console.log('tick 2'));
// #endregion
/*
// #region output
tick 1
tick 2
tick nested
promise
timeout
// #endregion
*/

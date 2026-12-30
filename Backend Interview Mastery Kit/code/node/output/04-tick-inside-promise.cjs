// #region code
Promise.resolve().then(() => {
  console.log('promise 1');
  process.nextTick(() => console.log('tick from promise'));
});
Promise.resolve().then(() => console.log('promise 2'));
process.nextTick(() => console.log('tick'));
// #endregion
/*
// #region output
tick
promise 1
promise 2
tick from promise
// #endregion
*/

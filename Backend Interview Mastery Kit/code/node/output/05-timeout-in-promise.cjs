// #region code
setTimeout(() => {
  console.log('timeout 1');
  Promise.resolve().then(() => console.log('promise in timeout'));
}, 0);

Promise.resolve().then(() => {
  console.log('promise');
  setTimeout(() => console.log('timeout 2'), 0);
});
// #endregion
/*
// #region output
promise
timeout 1
promise in timeout
timeout 2
// #endregion
*/

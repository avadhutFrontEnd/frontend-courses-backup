// #region code
// The same two lines in an ES module: the order flips
process.nextTick(() => console.log('nextTick'));
Promise.resolve().then(() => console.log('promise'));
console.log('sync');
// #endregion
/*
// #region output
sync
promise
nextTick
// #endregion
*/

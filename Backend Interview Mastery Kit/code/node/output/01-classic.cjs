// #region code
console.log('Start');

setTimeout(() => console.log('Timeout'), 0);
Promise.resolve().then(() => console.log('Promise'));
process.nextTick(() => console.log('NextTick'));
setImmediate(() => console.log('Immediate'));

console.log('End');
// #endregion
/*
// #region output
Start
End
NextTick
Promise
Timeout
Immediate
// #endregion
*/

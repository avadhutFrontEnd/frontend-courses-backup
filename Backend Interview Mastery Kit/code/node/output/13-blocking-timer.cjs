// #region code
const start = Date.now();
setTimeout(() => console.log('timer fired late:', Date.now() - start >= 100), 10);
Promise.resolve().then(() => console.log('promise'));

while (Date.now() - start < 100) {} // blocks the only JavaScript thread
console.log('loop finished');
// #endregion
/*
// #region output
loop finished
promise
timer fired late: true
// #endregion
*/

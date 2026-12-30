// #region code
async function async1() {
  console.log('async1 start');
  await async2();
  console.log('async1 end');
}
async function async2() {
  console.log('async2');
}

console.log('script start');
setTimeout(() => console.log('timeout'), 0);
async1();
new Promise((resolve) => {
  console.log('promise executor');
  resolve();
}).then(() => console.log('promise then'));
console.log('script end');
// #endregion
/*
// #region output
script start
async1 start
async2
promise executor
script end
async1 end
promise then
timeout
// #endregion
*/

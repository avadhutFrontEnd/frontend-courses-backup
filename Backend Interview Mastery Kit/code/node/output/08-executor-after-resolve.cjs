// #region code
console.log(1);
new Promise((resolve) => {
  console.log(2);
  resolve();
  resolve('ignored');
}).then(() => console.log(3));
console.log(4);
// #endregion
/*
// #region output
1
2
4
3
// #endregion
*/

// #region code
Promise.resolve()
  .then(() => {
    console.log('A1');
    Promise.resolve().then(() => console.log('A-inner'));
  })
  .then(() => console.log('A2'));

Promise.resolve()
  .then(() => console.log('B1'))
  .then(() => console.log('B2'));
// #endregion
/*
// #region output
A1
B1
A-inner
A2
B2
// #endregion
*/

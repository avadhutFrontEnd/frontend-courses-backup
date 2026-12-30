// #region code
Promise.reject(new Error('boom'))
  .then(() => console.log('skipped'))
  .catch((error) => {
    console.log('caught', error.message);
    return 'recovered';
  })
  .then((value) => console.log(value))
  .finally(() => {
    console.log('finally');
    return 'ignored';
  })
  .then((value) => console.log(value));
// #endregion
/*
// #region output
caught boom
recovered
finally
undefined
// #endregion
*/

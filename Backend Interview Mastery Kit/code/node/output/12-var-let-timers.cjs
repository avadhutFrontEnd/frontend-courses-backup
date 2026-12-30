// #region code
for (var i = 0; i < 3; i++) setTimeout(() => console.log('var', i), 20);
for (let j = 0; j < 3; j++) setTimeout(() => console.log('let', j), 0);
// #endregion
/*
// #region output
let 0
let 1
let 2
var 3
var 3
var 3
// #endregion
*/

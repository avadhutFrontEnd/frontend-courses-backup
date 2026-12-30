// #region code
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  console.log('start');
  [1, 2, 3].forEach(async (n) => {
    await wait(10);
    console.log(n);
  });
  console.log('done');
}
run();
// #endregion
/*
// #region output
start
done
1
2
3
// #endregion
*/

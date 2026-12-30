// #region code
const fail = async () => { throw new Error('fail'); };

async function withAwait() {
  try { return await fail(); } catch (e) { console.log('inner caught:', e.message); }
}
async function withoutAwait() {
  try { return fail(); } catch (e) { console.log('never printed'); }
}

withAwait()
  .then(withoutAwait)
  .catch((e) => console.log('outer caught:', e.message));
// #endregion
/*
// #region output
inner caught: fail
outer caught: fail
// #endregion
*/

// #region response
// Success: { success: true, data, ...meta }     Failure: { success: false, error: { code, message, ... } }
export function sendSuccess(res, data, { status = 200, meta = {} } = {}) {
  return res.status(status).json({ success: true, data, ...meta });
}

export function sendError(res, status, { code, message, details, requestId }) {
  return res.status(status).json({ success: false, error: { code, message, details, requestId } });
}
// #endregion

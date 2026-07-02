// Wraps an async Express handler so rejected promises are forwarded to next(),
// since Express 4 does not do this automatically.
function asyncHandler(fn) {
  return (req, res, next) => fn(req, res, next).catch(next);
}

module.exports = asyncHandler;

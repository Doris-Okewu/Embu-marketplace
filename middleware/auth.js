// Small guards that routes can put in front of themselves.

// Blocks anyone who is not logged in.
function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'You need to log in to do that.' });
  }
  next();
}

// Blocks anyone who is logged in but is not a farmer.
function requireFarmer(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'You need to log in to do that.' });
  }
  if (req.session.user.role !== 'farmer') {
    return res.status(403).json({ error: 'Only farmer accounts can manage listings.' });
  }
  next();
}

module.exports = { requireLogin, requireFarmer };

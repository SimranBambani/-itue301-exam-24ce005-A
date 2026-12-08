const jwt = require('jsonwebtoken');

/**
 * Custom authGuard middleware that verifies Bearer JWT tokens
 * and attaches req.user = { id, role }.
 */
function authGuard(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Missing or malformed Bearer token.',
    });
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Token is empty.',
    });
  }

  try {
    const secret = process.env.JWT_SECRET || 'swiftparcel_super_secret_jwt_key_2026';
    const decoded = jwt.verify(token, secret);

    req.user = {
      id: decoded.id,
      role: decoded.role,
    };

    return next();
  } catch (_err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    });
  }
}

module.exports = authGuard;

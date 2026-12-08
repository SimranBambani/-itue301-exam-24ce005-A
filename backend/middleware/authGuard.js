const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');

/**
 * Custom authGuard middleware that verifies Bearer JWT tokens
 * and attaches the authenticated user to req.user.
 */
async function authGuard(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Missing or malformed Bearer token.',
      });
    }

    const token = authHeader.split(' ')[1];
    const secret = process.env.JWT_SECRET || 'swiftparcel_super_secret_jwt_key_2026';
    const decoded = jwt.verify(token, secret);

    const user = await Customer.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Token is valid, but user no longer exists.',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    });
  }
}

module.exports = authGuard;

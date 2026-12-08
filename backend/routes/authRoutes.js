const express = require('express');
const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');
const authGuard = require('../middleware/authGuard');

const router = express.Router();

function signToken(customer) {
  const secret = process.env.JWT_SECRET || 'swiftparcel_super_secret_jwt_key_2026';
  const expiresIn = process.env.JWT_EXPIRES_IN || '1h';
  return jwt.sign(
    {
      id: customer._id,
      role: customer.role,
    },
    secret,
    { expiresIn }
  );
}

// POST /api/v1/auth/register (Public - role is always customer; client role is ignored)
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;

    const existing = await Customer.findOne({ email: email?.toLowerCase()?.trim() });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    const customer = await Customer.create({
      name,
      email,
      password,
      phone,
      role: 'customer',
    });

    const token = signToken(customer);

    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      customer: customer.toJSON(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/login (Public - issues 1h JWT containing id and role)
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    const customer = await Customer.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!customer) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isMatch = await customer.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const token = signToken(customer);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      customer: customer.toJSON(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/auth/me
router.get('/me', authGuard, async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.user.id).select('-password');
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }
    return res.status(200).json({
      success: true,
      customer,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

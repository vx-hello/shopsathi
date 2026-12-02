const express = require('express');
const router = express.Router();
const {
  register,
  login,
  requestPasswordReset,
  resetPassword,
  getMe,
  updateProfile,
  changePassword,
  getShopStaff,
  createShopStaff,
  toggleStaffStatus,
  deleteStaff,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { authRateLimiter } = require('../middleware/securityMiddleware');

// Public endpoints
router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/forgot-password', authRateLimiter, requestPasswordReset);
router.post('/reset-password', authRateLimiter, resetPassword);

// Protected endpoints (both owner and staff can view and update their basic profile)
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/change-password', protect, changePassword);

// Owner-only Staff Management endpoints
router.get('/staff', protect, authorize('owner'), getShopStaff);
router.post('/staff', protect, authorize('owner'), createShopStaff);
router.put('/staff/:id/status', protect, authorize('owner'), toggleStaffStatus);
router.delete('/staff/:id', protect, authorize('owner'), deleteStaff);

module.exports = router;

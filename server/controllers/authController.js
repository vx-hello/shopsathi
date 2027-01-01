const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Bill = require('../models/Bill');
const Product = require('../models/Product');
const generateToken = require('../utils/generateToken');
const escapeRegex = require('../utils/escapeRegex');
const isValidIndianMobile = require('../utils/isValidIndianMobile');
const {
  sendPasswordResetEmail,
  isPasswordResetEmailConfigured,
} = require('../utils/emailService');

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const UPI_ID_PATTERN = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const PASSWORD_RESET_MESSAGE =
  'If an active account matches that email, a password reset link will be sent shortly.';
const isValidHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const createPasswordResetUrl = (userId, token) => {
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const resetUrl = new URL('/login', clientUrl);
  if (process.env.NODE_ENV === 'production' && resetUrl.protocol !== 'https:') {
    throw new Error('CLIENT_URL must use HTTPS in production.');
  }
  resetUrl.hash = new URLSearchParams({
    resetToken: token,
    userId: String(userId),
  }).toString();
  return resetUrl.toString();
};

const isPasswordResetUrlConfigured = () => {
  const clientUrl =
    process.env.CLIENT_URL ||
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173');
  if (!clientUrl) return false;

  try {
    const resetUrl = new URL(clientUrl);
    return process.env.NODE_ENV !== 'production' || resetUrl.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * @desc    Register a new user (Shop Owner or Staff linked to Owner)
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password, phone, shopName, shopType, shopAddress, role, ownerContact } = req.body;

    // Basic presence validation
    if (!name || !email || !password || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, phone, and password.',
      });
    }
    if (!isValidIndianMobile(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid 10-digit Indian mobile number starting with 6-9.',
      });
    }

    const userRole = role === 'staff' ? 'staff' : 'owner';
    if (userRole === 'staff' && ownerContact && !ownerContact.includes('@') && !isValidIndianMobile(ownerContact)) {
      return res.status(400).json({
        success: false,
        message: 'Enter the shop owner’s valid 10-digit Indian mobile number or email.',
      });
    }

    let ownerId = null;
    let finalShopName = shopName ? shopName.trim() : '';
    let finalShopType = shopType ? shopType.trim() : '';
    let finalCustomCategories = [];
    let finalHiddenCategories = [];
    let finalShopAddress = shopAddress ? shopAddress.trim() : '';
    let finalGstNumber = '';
    let finalShopLogoUrl = '';
    let finalUpiId = '';
    let finalBillFooterText = '';

    if (userRole === 'owner') {
      if (!finalShopName) {
        return res.status(400).json({
          success: false,
          message: 'Shop name is required for shop owner registration.',
        });
      }
    } else {
      // Staff registration: Must link to a valid Shop Owner
      if (!ownerContact && !shopName) {
        return res.status(400).json({
          success: false,
          message: "Please enter your Shop Owner's Mobile Number, Email, or Shop Name to link your staff account.",
        });
      }

      // Look up owner by phone, email, or exact shopName
      const ownerQuery = { role: 'owner' };
      if (ownerContact) {
        const cleanContact = ownerContact.trim().toLowerCase();
        ownerQuery.$or = [
          { phone: cleanContact },
          { email: cleanContact },
        ];
      } else if (shopName) {
        ownerQuery.shopName = {
          $regex: new RegExp(`^${escapeRegex(shopName.trim())}$`, 'i'),
        };
      }

      const owner = await User.findOne(ownerQuery);
      if (!owner) {
        return res.status(404).json({
          success: false,
          message: `No shop owner found matching "${ownerContact || shopName}". Please verify the owner's mobile number or email.`,
        });
      }

      ownerId = owner._id;
      finalShopName = owner.shopName;
      finalShopType = owner.shopType || '';
      finalCustomCategories = owner.customCategories || [];
      finalHiddenCategories = owner.hiddenCategories || [];
      finalShopAddress = owner.shopAddress || '';
      finalGstNumber = owner.gstNumber || '';
      finalShopLogoUrl = owner.shopLogoUrl || '';
      finalUpiId = owner.upiId || '';
      finalBillFooterText = owner.billFooterText || '';
    }

    // Check if user already exists with email
    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    // Create user (password will be hashed by pre-save hook)
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      phone: phone.trim(),
      role: userRole,
      shopName: finalShopName,
      shopType: finalShopType,
      customCategories: finalCustomCategories,
      hiddenCategories: finalHiddenCategories,
      shopAddress: finalShopAddress,
      gstNumber: finalGstNumber,
      shopLogoUrl: finalShopLogoUrl,
      upiId: finalUpiId,
      billFooterText: finalBillFooterText,
      ownerId,
      isActive: true,
    });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: userRole === 'staff'
        ? `Staff account created and linked to ${finalShopName}.`
        : 'Account created successfully.',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        shopName: user.shopName,
        shopType: user.shopType,
        customCategories: user.customCategories,
        hiddenCategories: user.hiddenCategories,
        shopAddress: user.shopAddress,
        gstNumber: user.gstNumber,
        shopLogoUrl: user.shopLogoUrl,
        upiId: user.upiId,
        billFooterText: user.billFooterText,
        ownerId: user.ownerId,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Authenticate user & get token
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an email and password.',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account is deactivated. Please contact your shop owner.',
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // Self-healing check: If staff user has null ownerId, attempt to link by shopName
    if (user.role === 'staff' && !user.ownerId && user.shopName) {
      const owner = await User.findOne({
        shopName: { $regex: new RegExp(`^${escapeRegex(user.shopName.trim())}$`, 'i') },
        role: 'owner',
      });
      if (owner) {
        user.ownerId = owner._id;
        await user.save();
        await Bill.updateMany({ createdBy: user._id, owner: user._id }, { owner: owner._id });
      }
    }

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        shopName: user.shopName,
        shopType: user.shopType,
        customCategories: user.customCategories,
        hiddenCategories: user.hiddenCategories,
        shopAddress: user.shopAddress,
        gstNumber: user.gstNumber,
        shopLogoUrl: user.shopLogoUrl,
        upiId: user.upiId,
        billFooterText: user.billFooterText,
        ownerId: user.ownerId,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

const requestPasswordReset = async (req, res, next) => {
  try {
    if (!isPasswordResetEmailConfigured() || !isPasswordResetUrlConfigured()) {
      console.error('[ShopSathi] Password reset email or URL configuration is incomplete.');
      return res.status(503).json({
        success: false,
        message: 'Password reset is temporarily unavailable. Please try again later.',
      });
    }

    const email =
      req.body && typeof req.body.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';

    if (email && email.length <= 254) {
      const user = await User.findOne({ email, isActive: true });
      if (user) {
        const token = crypto.randomBytes(32).toString('hex');
        user.passwordResetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
        user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
        await user.save();

        try {
          await sendPasswordResetEmail(
            user.email,
            createPasswordResetUrl(user._id, token)
          );
        } catch (emailError) {
          console.error(
            '[ShopSathi] Password reset email delivery failed:',
            emailError.message
          );
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: PASSWORD_RESET_MESSAGE,
    });
  } catch (error) {
    return next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { token, userId, newPassword } = req.body || {};
    if (
      typeof token !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(token) ||
      typeof userId !== 'string' ||
      !mongoose.isValidObjectId(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'This password reset link is invalid or expired. Request a new one.',
      });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters.',
      });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
        isActive: true,
      },
      {
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetExpiresAt: 1,
        },
      },
      { new: true }
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'This password reset link is invalid or expired. Request a new one.',
      });
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password reset successfully. You can now sign in.',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * @desc    Get current logged in user profile
 * @route   GET /api/auth/me
 * @access  Private (JWT Protected)
 */
const getMe = async (req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      user: req.user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update current user profile / store info
 * @route   PUT /api/auth/profile
 * @access  Private
 */
const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const {
      name,
      phone,
      shopName,
      shopType,
      customCategories,
      hiddenCategories,
      shopAddress,
      gstNumber,
      shopLogoUrl,
      upiId,
      billFooterText,
    } = req.body;

    const storeSettings = { gstNumber, shopLogoUrl, upiId, billFooterText };
    if (
      user.role !== 'owner' &&
      Object.values(storeSettings).some((value) => value !== undefined)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Only the shop owner can update store billing details.',
      });
    }

    for (const [field, value] of Object.entries(storeSettings)) {
      if (value !== undefined && typeof value !== 'string') {
        return res.status(400).json({
          success: false,
          message: `${field} must be text.`,
        });
      }
    }

    const normalizedGstNumber =
      gstNumber === undefined ? undefined : gstNumber.trim().toUpperCase();
    const normalizedShopLogoUrl = shopLogoUrl === undefined ? undefined : shopLogoUrl.trim();
    const normalizedUpiId = upiId === undefined ? undefined : upiId.trim();
    const normalizedBillFooterText =
      billFooterText === undefined ? undefined : billFooterText.trim();

    if (normalizedGstNumber && !GSTIN_PATTERN.test(normalizedGstNumber)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid 15-character GSTIN.',
      });
    }
    if (normalizedShopLogoUrl && normalizedShopLogoUrl.length > 2048) {
      return res.status(400).json({
        success: false,
        message: 'Shop logo URL cannot exceed 2048 characters.',
      });
    }
    if (normalizedShopLogoUrl && !isValidHttpsUrl(normalizedShopLogoUrl)) {
      return res.status(400).json({
        success: false,
        message: 'Shop logo must be a valid HTTPS URL.',
      });
    }
    if (normalizedUpiId && normalizedUpiId.length > 254) {
      return res.status(400).json({
        success: false,
        message: 'UPI ID cannot exceed 254 characters.',
      });
    }
    if (normalizedUpiId && !UPI_ID_PATTERN.test(normalizedUpiId)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid UPI ID, for example shopname@upi.',
      });
    }
    if (normalizedBillFooterText && normalizedBillFooterText.length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Bill footer text cannot exceed 200 characters.',
      });
    }

    if (phone !== undefined && !isValidIndianMobile(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid 10-digit Indian mobile number starting with 6-9.',
      });
    }

    if (shopType !== undefined && typeof shopType !== 'string') {
      return res.status(400).json({ success: false, message: 'Store type must be text.' });
    }
    if (shopType !== undefined && !shopType.trim()) {
      return res.status(400).json({ success: false, message: 'Store type is required.' });
    }

    let normalizedCustomCategories;
    let normalizedHiddenCategories;
    if (customCategories !== undefined) {
      if (user.role !== 'owner') {
        return res.status(403).json({ success: false, message: 'Only the shop owner can add categories.' });
      }
      if (
        !Array.isArray(customCategories) ||
        customCategories.some(
          (category) =>
            typeof category !== 'string' || !category.trim() || category.trim().length > 80
        )
      ) {
        return res.status(400).json({ success: false, message: 'Categories must be non-empty text under 80 characters.' });
      }

      normalizedCustomCategories = [];
      for (const category of customCategories) {
        const normalizedCategory = category.trim();
        if (
          !normalizedCustomCategories.some(
            (existingCategory) => existingCategory.toLowerCase() === normalizedCategory.toLowerCase()
          )
        ) {
          normalizedCustomCategories.push(normalizedCategory);
        }
      }
    }

    if (hiddenCategories !== undefined) {
      if (user.role !== 'owner') {
        return res.status(403).json({ success: false, message: 'Only the shop owner can manage categories.' });
      }
      if (
        !Array.isArray(hiddenCategories) ||
        hiddenCategories.some(
          (category) =>
            typeof category !== 'string' || !category.trim() || category.trim().length > 80
        )
      ) {
        return res.status(400).json({ success: false, message: 'Deleted categories must be non-empty text under 80 characters.' });
      }

      normalizedHiddenCategories = [];
      for (const category of hiddenCategories) {
        const normalizedCategory = category.trim();
        if (
          !normalizedHiddenCategories.some(
            (existingCategory) => existingCategory.toLowerCase() === normalizedCategory.toLowerCase()
          )
        ) {
          normalizedHiddenCategories.push(normalizedCategory);
        }
      }
    }

    if (name) user.name = name.trim();
    if (phone) user.phone = phone.trim();

    if (user.role === 'owner') {
      if (shopName) {
        user.shopName = shopName.trim();
        // Update staff members' shopName too
        await User.updateMany({ ownerId: user._id }, { shopName: user.shopName });
      }
      if (shopAddress !== undefined) {
        user.shopAddress = shopAddress.trim();
        await User.updateMany({ ownerId: user._id }, { shopAddress: user.shopAddress });
      }
      if (shopType !== undefined) {
        if (user.shopType !== shopType.trim()) {
          const productCategories = await Product.distinct('category', { owner: user._id });
          const categoriesToMerge = [
            ...(normalizedCustomCategories || user.customCategories || []),
            ...productCategories,
          ];
          normalizedCustomCategories = [];
          for (const category of categoriesToMerge) {
            if (
              typeof category === 'string' &&
              category.trim() &&
              !normalizedCustomCategories.some(
                (existingCategory) => existingCategory.toLowerCase() === category.trim().toLowerCase()
              )
            ) {
              normalizedCustomCategories.push(category.trim());
            }
          }
        }
        user.shopType = shopType.trim();
        await User.updateMany({ ownerId: user._id }, { shopType: user.shopType });
      }
      if (normalizedCustomCategories !== undefined) {
        user.customCategories = normalizedCustomCategories;
        await User.updateMany(
          { ownerId: user._id },
          { customCategories: normalizedCustomCategories }
        );
      }
      if (normalizedHiddenCategories !== undefined) {
        user.hiddenCategories = normalizedHiddenCategories;
        await User.updateMany(
          { ownerId: user._id },
          { hiddenCategories: normalizedHiddenCategories }
        );
      }

      const updatedStoreSettings = {};
      if (normalizedGstNumber !== undefined) {
        user.gstNumber = normalizedGstNumber;
        updatedStoreSettings.gstNumber = normalizedGstNumber;
      }
      if (normalizedShopLogoUrl !== undefined) {
        user.shopLogoUrl = normalizedShopLogoUrl;
        updatedStoreSettings.shopLogoUrl = normalizedShopLogoUrl;
      }
      if (normalizedUpiId !== undefined) {
        user.upiId = normalizedUpiId;
        updatedStoreSettings.upiId = normalizedUpiId;
      }
      if (normalizedBillFooterText !== undefined) {
        user.billFooterText = normalizedBillFooterText;
        updatedStoreSettings.billFooterText = normalizedBillFooterText;
      }
      if (Object.keys(updatedStoreSettings).length > 0) {
        await User.updateMany({ ownerId: user._id }, { $set: updatedStoreSettings });
      }
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        shopName: user.shopName,
        shopType: user.shopType,
        customCategories: user.customCategories,
        hiddenCategories: user.hiddenCategories,
        shopAddress: user.shopAddress,
        gstNumber: user.gstNumber,
        shopLogoUrl: user.shopLogoUrl,
        upiId: user.upiId,
        billFooterText: user.billFooterText,
        ownerId: user.ownerId,
      },
    });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Enter your current password and a new password.',
      });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (!(await user.matchPassword(currentPassword))) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    user.password = newPassword;
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get list of all staff members belonging to this shop owner (with self-healing auto-link)
 * @route   GET /api/auth/staff
 * @access  Private (Owner Only)
 */
const getShopStaff = async (req, res, next) => {
  try {
    const owner = req.user;

    // Find staff linked directly OR matching this owner's exact shopName
    const query = {
      role: 'staff',
      $or: [
        { ownerId: owner._id },
      ],
    };

    if (owner.shopName) {
      query.$or.push({
        shopName: { $regex: new RegExp(`^${escapeRegex(owner.shopName.trim())}$`, 'i') },
      });
    }

    const staffMembers = await User.find(query).select('-password').sort({ createdAt: -1 });

    // Self-healing: Ensure all found staff have ownerId set to this owner
    for (const st of staffMembers) {
      if (!st.ownerId || String(st.ownerId) !== String(owner._id)) {
        st.ownerId = owner._id;
        await st.save();

        // Migrate any bills previously orphaned
        await Bill.updateMany(
          { createdBy: st._id, owner: { $ne: owner._id } },
          { owner: owner._id }
        );
      }
    }

    res.status(200).json({
      success: true,
      count: staffMembers.length,
      data: staffMembers,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Owner creates a new staff user for their shop
 * @route   POST /api/auth/staff
 * @access  Private (Owner Only)
 */
const createShopStaff = async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, phone, and password are required for staff.',
      });
    }
    if (!isValidIndianMobile(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid 10-digit Indian mobile number starting with 6-9.',
      });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists.',
      });
    }

    const staff = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      phone: phone.trim(),
      role: 'staff',
      shopName: req.user.shopName || '',
      shopType: req.user.shopType || '',
      customCategories: req.user.customCategories || [],
      hiddenCategories: req.user.hiddenCategories || [],
      shopAddress: req.user.shopAddress || '',
      gstNumber: req.user.gstNumber || '',
      shopLogoUrl: req.user.shopLogoUrl || '',
      upiId: req.user.upiId || '',
      billFooterText: req.user.billFooterText || '',
      ownerId: req.user._id,
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: `Staff account created for ${staff.name}`,
      data: {
        _id: staff._id,
        name: staff.name,
        email: staff.email,
        phone: staff.phone,
        role: staff.role,
        isActive: staff.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Owner toggles staff active status
 * @route   PUT /api/auth/staff/:id/status
 * @access  Private (Owner Only)
 */
const toggleStaffStatus = async (req, res, next) => {
  try {
    const staff = await User.findOne({
      _id: req.params.id,
      ownerId: req.user._id,
      role: 'staff',
    });

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    staff.isActive = !staff.isActive;
    await staff.save();

    res.status(200).json({
      success: true,
      message: `Staff member ${staff.isActive ? 'activated' : 'deactivated'} successfully.`,
      data: staff,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Owner deletes a staff member
 * @route   DELETE /api/auth/staff/:id
 * @access  Private (Owner Only)
 */
const deleteStaff = async (req, res, next) => {
  try {
    const staff = await User.findOneAndDelete({
      _id: req.params.id,
      ownerId: req.user._id,
      role: 'staff',
    });

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    res.status(200).json({
      success: true,
      message: `Staff account ${staff.name} deleted.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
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
};

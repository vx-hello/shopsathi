const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide your name'],
      trim: true,
      maxlength: [60, 'Name cannot exceed 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Please provide an email address'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/,
        'Please provide a valid email address',
      ],
    },
    phone: {
      type: String,
      required: [true, 'Please provide a 10-digit phone number'],
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ['owner', 'staff'],
        message: '{VALUE} is not a valid role. Allowed roles are: owner, staff',
      },
      default: 'owner',
    },
    shopName: {
      type: String,
      required: [
        function () {
          return this.role === 'owner';
        },
        'Shop name is required for owner accounts',
      ],
      trim: true,
    },
    shopType: {
      type: String,
      trim: true,
      maxlength: [80, 'Store type cannot exceed 80 characters'],
      default: '',
    },
    customCategories: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    hiddenCategories: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    shopAddress: {
      type: String,
      trim: true,
      default: '',
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [15, 'GSTIN cannot exceed 15 characters'],
      default: '',
    },
    shopLogoUrl: {
      type: String,
      trim: true,
      maxlength: [2048, 'Shop logo URL cannot exceed 2048 characters'],
      default: '',
    },
    upiId: {
      type: String,
      trim: true,
      maxlength: [254, 'UPI ID cannot exceed 254 characters'],
      default: '',
    },
    billFooterText: {
      type: String,
      trim: true,
      maxlength: [200, 'Bill footer cannot exceed 200 characters'],
      default: '',
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      description: 'Reference to the owner account if this user is a staff member',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password method
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

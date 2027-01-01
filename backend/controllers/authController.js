const User = require('../models/User');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { generateToken } = require('../utils/jwt');
const authMiddleware = require('../middleware/authMiddleware');
const { getSubscriptionState } = require('../utils/subscription');

const SESSION_IDLE_TIMEOUT_MS = authMiddleware.SESSION_IDLE_TIMEOUT_MS || 30 * 60 * 1000;

// Legacy sha256 fallback helper for existing users
function legacySha256(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function getDeviceId(req) {
  const raw = req.headers?.['x-device-id'] || req.body?.deviceId || null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128) return null;
  return trimmed;
}

function createSessionId() {
  return crypto.randomBytes(16).toString('hex');
}

exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists.' });
    }

    // Hash password with bcrypt (10 salt rounds)
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const now = new Date();
    const sessionId = createSessionId();
    const deviceId = getDeviceId(req);

    const user = new User({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      activeSessionId: sessionId,
      activeDeviceId: deviceId,
      activeLastSeenAt: now,
      activeSessionExpiresAt: new Date(now.getTime() + SESSION_IDLE_TIMEOUT_MS),
    });

    await user.save();

    if (authMiddleware.invalidateSessionCache) {
      authMiddleware.invalidateSessionCache(user._id);
    }

    const token = generateToken({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      sid: sessionId,
    });

    return res.status(201).json({
      success: true,
      message: 'Account created successfully!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        subscription: getSubscriptionState(user),
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    let isMatch = false;

    // 1. Try bcrypt comparison
    if (user.passwordHash.startsWith('$2a$') || user.passwordHash.startsWith('$2b$')) {
      isMatch = await bcrypt.compare(password, user.passwordHash);
    } else {
      // 2. Legacy SHA-256 fallback (Auto-migrate to bcrypt upon successful match)
      if (user.passwordHash === legacySha256(password)) {
        isMatch = true;
        const salt = await bcrypt.genSalt(10);
        user.passwordHash = await bcrypt.hash(password, salt);
        await user.save();
      }
    }

    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const now = new Date();
    const sessionId = createSessionId();
    const deviceId = getDeviceId(req);
    const nextExpiry = new Date(now.getTime() + SESSION_IDLE_TIMEOUT_MS);

    // Atomic single-active-session lock:
    // Allow login only when no active session exists, the previous session expired from inactivity,
    // or the exact same app install (matching deviceId) is signing back in.
    const allowedConditions = [
      { activeSessionId: null },
      { activeSessionId: { $exists: false } },
      { activeSessionExpiresAt: null },
      { activeSessionExpiresAt: { $lte: now } },
    ];
    if (deviceId) {
      allowedConditions.push({ activeDeviceId: deviceId });
    }

    const lockedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        $or: allowedConditions,
      },
      {
        $set: {
          activeSessionId: sessionId,
          activeDeviceId: deviceId,
          activeLastSeenAt: now,
          activeSessionExpiresAt: nextExpiry,
        },
      },
      { new: true }
    );

    if (!lockedUser) {
      return res.status(409).json({
        success: false,
        code: 'ACCOUNT_ALREADY_ACTIVE',
        message:
          'This account is already online on another device or app. Please log out from that device first, or wait up to 30 minutes after inactivity.',
      });
    }

    if (authMiddleware.invalidateSessionCache) {
      authMiddleware.invalidateSessionCache(user._id);
    }

    const token = generateToken({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      sid: sessionId,
    });

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        subscription: getSubscriptionState(lockedUser),
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.logout = async (req, res) => {
  try {
    const userId = req.user?.id;
    const sid = req.user?.sid;
    if (!userId || !sid) {
      return res.status(200).json({ success: true, message: 'Logged out.' });
    }

    await User.updateOne(
      { _id: userId, activeSessionId: sid },
      {
        $set: {
          activeSessionId: null,
          activeDeviceId: null,
          activeLastSeenAt: null,
          activeSessionExpiresAt: null,
        },
      }
    );

    if (authMiddleware.invalidateSessionCache) {
      authMiddleware.invalidateSessionCache(userId);
    }

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Lightweight foreground heartbeat / session check (authMiddleware extends rolling idle TTL)
exports.checkSession = async (req, res) => {
  return res.status(200).json({
    success: true,
    active: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      subscription: req.subscription || getSubscriptionState(null),
    },
  });
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user?.id;

    if (!userId || userId === 'guest') {
      return res.status(401).json({ success: false, message: 'Authentication required to change password.' });
    }

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current password and new password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters long.' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    let isMatch = false;
    if (user.passwordHash.startsWith('$2a$') || user.passwordHash.startsWith('$2b$')) {
      isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    } else {
      if (user.passwordHash === legacySha256(currentPassword)) {
        isMatch = true;
      }
    }

    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect current password.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.passwordHash = await bcrypt.hash(newPassword, salt);
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully!'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

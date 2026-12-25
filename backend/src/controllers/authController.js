const crypto = require('crypto');
const User = require('../models/User');
const VerificationRequest = require('../models/VerificationRequest');
const config = require('../config');
const { generateToken } = require('../utils/token');
const {
  VERIFICATION_STATUS,
  isValidUnilagEmail,
  isValidMatricNumber,
  isValidLevel,
  isValidDepartmentCode,
  isValidVerificationDocType,
  normalizeFullName,
  isValidFullName,
  isValidStudentPhotoUrl,
  isValidProofDocumentUrl
} = require('@pharmalink/shared');

function getConfiguredAdminEmails() {
  const fromAdminEnv = String(process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const superEmail = String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (superEmail && !fromAdminEnv.includes(superEmail)) {
    fromAdminEnv.push(superEmail);
  }
  return fromAdminEnv;
}

function isSuperAdminEmail(email) {
  const superEmail = String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!superEmail) return false;
  return String(email || '').trim().toLowerCase() === superEmail;
}

function timingSafePasswordMatch(inputPassword, expectedPassword) {
  if (!inputPassword || !expectedPassword) return false;
  const a = crypto.createHash('sha256').update(String(inputPassword)).digest();
  const b = crypto.createHash('sha256').update(String(expectedPassword)).digest();
  return crypto.timingSafeEqual(a, b);
}

function isConfiguredAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return getConfiguredAdminEmails().includes(normalized);
}

/**
 * Register a new UNILAG Pharmacy student account (Waitlist / Pending Verification)
 * POST /api/auth/register
 */
async function register(req, res, next) {
  let createdUserId = null;
  try {
    const {
      fullName,
      email,
      matricNumber,
      level,
      department,
      password,
      confirmPassword,
      documentType,
      documentUrl,
      fileName,
      fileSize,
      studentPhotoUrl,
      studentPhotoName
    } = req.body || {};

    // Core field existence (Guard 1)
    if (!fullName || !email || !matricNumber || !level || !password) {
      return res.status(400).json({
        success: false,
        message: 'All required fields (full name, email, matric number, level, password) must be completed.'
      });
    }

    // Full name sanity & whitespace cleanup (Guard 2)
    const cleanFullName = normalizeFullName(fullName);
    if (!isValidFullName(cleanFullName)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your full name (first and last name, letters only) as it appears on your UNILAG ID.'
      });
    }

    // UNILAG email validation (Guard 3)
    const normalizedEmail = String(email).toLowerCase().trim();
    if (!isValidUnilagEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Registration is restricted to UNILAG students (@live.unilag.edu.ng or @unilag.edu.ng).'
      });
    }

    // Matriculation format validation (Guard 4)
    const cleanMatric = String(matricNumber).trim();
    if (!isValidMatricNumber(cleanMatric)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid matriculation number format. Must be an exact 9-digit UNILAG matric number.'
      });
    }

    // Eligible level check (200L to 500L) (Guard 5)
    if (!isValidLevel(level)) {
      return res.status(400).json({
        success: false,
        message: 'BD-Pharm is strictly for Faculty of Pharmacy students in 200L, 300L, 400L, or 500L.'
      });
    }

    // Password strength & optional confirmation check (Guard 15)
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.'
      });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match.'
      });
    }

    const configuredAdmins = getConfiguredAdminEmails();
    let grantInitialAdmin = isConfiguredAdminEmail(normalizedEmail);

    // In local development only, if ADMIN_EMAIL is not configured and DB has no users yet,
    // bootstrap the first account as verified admin so all features can be tested immediately.
    if (!grantInitialAdmin && config.env === 'development' && configuredAdmins.length === 0) {
      const totalUsers = await User.countDocuments({});
      if (totalUsers === 0) {
        grantInitialAdmin = true;
      }
    }

    // Verification proof required for every student signup (department is optional)
    const cleanDepartment = String(department || '').trim().toUpperCase();
    const cleanDocUrl = typeof documentUrl === 'string' ? documentUrl.trim() : '';
    const cleanPhotoUrl = typeof studentPhotoUrl === 'string' ? studentPhotoUrl.trim() : '';

    if (!grantInitialAdmin) {
      if (cleanDepartment && !isValidDepartmentCode(cleanDepartment)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid UNILAG Faculty of Pharmacy department code.'
        });
      }

      if (!documentType || !isValidVerificationDocType(documentType)) {
        return res.status(400).json({
          success: false,
          message: 'Please choose an accepted UNILAG Pharmacy proof document type.'
        });
      }

      if (!cleanDocUrl) {
        return res.status(400).json({
          success: false,
          message: 'You must upload a clear photo or PDF of your UNILAG student ID, course form, or exam docket.'
        });
      }

      if (!isValidProofDocumentUrl(cleanDocUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid proof document format or size. Upload a JPG, PNG, WebP image or PDF under 3 MB.'
        });
      }

      if (!cleanPhotoUrl) {
        return res.status(400).json({
          success: false,
          message: 'You must upload a clear photo of yourself so admins can verify your identity.'
        });
      }

      if (!isValidStudentPhotoUrl(cleanPhotoUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid student photo format or size. Upload a JPG, PNG, or WebP photo under 2 MB.'
        });
      }
    }

    // Check for existing user with same email (Guard 8)
    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail) {
      const statusNote =
        existingEmail.verificationStatus === VERIFICATION_STATUS.PENDING
          ? ' Your application is currently pending admin verification. Please sign in to check your status.'
          : existingEmail.verificationStatus === VERIFICATION_STATUS.REJECTED
            ? ' Please sign in to view the rejection reason and resubmit your details.'
            : ' Please sign in instead.';
      return res.status(409).json({
        success: false,
        message: `An account with this UNILAG email address already exists.${statusNote}`
      });
    }

    // Check for existing user with same matric number (Guard 9)
    const existingMatric = await User.findOne({ matricNumber: cleanMatric });
    if (existingMatric) {
      return res.status(409).json({
        success: false,
        message: 'An account with this matriculation number already exists. Please sign in to check your verification status.'
      });
    }

    // Create user in pending waitlist state (unless configured admin)
    const user = new User({
      fullName: cleanFullName,
      email: normalizedEmail,
      matricNumber: cleanMatric,
      level,
      department: isValidDepartmentCode(cleanDepartment) ? cleanDepartment : null,
      avatar: cleanPhotoUrl || null,
      password,
      ...(grantInitialAdmin
        ? { role: 'admin', verificationStatus: VERIFICATION_STATUS.VERIFIED }
        : { role: 'student', verificationStatus: VERIFICATION_STATUS.PENDING })
    });

    await user.save();
    createdUserId = user._id;

    // Create linked waiting-list verification request for admins to review
    if (!grantInitialAdmin) {
      await VerificationRequest.create({
        user: user._id,
        matricNumber: user.matricNumber,
        fullName: user.fullName,
        email: user.email,
        level: user.level,
        department: cleanDepartment,
        documentType,
        documentUrl: cleanDocUrl,
        fileName: typeof fileName === 'string' && fileName.trim() ? fileName.trim().slice(0, 120) : 'verification_document',
        fileSize: typeof fileSize === 'number' && Number.isFinite(fileSize) ? fileSize : null,
        studentPhotoUrl: cleanPhotoUrl,
        studentPhotoName:
          typeof studentPhotoName === 'string' && studentPhotoName.trim()
            ? studentPhotoName.trim().slice(0, 120)
            : 'student_photo',
        status: VERIFICATION_STATUS.PENDING,
        isResubmission: false,
        submittedAt: new Date()
      });
    }

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: grantInitialAdmin
        ? 'Admin account created and verified.'
        : 'Application received! You are now on the verification waiting list. An admin will review your details and photo before unlocking access.',
      token,
      user: user.toSafeObject()
    });
  } catch (error) {
    // Guard 17: Rollback orphaned user if verification request creation failed
    if (createdUserId) {
      try {
        await User.findByIdAndDelete(createdUserId);
      } catch (_) {
        // Best-effort cleanup
      }
    }
    next(error);
  }
}

/**
 * Log into existing account
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email/matric number and password.'
      });
    }

    const cleanIdentifier = identifier.trim().toLowerCase();
    const configuredSuperEmail = String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
    const configuredSuperPassword = String(process.env.SUPER_ADMIN_PASSWORD || '');

    // Guard 3 & 24: Super Admin login via env vars (timing-safe, requires >= 8 char password)
    const isSuperEnvMatch =
      Boolean(configuredSuperEmail) &&
      configuredSuperPassword.length >= 8 &&
      cleanIdentifier === configuredSuperEmail &&
      timingSafePasswordMatch(password, configuredSuperPassword);

    // Support logging in via email or matric number
    let user = await User.findOne({
      $or: [
        { email: cleanIdentifier },
        { matricNumber: identifier.trim() }
      ]
    }).select('+password');

    if (isSuperEnvMatch) {
      if (!user) {
        user = new User({
          fullName: 'Super Admin',
          email: configuredSuperEmail,
          matricNumber: '000000001',
          level: '500L',
          password: configuredSuperPassword,
          role: 'admin',
          isSuperAdmin: true,
          verificationStatus: VERIFICATION_STATUS.VERIFIED,
          isSuspended: false
        });
      } else {
        user.role = 'admin';
        user.isSuperAdmin = true;
        user.verificationStatus = VERIFICATION_STATUS.VERIFIED;
        user.isSuspended = false;
        user.password = configuredSuperPassword;
      }
      user.lastLoginAt = new Date();
      await user.save({ validateBeforeSave: false });

      const token = generateToken(user);
      return res.status(200).json({
        success: true,
        message: 'Super Admin login successful.',
        token,
        user: user.toSafeObject()
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid login credentials.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid login credentials.'
      });
    }

    if (isSuperAdminEmail(user.email)) {
      user.role = 'admin';
      user.isSuperAdmin = true;
      user.verificationStatus = VERIFICATION_STATUS.VERIFIED;
    } else if (isConfiguredAdminEmail(user.email) && (user.role !== 'admin' || user.verificationStatus !== 'verified')) {
      user.role = 'admin';
      user.verificationStatus = 'verified';
    }

    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: user.toSafeObject()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get current authenticated user profile
 * GET /api/auth/me
 */
async function getMe(req, res) {
  res.status(200).json({
    success: true,
    user: req.user.toSafeObject()
  });
}

/**
 * Update authenticated user password
 * POST /api/auth/change-password
 */
async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Both current password and new password are required.'
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 8 characters long.'
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.'
      });
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Submit a password reset assistance request to PANS admins.
 * Always returns the same message to prevent account enumeration.
 * POST /api/auth/forgot-password
 */
async function requestPasswordReset(req, res, next) {
  try {
    const rawIdentifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';

    if (!rawIdentifier || rawIdentifier.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your UNILAG email or 9-digit matric number.'
      });
    }

    const normalized = rawIdentifier.toLowerCase();
    const isMatric = /^\d{9}$/.test(normalized);
    const query = isMatric ? { matricNumber: normalized } : { email: normalized };
    const matchedUser = await User.findOne(query);

    if (matchedUser) {
      try {
        const SupportTicket = require('../models/SupportTicket');
        await SupportTicket.create({
          user: matchedUser._id,
          category: 'account',
          subject: 'Password Reset Request',
          message: `Password reset requested for ${matchedUser.fullName || 'student'} (${matchedUser.email || matchedUser.matricNumber}).${note ? ` Student note: ${note}` : ''}`,
          status: 'open',
          priority: 'high'
        });

        const { sendNotification } = require('./notificationController');
        const admins = await User.find({ role: 'admin', isSuspended: { $ne: true } });
        await Promise.all(
          (admins || []).slice(0, 10).map((adminUser) =>
            sendNotification({
              recipient: adminUser._id,
              sender: matchedUser._id,
              type: 'support_ticket',
              message: `${matchedUser.fullName || 'A student'} requested a password reset.`
            })
          )
        );

        // Auto-send reset email when RESEND_API_KEY is configured
        const { isEmailConfigured, sendPasswordResetEmail } = require('../services/emailService');
        if (isEmailConfigured() && matchedUser.email) {
          const crypto = require('crypto');
          const PasswordReset = require('../models/PasswordReset');
          const rawToken = crypto.randomBytes(32).toString('base64url');
          const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
          const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
          await PasswordReset.create({
            user: String(matchedUser._id),
            tokenHash,
            createdBy: 'system_email',
            expiresAt,
            usedAt: null,
            revokedAt: null
          });
          const origin = (req.headers.origin && /^https?:\/\//i.test(req.headers.origin))
            ? req.headers.origin.replace(/\/$/, '')
            : 'https://bdpharm.vercel.app';
          const resetUrl = `${origin}/#reset-password=${encodeURIComponent(rawToken)}`;
          sendPasswordResetEmail({
            to: matchedUser.email,
            fullName: matchedUser.fullName,
            resetUrl
          }).catch(() => {});
        }
      } catch (ticketErr) {
        console.error('[ForgotPassword] Could not create ticket:', ticketErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'If an account matches those details, a password reset request has been sent to PANS UNILAG admins. You will be contacted to verify your identity and regain access.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Allow a signed-in student to permanently deactivate/delete their account
 * DELETE /api/auth/me
 * Body: { password }
 */
async function deleteMyAccount(req, res, next) {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your current password to confirm account deletion.'
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    if (user.isSuperAdmin || isSuperAdminEmail(user.email)) {
      return res.status(403).json({
        success: false,
        message: 'The Super Admin account cannot be self-deleted.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Password is incorrect.'
      });
    }

    const stamp = Date.now();
    const originalEmail = user.email;
    user.isDeleted = true;
    user.isSuspended = true;
    user.fullName = 'Deleted User';
    user.bio = '';
    user.avatar = '';
    user.socialLinks = {};
    user.email = `deleted_${stamp}_${String(user._id).slice(-6)}@deleted.bdpharm.local`;
    user.matricNumber = '';
    user.deletedAt = new Date();
    await user.save({ validateBeforeSave: false });

    try {
      const AuditLog = require('../models/AuditLog');
      await AuditLog.create({
        actor: user._id,
        action: 'account_self_deleted',
        targetType: 'User',
        targetId: user._id,
        details: { originalEmail }
      });
    } catch (_) {
      // Non-blocking
    }

    return res.status(200).json({
      success: true,
      message: 'Your account has been deleted.'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  getMe,
  changePassword,
  requestPasswordReset,
  deleteMyAccount
};

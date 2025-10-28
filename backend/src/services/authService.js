const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const { 
  AuthenticationError, 
  ValidationError, 
  ConflictError,
  NotFoundError 
} = require('../middleware/errorHandler');

class AuthService {
  constructor() {
    this.saltRounds = 12;
    this.jwtSecret = process.env.JWT_SECRET;
    this.jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
    this.refreshTokenSecret = process.env.REFRESH_TOKEN_SECRET;
  }

  // Generate secure password hash
  async hashPassword(password) {
    return await bcrypt.hash(password, this.saltRounds);
  }

  // Verify password against hash
  async verifyPassword(password, hash) {
    return await bcrypt.compare(password, hash);
  }

  // Generate JWT tokens
  generateTokens(user) {
    const sessionId = uuidv4();
    
    const accessToken = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        sessionId
      },
      this.jwtSecret,
      { expiresIn: this.jwtExpiresIn }
    );

    const refreshToken = jwt.sign(
      {
        userId: user.id,
        sessionId,
        type: 'refresh'
      },
      this.refreshTokenSecret,
      { expiresIn: '30d' }
    );

    return { accessToken, refreshToken, sessionId };
  }

  // Register new user
  async register(userData) {
    const { email, username, password, firstName, lastName, role = 'user' } = userData;

    try {
      // Check if user already exists (by email or username)
      const existingUserByEmail = await redisUtils.get(`user:email:${email.toLowerCase()}`);
      if (existingUserByEmail) {
        throw new ValidationError('User with this email already exists');
      }

      const existingUserByUsername = await redisUtils.get(`user:username:${username}`);
      if (existingUserByUsername) {
        throw new ValidationError('Username is already taken');
      }

      // Validate input
      if (!email || !password || !firstName || !lastName || !username) {
        throw new ValidationError('All fields are required');
      }

      // Validate password strength
      if (password.length < 8) {
        throw new ValidationError('Password must be at least 8 characters long');
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);

      // Generate user ID
      const userId = uuidv4();

      // Create user object
      const user = {
        id: userId,
        email: email.toLowerCase(),
        username,
        firstName,
        lastName,
        role,
        password: hashedPassword,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isActive: true,
        emailVerified: false,
        loginAttempts: 0,
        lastLogin: null
      };

      // Store user
      await redisUtils.set(`user:${userId}`, user);
      await redisUtils.set(`user:email:${email.toLowerCase()}`, userId);
      await redisUtils.set(`user:username:${username}`, userId);

      // Generate email verification token
      const verificationToken = crypto.randomBytes(32).toString('hex');
      await redisUtils.setex(`verification:${verificationToken}`, 86400, userId); // 24 hours

      logger.logAuth(userId, 'user_registered', {
        email: email.toLowerCase(),
        username,
        role
      });

      // Return user without password
      const { password: _, ...userWithoutPassword } = user;
      return {
        user: userWithoutPassword,
        verificationToken
      };
    } catch (error) {
      logger.logError(error, { action: 'register', email, username });
      throw error;
    }
  }

  // Login user
  async login(username, password, ipAddress, userAgent) {
    if (!username || !password) {
      throw new ValidationError('Username and password are required');
    }

    // Get user by username
    const userId = await redisUtils.get(`user:username:${username}`);
    if (!userId) {
      throw new AuthenticationError('Invalid credentials');
    }

    const user = await redisUtils.get(`user:${userId}`);
    if (!user) {
      throw new AuthenticationError('Invalid credentials');
    }

    // Check if account is locked
    if (user.loginAttempts >= 5) {
      const lockTime = new Date(user.lockedUntil);
      if (lockTime > new Date()) {
        throw new AuthenticationError('Account temporarily locked due to too many failed attempts');
      }
    }

    // Verify password
    const isValidPassword = await this.verifyPassword(password, user.password);
    if (!isValidPassword) {
      // Increment login attempts
      user.loginAttempts = (user.loginAttempts || 0) + 1;
      if (user.loginAttempts >= 5) {
        user.lockedUntil = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 minutes
      }
      user.updatedAt = new Date().toISOString();
      await redisUtils.set(`user:${userId}`, user);

      throw new AuthenticationError('Invalid credentials');
    }

    // Check if user is active
    if (!user.isActive) {
      throw new AuthenticationError('Account is deactivated');
    }

    // Reset login attempts on successful login
    user.loginAttempts = 0;
    user.lockedUntil = null;
    user.lastLogin = new Date().toISOString();
    user.updatedAt = new Date().toISOString();
    await redisUtils.set(`user:${userId}`, user);

    // Generate tokens
    const { accessToken, refreshToken, sessionId } = this.generateTokens(user);

    // Store session in Redis
    const sessionData = {
      userId,
      sessionId,
      accessToken,
      refreshToken,
      ipAddress,
      userAgent,
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      active: true
    };

    await redisUtils.setex(`session:${userId}`, 7 * 24 * 60 * 60, sessionData); // 7 days
    await redisUtils.setex(`refresh:${refreshToken}`, 30 * 24 * 60 * 60, userId); // 30 days

    logger.logAuth(userId, 'user_login', {
      username,
      email: user.email,
      ipAddress,
      userAgent
    });

    // Return user without password
    const { password: _, ...userWithoutPassword } = user;
    return {
      user: userWithoutPassword,
      accessToken,
      refreshToken,
      sessionId
    };
  }

  // Refresh access token
  async refreshToken(refreshToken) {
    if (!refreshToken) {
      throw new ValidationError('Refresh token is required');
    }

    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, this.refreshTokenSecret);
      
      if (decoded.type !== 'refresh') {
        throw new AuthenticationError('Invalid token type');
      }

      // Check if refresh token exists in Redis
      const userId = await redisUtils.get(`refresh:${refreshToken}`);
      if (!userId || userId !== decoded.userId) {
        throw new AuthenticationError('Invalid refresh token');
      }

      // Get user data
      const user = await redisUtils.get(`user:${userId}`);
      if (!user || !user.isActive) {
        throw new AuthenticationError('User not found or inactive');
      }

      // Generate new tokens
      const tokens = this.generateTokens(user);

      // Update session
      const sessionData = await redisUtils.get(`session:${userId}`);
      if (sessionData) {
        sessionData.accessToken = tokens.accessToken;
        sessionData.refreshToken = tokens.refreshToken;
        sessionData.lastActivity = new Date().toISOString();
        await redisUtils.setex(`session:${userId}`, 7 * 24 * 60 * 60, sessionData);
      }

      // Remove old refresh token and store new one
      await redisUtils.del(`refresh:${refreshToken}`);
      await redisUtils.setex(`refresh:${tokens.refreshToken}`, 30 * 24 * 60 * 60, userId);

      logger.logAuth(userId, 'token_refreshed');

      return tokens;
    } catch (error) {
      if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
        throw new AuthenticationError('Invalid or expired refresh token');
      }
      throw error;
    }
  }

  // Logout user
  async logout(userId, accessToken, refreshToken) {
    try {
      // Add access token to blacklist
      if (accessToken) {
        const decoded = jwt.decode(accessToken);
        const expiresIn = decoded.exp - Math.floor(Date.now() / 1000);
        if (expiresIn > 0) {
          await redisUtils.setex(`blacklist:${accessToken}`, expiresIn, true);
        }
      }

      // Remove refresh token
      if (refreshToken) {
        await redisUtils.del(`refresh:${refreshToken}`);
      }

      // Remove session
      await redisUtils.del(`session:${userId}`);

      logger.logAuth(userId, 'user_logout');

      return { message: 'Logged out successfully' };
    } catch (error) {
      logger.logError(error, { action: 'logout', userId });
      throw error;
    }
  }

  // Verify email
  async verifyEmail(token) {
    const userId = await redisUtils.get(`verification:${token}`);
    if (!userId) {
      throw new ValidationError('Invalid or expired verification token');
    }

    const user = await redisUtils.get(`user:${userId}`);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Update user verification status
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    await redisUtils.set(`user:${userId}`, user);

    // Remove verification token
    await redisUtils.del(`verification:${token}`);

    logger.logAuth(userId, 'email_verified');

    return { message: 'Email verified successfully' };
  }

  // Request password reset
  async requestPasswordReset(email) {
    const userId = await redisUtils.get(`user:email:${email.toLowerCase()}`);
    if (!userId) {
      // Don't reveal if email exists
      return { message: 'If the email exists, a reset link has been sent' };
    }

    const user = await redisUtils.get(`user:${userId}`);
    if (!user || !user.isActive) {
      return { message: 'If the email exists, a reset link has been sent' };
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    await redisUtils.setex(`reset:${resetToken}`, 3600, userId); // 1 hour

    logger.logAuth(userId, 'password_reset_requested', { email: email.toLowerCase() });

    return {
      message: 'If the email exists, a reset link has been sent',
      resetToken // In production, this would be sent via email
    };
  }

  // Reset password
  async resetPassword(token, newPassword) {
    const userId = await redisUtils.get(`reset:${token}`);
    if (!userId) {
      throw new ValidationError('Invalid or expired reset token');
    }

    const user = await redisUtils.get(`user:${userId}`);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Validate new password
    if (newPassword.length < 8) {
      throw new ValidationError('Password must be at least 8 characters long');
    }

    // Hash new password
    const hashedPassword = await this.hashPassword(newPassword);

    // Update user password
    user.password = hashedPassword;
    user.updatedAt = new Date().toISOString();
    user.loginAttempts = 0;
    user.lockedUntil = null;
    await redisUtils.set(`user:${userId}`, user);

    // Remove reset token
    await redisUtils.del(`reset:${token}`);

    // Invalidate all existing sessions
    await redisUtils.del(`session:${userId}`);

    logger.logAuth(userId, 'password_reset_completed');

    return { message: 'Password reset successfully' };
  }

  // Get user profile
  async getUserProfile(userId) {
    const user = await redisUtils.get(`user:${userId}`);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Return user without password
    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  // Update user profile
  async updateUserProfile(userId, updateData) {
    const user = await redisUtils.get(`user:${userId}`);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Validate and update allowed fields
    const allowedFields = ['firstName', 'lastName', 'email'];
    const updates = {};

    for (const field of allowedFields) {
      if (updateData[field] !== undefined) {
        updates[field] = updateData[field];
      }
    }

    // Handle email change
    if (updates.email && updates.email !== user.email) {
      const existingUser = await redisUtils.get(`user:email:${updates.email.toLowerCase()}`);
      if (existingUser && existingUser !== userId) {
        throw new ConflictError('Email already in use');
      }

      // Remove old email mapping
      await redisUtils.del(`user:email:${user.email}`);
      
      // Add new email mapping
      await redisUtils.set(`user:email:${updates.email.toLowerCase()}`, userId);
      
      // Mark email as unverified
      updates.emailVerified = false;
    }

    // Update user data
    Object.assign(user, updates);
    user.updatedAt = new Date().toISOString();
    await redisUtils.set(`user:${userId}`, user);

    logger.logAuth(userId, 'profile_updated', { updates: Object.keys(updates) });

    // Return user without password
    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  // Change password
  async changePassword(userId, currentPassword, newPassword) {
    const user = await redisUtils.get(`user:${userId}`);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Verify current password
    const isValidPassword = await this.verifyPassword(currentPassword, user.password);
    if (!isValidPassword) {
      throw new AuthenticationError('Current password is incorrect');
    }

    // Validate new password
    if (newPassword.length < 8) {
      throw new ValidationError('Password must be at least 8 characters long');
    }

    // Hash new password
    const hashedPassword = await this.hashPassword(newPassword);

    // Update user password
    user.password = hashedPassword;
    user.updatedAt = new Date().toISOString();
    await redisUtils.set(`user:${userId}`, user);

    logger.logAuth(userId, 'password_changed');

    return { message: 'Password changed successfully' };
  }
}

module.exports = new AuthService();

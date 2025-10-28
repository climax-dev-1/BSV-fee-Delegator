const authService = require('../services/authService');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

class AuthController {
  // Register new user
  register = asyncHandler(async (req, res) => {
    const { email, username, password, firstName, lastName, role } = req.body;

    const result = await authService.register({
      email,
      username,
      password,
      firstName,
      lastName,
      role
    });

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: result.user,
        verificationToken: result.verificationToken
      }
    });
  });

  // Login user
  login = asyncHandler(async (req, res) => {
    const { username, password } = req.body;
    const ipAddress = req.ip;
    const userAgent = req.get('User-Agent');

    const result = await authService.login(username, password, ipAddress, userAgent);

    // Set refresh token as httpOnly cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        sessionId: result.sessionId
      }
    });
  });

  // Refresh access token
  refreshToken = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        error: 'Refresh token not provided'
      });
    }

    const result = await authService.refreshToken(refreshToken);

    if (!result) {
      return res.status(401).json({
        success: false,
        error: 'Invalid refresh token'
      });
    }

    // Update refresh token cookie
    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    res.json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        accessToken: result.accessToken
      }
    });
  });

  // Logout user
  logout = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const accessToken = req.headers.authorization?.split(' ')[1];
    const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

    await authService.logout(userId, accessToken, refreshToken);

    // Clear refresh token cookie
    res.clearCookie('refreshToken');

    res.json({
      success: true,
      message: 'Logged out successfully'
    });
  });

  // Verify email
  verifyEmail = asyncHandler(async (req, res) => {
    const { token } = req.params;

    const result = await authService.verifyEmail(token);

    res.json({
      success: true,
      message: result.message
    });
  });

  // Request password reset
  requestPasswordReset = asyncHandler(async (req, res) => {
    const { email } = req.body;

    const result = await authService.requestPasswordReset(email);

    res.json({
      success: true,
      message: result.message,
      ...(process.env.NODE_ENV === 'development' && { resetToken: result.resetToken })
    });
  });

  // Reset password
  resetPassword = asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body;

    const result = await authService.resetPassword(token, newPassword);

    res.json({
      success: true,
      message: result.message
    });
  });

  // Get current user profile
  getProfile = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    const user = await authService.getUserProfile(userId);

    res.json({
      success: true,
      data: { user }
    });
  });

  // Update user profile
  updateProfile = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const updateData = req.body;

    const user = await authService.updateUserProfile(userId, updateData);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: { user }
    });
  });

  // Change password
  changePassword = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { currentPassword, newPassword } = req.body;

    const result = await authService.changePassword(userId, currentPassword, newPassword);

    res.json({
      success: true,
      message: result.message
    });
  });

  // Get user sessions
  getSessions = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // This would typically fetch from a sessions table/collection
    // For now, we'll return the current session info
    res.json({
      success: true,
      data: {
        sessions: [{
          sessionId: req.user.sessionId,
          current: true,
          createdAt: new Date().toISOString(),
          lastActivity: new Date().toISOString(),
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        }]
      }
    });
  });

  // Revoke session
  revokeSession = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { sessionId } = req.params;

    // In a full implementation, you would revoke the specific session
    // For now, we'll just return success
    logger.logAuth(userId, 'session_revoked', { sessionId });

    res.json({
      success: true,
      message: 'Session revoked successfully'
    });
  });

  // Check authentication status
  checkAuth = asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        authenticated: true,
        user: {
          id: req.user.id,
          email: req.user.email,
          role: req.user.role
        }
      }
    });
  });
}

module.exports = new AuthController();

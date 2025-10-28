const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { utils: redisUtils } = require('../config/redis');
const logger = require('./logger');

const createDefaultUser = async () => {
  try {
    // Check if admin user already exists
    const existingAdmin = await redisUtils.get('user:username:admin');
    
    if (existingAdmin) {
      logger.info('Default admin user already exists');
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash('admin123', 12);
    
    // Generate user ID
    const userId = uuidv4();

    // Create admin user object
    const adminUser = {
      id: userId,
      email: 'admin@bsv-platform.com',
      username: 'admin',
      firstName: 'Admin',
      lastName: 'User',
      role: 'admin',
      password: hashedPassword,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isActive: true,
      emailVerified: true,
      loginAttempts: 0,
      lastLogin: null
    };

    // Store admin user
    await redisUtils.set(`user:${userId}`, adminUser);
    await redisUtils.set(`user:email:admin@bsv-platform.com`, userId);
    await redisUtils.set(`user:username:admin`, userId);

    logger.info('✅ Default admin user created successfully');
    logger.info('📧 Username: admin');
    logger.info('🔑 Password: admin123');
    logger.info('👤 Role: admin');
    
  } catch (error) {
    logger.error('❌ Failed to create default admin user:', error.message);
  }
};

module.exports = createDefaultUser;

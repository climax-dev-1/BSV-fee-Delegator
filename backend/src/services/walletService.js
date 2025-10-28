const bsv = require('bsv');
const BIP32Factory = require('bip32');
const ecc = require('tiny-secp256k1');
const bip32 = BIP32Factory.BIP32Factory(ecc);
const bip39 = require('bip39');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { utils: redisUtils } = require('../config/redis');
const logger = require('../utils/logger');
const whatsOnChainService = require('./whatsOnChainService');
const { 
  ValidationError, 
  NotFoundError, 
  BSVError 
} = require('../middleware/errorHandler');

class WalletService {
  constructor() {
    this.network = process.env.BSV_NETWORK === 'testnet' ? bsv.Networks.testnet : bsv.Networks.mainnet;
    this.derivationPath = "m/44'/236'/0'"; // BSV derivation path
  }

  // Generate new mnemonic
  generateMnemonic() {
    return bip39.generateMnemonic(256); // 24 words
  }

  // Validate mnemonic
  validateMnemonic(mnemonic) {
    return bip39.validateMnemonic(mnemonic);
  }

  // Validate xprv (extended private key)
  validateXprv(xprv) {
    try {
      const node = bip32.fromBase58(xprv);
      // Check if it's a private key (has privateKey property)
      return !!node.privateKey;
    } catch (error) {
      return false;
    }
  }

  // Import HD wallet from xprv (assumes xprv is already at account level)
  importHDWalletFromXprv(xprv) {
    if (!this.validateXprv(xprv)) {
      throw new ValidationError('Invalid extended private key (xprv)');
    }

    // Parse the xprv - it should already be at account level (m/44'/236'/0')
    const account = bip32.fromBase58(xprv);
    
    // Verify this is a private key (not public)
    if (!account.privateKey) {
      throw new ValidationError('Extended key must be a private key (xprv), not public key (xpub)');
    }

    return {
      account,
      xprv
    };
  }

  // Create HD wallet from mnemonic
  createHDWallet(mnemonic, passphrase = '') {
    if (!this.validateMnemonic(mnemonic)) {
      throw new ValidationError('Invalid mnemonic phrase');
    }

    const seed = bip39.mnemonicToSeedSync(mnemonic, passphrase);
    const root = bip32.fromSeed(seed);
    const account = root.derivePath(this.derivationPath);

    return {
      root,
      account,
      mnemonic,
      seed: seed.toString('hex')
    };
  }

  // Derive address from HD wallet
  deriveAddress(account, addressIndex = 0, isChange = false) {
    const changeIndex = isChange ? 1 : 0;
    const child = account.derive(changeIndex).derive(addressIndex);
    
    const privateKey = new bsv.PrivateKey(child.privateKey, this.network);
    const address = privateKey.toAddress(this.network);

    return {
      privateKey: privateKey.toWIF(),
      publicKey: privateKey.toPublicKey().toString(),
      address: address.toString(),
      path: `${this.derivationPath}/${changeIndex}/${addressIndex}`
    };
  }

  // Create new wallet for user
  async createWallet(userId, walletName = 'Default Wallet', passphrase = '') {
    try {
      const walletId = uuidv4();
      const mnemonic = this.generateMnemonic();
      
      // Create HD wallet
      const hdWallet = this.createHDWallet(mnemonic, passphrase);
      
      // Generate first address
      const firstAddress = this.deriveAddress(hdWallet.account, 0);

      // Encrypt mnemonic for storage
      const encryptedMnemonic = this.encryptData(mnemonic, userId);

      const wallet = {
        id: walletId,
        userId,
        name: walletName,
        type: 'HD',
        encryptedMnemonic,
        xpub: hdWallet.account.neutered().toBase58(),
        addresses: [firstAddress],
        addressIndex: 0,
        changeIndex: 0,
        balance: 0,
        unconfirmedBalance: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isActive: true
      };

      // Store wallet
      await redisUtils.set(`wallet:${walletId}`, wallet);
      await redisUtils.sadd(`user:${userId}:wallets`, walletId);

      // Store address mapping
      await redisUtils.set(`address:${firstAddress.address}`, {
        walletId,
        userId,
        addressIndex: 0,
        isChange: false,
        path: firstAddress.path
      });

      logger.logWallet(walletId, 'wallet_created', {
        userId,
        name: walletName,
        firstAddress: firstAddress.address
      });

      // Return wallet without sensitive data
      const { encryptedMnemonic: _, ...walletWithoutMnemonic } = wallet;
      return walletWithoutMnemonic;
    } catch (error) {
      logger.logError(error, { action: 'createWallet', userId });
      throw error;
    }
  }

  // Import wallet from mnemonic
  async importWallet(userId, mnemonic, walletName = 'Imported Wallet', passphrase = '') {
    try {
      if (!this.validateMnemonic(mnemonic)) {
        throw new ValidationError('Invalid mnemonic phrase');
      }

      const walletId = uuidv4();
      
      // Create HD wallet
      const hdWallet = this.createHDWallet(mnemonic, passphrase);
      
      // Encrypt mnemonic for storage
      const encryptedMnemonic = this.encryptData(mnemonic, userId);

      const wallet = {
        id: walletId,
        userId,
        name: walletName,
        type: 'HD',
        encryptedMnemonic,
        xpub: hdWallet.account.neutered().toBase58(),
        addresses: [],
        addressIndex: 0,
        changeIndex: 0,
        balance: 0,
        unconfirmedBalance: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isActive: true
      };

      // Discover addresses with transactions
      await this.discoverAddresses(wallet, hdWallet.account);

      // Store wallet
      await redisUtils.set(`wallet:${walletId}`, wallet);
      await redisUtils.sadd(`user:${userId}:wallets`, walletId);

      logger.logWallet(walletId, 'wallet_imported', {
        userId,
        name: walletName,
        addressCount: wallet.addresses.length
      });

      // Note: UTXO pool sync is handled by the sync job to avoid circular dependencies

      // Return wallet without sensitive data
      const { encryptedMnemonic: _, ...walletWithoutMnemonic } = wallet;
      return walletWithoutMnemonic;
    } catch (error) {
      logger.logError(error, { action: 'importWallet', userId });
      throw error;
    }
  }

  // Import wallet from xprv (extended private key)
  async importWalletFromXprv(userId, xprv, walletName = 'Imported Wallet (xprv)') {
    try {
      if (!this.validateXprv(xprv)) {
        throw new ValidationError('Invalid extended private key (xprv)');
      }

      const walletId = uuidv4();
      
      // Import HD wallet from xprv
      const hdWallet = this.importHDWalletFromXprv(xprv);
      
      // Encrypt xprv for storage
      const encryptedXprv = this.encryptData(xprv, userId);

      const wallet = {
        id: walletId,
        userId,
        name: walletName,
        type: 'HD_XPRV',
        encryptedXprv,
        xpub: hdWallet.account.neutered().toBase58(),
        addresses: [],
        addressIndex: 0,
        changeIndex: 0,
        balance: 0,
        unconfirmedBalance: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isActive: true
      };

      // Discover addresses with transactions
      await this.discoverAddresses(wallet, hdWallet.account);

      // Store wallet
      await redisUtils.set(`wallet:${walletId}`, wallet);
      await redisUtils.sadd(`user:${userId}:wallets`, walletId);

      logger.logWallet(walletId, 'wallet_imported_xprv', {
        userId,
        name: walletName,
        addressCount: wallet.addresses.length
      });

      // Note: UTXO pool sync is handled by the sync job to avoid circular dependencies

      // Return wallet without sensitive data
      const { encryptedXprv: _, ...walletWithoutXprv } = wallet;
      return walletWithoutXprv;
    } catch (error) {
      logger.logError(error, { action: 'importWalletFromXprv', userId });
      throw error;
    }
  }

  // Discover addresses with transactions
  async discoverAddresses(wallet, account, gapLimit = 20) {
    let addressIndex = 0;
    let consecutiveEmpty = 0;
    const addresses = [];

    while (consecutiveEmpty < gapLimit) {
      const addressData = this.deriveAddress(account, addressIndex);
      
      try {
        // Check if address has any transactions
        const addressInfo = await whatsOnChainService.getAddressInfo(addressData.address);
        
        if (addressInfo.tx_count > 0) {
          addresses.push({
            ...addressData,
            balance: addressInfo.balance,
            txCount: addressInfo.tx_count
          });
          
          // Store address mapping
          await redisUtils.set(`address:${addressData.address}`, {
            walletId: wallet.id,
            userId: wallet.userId,
            addressIndex,
            isChange: false,
            path: addressData.path
          });
          
          consecutiveEmpty = 0;
          wallet.balance += addressInfo.balance;
        } else {
          consecutiveEmpty++;
        }
      } catch (error) {
        logger.logError(error, { 
          action: 'discoverAddresses', 
          address: addressData.address 
        });
        consecutiveEmpty++;
      }

      addressIndex++;
    }

    wallet.addresses = addresses;
    wallet.addressIndex = Math.max(0, addressIndex - consecutiveEmpty);
    
    return addresses;
  }

  // Generate new address for wallet
  async generateNewAddress(walletId, isChange = false) {
    try {
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      let hdWallet;
      
      // Handle different wallet types
      if (wallet.type === 'HD_XPRV') {
        // Decrypt xprv
        const xprv = this.decryptData(wallet.encryptedXprv, wallet.userId);
        hdWallet = this.importHDWalletFromXprv(xprv);
      } else {
        // Decrypt mnemonic
        const mnemonic = this.decryptData(wallet.encryptedMnemonic, wallet.userId);
        hdWallet = this.createHDWallet(mnemonic);
      }

      // Generate new address
      const currentIndex = isChange ? wallet.changeIndex : wallet.addressIndex;
      const newIndex = currentIndex + 1;
      const addressData = this.deriveAddress(hdWallet.account, newIndex, isChange);

      // Update wallet
      if (isChange) {
        wallet.changeIndex = newIndex;
      } else {
        wallet.addressIndex = newIndex;
      }
      
      wallet.addresses.push(addressData);
      wallet.updatedAt = new Date().toISOString();

      // Store updated wallet
      await redisUtils.set(`wallet:${walletId}`, wallet);

      // Store address mapping
      await redisUtils.set(`address:${addressData.address}`, {
        walletId,
        userId: wallet.userId,
        addressIndex: newIndex,
        isChange,
        path: addressData.path
      });

      logger.logWallet(walletId, 'address_generated', {
        address: addressData.address,
        isChange,
        index: newIndex
      });

      return addressData;
    } catch (error) {
      logger.logError(error, { action: 'generateNewAddress', walletId });
      throw error;
    }
  }

  // Get wallet by ID
  async getWallet(walletId, userId) {
    try {
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      if (wallet.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      // Return wallet without sensitive data
      const { encryptedMnemonic: _, encryptedXprv: __, ...walletWithoutSensitiveData } = wallet;
      return walletWithoutSensitiveData;
    } catch (error) {
      logger.logError(error, { action: 'getWallet', walletId, userId });
      throw error;
    }
  }

  // Get all wallets for user
  async getUserWallets(userId) {
    try {
      const walletIds = await redisUtils.smembers(`user:${userId}:wallets`);
      const wallets = [];

      for (const walletId of walletIds) {
        const wallet = await redisUtils.get(`wallet:${walletId}`);
        if (wallet && wallet.isActive) {
          // Return wallet without sensitive data
          const { encryptedMnemonic: _, encryptedXprv: __, ...walletWithoutSensitiveData } = wallet;
          wallets.push(walletWithoutSensitiveData);
        }
      }

      return wallets;
    } catch (error) {
      logger.logError(error, { action: 'getUserWallets', userId });
      throw error;
    }
  }

  // Update wallet balance
  async updateWalletBalance(walletId) {
    try {
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      let totalBalance = 0;
      let totalUnconfirmed = 0;

      // Check balance for each address
      for (const address of wallet.addresses) {
        try {
          const addressBalance = await whatsOnChainService.getAddressBalance(address.address);
          const addressUnconfirmedBalance = await whatsOnChainService.getAddressUnconfirmedBalance(address.address);
          totalBalance += addressBalance;
          totalUnconfirmed += addressUnconfirmedBalance;
        } catch (error) {
          logger.logError(error, { 
            action: 'updateWalletBalance', 
            address: address.address 
          });
        }
      }

      // Update wallet balance
      wallet.balance = totalBalance;
      wallet.unconfirmedBalance = totalUnconfirmed;
      wallet.updatedAt = new Date().toISOString();

      await redisUtils.set(`wallet:${walletId}`, wallet);

      logger.logWallet(walletId, 'balance_updated', {
        balance: totalBalance,
        unconfirmedBalance: totalUnconfirmed
      });

      return {
        balance: totalBalance,
        unconfirmedBalance: totalUnconfirmed
      };
    } catch (error) {
      logger.logError(error, { action: 'updateWalletBalance', walletId });
      throw error;
    }
  }

  // Get wallet UTXOs
  async getWalletUTXOs(walletId) {
    try {
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      // 1) Try Redis UTXO pool first
      try {
        const walletPoolKey = `utxo:pool:by_wallet:${walletId}`;
        const utxoKeys = await redisUtils.smembers(walletPoolKey);

        if (utxoKeys && utxoKeys.length > 0) {
          const poolUTXOs = [];

          for (const utxoKey of utxoKeys) {
            // utxoKey format: `${tx_hash}:${tx_pos}`
            const raw = await redisUtils.hget('utxo:pool', utxoKey);
            if (!raw) continue;
            const utxo = JSON.parse(raw);

            // Enrich with privateKey/path from wallet address list
            const addrMeta = wallet.addresses.find(a => a.address === utxo.address);
            poolUTXOs.push({
              ...utxo,
              privateKey: addrMeta?.privateKey,
              path: addrMeta?.path
            });
          }

          // Return immediately if we have any from pool
          if (poolUTXOs.length > 0) {
            return poolUTXOs;
          }
        }
      } catch (poolError) {
        // If pool read fails, log and fall back to chain
        logger.logError(poolError, { action: 'getWalletUTXOs:pool', walletId });
      }

      // 2) Fallback: fetch from chain for each address
      const allUTXOs = [];
      for (const address of wallet.addresses) {
        try {
          const utxos = await whatsOnChainService.getAddressUTXOs(address.address);
          const addressUTXOs = utxos.map(utxo => ({
            ...utxo,
            address: address.address,
            privateKey: address.privateKey,
            path: address.path
          }));
          allUTXOs.push(...addressUTXOs);
        } catch (error) {
          logger.logError(error, { action: 'getWalletUTXOs', address: address.address });
        }
      }

      return allUTXOs;
    } catch (error) {
      logger.logError(error, { action: 'getWalletUTXOs', walletId });
      throw error;
    }
  }

  // Encrypt sensitive data
  encryptData(data, userId) {
    const key = crypto.pbkdf2Sync(userId, process.env.JWT_SECRET, 100000, 32, 'sha512');
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    return {
      encrypted,
      iv: iv.toString('hex')
    };
  }

  // Decrypt sensitive data
  decryptData(encryptedData, userId) {
    const key = crypto.pbkdf2Sync(userId, process.env.JWT_SECRET, 100000, 32, 'sha512');
    const iv = Buffer.from(encryptedData.iv, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    
    let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }

  // Delete wallet
  async deleteWallet(walletId, userId) {
    try {
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        throw new NotFoundError('Wallet not found');
      }

      if (wallet.userId !== userId) {
        throw new ValidationError('Access denied');
      }

      // Mark wallet as inactive
      wallet.isActive = false;
      wallet.updatedAt = new Date().toISOString();
      await redisUtils.set(`wallet:${walletId}`, wallet);

      // Remove from user's wallet set
      await redisUtils.srem(`user:${userId}:wallets`, walletId);

      logger.logWallet(walletId, 'wallet_deleted', { userId });

      return { message: 'Wallet deleted successfully' };
    } catch (error) {
      logger.logError(error, { action: 'deleteWallet', walletId, userId });
      throw error;
    }
  }
}

module.exports = new WalletService();

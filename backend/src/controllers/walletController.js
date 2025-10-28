const walletService = require('../services/walletService');
const { asyncHandler } = require('../middleware/errorHandler');
const { socketHandler } = require('../websocket/socketHandler');
const logger = require('../utils/logger');

class WalletController {
  // Create new wallet
  createWallet = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { name, passphrase } = req.body;

    const wallet = await walletService.createWallet(userId, name, passphrase);

    res.status(201).json({
      success: true,
      message: 'Wallet created successfully',
      data: { wallet }
    });
  });

  // Import wallet from mnemonic
  importWallet = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { mnemonic, name, passphrase } = req.body;

    const wallet = await walletService.importWallet(userId, mnemonic, name, passphrase);

    res.json({
      success: true,
      message: 'Wallet imported successfully',
      data: { wallet }
    });
  });

  // Import wallet from xprv (extended private key)
  importWalletFromXprv = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { xprv, name } = req.body;

    const wallet = await walletService.importWalletFromXprv(userId, xprv, name);

    res.json({
      success: true,
      message: 'Wallet imported from xprv successfully',
      data: { wallet }
    });
  });

  // Get all user wallets
  getWallets = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    const wallets = await walletService.getUserWallets(userId);

    res.json({
      success: true,
      data: { wallets }
    });
  });

  // Get specific wallet
  getWallet = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;

    const wallet = await walletService.getWallet(walletId, userId);

    res.json({
      success: true,
      data: { wallet }
    });
  });

  // Generate new address
  generateAddress = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;
    const { isChange = false } = req.body;

    const address = await walletService.generateNewAddress(walletId, isChange);

    // Broadcast to wallet subscribers
    socketHandler.broadcastToWallet(walletId, 'wallet:new_address', {
      address: address.address,
      path: address.path,
      isChange
    });

    res.json({
      success: true,
      message: 'Address generated successfully',
      data: { address }
    });
  });

  // Update wallet balance
  updateBalance = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;

    // Verify wallet ownership
    await walletService.getWallet(walletId, userId);

    const balanceData = await walletService.updateWalletBalance(walletId);

    // Broadcast balance update
    socketHandler.broadcastBalanceUpdate(walletId, balanceData);

    res.json({
      success: true,
      message: 'Balance updated successfully',
      data: balanceData
    });
  });

  // Get wallet UTXOs
  getUTXOs = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;

    // Verify wallet ownership
    await walletService.getWallet(walletId, userId);

    const utxos = await walletService.getWalletUTXOs(walletId);

    res.json({
      success: true,
      data: { utxos }
    });
  });

  // Delete wallet
  deleteWallet = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;

    const result = await walletService.deleteWallet(walletId, userId);

    res.json({
      success: true,
      message: result.message
    });
  });

  // Get wallet transactions
  getTransactions = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;
    const { 
      limit = 50, 
      offset = 0, 
      sortBy = 'time', 
      sortOrder = 'desc',
      search 
    } = req.query;

    const transactionService = require('../services/transactionService');

    // Get wallet transactions
    const result = await transactionService.getWalletTransactions(walletId, userId, {
      limit: parseInt(limit),
      offset: parseInt(offset),
      sortBy,
      sortOrder
    });

    // Apply search filter if provided
    if (search) {
      const searchLower = search.toLowerCase();
      result.transactions = result.transactions.filter(tx => 
        (tx.txid && tx.txid.toLowerCase().includes(searchLower)) ||
        (tx.address && tx.address.toLowerCase().includes(searchLower)) ||
        (tx.type && tx.type.toLowerCase().includes(searchLower))
      );
      result.total = result.transactions.length;
    }

    res.json({
      success: true,
      data: result
    });
  });

  // Get wallet statistics
  getStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { walletId } = req.params;

    const wallet = await walletService.getWallet(walletId, userId);

    const stats = {
      totalAddresses: wallet.addresses.length,
      usedAddresses: wallet.addresses.filter(addr => addr.txCount > 0).length,
      balance: wallet.balance,
      unconfirmedBalance: wallet.unconfirmedBalance,
      addressIndex: wallet.addressIndex,
      changeIndex: wallet.changeIndex,
      createdAt: wallet.createdAt,
      lastUpdated: wallet.updatedAt
    };

    res.json({
      success: true,
      data: { stats }
    });
  });
}

module.exports = new WalletController();

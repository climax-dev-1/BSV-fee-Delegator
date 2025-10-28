#!/usr/bin/env node

/**
 * Script to sync all wallet UTXOs to Redis pool
 * This collects UTXOs from all wallets and stores them in a Redis pool
 * for use in fee delegation and other operations
 * 
 * Usage: node scripts/syncUTXOPool.js [options]
 * Options:
 *   --user-id <id>     Sync UTXOs for specific user
 *   --wallet-id <id>   Sync UTXOs for specific wallet
 *   --clear            Clear the pool before syncing
 *   --dry-run          Show what would be synced without actually doing it
 */

require('dotenv').config();
const { utils: redisUtils } = require('../src/config/redis');
const utxoPoolService = require('../src/services/utxoPoolService');
const walletService = require('../src/services/walletService');
const logger = require('../src/utils/logger');

// Parse command line arguments
const args = process.argv.slice(2);
const options = {
  userId: null,
  walletId: null,
  clear: false,
  dryRun: false
};

for (let i = 0; i < args.length; i++) {
  switch (args[i]) {
    case '--user-id':
      options.userId = args[++i];
      break;
    case '--wallet-id':
      options.walletId = args[++i];
      break;
    case '--clear':
      options.clear = true;
      break;
    case '--dry-run':
      options.dryRun = true;
      break;
    case '--help':
      console.log(`
UTXO Pool Sync Script

Usage: node scripts/syncUTXOPool.js [options]

Options:
  --user-id <id>     Sync UTXOs for specific user
  --wallet-id <id>   Sync UTXOs for specific wallet  
  --clear            Clear the pool before syncing
  --dry-run          Show what would be synced without actually doing it
  --help             Show this help message

Examples:
  # Sync all wallets for all users
  node scripts/syncUTXOPool.js

  # Sync wallets for specific user
  node scripts/syncUTXOPool.js --user-id user123

  # Sync specific wallet
  node scripts/syncUTXOPool.js --wallet-id wallet456

  # Clear pool and resync everything
  node scripts/syncUTXOPool.js --clear
      `);
      process.exit(0);
  }
}

async function syncSpecificWallet(walletId) {
  console.log(`\nSyncing wallet: ${walletId}`);
  
  try {
    // Get wallet details
    const walletKey = `wallet:${walletId}`;
    const wallet = await redisUtils.get(walletKey);
    
    if (!wallet) {
      console.error(`Wallet ${walletId} not found`);
      return { error: 'Wallet not found' };
    }

    if (options.dryRun) {
      const utxos = await walletService.getWalletUTXOs(walletId);
      console.log(`Would sync ${utxos.length} UTXOs from wallet ${wallet.name}`);
      
      let totalValue = 0;
      let validUTXOs = 0;
      
      for (const utxo of utxos) {
        if (utxo.value >= 16) { // dust limit
          validUTXOs++;
          totalValue += utxo.value;
        }
      }
      
      console.log(`  Valid UTXOs: ${validUTXOs}`);
      console.log(`  Total value: ${(totalValue / 100000000).toFixed(8)} BSV`);
      
      return { dryRun: true, validUTXOs, totalValue };
    }

    // Actually sync the wallet
    const result = await utxoPoolService.syncWalletUTXOs(walletId, wallet.userId);
    
    console.log(`✓ Synced wallet ${wallet.name}`);
    console.log(`  Added: ${result.added.length} UTXOs`);
    console.log(`  Removed: ${result.removed.length} UTXOs`);
    console.log(`  Unchanged: ${result.unchanged.length} UTXOs`);
    
    return result;
  } catch (error) {
    console.error(`Error syncing wallet ${walletId}:`, error.message);
    return { error: error.message };
  }
}

async function syncUserWallets(userId) {
  console.log(`\nSyncing wallets for user: ${userId}`);
  
  try {
    if (options.dryRun) {
      const wallets = await walletService.getUserWallets(userId);
      console.log(`Would sync ${wallets.length} wallets for user ${userId}`);
      
      for (const wallet of wallets) {
        await syncSpecificWallet(wallet.id);
      }
      
      return { dryRun: true };
    }

    // Actually sync all user wallets
    const result = await utxoPoolService.syncAllUserWallets(userId);
    
    console.log(`\n✓ Synced ${result.synced.length} wallets`);
    console.log(`  Total added: ${result.totalAdded} UTXOs`);
    console.log(`  Total removed: ${result.totalRemoved} UTXOs`);
    
    if (result.failed.length > 0) {
      console.log(`\n⚠ Failed to sync ${result.failed.length} wallets:`);
      for (const failed of result.failed) {
        console.log(`  - ${failed.walletName}: ${failed.error}`);
      }
    }
    
    return result;
  } catch (error) {
    console.error(`Error syncing user ${userId} wallets:`, error.message);
    return { error: error.message };
  }
}

async function syncAllWallets() {
  console.log('\nSyncing all wallets to UTXO pool...');
  
  try {
    // Get all wallet keys
    const walletKeys = await redisUtils.keys('wallet:*');
    const wallets = [];
    
    // Get all wallets
    for (const key of walletKeys) {
      if (!key.includes(':addresses') && !key.includes(':utxos')) {
        const wallet = await redisUtils.get(key);
        if (wallet) {
          wallets.push(wallet);
        }
      }
    }
    
    console.log(`Found ${wallets.length} wallets to sync`);
    
    if (options.dryRun) {
      console.log('\n[DRY RUN MODE - No changes will be made]');
    }
    
    const results = {
      synced: [],
      failed: [],
      totalAdded: 0,
      totalRemoved: 0,
      totalValue: 0
    };
    
    // Group wallets by user
    const walletsByUser = {};
    for (const wallet of wallets) {
      if (!walletsByUser[wallet.userId]) {
        walletsByUser[wallet.userId] = [];
      }
      walletsByUser[wallet.userId].push(wallet);
    }
    
    // Sync each user's wallets
    for (const [userId, userWallets] of Object.entries(walletsByUser)) {
      console.log(`\nProcessing user ${userId} (${userWallets.length} wallets)`);
      
      for (const wallet of userWallets) {
        const result = await syncSpecificWallet(wallet.id);
        
        if (result.error) {
          results.failed.push({ wallet, error: result.error });
        } else if (!result.dryRun) {
          results.synced.push({ wallet, result });
          results.totalAdded += result.added?.length || 0;
          results.totalRemoved += result.removed?.length || 0;
        }
      }
    }
    
    return results;
  } catch (error) {
    console.error('Error syncing all wallets:', error.message);
    throw error;
  }
}

async function main() {
  try {
    console.log('UTXO Pool Sync Script');
    console.log('====================');
    
    // Show current pool stats
    const poolStats = await utxoPoolService.getPoolStats();
    console.log('\nCurrent pool statistics:');
    console.log(`  Total UTXOs: ${poolStats.totalUTXOs}`);
    console.log(`  Total amount: ${(poolStats.totalAmount / 100000000).toFixed(8)} BSV`);
    console.log(`  Available UTXOs: ${poolStats.availableUTXOs}`);
    console.log(`  Reserved UTXOs: ${poolStats.reservedUTXOs}`);
    
    // Clear pool if requested
    if (options.clear && !options.dryRun) {
      console.log('\nClearing UTXO pool...');
      const clearResult = await utxoPoolService.clearPool();
      console.log(`✓ Cleared ${clearResult.keysDeleted} keys from pool`);
    }
    
    // Perform sync based on options
    let result;
    
    if (options.walletId) {
      result = await syncSpecificWallet(options.walletId);
    } else if (options.userId) {
      result = await syncUserWallets(options.userId);
    } else {
      result = await syncAllWallets();
    }
    
    // Show final pool stats
    if (!options.dryRun) {
      const finalStats = await utxoPoolService.getPoolStats();
      console.log('\n\nFinal pool statistics:');
      console.log(`  Total UTXOs: ${finalStats.totalUTXOs}`);
      console.log(`  Total amount: ${(finalStats.totalAmount / 100000000).toFixed(8)} BSV`);
      console.log(`  Available UTXOs: ${finalStats.availableUTXOs}`);
      console.log(`  Reserved UTXOs: ${finalStats.reservedUTXOs}`);
    }
    
    console.log('\n✓ Sync completed successfully');
    
    // Close Redis connection
    await redisUtils.quit();
    process.exit(0);
  } catch (error) {
    console.error('\n✗ Sync failed:', error.message);
    logger.logError(error, { action: 'syncUTXOPool' });
    
    // Close Redis connection
    await redisUtils.quit();
    process.exit(1);
  }
}

// Run the script
main();

#!/usr/bin/env node

/**
 * Test script for UTXO Pool functionality
 * This script tests the UTXO pool sync without making actual changes
 */

require('dotenv').config();
const { utils: redisUtils } = require('../src/config/redis');
const utxoPoolService = require('../src/services/utxoPoolService');
const walletService = require('../src/services/walletService');

async function testPoolSync() {
  try {
    console.log('Testing UTXO Pool Sync...\n');

    // Get current pool stats
    const stats = await utxoPoolService.getPoolStats();
    console.log('Current Pool Statistics:');
    console.log(`  Total UTXOs: ${stats.totalUTXOs}`);
    console.log(`  Total Amount: ${(stats.totalAmount / 100000000).toFixed(8)} BSV`);
    console.log(`  Available: ${stats.availableUTXOs}`);
    console.log(`  Reserved: ${stats.reservedUTXOs}`);
    console.log('');

    // Get all wallets
    const walletKeys = await redisUtils.keys('wallet:*');
    const wallets = [];
    
    for (const key of walletKeys) {
      if (!key.includes(':addresses') && !key.includes(':utxos')) {
        const wallet = await redisUtils.get(key);
        if (wallet) {
          wallets.push(wallet);
        }
      }
    }

    console.log(`Found ${wallets.length} wallets\n`);

    // Test sync for first wallet
    if (wallets.length > 0) {
      const testWallet = wallets[0];
      console.log(`Testing sync for wallet: ${testWallet.name} (${testWallet.id})`);
      
      // Get UTXOs for this wallet
      const utxos = await walletService.getWalletUTXOs(testWallet.id);
      console.log(`  Found ${utxos.length} UTXOs`);
      
      let totalValue = 0;
      let validUTXOs = 0;
      
      for (const utxo of utxos) {
        if (utxo.value >= 546) {
          validUTXOs++;
          totalValue += utxo.value;
        }
      }
      
      console.log(`  Valid UTXOs (>= 546 sats): ${validUTXOs}`);
      console.log(`  Total value: ${(totalValue / 100000000).toFixed(8)} BSV`);
    }

    console.log('\nTest completed successfully!');
    console.log('\nTo actually sync UTXOs to the pool, run:');
    console.log('  node scripts/syncUTXOPool.js');
    console.log('\nFor help:');
    console.log('  node scripts/syncUTXOPool.js --help');

  } catch (error) {
    console.error('Test failed:', error.message);
  } finally {
    await redisUtils.quit();
  }
}

// Run test
testPoolSync();

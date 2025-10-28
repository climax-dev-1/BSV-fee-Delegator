#!/usr/bin/env node

/**
 * Check wallet balances and UTXOs
 */

require('dotenv').config();
const { utils: redisUtils } = require('../src/config/redis');
const walletService = require('../src/services/walletService');

async function checkWallets() {
  try {
    console.log('Checking wallet balances...\n');

    // Get all wallet keys
    const walletKeys = await redisUtils.keys('wallet:*');
    const wallets = [];
    
    // Filter out sub-keys and get actual wallets
    for (const key of walletKeys) {
      if (!key.includes(':addresses') && !key.includes(':utxos')) {
        const wallet = await redisUtils.get(key);
        if (wallet) {
          wallets.push(wallet);
        }
      }
    }

    console.log(`Found ${wallets.length} wallets\n`);

    let totalBalance = 0;
    let totalUTXOs = 0;

    for (const wallet of wallets) {
      console.log(`\nWallet: ${wallet.name} (${wallet.id})`);
      console.log(`  Type: ${wallet.type}`);
      console.log(`  User: ${wallet.userId}`);
      
      try {
        // Get wallet UTXOs
        const utxos = await walletService.getWalletUTXOs(wallet.id, wallet.userId);
        const balance = utxos.reduce((sum, utxo) => sum + (utxo.value || 0), 0);
        
        console.log(`  UTXOs: ${utxos.length}`);
        console.log(`  Balance: ${balance} satoshis (${(balance / 100000000).toFixed(8)} BSV)`);
        
        if (utxos.length > 0) {
          console.log(`  Sample UTXOs:`);
          for (let i = 0; i < Math.min(3, utxos.length); i++) {
            const utxo = utxos[i];
            console.log(`    - ${utxo.tx_hash}:${utxo.tx_pos} = ${utxo.value} sats`);
          }
        }
        
        totalBalance += balance;
        totalUTXOs += utxos.length;
      } catch (error) {
        console.log(`  Error: ${error.message}`);
      }
    }

    console.log('\n\nTotal Summary:');
    console.log(`  Wallets: ${wallets.length}`);
    console.log(`  UTXOs: ${totalUTXOs}`);
    console.log(`  Balance: ${totalBalance} satoshis (${(totalBalance / 100000000).toFixed(8)} BSV)`);

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await redisUtils.quit();
  }
}

// Run check
checkWallets();
